"""Start the personal-use backend from any working directory."""
from pathlib import Path
import sys

def main():
    try:
        import uvicorn
    except ImportError:
        raise SystemExit("Install requirements-local.txt in a Python virtual environment first.")
    root = Path(__file__).resolve().parent
    sys.path.insert(0, str(root))
    uvicorn.run("local_service:app", host="127.0.0.1", port=8765, reload=False)

if __name__ == "__main__":
    main()
