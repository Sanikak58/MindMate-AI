"""Shared model utilities for training and inference."""
from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import joblib

BACKEND_DIR = Path(__file__).resolve().parent
MODEL_PATH = BACKEND_DIR / "mental_health_model.joblib"
METRICS_PATH = BACKEND_DIR / "metrics.json"

LABEL_MAP = {
    "depression": "Depression",
    "anxiety": "Anxiety",
    "stress": "Stress",
    "normal": "Normal",
}

_URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
_MENTION_RE = re.compile(r"@\w+")
_NON_ALNUM_RE = re.compile(r"[^a-z0-9\s]")
_SPACES_RE = re.compile(r"\s+")

_STOPWORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "but",
    "by",
    "for",
    "from",
    "has",
    "have",
    "he",
    "her",
    "his",
    "i",
    "in",
    "is",
    "it",
    "me",
    "my",
    "not",
    "of",
    "on",
    "or",
    "our",
    "she",
    "so",
    "that",
    "the",
    "their",
    "them",
    "they",
    "this",
    "to",
    "was",
    "we",
    "were",
    "with",
    "you",
    "your",
}


def preprocess_text(raw: str) -> str:
    """Lowercase, clean, tokenize, and remove stopwords."""
    text = str(raw or "").lower()
    text = _URL_RE.sub(" ", text)
    text = _MENTION_RE.sub(" ", text)
    text = _NON_ALNUM_RE.sub(" ", text)
    text = _SPACES_RE.sub(" ", text).strip()
    tokens = [token for token in text.split() if token not in _STOPWORDS and len(token) > 1]
    return " ".join(tokens)


class SimpleTextClassifier:
    """A lightweight multinomial Naive Bayes text classifier."""

    def __init__(self) -> None:
        self.classes_: list[str] = []
        self.vocabulary_: dict[str, int] = {}
        self.class_log_prior_: dict[str, float] = {}
        self.class_token_log_prob_: dict[str, dict[str, float]] = {}
        self.class_unknown_log_prob_: dict[str, float] = {}

    def fit(self, texts: list[str], labels: list[str]) -> "SimpleTextClassifier":
        tokenized_texts = [preprocess_text(text).split() for text in texts]
        self.classes_ = sorted(set(labels))

        vocabulary: set[str] = set()
        class_token_counts: dict[str, Counter[str]] = {label: Counter() for label in self.classes_}
        class_document_counts: dict[str, int] = {label: 0 for label in self.classes_}

        for tokens, label in zip(tokenized_texts, labels):
            class_document_counts[label] += 1
            vocabulary.update(tokens)
            class_token_counts[label].update(tokens)

        self.vocabulary_ = {token: index for index, token in enumerate(sorted(vocabulary))}
        vocab_size = max(len(self.vocabulary_), 1)
        total_documents = max(len(labels), 1)

        self.class_log_prior_ = {
            label: math.log(class_document_counts[label] / total_documents)
            for label in self.classes_
        }

        self.class_token_log_prob_ = {}
        self.class_unknown_log_prob_ = {}
        for label in self.classes_:
            token_counts = class_token_counts[label]
            total_tokens = sum(token_counts.values())
            denominator = total_tokens + vocab_size
            self.class_token_log_prob_[label] = {
                token: math.log((token_counts[token] + 1) / denominator)
                for token in self.vocabulary_
            }
            self.class_unknown_log_prob_[label] = math.log(1 / denominator)

        return self

    def _score_tokens(self, tokens: list[str]) -> dict[str, float]:
        token_counts = Counter(tokens)
        scores: dict[str, float] = {}
        for label in self.classes_:
            score = self.class_log_prior_[label]
            token_log_prob = self.class_token_log_prob_[label]
            unknown_log_prob = self.class_unknown_log_prob_[label]
            for token, count in token_counts.items():
                score += count * token_log_prob.get(token, unknown_log_prob)
            scores[label] = score
        return scores

    def predict(self, texts: list[str]) -> list[str]:
        predictions: list[str] = []
        for text in texts:
            tokens = preprocess_text(text).split()
            scores = self._score_tokens(tokens)
            predictions.append(max(scores, key=scores.get))
        return predictions

    def predict_proba(self, texts: list[str]) -> list[list[float]]:
        probabilities: list[list[float]] = []
        for text in texts:
            tokens = preprocess_text(text).split()
            scores = self._score_tokens(tokens)
            max_score = max(scores.values())
            exp_scores = [math.exp(scores[label] - max_score) for label in self.classes_]
            total = sum(exp_scores) or 1.0
            probabilities.append([value / total for value in exp_scores])
        return probabilities


def build_pipeline() -> SimpleTextClassifier:
    return SimpleTextClassifier()


def save_pipeline(pipeline: SimpleTextClassifier) -> None:
    joblib.dump(pipeline, MODEL_PATH)


def load_pipeline() -> SimpleTextClassifier:
    return joblib.load(MODEL_PATH)


def extract_text_chunks(payload: Any) -> list[str]:
    """Recursively collect textual values from JSON payload."""
    chunks: list[str] = []
    if isinstance(payload, str):
        normalized = payload.strip()
        if normalized:
            chunks.append(normalized)
    elif isinstance(payload, dict):
        for value in payload.values():
            chunks.extend(extract_text_chunks(value))
    elif isinstance(payload, list):
        for value in payload:
            chunks.extend(extract_text_chunks(value))
    return chunks
