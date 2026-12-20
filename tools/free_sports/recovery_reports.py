"""Run locally; recovery never overwrites the active database."""
import argparse
import csv
import json
import sqlite3
from pathlib import Path
from contextlib import closing
import guardian
import data_core

def recover(filename, destination):
    if not guardian.verify(filename):
        raise ValueError("Backup verification failed")
    destination=Path(destination).resolve()
    if destination.exists() or destination == data_core.DB.resolve():
        raise ValueError("Choose a new recovery file")
    with destination.open("xb"):
        pass
    try:
        with closing(sqlite3.connect((guardian.ROOT/filename).resolve().as_uri()+"?mode=ro",uri=True)) as source, closing(sqlite3.connect(destination)) as target:
            source.backup(target)
            if target.execute("PRAGMA quick_check").fetchone()[0]!="ok":
                raise ValueError("Recovered database failed verification")
    except BaseException:
        destination.unlink(missing_ok=True)
        raise
    return destination

def export_scores(destination):
    with Path(destination).open("x",encoding="utf-8",newline="") as output:
        writer=csv.writer(output)
        writer.writerow(["league","snapshot_date","source","retrieved_at","event_id","event_name","event_status"])
        with data_core.connection() as db:
            for league,day,payload in db.execute("SELECT league,day,payload FROM snapshots ORDER BY day,league"):
                data=data_core.validate(json.loads(payload),league)
                for event in data["events"]:
                    values=[league,day,data["source"],data["fetched_at"],event["id"],event.get("name"),event.get("status")]
                    writer.writerow([safe_cell(v) for v in values])

def safe_cell(value):
    s="" if value is None else str(value)
    return "'"+s if s.lstrip().startswith(("=","+","-","@")) or s.startswith(("\t","\r","\n")) else s

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    sub=parser.add_subparsers(dest="action",required=True)
    recovery=sub.add_parser("recover")
    recovery.add_argument("filename")
    recovery.add_argument("destination")
    report=sub.add_parser("export")
    report.add_argument("destination")
    args=parser.parse_args()
    if args.action=="recover":
        print(recover(args.filename,args.destination))
    else:
        export_scores(args.destination)
