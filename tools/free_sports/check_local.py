"""Run from tools/free_sports: python check_local.py."""
import json
import sys
import unittest
from urllib.request import urlopen

def probe(url):
    try:
        with urlopen(url, timeout=5) as response:
            return {"available": True, "data": json.load(response)}
    except Exception as exc:
        return {"available": False, "error": type(exc).__name__}

if __name__ == "__main__":
    suite = unittest.defaultTestLoader.discover(".", pattern="test_*.py")
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    print(json.dumps({"backend": probe("http://127.0.0.1:8765/health"),
                      "ollama": probe("http://127.0.0.1:11434/api/tags")}, indent=2))
    sys.exit(0 if result.wasSuccessful() else 1)
