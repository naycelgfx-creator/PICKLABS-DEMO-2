# Local PickLabs setup

Use Python 3.10+ and the Node version supported by the existing project.

From the repository root:
- Create a virtual environment: python -m venv .venv
- Activate it (Windows PowerShell: .venv\Scripts\Activate.ps1; macOS/Linux: source .venv/bin/activate).
- Install: python -m pip install -r tools/free_sports/requirements-local.txt
- Install Ollama separately and run: ollama pull qwen2.5:7b
- Start backend: python tools/free_sports/run_local.py
- In another terminal install existing frontend dependencies using npm ci if a lockfile exists, otherwise npm install.
- Start frontend: npm run dev -- --mode local-research
- Run tests from tools/free_sports: python -m unittest discover -v
- Run diagnostics from that directory: python check_local.py

The backend and development proxy bind to loopback. Do not expose them publicly. Frontend screens still need to consume the local research client. No live sportsbook coverage is guaranteed. No paid API is required for these local components.
