"""Import a permitted local football-datasets player_profiles CSV into SQLite."""
import argparse
import csv
import sqlite3
import unicodedata
from pathlib import Path
from urllib.parse import urlparse

def normalize(value):
    return ''.join(c for c in unicodedata.normalize('NFKD', value.casefold()) if not unicodedata.combining(c))

def import_players(source, destination):
    with open(source, encoding='utf-8-sig', newline='') as f, sqlite3.connect(destination) as db:
        rows = csv.DictReader(f)
        required = {'player_id', 'player_name', 'player_image_url'}
        if not required.issubset(rows.fieldnames or []):
            raise ValueError('Unsupported player CSV schema')
        db.execute('CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, search_name TEXT NOT NULL, club TEXT, country TEXT, position TEXT, portrait TEXT, source TEXT NOT NULL)')
        count = 0
        for row in rows:
            pid = row['player_id'].strip()
            name = row['player_name'].strip()
            if not pid or not name:
                continue
            url = row['player_image_url'].strip()
            if urlparse(url).scheme != 'https' or urlparse(url).hostname != 'img.a.transfermarkt.technology' or 'default.jpg' in url:
                url = None
            db.execute('INSERT OR REPLACE INTO players VALUES (?,?,?,?,?,?,?,?)', (pid, name, normalize(name), row.get('current_club_name') or row.get('current_club_id'), row.get('citizenship'), row.get('position'), url, 'salimt/football-datasets'))
            count += 1
        db.execute('CREATE INDEX IF NOT EXISTS player_search ON players(search_name)')
    return count

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv', type=Path)
    parser.add_argument('--db', type=Path, default=Path(__file__).with_name('soccer_players.sqlite'))
    args = parser.parse_args()
    print(f'Processed {import_players(args.csv, args.db)} player records')
