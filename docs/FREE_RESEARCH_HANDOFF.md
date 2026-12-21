# Free research edition: review handoff (20 Dec 2026)

Review branch: `picklabs/free-research-20261220`, based on `main` (0eac9af, live on picklabs.bet).
Not merged and not deployed to production. Vercel builds a preview for each push. The preview needs a Vercel sign-in to open.

## Commits on this branch
| Commit | What |
|---|---|
| 024d3cf | Ported from `picklabs/consumer-navigation-20261220`: simpler navigation, sign-in destination kept, calculators without a key. It sits directly on main, so there were no conflicts. |
| 534ef65 | Track record page `/record`. Two navigation lines conflicted and were merged by hand; the duplicate Discord link was dropped. |
| 182458d | Free research: guest access, device saves, profiles, request limit, return after login. |
| b86e423 | Scanner: fair-price explanation, CSV/typed price import, snapshot mode, safe CSV export, tested preset. |
| 5408199 | Props: player-view filters, line source, sample size, link to the scanner and back. |
| 21624eb | Charts: glowing bars, dithered donut, running line, calendar heatmap, team radar. |
| (this commit) | Lint fixes, contrast fixes, axe-core for tests, screen-size/accessibility/performance test, this report. |

## Route matrix (guest)
| Route | Before (main) | Now | Evidence |
|---|---|---|---|
| `/` landing | Working; primary button "Get started" went to sign-up | Working; primary button **Explore free** goes to `/pro` | free-access test |
| `/login`, `/signup` | Working | Working; returns to the page you came from (allowlisted pages and scanner tabs only) | free-access test |
| `/pricing` | Working | Working; text says research is free and Pro adds the VIP Discord | manual read |
| `/account` | Login required | Login required | free-access test |
| `/admin` | Login + client-side admin email check | Unchanged. **Blocked:** a real server check needs server auth (see limitations). | free-access test |
| `/pro` (Insights, Games, Props, Scanner) | Redirected guests to login | Open to guests | free-access test |
| `/pro#ev`, `#arb`, `#mid`, `#calc`, `#scan/<tab>` | Worked after login | Open the right tab directly and after reload | free-access test |
| `/picklabs`, `/live`, `/teams`, `/players` (bundled app in an iframe) | Login required | Open to guests. The bundled screens are built from the desktop app source (`picklabs/src`), not edited here. | free-access test |
| `/forecast` | Login required | Open to guests | free-access test |
| `/record` | Public | Public, with new charts | charts test |

Duplicate destinations still present (partial): the bundled iframe app keeps its own menu (Picks, Games, Players & Props, Odds…) next to the React `/pro` section. Merging them into one Home / Games / Props / Scanner / My Bets / More shell needs changes in the desktop app source and parity tests. Not done on this branch.

## Features
| Feature | Status | Notes |
|---|---|---|
| Explore free, guest research | Verified | No account, no card. Account and Admin still locked. |
| Saved on this device: export, import, clear | Verified | JSON file, checked field by field; bad files are rejected with a reason. |
| Separate saves per profile; opt-in copy of guest saves | Verified | Two profiles on one browser tested; sign-out clears the tab's odds key and alert link. |
| Live odds feed off until a key is added | Verified | Zero odds requests without a key (tested). |
| Hard request limit (default 50 per session, user-set) | Verified in code + unit-level | Stops *before* a request that would pass the limit; uses the service's own cost header after each call. |
| Fair-price explanation (every book, used or left out and why, share, age, fees, per-method) | Verified | Unit tests + browser test with an imported snapshot. |
| Sharp Gamelines preset regression | Verified | Exact settings; 1/3 each with all three books; one book = full weight; no reference = no price; props, >24 h and fair odds above +200 excluded. |
| CSV import (template, row checks, preview, typed rows) | Verified | Rejects bad times, future times, bad odds, non-full-game periods, mixed settlement rules, duplicates and incomplete outcome sets. |
| Imported prices never shown as live | Verified | "Started" instead of "Live"; alerts and history are off for imports. |
| Formula-safe CSV export | Verified | Unit tests. |
| Props: line source label, filters, sample warning | Partial | Logic unit-tested. The real player page could not be loaded from the test machine (sports feed blocked there; preview behind Vercel sign-in). |
| Props → Scanner and back | Partial | Built; not browser-tested with live data for the same reason. |
| Starter, teammate in/out, opponent rank, defense vs position, usage, injury timestamps | Blocked | The public game log doesn't include them. Not shown rather than guessed. Games a player missed aren't in the log, so DNPs can't be counted; the page says so. |
| Homepage effects (light trails, ask box with shortcuts, league strip, scroll-lit words, timeline) | Verified | Own code, ideas from the Celer template. Still versions when reduce motion is on (tested). |
| Charts (bars, donut, line, heatmap, team radar) | Verified with test-only data | Radar uses league ranks only when the ranks agree with the values; otherwise it scales to the two teams and says so. |
| Track record data | Blocked | Needs the app's `pick-record.json` copied from the Mac. |
| Real server auth (no local passwords, server-side permissions, cloud sync) | Blocked | Needs a server (free Supabase was offered). Until then accounts stay local and the page says "Saved on this device". |

