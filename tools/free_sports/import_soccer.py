"""Normalize downloaded public soccer JSON files; no API credentials."""
import argparse
import json
from pathlib import Path

def load(path, source):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    games = []
    if source == "statsbomb":
        for m in data:
            if m.get("home_score") is None or m.get("away_score") is None:
                continue
            games.append({"sport":"Soccer","id":str(m["match_id"]),"date":m["match_date"],"home":m["home_team"]["home_team_name"],"away":m["away_team"]["away_team_name"],"home_score":m["home_score"],"away_score":m["away_score"],"source":source})
    else:
        for m in data["matches"]:
            score = m.get("score",{}).get("ft")
            if not isinstance(score,list) or len(score)!=2 or not all(isinstance(x,int) for x in score):
                continue
            home,away = m["team1"],m["team2"]
            games.append({"sport":"Soccer","id":f'{m["date"]}:{home}:{away}',"date":m["date"],"home":home,"away":away,"home_score":score[0],"away_score":score[1],"source":source})
    return games

if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",choices=["statsbomb","openfootball"])
    p.add_argument("path")
    a=p.parse_args()
    print(json.dumps({"schema_version":1,"games":load(a.path,a.source)},allow_nan=False))
