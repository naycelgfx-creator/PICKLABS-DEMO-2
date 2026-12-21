# Third-party notices

The PickLabs odds engine (src/components/pro/engine/math.ts) is original code. It follows methods from the projects below, which are MIT licensed. Their license text is reproduced as they require.

## sports-skills — power and Shin cut removal, closing line value definition
https://github.com/machina-sports/sports-skills
```
MIT License

Copyright (c) 2026 Machina Sports

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## edge-scanner — exchange commission on winnings, middle gap and outcome breakdown
https://github.com/PaulOkogwu/edge-scanner
```
MIT License

Copyright (c) 2025 Adrian Boniface

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## arbflo — round stakes, then recalculate the result
https://github.com/akirtania17/arbflo
```
MIT License

Copyright (c) 2026 akirtania17

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Studied, not used
- daankoning/ArbitrageFinder (GPL-2.0): not copied, because GPL code would require PickLabs to be GPL.
- cengizmandros/odds-arb-scanner, personal-coding/Live-Sports-Arbitrage-Bet-Finder: no license, so no code or text taken.
- AI-Enginner/Arbitrage-Betting-Tool: README only, no code.
- carterlasalle/SportsArbFinder (MIT): standard two-way arbitrage already covered; nothing taken.

## axe-core 4.14.1 (development only)
Used by `tests/browser/matrix.cjs` to check accessibility. Not included in the website bundle.
License: Mozilla Public License 2.0, https://github.com/dequelabs/axe-core/blob/develop/LICENSE

## Not added (decision log, Dec 20 2026)
TanStack Table/Virtual/Query, Zod, PapaParse, idb, ECharts, shadcn/ui and extra Radix packages were reviewed but not added.
The scanner already has its own tested table, cache, CSV parser and input checks, so these packages would duplicate them.
Chart and visual ideas from 21st.dev pages and the Celer template were looked at only; no code was copied.

## Inter (font file `public/fonts/inter-latin-wght-normal.woff2`)
Copyright 2016 The Inter Project Authors. SIL Open Font License 1.1, https://github.com/rsms/inter/blob/master/LICENSE.txt
Latin subset taken from the @fontsource-variable/inter 5.3.2 package.