## Test output (this machine, 20 Dec 2026)
- `npm run test:engine`: 44 passed, 0 failed (29 earlier + 15 new).
- `npm run lint`: 0 errors, 2 warnings (unused disable comments in `PickLabsBetsDB.ts`, older code). Three empty `catch` blocks in `LocalResearchPanel.tsx` were blocking lint before this branch; they now have comments (behavior unchanged).
- `npm run build`: passes.
- `npm audit --omit=dev`: 0 vulnerabilities.
- Browser (Chromium, headless; `npm run test:browser` after `npx vite preview --port 4173`):
  - free-access: 26/26
  - import-prices: 24/24 (1440 and 390 wide)
  - charts: 20/20 (1440 and 390 wide)
  - home-effects: 24/24 (1440, 390, and 390 with reduce motion)
- Screen sizes (`tests/browser/matrix.cjs`): 11 routes × 320, 390, 430, 768, 1024, 1440, 1920. All 77 had no page-wide horizontal scroll and no page errors. axe-core found no serious or critical problems at 390 and 1440, after two contrast fixes (sidebar group labels, Pick Builder button).
- **Not run:** WebKit/iOS Safari (WebKit isn't installed here, and the download isn't reachable from this machine). Android was checked with Chromium phone emulation only. Pinch-zoom, reconnect, and keyboard-only use of every control were not fully tested.

## Performance (lab only: local server, Chromium with Pixel 7 emulation, no network throttling)
| Page | Before (main) | After |
|---|---|---|
| `/` | LCP 276 ms, CLS 0, JS 216 KB, 19 requests | LCP 240 ms, CLS 0, JS 218 KB, 19 requests |
| `/pro` | (guest was sent to login) LCP 84 ms, JS 163 KB | LCP 140 ms, CLS 0, JS 327 KB, 20 requests |
| `/record` | (public) LCP 84 ms, JS 163 KB | LCP 108 ms, CLS 0, JS 169 KB |

These are not field data. The "before" numbers for `/pro` measure the login page a guest got, so they don't compare like for like. INP was not measured. Charts load only when they are shown (separate files: RecordCharts 27 KB, GameRadar 6 KB).

## Data coverage
- **Schedules, records, game logs, team stats:** the public ESPN feed through `/api/espn` (allowlisted). Player game logs cover the NBA, NFL and NHL. Team radar stats are mapped for basketball, football, hockey and baseball, and are drawn only if the feed lists at least three of those stats for both teams.
- **Prices:** the visitor's own The Odds API key (browser to API; the key stays in that tab), or prices they import. PickLabs has no paid feed.
- Serie A fixtures, postponed games, player-ID consistency and team-page flicker: **not checked** on this branch.

## License register
| Item | Use | License | Notes |
|---|---|---|---|
| axe-core 4.14.1 | dev only, tests | MPL-2.0 | pinned; not shipped to visitors |
| recharts 3.8.0 | already installed | MIT | used for the new charts |
| sports-skills, edge-scanner, arbflo | earlier, see THIRD_PARTY_NOTICES.md | MIT | unchanged |
| TanStack, Zod, PapaParse, idb, ECharts, shadcn, Radix extras | not added | n/a | Decision log: existing code covers it (own DataTable, own CSV parser with tests, own checks). |
| 21st.dev chart pages, Celer template | looked at only | n/a | Visual ideas only; no code copied. |

## Costs
$0. No paid service, subscription or trial was added. Vercel builds use the existing project.

## Rollback
- Nothing on picklabs.bet changed. To drop the work, delete the branch: `git push origin :picklabs/free-research-20261220`.
- If it is merged later: production tag before this work is `before-live-1220e` (0eac9af). Roll back with Vercel "Promote" on that deployment, or `git revert` the merge commit.
- Device data: guest saves keep their old storage names, so going back to main keeps them. Saves made while signed in on this branch live under per-profile names. main won't show them, but they aren't deleted.
