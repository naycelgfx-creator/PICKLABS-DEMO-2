"""Unofficial ESPN scoreboard adapter. Verify upstream permission before production use."""
import argparse
import json
import re
from urllib.request import urlopen
from urllib.parse import urlencode
from datetime import datetime, timezone

LEAGUES = {
    "nba": ("basketball", "nba"), "wnba": ("basketball", "wnba"),
    "ncaab": ("basketball", "mens-college-basketball"),
    "ncaaw": ("basketball", "womens-college-basketball"),
    "nfl": ("football", "nfl"), "ncaaf": ("football", "college-football"),
    "mlb": ("baseball", "mlb"), "nhl": ("hockey", "nhl"),
    "mls": ("soccer", "usa.1"), "epl": ("soccer", "eng.1"),
    "laliga": ("soccer", "esp.1"), "ucl": ("soccer", "uefa.champions"),
    "ufc": ("mma", "ufc"), "pga": ("golf", "pga"),
    "atp": ("tennis", "atp"), "wta": ("tennis", "wta"),
    "f1": ("racing", "f1"),
    "seriea": ("soccer", "ita.1"), "bundesliga": ("soccer", "ger.1"),
    "ligue1": ("soccer", "fra.1"), "ligamx": ("soccer", "mex.1"),
    "eredivisie": ("soccer", "ned.1"), "portugal": ("soccer", "por.1"),
    "uel": ("soccer", "uefa.europa"), "worldcup": ("soccer", "fifa.world"),
    "nwsl": ("soccer", "usa.nwsl"), "wsl": ("soccer", "eng.w.1"),
    "brazil": ("soccer", "bra.1"), "argentina": ("soccer", "arg.1"),
    "efl": ("soccer", "eng.2"), "facup": ("soccer", "eng.fa"),
    "uecl": ("soccer", "uefa.europa.conf"), "libertadores": ("soccer", "conmebol.libertadores"),
    "sudamericana": ("soccer", "conmebol.sudamericana"), "scotland": ("soccer", "sco.1"),
    "belgium": ("soccer", "bel.1"), "turkey": ("soccer", "tur.1"),
    "saudi": ("soccer", "ksa.1"), "australia": ("soccer", "aus.1"),
    "japan": ("soccer", "jpn.1"), "cfl": ("football", "cfl"),
    "ncaahockey": ("hockey", "mens-college-hockey"), "ncaabaseball": ("baseball", "college-baseball"),
    "lpga": ("golf", "lpga"), "nascar": ("racing", "nascar-premier"), "indycar": ("racing", "irl")
}

def normalize(payload, league):
    events = []
    for event in payload.get("events", []):
        if not event.get("id"):
            continue
        competitions = []
        for competition in event.get("competitions", []):
            competitors = []
            for item in competition.get("competitors", []):
                entity = item.get("team") or item.get("athlete") or {}
                competitors.append({"id": entity.get("id") or item.get("id"),
                    "name": entity.get("displayName") or entity.get("fullName"),
                    "side": item.get("homeAway"), "score": item.get("score"),
                    "logo": entity.get("logo") or next((x.get("href") for x in (entity.get("logos") or []) if isinstance(x, dict) and x.get("href")), None)})
            competitions.append({"id": competition.get("id"), "competitors": competitors})
        events.append({"id": "espn:" + league + ":" + str(event["id"]),
            "name": event.get("name"), "date": event.get("date"),
            "status": event.get("status", {}).get("type", {}).get("name"),
            "competitions": competitions})
    return {"source": "espn", "league": league, "events": events}

def fetch(league, date=None):
    sport, slug = LEAGUES[league]
    if date and not re.fullmatch(r"\d{8}", date):
        raise ValueError("Expected YYYYMMDD")
    url = f"https://site.api.espn.com/apis/site/v2/sports/{sport}/{slug}/scoreboard"
    if date:
        url += "?" + urlencode({"dates": date})
    with urlopen(url, timeout=20) as response:
        result = normalize(json.load(response), league)
    result["fetched_at"] = datetime.now(timezone.utc).isoformat()
    return result

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("league", choices=LEAGUES)
    parser.add_argument("--date")
    args = parser.parse_args()
    print(json.dumps(fetch(args.league, args.date), indent=2))
