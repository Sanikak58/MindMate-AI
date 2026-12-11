import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from fastapi import HTTPException

import social


class RedditRateLimitTests(unittest.TestCase):
    def test_u_prefix_is_removed_before_api_lookup(self):
        response = {"data": {"children": []}}
        with patch.object(social, "_request_json", return_value=response) as request:
            social._collect_reddit_snippets("u/example", None, 20)

        self.assertIn("/user/example/comments.json", request.call_args_list[0].args[0])
        self.assertIn("/user/example/submitted.json", request.call_args_list[1].args[0])

    def test_api_rate_limit_returns_actionable_error(self):
        with patch.object(social, "_request_json", side_effect=HTTPException(status_code=429)):
            with self.assertRaises(HTTPException) as raised:
                social._collect_reddit_snippets("example", None, 20)

        self.assertEqual(raised.exception.status_code, 429)
        self.assertIn("OAuth bearer token", raised.exception.detail)

    def test_rss_rate_limit_returns_actionable_error(self):
        error = HTTPError("https://www.reddit.com/user/example/.rss", 429, "Too Many Requests", None, None)
        with patch.object(social, "urlopen", side_effect=error):
            with self.assertRaises(HTTPException) as raised:
                social._collect_reddit_rss_snippets("example", 20)

        self.assertEqual(raised.exception.status_code, 429)
        self.assertIn("Wait a few minutes", raised.exception.detail)


if __name__ == "__main__":
    unittest.main()
