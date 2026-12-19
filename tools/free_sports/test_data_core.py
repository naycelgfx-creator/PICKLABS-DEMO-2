import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import data_core

class DataCoreTests(unittest.TestCase):
    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(data_core, "DB", Path(folder)/"cache.sqlite"):
            data = {"league":"nba","source":"fixture","fetched_at":"2026-12-18T00:00:00+00:00","events":[{"id":"fixture:1"}]}
            data_core.save("nba","20261218",data)
            saved = data_core.read("nba","20261218")
            self.assertEqual(saved["events"],data["events"])
            self.assertTrue(saved["offline"])
            self.assertTrue(saved["stale"])
            self.assertIsNone(data_core.read("nba","20261217"))
            self.assertEqual(data_core.diagnostics()["cached_scoreboards"],1)

    def test_backup(self):
        import sqlite3
        from contextlib import closing
        with tempfile.TemporaryDirectory() as folder, patch.object(data_core, "DB", Path(folder)/"cache.sqlite"):
            data_core.save("nba","20261218",{"league":"nba","source":"fixture","fetched_at":"2026-12-18T00:00:00+00:00","events":[]})
            destination = Path(folder)/"backup.sqlite"
            data_core.backup(destination)
            self.assertTrue(data_core.integrity())
            with closing(sqlite3.connect(destination)) as db:
                self.assertEqual(db.execute("SELECT count(*) FROM snapshots").fetchone()[0],1)
            with self.assertRaises(ValueError):
                data_core.backup(data_core.DB)

    def test_duplicate_rejected(self):
        with self.assertRaises(ValueError):
            data_core.validate({"league":"nba","source":"fixture","fetched_at":"2026-12-18T00:00:00+00:00","events":[{"id":"a"},{"id":"a"}]},"nba")

    def test_wrong_league_rejected(self):
        with self.assertRaises(ValueError):
            data_core.validate({"league":"mlb"},"nba")

if __name__ == "__main__":
    unittest.main()
