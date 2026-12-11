from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from html import unescape
from typing import Literal
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

from fastapi import HTTPException

SocialPlatform = Literal["reddit", "x", "twitter"]


@dataclass(frozen=True)
class SocialFetchResult:
    platform: str
    username: str
    snippets: list[str]
    item_count: int
    source_label: str


_HTML_TAG_RE = re.compile(r"<[^>]+>")


def _normalize_username(username: str) -> str:
    return str(username or "").strip().lstrip("@").replace(" ", "")


def _normalize_reddit_identifier(identifier: str) -> str:
    value = _normalize_username(identifier).strip("/")
    if value.lower().startswith("u/"):
        return value[2:]
    return value


def _resolve_reddit_rss_path(identifier: str) -> str:
    value = _normalize_reddit_identifier(identifier)
    lower_value = value.lower()
    if lower_value.startswith("r/"):
        return f"r/{value[2:]}"
    return f"user/{value}"


def _request_json(url: str, headers: dict[str, str]) -> dict:
    request = Request(url, headers=headers)
    try:
        with urlopen(request, timeout=20) as response:
            payload = response.read().decode("utf-8")
    except HTTPError as exc:
        details = exc.read().decode("utf-8", errors="ignore").strip()
        raise HTTPException(
            status_code=exc.code,
            detail=details or f"Social API returned HTTP {exc.code}",
        ) from exc
    except URLError as exc:
        raise HTTPException(status_code=503, detail="Unable to reach the social platform API") from exc

    try:
        return json.loads(payload)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=502, detail="Invalid response from social platform API") from exc


def _reddit_rate_limit_error() -> HTTPException:
    return HTTPException(
        status_code=429,
        detail=(
            "Reddit is temporarily rate-limiting requests. Wait a few minutes before trying again. "
            "If you are using anonymous access, add a Reddit OAuth bearer token in the Access Token field."
        ),
    )


def _collect_reddit_snippets(username: str, access_token: str | None, limit: int) -> list[str]:
    normalized = _normalize_reddit_identifier(username)
    if not normalized:
        raise HTTPException(status_code=400, detail="Reddit username is required")

    is_subreddit = normalized.lower().startswith("r/")
    subreddit = normalized[2:].strip("/") if is_subreddit else ""
    if is_subreddit and not subreddit:
        raise HTTPException(status_code=400, detail="Reddit subreddit name is required after r/")

    headers = {
        "Accept": "application/json",
        "User-Agent": "MindMateAI/1.0 (+https://localhost)",
    }
    base_url = "https://www.reddit.com"
    token = access_token or os.getenv("REDDIT_ACCESS_TOKEN") or os.getenv("REDDIT_BEARER_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
        base_url = "https://oauth.reddit.com"

    if is_subreddit:
        endpoints = [(f"r/{quote(subreddit)}/new", "submitted")]
    else:
        endpoints = [
            (f"user/{quote(normalized)}/comments", "comments"),
            (f"user/{quote(normalized)}/submitted", "submitted"),
        ]

    snippets: list[str] = []
    for endpoint, content_type in endpoints:
        url = f"{base_url}/{endpoint}.json?limit={limit}"
        try:
            payload = _request_json(url, headers)
        except HTTPException as exc:
            if exc.status_code == 429:
                raise _reddit_rate_limit_error() from exc
            if exc.status_code == 403 and not token:
                rss_snippets = _collect_reddit_rss_snippets(normalized, limit)
                if rss_snippets:
                    return rss_snippets[:limit]
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Reddit blocked anonymous API access from this network. "
                        "Paste a Reddit bearer token in the form or set REDDIT_ACCESS_TOKEN/REDDIT_BEARER_TOKEN."
                    ),
                ) from exc
            if exc.status_code == 403 and token:
                raise HTTPException(
                    status_code=401,
                    detail="Reddit token was rejected. Check the token and try again.",
                ) from exc
            raise
        children = payload.get("data", {}).get("children", [])
        for child in children:
            data = child.get("data", {}) if isinstance(child, dict) else {}
            if content_type == "comments":
                text = str(data.get("body") or "").strip()
            else:
                title = str(data.get("title") or "").strip()
                selftext = str(data.get("selftext") or "").strip()
                text = " ".join(part for part in [title, selftext] if part)
            if text:
                snippets.append(text)
            if len(snippets) >= limit:
                return snippets[:limit]
    return snippets[:limit]


