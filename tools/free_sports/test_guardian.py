import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import guardian
import data_core

class GuardianTests(unittest.TestCase):
    def test_retention_and_verification(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            with patch.object(guardian,"ROOT",root/"backups"), patch.object(data_core,"DB",root/"source.sqlite"):
                guardian.ROOT.mkdir()
                unrelated=guardian.ROOT/"keep.txt"
                unrelated.write_text("keep")
                for _ in range(3):
                    result=guardian.maintain(2)
                self.assertEqual(len(guardian.inventory()),2)
                self.assertTrue(guardian.verify(result["created"]))
                self.assertTrue(unrelated.exists())
                with self.assertRaises(ValueError):
                    guardian.verify("../source.sqlite")
                with self.assertRaises(ValueError):
                    guardian.maintain(1)
