"""Local data core: validate source snapshots, persist atomically, recover offline."""
import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from datetime import datetime, timezone

DB = Path(__file__).with_name("sports_cache.sqlite")

def validate(data, league):
    if not isinstance(data, dict) or data.get("league") != league:
        raise ValueError("League mismatch")
    if not data.get("source") or not data.get("fetched_at"):
        raise ValueError("Missing provenance")
    datetime.fromisoformat(data["fetched_at"].replace("Z", "+00:00"))
    events = data.get("events")
    if not isinstance(events, list):
        raise ValueError("Invalid events")
    ids = set()
    for event in events:
        if not isinstance(event, dict) or not event.get("id") or event["id"] in ids:
            raise ValueError("Invalid or duplicate event ID")
        ids.add(event["id"])
    return data

def day_key(day):
    return datetime.strptime(day, '%Y%m%d').date().isoformat() if day else datetime.now(timezone.utc).date().isoformat()

@contextmanager
def connection():
    db = sqlite3.connect(DB, timeout=5)
    try:
        with db:
            db.execute("CREATE TABLE IF NOT EXISTS snapshots (league TEXT, day TEXT, payload TEXT NOT NULL, PRIMARY KEY(league,day))")
            yield db
    finally:
        db.close()

def save(league, day, data):
    validate(data, league)
    with connection() as db:
        db.execute("INSERT OR REPLACE INTO snapshots VALUES (?,?,?)", (league, day_key(day), json.dumps(data)))

def read(league, day):
    with connection() as db:
        row = db.execute("SELECT payload FROM snapshots WHERE league=? AND day IN (?,?) ORDER BY CASE WHEN day=? THEN 0 ELSE 1 END LIMIT 1", (league, day_key(day), day_key(day).replace("-", ""), day_key(day))).fetchone()
    if row is None:
        return None
    return {**validate(json.loads(row[0]), league), "stale": True, "offline": True}

def diagnostics():
    with connection() as db:
        count = db.execute("SELECT count(*) FROM snapshots").fetchone()[0]
    return {"cached_scoreboards": count, "storage": "sqlite"}


def backup(destination):
    destination = Path(destination)
    if destination.resolve() == DB.resolve():
        raise ValueError("Backup must differ from source")
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".tmp")
    try:
        with connection() as source:
            target = sqlite3.connect(temporary)
            try:
                source.backup(target)
                if target.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                    raise ValueError("Backup integrity check failed")
            finally:
                target.close()
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)
    return destination

def integrity():
    with connection() as db:
        return db.execute("PRAGMA quick_check").fetchone()[0] == "ok"
