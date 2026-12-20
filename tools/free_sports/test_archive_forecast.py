import unittest
from archive_forecast import convert, HEADER

class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.games = [dict(id=i,date=f'2024-01-{i:02}',home_team='A',away_team='B',
                           home_score=int(i<=10),away_score=int(i>10)) for i in range(1,12)]

    def test_previous_games_only(self):
        rows=convert(self.games[::-1],'NBA','B')
        self.assertEqual(len(rows[-1]),len(HEADER.split(',')))
        self.assertEqual(rows[-2][6],'')
        self.assertEqual(rows[-1][4:12],['away','closed',0,0,100,0,'',0])
        self.assertEqual(rows[-1][-4:],['','',1,'A'])

    def test_duplicates(self):
        with self.assertRaises(ValueError):
            convert(self.games*2,'NBA','A')
