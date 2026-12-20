from pathlib import Path
from contextlib import closing
import sqlite3
from datetime import datetime, timezone

ROOT=Path(__file__).resolve().parent
DATASETS={"scoreboards":"sports_cache.sqlite","soccer":"soccer_players.sqlite"}

def catalog():
    results=[]
    for name,filename in DATASETS.items():
        path=ROOT/filename
        entry={"dataset":name,"available":path.is_file(),"tables":[]}
        if entry["available"]:
            try:
                entry["bytes"]=path.stat().st_size
                entry["modified_at"]=datetime.fromtimestamp(path.stat().st_mtime,timezone.utc).isoformat()
                with closing(sqlite3.connect(path.as_uri()+"?mode=ro",uri=True,timeout=3)) as db:
                    db.execute("PRAGMA query_only=ON")
                    entry["tables"]=[row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
                    entry["readable"]=True
            except (sqlite3.Error,OSError):
                entry["readable"]=False
        results.append(entry)
    return {"datasets":results}
