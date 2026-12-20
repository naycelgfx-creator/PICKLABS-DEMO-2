"""Import permitted CSV snapshots from football-datasets, preserving unknown values."""
import argparse
import datetime
import math

def check_match(row):
    if not all(row.get(k) and row[k].strip() not in ('','-','N/A') for k in ('player_id','match_id','date','opponent','venue','minutes')):
        raise ValueError('Missing match identity or minutes')
    day = datetime.date.fromisoformat(row['date'])
    if day.isoformat()!=row['date'] or day>datetime.datetime.now(datetime.timezone.utc).date():
        raise ValueError('Invalid date')
    if row['venue'] not in ('home','away','neutral'):
        raise ValueError('Invalid venue')
    values = {}
    for field in FIELDS['matches'][5:]:
        raw = row[field].strip()
        if raw in ('','-','N/A'):
            continue
        n = float(raw)
        if not math.isfinite(n) or n<0 or (field!='xg' and not n.is_integer()):
            raise ValueError('Invalid '+field)
        values[field] = n
    if not 1<=values['minutes']<=150 or values.get('on_target',0)>values.get('shots',math.inf):
        raise ValueError('Check minutes and shots')

import csv
import sqlite3
from pathlib import Path

FIELDS = {
    "matches": ("player_id","match_id","date","opponent","venue","minutes","goals","assists","xg","shots","on_target","corners_taken","yellow_cards","red_cards","saves"),
    "transfers": ("player_id", "transfer_id", "season", "date", "from_team_id", "from_team_name", "to_team_id", "to_team_name", "value_at_transfer", "transfer_fee"),
    "values": ("player_id", "date_unix", "value"),
    "teammates": ("player_id", "teammate_id", "player_with_name", "ppg_played_with", "joint_goal_participation", "minutes_played_with"),
    "performances": ("player_id", "season", "competition_name", "team_name", "nb_on_pitch", "goals", "assists", "minutes_played", "yellow_cards", "direct_red_cards", "clean_sheets"),
    "injuries": ("player_id", "season", "injury_reason", "from_date", "end_date", "days_missed", "games_missed"),
    "national": ("player_id", "team_id", "matches", "goals", "shirt_number", "debut", "career_state"),
}
def load(kind, source, database):
    fields = FIELDS[kind]
    table = "soccer_" + kind
    with open(source, encoding="utf-8-sig", newline="") as f, sqlite3.connect(database) as db:
        reader = csv.DictReader(f)
        if not set(fields).issubset(reader.fieldnames or []):
            raise ValueError("Unexpected CSV columns")
        db.execute("BEGIN IMMEDIATE")
        db.execute(f"DROP TABLE IF EXISTS {table}")
        db.execute(f"CREATE TABLE {table} (" + ",".join(x+" TEXT" for x in fields) + ")")
        placeholders = ",".join("?" for _ in fields)
        def records():
            for row in reader:
                if kind=="matches": check_match(row)
                if row["player_id"].strip():
                    yield tuple(None if row[k].strip() in ("", "-", "N/A") else row[k].strip() for k in fields)
        cursor = db.executemany(f"INSERT INTO {table} VALUES ({placeholders})", records())
        db.execute(f"CREATE INDEX {table}_player ON {table}(player_id)")
        if kind=="matches":
            if not cursor.rowcount:
                raise ValueError("Empty match import")
            db.execute("CREATE UNIQUE INDEX soccer_match_key ON soccer_matches(player_id,match_id)")
            db.execute("CREATE INDEX soccer_recent ON soccer_matches(player_id,date DESC)")
        return cursor.rowcount

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("kind", choices=FIELDS)
    p.add_argument("csv", type=Path)
    p.add_argument("--db", type=Path, default=Path(__file__).with_name("soccer_players.sqlite"))
    args = p.parse_args()
    print(f"Imported {load(args.kind,args.csv,args.db)} rows")
