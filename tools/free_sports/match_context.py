"""Local, read-only ESPN event summary and Open-Meteo forecast."""
from datetime import datetime, timezone
from functools import lru_cache
from time import time
import json
from urllib.parse import urlencode
from urllib.request import urlopen

@lru_cache(maxsize=32)
def read(url, minute):
    with urlopen(url, timeout=8) as response:
        return json.loads(response.read(4000000))

def weather(lat, lon, start):
    if not (-90 <= lat <= 90 and -180 <= lon <= 180) or (lat == lon == 0):
        return None
    instant = datetime.fromisoformat(start.replace('Z','+00:00'))
    if not instant.tzinfo or instant <= datetime.now(timezone.utc):
        return None
    hour = instant.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:00')
    fields = ['temperature_2m','wind_speed_10m','precipitation_probability']
    query = urlencode(dict(latitude=lat,longitude=lon,hourly=','.join(fields),timezone='GMT',
                           start_date=hour[:10],end_date=hour[:10]))
    hourly = read('https://api.open-meteo.com/v1/forecast?'+query,int(time()/900))['hourly']
    i = hourly['time'].index(hour)
    values = [hourly[field][i] for field in fields]
    if all(type(x) in (int,float) and low<=x<=high for x,(low,high) in zip(values,[(-70,65),(0,400),(0,100)])):
        return values

def summarize(data, event, lat=None, lon=None):
    header = data['header']
    if str(header['id']) != event:
        raise ValueError('Event mismatch')
    game = header['competitions'][0]
    venue = (data.get('gameInfo') or {}).get('venue') or game.get('venue') or {}
    start = game['date']
    reports, starters = [], []
    for group in data.get('injuries') or []:
        name = (group.get('team') or {}).get('displayName','')
        for item in group.get('injuries') or []:
            player = (item.get('athlete') or {}).get('displayName')
            status = item.get('status')
            if isinstance(status,dict):
                status = status.get('name')
            if player:
                reports.append(f"{name} · {player} · {status or 'unknown'}")
    groups = (data.get('rosters') or []) + ((data.get('boxscore') or {}).get('players') or [])
    for group in groups:
        name = (group.get('team') or {}).get('displayName','')
        players = list(group.get('roster') or [])
        for category in group.get('statistics') or []:
            players.extend(category.get('athletes') or [])
        for item in players:
            player = (item.get('athlete') or {}).get('displayName')
            if player and item.get('starter') is True:
                starters.append(f'{name} · {player}')
    forecast = None
    if venue.get('indoor') is not True:
        try:
            if lat is None and lon is None:
                coords = venue.get('geo') or venue
                lat,lon = float(coords['latitude']),float(coords['longitude'])
            if lat is not None and lon is not None:
                forecast = weather(lat,lon,start)
        except (KeyError, TypeError, ValueError, OSError, IndexError):
            pass
    return dict(markets=markets(data),start=start,venue=venue.get('fullName'),indoor=venue.get('indoor') is True,
                reports=sorted(set(reports)),starters=sorted(set(starters)),weather=forecast)

def context(sport, slug, event, lat, lon):
    url = f'https://site.api.espn.com/apis/site/v2/sports/{sport}/{slug}/summary?event={event}'
    return summarize(read(url,int(time()/60)),event,lat,lon)

def markets(data):
    """Display provider quotes only. Retrieval time is not a line timestamp."""
    def american(value):
        try:
            n = int(str(value).strip().replace('−','-'))
            return f'{n:+d}' if 100 <= abs(n) <= 100000 else None
        except (ValueError, TypeError):
            return None

    def money(row, side):
        try:
            quote = row['moneyline'][side]['close']['odds']
        except (KeyError, TypeError):
            quote = None
        legacy = row.get(side+'TeamOdds')
        return american(quote) or american(legacy.get('moneyLine') if isinstance(legacy,dict) else None)

    result = []
    rows = data.get('pickcenter')
    for row in rows if isinstance(rows,list) else []:
        if not isinstance(row,dict):
            continue
        provider = row.get('provider')
        if not isinstance(provider,dict) or not isinstance(provider.get('name'),str):
            continue
        home,away = money(row,'home'),money(row,'away')
        draw = money(row,'draw') or american(row.get('drawOdds'))
        line = row.get('details')
        total = row.get('overUnder')
        item = dict(book=provider['name'],home=home,away=away,draw=draw,
                    line=line if isinstance(line,str) else None,
                    total=total if type(total) in (float,int) and 0<total<10000 else None)
        if any(v for k,v in item.items() if k!='book') and item not in result:
            result.append(item)
    return result
