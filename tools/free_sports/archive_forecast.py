"""python archive_forecast.py NBA games.json "New York Knicks" history.csv"""
import csv
import json
import sys
from collections import defaultdict, deque
from datetime import date
from itertools import groupby

HEADER = "date,league,subject,market,venue,roof,form,team,opponent,minutes,absent,rest,travelKm,tempC,windKph,rainPct,price,other,win,opponentName"

def convert(games, league, team):
    if league not in ('NBA', 'MLB', 'NHL') or not team or not team[0].isalnum() or any(c in team for c in ',\r\n'):
        raise ValueError('Use NBA, MLB or NHL and an exact team name')
    history = defaultdict(lambda: deque(maxlen=10))
    last, seen, rows = {}, set(), []
    for stamp, group in groupby(sorted(games, key=lambda g:g['date']), key=lambda g:g['date']):
        day = date.fromisoformat(stamp)
        if day >= date.today():
            raise ValueError('Only import completed prior dates')
        updates = []
        for g in group:
            key = str(g['id'])
            if key in seen or not key or g['id'] is None:
                raise ValueError('Duplicate or missing game ID')
            seen.add(key)
            h, a = g['home_team'], g['away_team']
            x, y = g['home_score'], g['away_score']
            if not h or not a or h == a or any(type(v) is not int or v < 0 for v in (x,y)) or x == y:
                raise ValueError('Expected a decided game with final scores')
            for side, opp, venue, win in [(h,a,'home',int(x>y)),(a,h,'away',int(y>x))]:
                updates.append((side,win))
                if side != team:
                    continue
                if rows and rows[-1][0] == stamp:
                    raise ValueError('Doubleheaders require a separate event model')
                def rate(name):
                    return sum(history[name])*10 if len(history[name])==10 else ''
                rest = (day-last[side]).days-1 if side in last else ''
                rows.append([stamp,league,team,'moneyline',venue,'closed' if league in ('NBA','NHL') else '',
                             rate(side),rate(side),rate(opp),0,'',rest,'','','','','','',win,opp])
        for name,win in updates:
            history[name].append(win)
            last[name] = day
    if not rows:
        raise ValueError('No matching team')
    return rows

if __name__ == '__main__':
    _, sport, source, subject, destination = sys.argv
    with open(source, encoding='utf-8') as file:
        result = convert(json.load(file), sport, subject)
    with open(destination, 'x', encoding='utf-8', newline='') as file:
        file.write(HEADER+'\n')
        csv.writer(file).writerows(result)
    print('Review venue and roof, fill missing pregame data or omit incomplete rows, then append target with ?')
