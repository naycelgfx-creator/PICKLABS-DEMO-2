"""Opt-in local background synchronization; no external scheduler required."""
import threading
from datetime import datetime, timezone

class AutoSync:
    def __init__(self, refresh):
        self.refresh = refresh
        self.lock = threading.Lock()
        self.stop_event = threading.Event()
        self.thread = None
        self.results = {}
        self.leagues = []
        self.interval = 300

    def start(self, leagues, interval):
        if not leagues or len(leagues) > 10 or not 300 <= interval <= 86400:
            raise ValueError("Invalid synchronization configuration")
        with self.lock:
            if self.thread and self.thread.is_alive():
                raise RuntimeError("Synchronization already running")
            self.leagues = list(dict.fromkeys(leagues))
            self.interval = interval
            self.results = {}
            self.stop_event.clear()
            self.thread = threading.Thread(target=self.run, daemon=True)
            self.thread.start()

    def run(self):
        failures = 0
        while not self.stop_event.is_set():
            failed = False
            for league in self.leagues:
                if self.stop_event.is_set():
                    return
                try:
                    data = self.refresh(league)
                    ok = not data.get("stale", False)
                except Exception:
                    ok = False
                failed |= not ok
                with self.lock:
                    self.results[league] = {"ok": ok, "checked_at": datetime.now(timezone.utc).isoformat()}
                if self.stop_event.wait(2):
                    return
            failures = min(failures + 1, 4) if failed else 0
            self.stop_event.wait(min(self.interval * 2**failures, 86400))

    def stop(self):
        self.stop_event.set()

    def status(self):
        with self.lock:
            return {"running": bool(self.thread and self.thread.is_alive()), "stopping": self.stop_event.is_set(), "leagues": list(self.leagues), "interval": self.interval, "results": dict(self.results)}
