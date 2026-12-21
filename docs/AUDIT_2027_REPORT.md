# PickLabs audit and redesign: report (20 Dec 2026)

Branches:
- `fix/picklabs-market-freshness-dashboard-5aafdc` is PR #2: https://github.com/naycelgfx-creator/PICKLABS-DEMO-2/pull/2
- `audit/2027-redesign` is PR #3: https://github.com/naycelgfx-creator/PICKLABS-DEMO-2/pull/3. It contains PR #2, so merge #2 first.
- Recovery: `recovery/before-audit-20261220` is the live version before this work (3a06ae4).

Production status: **not deployed.** picklabs.bet still runs 3a06ae4. Both pull requests wait for approval.

## Phase 1: GitHub
| Item | Result |
|---|---|
| PR #2 state | Open, not merged. Created today by the repo owner. Based on current main, so no conflicts. |
| PR #2 review | Merges duplicate odds events into one complete snapshot per book and market. Keeps doubleheaders and different leagues separate. Prices expire on a clock while the page is open. Forecast Lab estimate shows prior-only error, pushes and small samples. Bundled-app menu does less work. Changes look correct. |
| Found while reviewing | An earlier change of mine had a comment that cut off `window.scrollTo` after "Back to player". Fixed (1d70797), added to PR #2. |
| Tests on PR #2 | Engine 47/47, browser 94/94, `tsc` clean, lint 0 errors, build OK. |
| Recovery branch | `recovery/before-audit-20261220` pushed. Tag pushes are refused from this machine (HTTP 403), so a branch is used instead. |
| Vercel project | `picklabs/picklabs-demo-2` (deployment links on each commit). Production deploys come from `main`. |

## Phase 2: deep scan
| Check | Found | Done |
|---|---|---|
| Unused source files | None. All 76 `src` files are reached from `main.tsx` (esbuild import graph). | none needed |
| TypeScript | Clean | none needed |
| ESLint | 0 errors, 2 old warnings (unused disable comments in `PickLabsBetsDB.ts`) | left as is |
| Console errors on the live site (`/picklabs`) | 29 browser CORS errors: the bundled app calls ESPN directly before falling back to the relay | `public/app/net.js` now sends address groups known to fail straight to the relay and remembers new ones for the visit |
| Same, `cdn.nba.com` live scoreboard | Fails 3 times per load (not on the relay allowlist) | **Not changed.** Adding it to the relay needs a data-rights decision. |
| Bundled app EV+ (`/picklabs` → Odds) | Shows "+107% EV" style numbers from a one-book "PickLabs Formula" fair price (model vs one sportsbook) | **Blocked.** That screen exists only as minified files (`public/app/live/assets`); the original renderer source isn't in the repo or on the workspace. It also duplicates the React Market Scanner. Recommendation: send that menu group to `/pro#scan`, once you decide whether the free ESPN-sourced lines it shows should be kept. |
| Duplicate navigation | Bundled app menu (Picks, Games, Players & Props, Odds, Analytics…) sits next to the React `/pro` menu | **Partial.** Single shell needs the renderer source (same blocker). |
| Small text | 10.5–11.5px labels (bottom nav, EV cards, notes) | Raised to 12px+ |
| My own regression found in testing | New color variables clashed with older ones of the same name; phone bottom nav turned transparent | Renamed to `--ui-*`, older `--pl-*` set to the same palette; checked |

## Phase 4: design system
- **Tokens:** `src/styles/tokens.css` has the brief's palette, radius, control height, spacing and shadow. The older `--pl-*` RGB variables in `index.css` now use the same values.
- **Type:** Inter for text, served from the site and preloaded (OFL, in notices). Barlow Condensed headings are kept, as you chose. Desktop sidebar is 240px.
- **Light theme:** **Not done.** Tokens for it exist, but many screens still use fixed white-on-dark colors. Switching them half-way would make text unreadable, so it's left off.

## Phases 6–7: prediction and validation (`src/components/pro/engine/predict.ts`, tested)
- **Player estimate:** recent-weighted projection (half-life 8 games, last 20) and an over/under chance with pushes left out.
- **Range:** a 10th–90th percentile range from prior-only misses, shown only with 20 or more checks.
- **Walk-forward check:** every past game is predicted from earlier games only.
- **Scores:** Brier and log loss against the plain earlier hit rate and against a coin flip, plus the average miss against a last-5 average.
- **Verdict:** "better", "not clearly better" (it then tells the user to lean on hit rates), or "not enough evidence" (under 20 checks).
- **Track Record:** Brier, log loss and a calibration table built from the team-pick probabilities saved when each card locked (before the games). It shows "not enough graded picks" under 30.
- **Actual validation results: none yet.** Real-player numbers appear on each player page when you open it. The Track Record has no published picks (still waiting on `pick-record.json`). The only numbers I produced came from test-only fixtures: in one, the weighted estimate scored Brier 0.228 against 0.219 for the plain hit rate, so the page says "not clearly better".
- **Not modeled, because the free feeds used here don't provide them:** usage, opponent defense, lineups, injuries, teammates, travel, weather, pace. The page says so.

## Phase 12: consumer experience
- **Simple / Pro switch:** in the sidebar, and in a new "More" box at the bottom of phone pages. Saved per profile.
- **Simple mode:** fewer scanner tabs (Positive EV, Odds Comparison, Saved, Calculator), basic filters, no Kelly or variation columns, no Brier table.
- **Same numbers in both modes:** the data and math don't change.
- **Help terms (? buttons):** EV, implied probability, no-vig, hit rate, variation, range, line movement, sample size, model accuracy, Kelly and Brier. They open by tap, click or keyboard and close with Escape.
- **Responsible gambling:** a "21+, not advice, 1-800-GAMBLER" line in the sidebar and in the phone More box.

