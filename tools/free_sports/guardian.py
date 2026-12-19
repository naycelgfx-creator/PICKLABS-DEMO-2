"""Local scoreboard backup maintenance. Never deletes unrecognized files."""
from pathlib import Path
from datetime import datetime, timezone
import re
import sqlite3
from contextlib import closing
from uuid import uuid4
import data_core

ROOT = Path(__file__).with_name("backups")
PATTERN = re.compile(r"scoreboards-[A-Za-z0-9_-]+\.sqlite")

def inventory():
    if not ROOT.exists():
        return []
    return sorted([{"filename":p.name,"bytes":p.stat().st_size,"modified":datetime.fromtimestamp(p.stat().st_mtime,timezone.utc).isoformat()} for p in ROOT.iterdir() if not p.is_symlink() and p.is_file() and PATTERN.fullmatch(p.name)],key=lambda x:x["modified"],reverse=True)

def verify(filename):
    if not PATTERN.fullmatch(filename):
        raise ValueError("Invalid backup name")
    p = ROOT / filename
    if p.is_symlink() or not p.is_file():
        raise ValueError("Backup unavailable")
    with closing(sqlite3.connect(p.resolve().as_uri()+"?mode=ro",uri=True)) as db:
        return db.execute("PRAGMA quick_check").fetchone()[0]=="ok" and db.execute("SELECT count(*) FROM sqlite_master WHERE type='table' AND name='snapshots'").fetchone()[0]==1

def maintain(retain=14):
    if not 2 <= retain <= 365:
        raise ValueError("Retention must be between 2 and 365 backups")
    name = "scoreboards-"+datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")+"-"+uuid4().hex[:8]+".sqlite"
    data_core.backup(ROOT/name)
    if not verify(name):
        raise RuntimeError("New backup failed verification")
    removed=[]
    for item in inventory()[retain:]:
        p=ROOT/item["filename"]
        if not p.is_symlink():
            p.unlink()
            removed.append(p.name)
    return {"created":name,"removed":removed,"retained":inventory()}

if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser(description="Create verified backup and enforce retention")
    parser.add_argument("--retain",type=int,default=14)
    print(maintain(parser.parse_args().retain))
