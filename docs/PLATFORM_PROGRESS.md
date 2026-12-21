# PickLabs platform upgrade — progress checklist

Status words: **Done** (built and checked), **Partial** (some of it built), **Not started**, **Blocked** (needs data or a service PickLabs doesn't have).

## Market intelligence (Pro → Market Scanner, `/pro#scan/…`; old `#ev`, `#arb`, `#mid` links still open it)
| Item | Status | Notes |
|---|---|---|
| Shared odds engine (decimal inside; American, decimal, fractional) | Done | `src/components/pro/engine/math.ts` |
| Cut removal: multiplicative, additive, power, Shin, probit, average, worst case | Done | Tested against independent formulas |
| Weighted consensus, target book left out, weights normalized, required books | Done | Spec tests 5 and 6 |
| Variation (max − min reference fair probability) and weighted standard deviation | Done | Labeled in points of probability |
| EV, fractional Kelly, stale-price rejection, data-quality grade | Done | Spec tests 2 and 7 |
| Arbitrage: 2- and 3-way, props, commission, rounding + recalculation, per-book limit | Done | Never called risk-free; settlement warnings on every row |
| Middles: spreads, totals, props; pushes; max profit and loss; break-even; outcome simulator | Done | Spec test 4 |
| Middle past frequency from completed games (NBA, NFL, NHL, MLB, WNBA) | Done | Margins counted for either team (feed can't say who was favored) |
| Line movement from saved snapshots, odds-change count, opportunity expiry log | Done | Builds only from refreshes in this browser; no fake history |
| Odds comparison matrix, best price highlighted | Done | |
| Saved opportunities with closing-line value | Done | Close = last fair price seen before the start |
| Calculators: cut removal, EV/Kelly, arbitrage, middle | Done | |
| Alerts: browser notifications, cooldown, duplicates suppressed, optional Discord webhook | Done | Webhook kept in this tab only |
| Sharp Gamelines preset | Done | PS3838, Circa, BookMaker are not in The Odds API feed; shown as "not in your odds feed", never swapped silently |
| Several sports in one scan, sports list from the odds service | Done | |
| Table: sticky header, sort, column chooser, compact mode, windowed rows; phone cards | Done | No column resize or reorder yet |
| Player-prop hit rates on EV rows (L5, L10, season, H2H), pushes left out | Done | NBA, NFL, NHL; a name matches only a player on one of the two teams |
| Filter presets (save, apply, delete) | Partial | No rename, pin, export/import or share link yet |
| Export results | Not started | |

## Research
| Item | Status | Notes |
|---|---|---|
| Insights, Games, Props, player pages (NBA, NFL, NHL), NFL receiving chart | Done | Earlier work |
| Over/Under switch and pushes on player pages | Done | |
| Game research page, matchup, defense vs position, injury center, team rankings | Not started | |
| Advanced player filters (home/away, rest, minutes, teammate absent) | Not started | |

## Analytics, personal, system
| Item | Status | Notes |
|---|---|---|
| Local prediction models with chronological validation | Not started | scikit-learn, XGBoost and LightGBM are Python; they can't run in the browser or on the site's free hosting without a separate server |
| Bankroll and bet tracker | Not started | The desktop/phone apps have a pick record; the website does not |
| Command+K search, collapsible sidebar, full sidebar map | Not started | |

## Data limits
- Sportsbook prices come only from the visitor's own The Odds API key (free plan: 500 requests a month).
- Books available depend on that feed and the regions chosen: DraftKings, FanDuel, BetMGM, Caesars, BetRivers, Fanatics (US), Hard Rock Bet (US 2), Pinnacle (EU) when listed. PS3838, Circa, BookMaker, Novig and Bet365 (US) are not in the feed.
- No PrizePicks/Underdog values, no public betting splits, no historical odds before PickLabs started saving snapshots.

## Tests
- `npm run test:engine` — engine, scanner and spec tests (29).
- Browser checks with test prices: every scanner tab at 1440 px and 393 px.

## Rollback
Each release to picklabs.bet is tagged before it goes out (`before-live-…`). To roll back: `git push origin <tag>:main --force-with-lease` after approval.
