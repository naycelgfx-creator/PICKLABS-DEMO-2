import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from local_service import app, cache

class ServiceTests(unittest.TestCase):
    def setUp(self):
        cache.clear()
        for name in ("read", "save"):
            mock = patch("local_service.data_core." + name, return_value=None)
            mock.start()
            self.addCleanup(mock.stop)
        self.client = TestClient(app)

    def test_health(self):
        self.assertEqual(self.client.get("/health").status_code, 200)

    def test_unknown_league(self):
        self.assertEqual(self.client.get("/scores/unknown").status_code, 404)

    @patch("local_service.fetch")
    def test_cache(self, fetch):
        fetch.return_value = {"league": "nba", "source": "espn", "events": [], "fetched_at": "2026-01-03T12:00:00Z"}
        for _ in range(2):
            self.assertEqual(self.client.get("/scores/nba").json()["events"], [])
        fetch.assert_called_once_with("nba", None)

    @patch("local_service.fetch", side_effect=OSError)
    def test_unavailable(self, fetch):
        self.assertEqual(self.client.get("/scores/nba").status_code, 503)

    @patch("local_service.analyze")
    @patch("local_service.fetch")
    def test_research(self, fetch, analyze):
        fetch.return_value = {"league": "nba", "source": "espn", "events": [], "fetched_at": "2026-01-03T12:00:00Z"}
        analyze.return_value = "No games in supplied data."
        response = self.client.post("/research", json={"league": "nba", "question": "Summarize"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["answer"], analyze.return_value)

if __name__ == "__main__":
    unittest.main()
