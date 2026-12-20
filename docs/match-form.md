# Soccer match form

Use the existing soccer player database and local research service. Copy tools/free_sports/matches-template.csv to matches.csv. Use matching player IDs, a unique match ID per appearance, YYYY-MM-DD, opponent, home/away/neutral and actual minutes. Leave unknown counts and xG blank. Use one row per player appearance. Corners are individual kicks taken. Do not include unused substitutes.

From the repository root run `python tools/free_sports/import_soccer_history.py matches matches.csv`. A successful import replaces the matches table, so include the full history you want to keep. Failed imports roll back. In Research, select a player and open Match form. The open profile refreshes every two minutes while visible. It reads your local database and does not download new matches. Pins are browser-local.

For price history use Forecast with book,utc,price,other,phase. UTC timestamps use YYYY-MM-DDTHH:mm:ssZ. Use decimal odds and one exact selection and event. Mark only a verified final line as close. The comparison is target decimal price divided by closing decimal price minus one. Alerts operate only on the current pasted data while the view is open.