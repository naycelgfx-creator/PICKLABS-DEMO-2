"""Import historical results to JSON; no credentials or fabricated data."""
import argparse
import json
from datetime import date

def nba(season):
    from nba_api.stats.endpoints import leaguegamefinder
    rows = leaguegamefinder.LeagueGameFinder(season_nullable=season, league_id_nullable="00", season_type_nullable="Regular Season", timeout=60).get_data_frames()[0]
    games = {}
    for row in rows.to_dict("records"):
        if row.get("WL") not in ("W", "L"):
            continue
        game = games.setdefault(str(row["GAME_ID"]), {"sport":"NBA","id":str(row["GAME_ID"]),"date":str(row["GAME_DATE"]),"source":"nba_api"})
        side = "away" if " @ " in row["MATCHUP"] else "home"
        game[side] = str(row["TEAM_ABBREVIATION"])
        game[side+"_score"] = int(row["PTS"])
    return [g for g in games.values() if "home_score" in g and "away_score" in g]

def mlb(day):
    import statsapi
    date.fromisoformat(day)
    games = statsapi.schedule(date=day)
    return [{"sport":"MLB","id":str(g["game_id"]),"date":day,"home":g["home_name"],"away":g["away_name"],"home_score":int(g["home_score"]),"away_score":int(g["away_score"]),"source":"MLB-StatsAPI"} for g in games if g.get("status") == "Final" and g.get("home_score") is not None and g.get("away_score") is not None]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sport", choices=["nba","mlb"])
    parser.add_argument("period", help="NBA season YYYY-YY or MLB date YYYY-MM-DD")
    args = parser.parse_args()
    print(json.dumps({"schema_version":1,"games": {"nba":nba,"mlb":mlb}[args.sport](args.period)}, allow_nan=False))

if __name__ == "__main__":
    main()
