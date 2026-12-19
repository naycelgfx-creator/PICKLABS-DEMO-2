# Local forecasts

Open Research without a selected game and choose Open player & team forecast, or use More → Forecast on mobile. This screen replaces generated parlays. It never places wagers.

Use the CSV guide on the screen. For the older mobile archive JSON produced by export_games.py, start with

```sh
python tools/free_sports/archive_forecast.py NBA games.json "New York Knicks" history.csv
```

Use a complete league schedule for NBA, NHL or MLB. Check dates, neutral venues, roster changes and roof status. This converter assumes a two-way final winner including overtime. It rejects duplicate IDs, doubleheaders for the subject and tied scores. Team moneyline uses team form only once. Missing prices, travel, starter absences and outdoor conditions require pregame records. Omit incomplete rows and add a target ending in ?. Never backfill with postgame data. Player props require separate player-specific histories.

The similarity weights and thresholds are heuristics. Forward Brier comparisons measure probability error on supplied data. They cannot establish calibration or profitability. No portfolio risk controls or automatic injury feeds are included.

Run node --test src/components/popular/forecast.test.mjs with Node 24 and python -m unittest discover -s tools/free_sports -p test_archive_forecast.py.
