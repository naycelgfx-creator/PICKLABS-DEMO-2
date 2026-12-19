import unittest
from espn_scores import normalize, LEAGUES

class ScoreboardTests(unittest.TestCase):
    def test_empty(self):
        self.assertEqual(normalize({}, "nba")["events"], [])
    def test_missing_id(self):
        self.assertEqual(normalize({"events": [{}]}, "nba")["events"], [])
    def test_team_score(self):
        payload = {"events": [{"id": "123", "name": "Example", "status": {"type": {"name": "STATUS_FINAL"}}, "competitions": [{"id": "123", "competitors": [{"team": {"id": "1", "displayName": "Example team"}, "homeAway": "home", "score": "100"}]}]}]}
        event = normalize(payload, "nba")["events"][0]
        self.assertEqual(event["id"], "espn:nba:123")
        self.assertEqual(event["status"], "STATUS_FINAL")
        self.assertEqual(event["competitions"][0]["competitors"][0]["score"], "100")
    def test_leagues(self):
        self.assertTrue({"nba", "nfl", "mlb", "nhl", "wnba", "ufc", "f1"}.issubset(LEAGUES))

if __name__ == "__main__":
    unittest.main()
