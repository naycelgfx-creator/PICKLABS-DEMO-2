import unittest, tempfile, sqlite3
from pathlib import Path
from import_soccer_history import FIELDS,load

class MatchImport(unittest.TestCase):
    def test_preserves_empty_and_rolls_back(self):
        with tempfile.TemporaryDirectory() as root:
            db=Path(root)/'db'
            src=Path(root)/'data.csv'
            head=','.join(FIELDS['matches'])+'\n'
            row='p,1,2024-01-02,Club,away,80,0,1,,3,2,0,1,0,\n'
            src.write_text(head+row)
            self.assertEqual(load('matches',src,db),1)
            for bad in ['',row+row,row.replace(',3,2,',',1,2,'),row.replace('80','-1'),row.replace('away','?')]:
                src.write_text(head+bad)
                with self.assertRaises((ValueError,sqlite3.IntegrityError)):
                    load('matches',src,db)
            with sqlite3.connect(db) as con:
                self.assertEqual(con.execute('select goals,xg from soccer_matches').fetchall(),[('0',None)])
