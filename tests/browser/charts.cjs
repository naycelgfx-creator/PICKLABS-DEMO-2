const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173'; const out = []; const ok = (n, p, d = '') => out.push(`${p ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
// Test-only fixtures (made up). They exist only inside this test.
const d = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10); };
const res = ['win', 'loss', 'win', 'push', 'win', 'loss', 'win', null];
const record = { publishedAt: new Date().toISOString(), days: [1, 2, 3, 5, 8, 9, 12, 15].map((n, k) => ({ day: d(n), lockedAt: d(n) + 'T23:00:00Z',
  teams: [0, 1, 2].map((i) => ({ league: ['nba', 'nhl', 'nfl'][i], pick: 'Test Team ' + i, pickAbbr: null, pickLogo: null, opp: 'Opp', oppLogo: null, home: true, prob: 0.6, start: d(n) + 'T23:30:00Z', result: res[(k + i) % 8], actual: null })),
  players: [] })) };
const today = new Date(); const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
const board = { events: [{ id: 'g1', date: new Date(Date.now() + 3 * 3600e3).toISOString(), status: { type: { state: 'pre', detail: '' } }, competitions: [{ competitors: [
  { homeAway: 'home', team: { id: '1', abbreviation: 'TSA', displayName: 'Test Sharks', color: '0a2240', alternateColor: 'ffc72c' }, records: [{ summary: '10-5' }], leaders: [] },
  { homeAway: 'away', team: { id: '2', abbreviation: 'TSB', displayName: 'Test Bears', color: '1d428a', alternateColor: 'f58426' }, records: [{ summary: '8-7' }], leaders: [] }] }] }] };
const stats = (k) => ({ results: { stats: { categories: [{ name: 'x', stats: [['avgPoints', 112 + k], ['fieldGoalPct', 46.1 - k], ['threePointFieldGoalPct', 36.5 + k / 2], ['avgRebounds', 44 - k], ['avgAssists', 26 + k], ['avgTurnovers', 15 - k]].map(([name, value], j) => ({ name, value, rank: k === 1 ? j + 3 : j + 8 })) }] } } });
(async () => {
  const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const p = await b.newPage({ viewport: vp }); const tag = '@' + vp.width; const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route('**/data/pick-record.json', (r) => r.fulfill({ json: record }));
    await p.route('**/api/espn**', (r) => { const u = decodeURIComponent(r.request().url()); if (u.includes('/scoreboard')) return r.fulfill({ json: board }); const m = u.match(/teams\/(\d)\/statistics/); if (m) return r.fulfill({ json: stats(Number(m[1])) }); return r.fulfill({ status: 404, body: '' }); });
    await p.goto(BASE + '/record'); await p.locator('.tr-charts').waitFor({ timeout: 8000 });
    ok(`${tag} glowing bars drawn`, (await p.locator('.tr-charts .recharts-bar-rectangle').count()) > 0);
    ok(`${tag} donut canvas`, (await p.locator('.ch-donut canvas').count()) === 1);
    ok(`${tag} calendar squares`, (await p.locator('.ch-heat__c[aria-label*="won"]').count()) >= 7);
    ok(`${tag} running line`, (await p.locator('.recharts-line').count()) >= 1);
    await p.getByRole('button', { name: 'Won', exact: true }).first().click(); await p.waitForTimeout(200);
    ok(`${tag} series select fades others`, (await p.locator('.recharts-bar-rectangle path[fill-opacity="0.1"], .recharts-bar-rectangle [fill-opacity="0.1"]').count()) > 0);
    ok(`${tag} width fits`, (await p.evaluate(() => document.documentElement.scrollWidth)) <= vp.width + 1);
    await p.screenshot({ path: `/tmp/h/free/rec-${vp.width}.png`, fullPage: true });
    await p.goto(BASE + '/pro#games'); await p.getByRole('button', { name: 'Compare the teams' }).first().click();
    await p.locator('.ch-radar').waitFor({ timeout: 8000 }).catch(() => {});
    ok(`${tag} radar drawn`, (await p.locator('.ch-radar .recharts-radar').count()) === 2);
    const fills = await p.locator('.ch-radar .recharts-radar-polygon path').evaluateAll((els) => els.map((e) => e.getAttribute('stroke')));
    ok(`${tag} radar uses team colors`, fills.length === 2 && fills[0] !== fills[1], fills.join(' '));
    ok(`${tag} values table`, /Turnovers/.test(await p.locator('.ch-radar .ch-table').innerText()));
    await p.locator('.ch-radar').scrollIntoViewIfNeeded(); await p.screenshot({ path: `/tmp/h/free/radar-${vp.width}.png` });
    ok(`${tag} no page errors`, !errs.length, errs.join(' | '));
    await p.close();
  }
  console.log(out.join('\n')); await b.close();
})().catch((e) => { console.log(out.join('\n')); console.error(e); process.exit(1); });