## Performance (Lighthouse 12, lab, Moto G-class mobile throttling, local preview server, median of 3)
| Page | Live now (3a06ae4): Perf / A11y / BP / SEO, LCP, TBT, CLS | After: same | 
|---|---|---|
| `/` | 86 / 97 / 96 / 100, LCP 3.2 s, TBT 253 ms, CLS 0.002 | 92 / 97 / 96 / 100, LCP 3.1 s, TBT 32 ms, CLS 0.017 |
| `/pro` | 95 / 100 / 96 / 100, LCP 2.75 s, TBT 15 ms, CLS 0 | 96 / 100 / 93 / 100, LCP 2.67 s, TBT 17 ms, CLS 0 |
| `/record` | 98 / 100 / 100 / 100, LCP 2.17 s, TBT 28 ms, CLS 0 | 97 / 100 / 100 / 100, LCP 2.36 s, TBT 24 ms, CLS 0 |

- **Measured:** the homepage light trails were costing about 250 ms of blocking time. Starting them after load at 30 fps cut that to about 30 ms.
- **Targets missed (honestly):**
  - Homepage LCP is about 3.1 s, against the 2.5 s target. The headline is drawn by JavaScript; fixing that needs pre-rendered HTML.
  - `/pro` Best Practices is 93, because the local preview has no sports relay and logs 404s. On the real site that relay exists.
- **Not measured:** INP, and field data.

## Phase 10: screens
- **Layout:** 11 routes × 14 widths (320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1440, 1920, 2560). All 154 had no sideways scroll and no page errors.
- **Accessibility:** axe-core found no serious or critical issues at 390 and 1440.
- **Not tested:** iPhone Safari (WebKit isn't installable here) and real devices.

## Tests
- **Engine:** 51/51 (4 new prediction tests).
- **Browser:** 94 (existing) + 16 (player estimate, Simple/Pro, help terms) = 110, all passing.
- **Checks:** `tsc` clean, lint 0 errors, build OK, `npm audit --omit=dev` 0.

## Remaining limitations and blockers
1. Bundled `/picklabs` app: renderer source missing. Its duplicate odds screens, menu and EV figures can't be fixed safely without it.
2. Full 10-section navigation (Home, Picks, Games, Player Props, Teams, Market Scanner, Analytics, My Bets, Notifications, Settings): blocked by item 1. Half of those screens live in the bundled app.
3. Server login, password reset, Google login, cloud sync: need a server (free Supabase suggested). Accounts are still local.
4. Light theme: not done (see Phase 4).
5. Uniform player card across every screen: the shared avatar with jersey fallback and em dashes exist; a single card component for every list is not done.
6. Data sources from the brief (nba_api, MLB-StatsAPI, nflverse, StatsBomb, sportsdataverse, TheSportsDB) were not added. Each needs its own license and rate check, and some are Python-only.
7. Track Record data: needs `pick-record.json` from the Mac.

## Costs
$0. No paid services.

---

# Round 2 (after PR #2 and #3 went live at 0aa7dba)

| Item from "finish the rest" | Status | What was done |
|---|---|---|
| PickLabs app (`/picklabs`) source | Searched the workspace and the Mac's Downloads (`PickLabs-source-1.9.14-with-iphone.zip`): the renderer exists only as built files there too. | Changes made through the site's own add-on scripts (`site-embed.js`, `menu-groups.js`), as before; no minified code edited. |
| Single-book "+107% EV" screen, duplicate scanner | Done | The app's EV+, Odds Screen, Calculator and its scanner are hidden on the website. **Market Scanner** opens the one website scanner, where every fair price shows its source books. |
| 10-section menu | Done in the app frame | Home, Picks, Games, Player Props, Teams (with Injuries), Market Scanner, Analytics (with Forecast Lab and Track record), My Bets, Notifications, Settings. The ordering code now settles: it was re-ordering 4,320 times in 3 seconds during a first try, and 0 after the fix. |
| Light theme | Done for the research app (`/pro`) | Dark/Light switch in the sidebar and in the phone More box. The choice applies before the first paint. axe found 0 contrast issues on 5 pages in light mode. The homepage, Track Record and app frame stay dark (the app frame has its own Light button). |
| Shared player card | Done on phones (Props) | Same size whatever is missing. A missing number shows a dash; a missing photo shows a jersey. Also fixed: missing hit rates on the props board used to show as 0%, and now show "—". |
| Extra free data sources | Checked; none added | See below |
| Real model accuracy | First live result | Derrick White, threes made: Brier 0.202 (estimate) vs 0.204 (plain hit rate) vs 0.250 (coin flip) over 94 prior-only checks. The page says "not clearly better". Track Record check is still waiting on `pick-record.json`. |
| Login server | Waiting on you | Needs a free Supabase project created in your name. |

## Data source licenses
| Source | Decision | Why |
|---|---|---|
| MLB Stats API (MLB-StatsAPI) | Not used | MLB's notice allows only individual, non-commercial use, and PickLabs sells Pro. |
| nflverse data | Allowed with credit; not added yet | The data repo is CC BY 4.0. FTN participation data is CC-BY-SA 4.0 and must be credited to FTN. It mostly repeats the ESPN game logs already used. |
| StatsBomb open data | Not used | Released for research and genuine interest, with a user agreement and required logo credit. Use in a paid product would need their OK. |
| TheSportsDB | Not used | The free key can't be used in published store apps, and paid use requires credit. Most images are fan-made, with third-party logo rights kept by their owners. |
| nba_api (stats.nba.com) | Not used | NBA.com terms weren't verified here, and stats.nba.com is known to block cloud servers. |
