"""Import completed NFL games from nflverse release CSV."""
import argparse
import json
import pandas as pd

def load_games(season):
    url = "https://github.com/nflverse/nfldata/raw/master/data/games.csv"
    frame = pd.read_csv(url)
    frame = frame[(frame["season"] == season)].dropna(subset=["home_score", "away_score"])
    return [{"sport":"NFL","id":str(r.game_id),"date":str(r.gameday),"home":str(r.home_team),"away":str(r.away_team),"home_score":int(r.home_score),"away_score":int(r.away_score),"source":"nflverse"} for r in frame.itertuples()]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("season", type=int)
    args = parser.parse_args()
    print(json.dumps({"schema_version":1,"games":load_games(args.season)}, allow_nan=False))
