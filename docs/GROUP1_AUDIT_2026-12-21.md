# Group 1 audit — December 21, 2026

Scope: the website repository (naycelgfx-creator/PICKLABS-DEMO-2) as it is live on picklabs.bet (`main` at a102ecd).
Branch with the fixes: `audit/group1`. Nothing here is live until approved.

## How it was checked

- Type check (`tsc --noEmit`), all automated tests, production build, lint.
- `npm audit` (all packages and production-only).
- A list of every package the code imports, compared with package.json.
- A bundle map from the site's entry file, to find source files nothing loads.
- A search for made-up data, random numbers and keys in the code.
- Each main page opened in a real browser (desktop size) and watched for crashes.

## Findings and what was done

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | 21 security advisories in build tools (2 critical: `vite`, `cross-spawn`; 6 high). None ship to visitors; production packages had 0. | High (developer machines and builds) | **Fixed**: safe updates applied; `npm audit` now 0. |
| 2 | 19 packages listed but never imported (lodash, framer-motion, motion, lucide-react, tsparticles, Stripe, reCAPTCHA, Radix, Tabler, clsx, tailwind-merge, driver.js and others). | Medium (install size, attack surface) | **Fixed**: removed. Site imports only React, React DOM, Recharts, Supabase and two font packages. |
| 3 | `MatchForm.tsx`, `matchStats.ts` and its test were copied word-for-word in two folders. | Low | **Fixed**: one copy kept (`forecastLab`); the other screen imports it. |
| 4 | 26 tests in `forecastLab` never ran in `npm run test:engine`. | Medium | **Fixed**: added. They pass. |
| 5 | Device-only accounts (kept in the browser) could use the owner's email to open owner tools, and owner email gave free Pro on that device. | Medium | **Fixed**: owner tools open only for a cloud (Supabase) sign-in with the owner email. New test `owner.test.mjs`. |
| 6 | Sign-in code made up a fake IP address and had a "simulated email" code generator that printed codes to the console. Neither was used for anything real. | Medium (fake functionality) | **Fixed**: removed. |
| 7 | 16 one-off scripts and data files in the top folder, used by nothing (one, `update_mock_games.cjs`, made made-up games). | Low | **Fixed**: moved to `tools/legacy-scripts/` with a note. Not deleted. |
| 8 | The admin panel keeps users, VIP codes and Cash App "payments" in the owner's own browser. It does not see real members, real payments or provider health. | High (looks real, isn't) | **Open**: needs the server-side admin dashboard (Group 8/9 of the master plan). Left as is so nothing working is lost. |
| 9 | `python_ai/` trains on `historical_sports_data.csv`, which its own code generates at random. The website doesn't use it. | Medium (must never be shown as real) | **Open**: flagged; not used by the site. Recommend moving it out or replacing with real data before any use. |
| 10 | 59 files in `public/` (outside the embedded app) aren't named anywhere in the code (league logos, avatars, an old screenshot). Some may be built from a name at run time. | Low | **Open**: listed only; needs a check per file before removal. |
| 11 | Lint: 3 warnings, 0 errors. | Low | Unchanged. |

## Results after the fixes

- Tests: 107 run, 107 pass (was 78; the 26 skipped ones and 3 new owner-access tests added).
- Type check: no errors. Build: succeeds.
- `npm audit`: 0 vulnerabilities (was 21).
- Pages opened without crashes: /, /pro, /record, /privacy, /players, /teams, /forecast, /live, /login, /pricing. `/admin` sends a signed-out visitor to /login.
  Live sports data could not be loaded in this test environment (its network can't reach ESPN), so pages were checked for layout and crashes only, not for data.

## Not checked in this pass

- Phone and tablet layouts of every page.
- Memory leaks and slow pages (needs a browser with real data).
- The deployed Vercel functions against real traffic.
