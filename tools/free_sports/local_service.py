"""Run locally: uvicorn local_service:app --host 127.0.0.1 --port 8765.
Do not expose this unauthenticated development service to the internet.
"""
from threading import Lock
from contextlib import closing
from datetime import datetime
from concurrent.futures import Future, TimeoutError as FutureTimeout
from time import monotonic
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field
from espn_scores import fetch, LEAGUES
from local_ai import analyze
import data_core

app = FastAPI(title="PickLabs local research")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "[::1]", "testserver"])

@app.middleware("http")
async def local_security(request: Request, call_next):
    from urllib.parse import urlsplit
    origin = request.headers.get("origin")
    if origin:
        try:
            parsed = urlsplit(origin)
            allowed = parsed.scheme in ("http", "https") and parsed.hostname in ("localhost", "127.0.0.1", "::1")
        except ValueError:
            allowed = False
        if not allowed:
            return JSONResponse({"detail": "Nonlocal origin denied"}, status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response

cache = {}
inflight = {}
metrics = {'hits': 0, 'misses': 0, 'joined': 0}
lock = Lock()
TTL = 60
MAX_ENTRIES = 128

class ResearchRequest(BaseModel):
    league: str
    question: str = Field(min_length=1, max_length=2000)
    date: str | None = Field(default=None, pattern=r"^\d{8}$")

def scoreboard(league, date=None):
    if date is not None:
        try:
            if len(date) != 8 or not date.isdigit():
                raise ValueError("Invalid date")
            datetime.strptime(date, "%Y%m%d")
        except ValueError:
            raise HTTPException(422, "Invalid calendar date")
    if league not in LEAGUES:
        raise HTTPException(404, "Unsupported league")
    key = (league, date)
    with lock:
        entry = cache.get(key)
        if entry and monotonic() - entry[0] < TTL:
            metrics['hits'] += 1
            return entry[1]
        pending = inflight.get(key)
        leader = pending is None
        if leader:
            pending = Future()
            inflight[key] = pending
            metrics['misses'] += 1
        else:
            metrics['joined'] += 1
    if not leader:
        try:
            return pending.result(timeout=30)
        except FutureTimeout:
            raise HTTPException(503, "Shared scoreboard request timed out")
    try:
        result = load_scoreboard(league, date)
        pending.set_result(result)
        return result
    except Exception as exc:
        pending.set_exception(exc)
        raise
    finally:
        with lock:
            inflight.pop(key, None)

def load_scoreboard(league, date=None):
    if league not in LEAGUES:
        raise HTTPException(404, "Unsupported league")
    key = (league, date)
    with lock:
        entry = cache.get(key)
        if entry and monotonic() - entry[0] < TTL:
            return entry[1]
    try:
        data = data_core.validate(fetch(league, date), league)
    except Exception:
        try:
            saved = data_core.read(league, date)
            if saved is not None:
                return saved
        except Exception:
            pass
        raise HTTPException(503, "Sports data unavailable")
    try:
        data_core.save(league, date, data)
    except (OSError, sqlite3.Error):
        pass
    with lock:
        if len(cache) >= MAX_ENTRIES:
            cache.pop(min(cache, key=lambda k: cache[k][0]))
        cache[key] = (monotonic(), data)
    return data

@app.get("/health")
def health():
    return {"service": "picklabs-local", "status": "running"}

@app.get("/leagues")
def leagues():
    return {"leagues": list(LEAGUES)}

@app.get("/scores/{league}")
def scores(league: str, date: str | None = None):
    return scoreboard(league, date)

@app.post("/research")
def research(request: ResearchRequest):
    data = scoreboard(request.league, request.date)
    try:
        answer = analyze(request.question, data)
    except Exception:
        raise HTTPException(503, "Local AI unavailable; check Ollama and model installation")
    return {"answer": answer, "source": data.get("source"), "fetched_at": data.get("fetched_at"), "stale": data.get("stale", False)}


from pathlib import Path
import sqlite3
from fastapi import Query
from import_soccer_players import normalize

@app.get("/soccer/players")
def soccer_players(q: str = Query(min_length=2, max_length=100), limit: int = Query(default=25, ge=1, le=100)):
    database = Path(__file__).with_name("soccer_players.sqlite")
    if not database.is_file():
        raise HTTPException(503, "Import the soccer player CSV before searching")
    term = normalize(q.strip())
    if len(term) < 2:
        raise HTTPException(422, "Enter at least two characters")
    try:
        with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
            db.row_factory = sqlite3.Row
            rows = db.execute(
                "SELECT id,name,club,country,position,portrait,source FROM players WHERE instr(search_name, ?) > 0 ORDER BY CASE WHEN instr(search_name, ?) = 1 THEN 0 ELSE 1 END, search_name, id LIMIT ?",
                (term, term, limit)
            ).fetchall()
            return {"players": [dict(row) for row in rows], "historical": True}
    except sqlite3.Error:
        raise HTTPException(503, "Soccer player database unavailable")


@app.get("/soccer/players/{player_id}/history")
def soccer_history(player_id: str, limit: int = Query(default=50, ge=1, le=100)):
    from import_soccer_history import FIELDS
    database = Path(__file__).with_name("soccer_players.sqlite")
    if not database.is_file():
        raise HTTPException(503, "Import the soccer dataset first")
    try:
        with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
            db.row_factory = sqlite3.Row
            player = db.execute("SELECT id,name,club,country,position,portrait,source FROM players WHERE id=?", (player_id,)).fetchone()
            if player is None:
                raise HTTPException(404, "Player not found")
            tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            history = {}
            for kind in FIELDS:
                table = "soccer_" + kind
                if table not in tables:
                    history[kind] = {"available": False, "records": []}
                    continue
                order = "date DESC, rowid DESC" if kind=="matches" else "rowid DESC"
                rows = db.execute(f"SELECT * FROM {table} WHERE player_id=? ORDER BY {order} LIMIT ?", (player_id, limit)).fetchall()
                history[kind] = {"available": True, "records": [dict(row) for row in rows]}
            return {"player": dict(player), "history": history, "historical": True}
    except sqlite3.Error:
        raise HTTPException(503, "Soccer history database unavailable")


@app.get("/diagnostics")
def diagnostics():
    try:
        return {"cache": data_core.diagnostics(), "integrity_ok": data_core.integrity(), "request_metrics": request_metrics(), "supported_leagues": list(LEAGUES),
                "soccer_database_present": Path(__file__).with_name("soccer_players.sqlite").is_file()}
    except sqlite3.Error:
        raise HTTPException(503, "Local storage unavailable")


@app.get("/replay/{league}")
def replay(league: str, date: str = Query(pattern=r"^\d{8}$")):
    from datetime import datetime
    if league not in LEAGUES:
        raise HTTPException(404, "Unsupported league")
    try:
        datetime.strptime(date, "%Y%m%d")
    except ValueError:
        raise HTTPException(422, "Invalid calendar date")
    try:
        snapshot = data_core.read(league, date)
    except (sqlite3.Error, ValueError):
        raise HTTPException(503, "Historical cache unavailable")
    if snapshot is None:
        raise HTTPException(404, "No saved scoreboard for this date")
    return {**snapshot, "historical": True}

@app.post("/sync/{league}")
def sync_league(league: str, date: str | None = Query(default=None, pattern=r"^\d{8}$")):
    if league not in LEAGUES:
        raise HTTPException(404, "Unsupported league")
    with lock:
        cache.pop((league, date), None)
    snapshot = scoreboard(league, date)
    return {"league": league, "fetched_at": snapshot.get("fetched_at"),
            "event_count": len(snapshot["events"]),
            "refreshed": not snapshot.get("stale", False)}


@app.get("/search")
def universal_search(q: str = Query(min_length=2, max_length=100), limit: int = Query(default=25, ge=1, le=100)):
    term = normalize(q.strip())
    if len(term) < 2:
        raise HTTPException(422, "Enter at least two characters")
    results = [{"type": "league", "id": key, "name": slug, "sport": sport}
               for key, (sport, slug) in LEAGUES.items()
               if term in normalize(" ".join((key, sport, slug)))]
    database = Path(__file__).with_name("soccer_players.sqlite")
    available = False
    if database.is_file():
        try:
            from contextlib import closing
            with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
                db.row_factory = sqlite3.Row
                rows = db.execute("SELECT id,name,club,country,position,portrait,source FROM players WHERE instr(search_name, ?) > 0 ORDER BY search_name,id LIMIT ?", (term, limit)).fetchall()
                results.extend({"type": "player", "sport": "soccer", **dict(row)} for row in rows)
                clubs = db.execute("SELECT DISTINCT club FROM players WHERE club IS NOT NULL AND instr(lower(club), ?) > 0 ORDER BY club LIMIT ?", (term, limit)).fetchall()
                results.extend({"type": "club", "sport": "soccer", "name": row[0]} for row in clubs)
                available = True
        except sqlite3.Error:
            pass
    return {"results": results[:limit], "coverage": {"leagues": True, "historical_soccer": available}}


@app.post("/backup")
def backup_cache():
    from datetime import datetime, timezone
    from uuid import uuid4
    destination = Path(__file__).with_name("backups") / ("scoreboards-" + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S") + "-" + uuid4().hex[:8] + ".sqlite")
    try:
        data_core.backup(destination)
        return {"created": True, "filename": destination.name, "bytes": destination.stat().st_size}
    except (OSError, sqlite3.Error, ValueError):
        raise HTTPException(503, "Backup failed")


from autosync import AutoSync

def background_refresh(league):
    with lock:
        cache.pop((league, None), None)
    return scoreboard(league)

auto_sync = AutoSync(background_refresh)

class SyncSettings(BaseModel):
    leagues: list[str] = Field(min_length=1, max_length=10)
    interval: int = Field(default=300, ge=300, le=86400)

@app.post("/autosync/start")
def start_autosync(settings: SyncSettings):
    if any(league not in LEAGUES for league in settings.leagues):
        raise HTTPException(422, "Unsupported league")
    try:
        auto_sync.start(settings.leagues, settings.interval)
    except RuntimeError:
        raise HTTPException(409, "Synchronization already running")
    return auto_sync.status()

@app.post("/autosync/stop")
def stop_autosync():
    auto_sync.stop()
    return auto_sync.status()

@app.get("/autosync/status")
def autosync_status():
    return auto_sync.status()

@app.on_event("shutdown")
def stop_background_worker():
    auto_sync.stop()


def request_metrics():
    with lock:
        return {**metrics, "inflight": len(inflight), "memory_entries": len(cache)}


import guardian as backup_guardian

@app.get("/backups")
def list_backups():
    return {"backups": backup_guardian.inventory()}

@app.get("/backups/{filename}/verify")
def verify_backup(filename: str):
    try:
        return {"filename": filename, "integrity_ok": backup_guardian.verify(filename)}
    except ValueError:
        raise HTTPException(404, "Backup unavailable")
    except (OSError, sqlite3.Error):
        raise HTTPException(503, "Backup verification failed")


from intelligence import analyze as descriptive_analysis

class HistoricalAnalysisRequest(BaseModel):
    observations: list[float] = Field(min_length=1, max_length=10000)
    line: float

@app.post("/analytics/historical")
def historical_analysis(request: HistoricalAnalysisRequest):
    try:
        return descriptive_analysis(request.observations, request.line)
    except ValueError as exc:
        raise HTTPException(422, str(exc))


from database_catalog import catalog

@app.get("/datasets")
def datasets():
    return catalog()


@app.get("/command/status")
def command_status():
    return {"datasets": catalog(), "cache": data_core.diagnostics(),
            "cache_integrity_ok": data_core.integrity(),
            "backups": backup_guardian.inventory(), "configured_leagues": len(LEAGUES)}

@app.get("/context/{league}/{event}")
def game_context(league: str, event: str, lat: float | None = Query(None,ge=-90,le=90),
                 lon: float | None = Query(None,ge=-180,le=180)):
    from match_context import context
    if league not in LEAGUES or not event.isascii() or not event.isdigit() or len(event)>16:
        raise HTTPException(404, "Unknown event")
    if (lat is None) != (lon is None):
        raise HTTPException(422, "Coordinates must be paired")
    try:
        return context(*LEAGUES[league], event, lat, lon)
    except (OSError, ValueError, IndexError, KeyError, TypeError, AttributeError):
        raise HTTPException(502, "Event summary unavailable")
