# PickLabs free sports data tools
Install only the adapters needed, in a separate Python virtual environment.
No paid API keys are required by these historical-data import commands.
External services may throttle requests or restrict redistribution; check terms before publishing.

## Sources
- https://github.com/swar/nba_api
- https://github.com/toddrob99/MLB-StatsAPI
- https://github.com/nflverse/nfldata
- https://github.com/statsbomb/open-data
- https://github.com/openfootball/football.json
- https://github.com/andrewderango/penaltyblog
- https://github.com/jldbc/pybaseball

## Usage
python -m venv .venv
Activate the environment, then:
pip install nba_api MLB-StatsAPI
python tools/free_sports/import_games.py nba 2025-26 > nba.json
python tools/free_sports/import_games.py mlb 2025-04-01 > mlb.json

These are offline import tools, not yet wired into the React UI. No live sportsbook odds are supplied. Missing data is never synthesized.