def _clean_html(raw: str) -> str:
    text = unescape(str(raw or ""))
    text = _HTML_TAG_RE.sub(" ", text)
    return " ".join(text.split())


def _collect_reddit_rss_snippets(username: str, limit: int) -> list[str]:
    path = _resolve_reddit_rss_path(username)
    headers = {
        "Accept": "application/atom+xml",
        "User-Agent": "MindMateAI/1.0 (+https://localhost)",
    }
    request = Request(f"https://www.reddit.com/{quote(path)}/.rss", headers=headers)
    try:
        with urlopen(request, timeout=20) as response:
            payload = response.read().decode("utf-8")
    except HTTPError as exc:
        if exc.code == 404:
            raise HTTPException(status_code=404, detail="Reddit account or subreddit was not found") from exc
        if exc.code == 403:
            raise HTTPException(status_code=403, detail="Reddit RSS is blocked from this network") from exc
        if exc.code == 429:
            raise _reddit_rate_limit_error() from exc
        raise HTTPException(status_code=exc.code, detail=f"Reddit RSS returned HTTP {exc.code}") from exc
    except URLError as exc:
        raise HTTPException(status_code=503, detail="Unable to reach Reddit RSS feed") from exc

    try:
        root = ET.fromstring(payload)
    except ET.ParseError as exc:
        raise HTTPException(status_code=502, detail="Invalid Reddit RSS response") from exc

    ns = {"atom": "http://www.w3.org/2005/Atom"}
    title = (root.findtext("atom:title", default="", namespaces=ns) or "").strip().lower()
    if "page not found" in title:
        raise HTTPException(status_code=404, detail="Reddit account or subreddit was not found")

    snippets: list[str] = []
    for entry in root.findall("atom:entry", ns):
        title = (entry.findtext("atom:title", default="", namespaces=ns) or "").strip()
        content = _clean_html(entry.findtext("atom:content", default="", namespaces=ns) or "")
        text = " ".join(part for part in [title, content] if part).strip()
        if text:
            snippets.append(text)
        if len(snippets) >= limit:
            break
    return snippets[:limit]


def _collect_x_snippets(username: str, access_token: str | None, limit: int) -> list[str]:
    normalized = _normalize_username(username)
    if not normalized:
        raise HTTPException(status_code=400, detail="X handle is required")

    token = access_token or os.getenv("X_BEARER_TOKEN") or os.getenv("TWITTER_BEARER_TOKEN")
    if not token:
        raise HTTPException(
            status_code=400,
            detail="X access requires a bearer token. Set X_BEARER_TOKEN or paste one in the form.",
        )

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
    }
    user_lookup = _request_json(f"https://api.twitter.com/2/users/by/username/{quote(normalized)}", headers)
    user_id = user_lookup.get("data", {}).get("id")
    if not user_id:
        raise HTTPException(status_code=404, detail="Could not find that X account")

    tweets = _request_json(
        f"https://api.twitter.com/2/users/{user_id}/tweets?max_results={limit}&tweet.fields=created_at,lang",
        headers,
    )
    snippets: list[str] = []
    for tweet in tweets.get("data", []) or []:
        text = str(tweet.get("text") or "").strip() if isinstance(tweet, dict) else ""
        if text:
            snippets.append(text)
        if len(snippets) >= limit:
            break
    return snippets[:limit]


def fetch_social_texts(platform: SocialPlatform, username: str, access_token: str | None, limit: int) -> SocialFetchResult:
    normalized_platform = str(platform or "").strip().lower()
    if normalized_platform not in {"reddit", "x", "twitter"}:
        raise HTTPException(status_code=400, detail="Platform must be reddit or x")

    if normalized_platform == "reddit":
        normalized_username = _normalize_reddit_identifier(username)
        snippets = _collect_reddit_snippets(username=username, access_token=access_token, limit=limit)
        return SocialFetchResult(
            platform="reddit",
            username=normalized_username,
            snippets=snippets,
            item_count=len(snippets),
            source_label=f"Reddit account @{normalized_username}",
        )

    normalized_username = _normalize_username(username)
    snippets = _collect_x_snippets(username=username, access_token=access_token, limit=limit)
    return SocialFetchResult(
        platform="x",
        username=normalized_username,
        snippets=snippets,
        item_count=len(snippets),
        source_label=f"X account @{normalized_username}",
    )