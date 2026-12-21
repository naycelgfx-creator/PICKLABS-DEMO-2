const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const out = []; const ok = (n, p, d = '') => out.push(`${p ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
// Test-only prices, made up for this check.
const now = Date.now(); const t = (m) => new Date(now + m * 60000).toISOString().replace(/\.\d+Z$/, 'Z');
const H = 'event_id,start_utc,sport,league,participant_id,market,period,settlement_rule,line,outcome,book,decimal_odds,observed_utc,home_team,away_team';
const row = (book, out_, odds, extra = {}) => [extra.ev || 't1', t(180), 'basketball_nba', 'NBA', '', extra.market || 'h2h', 'game', 'incl_ot', extra.line ?? '', out_, book, odds, t(-5), 'Test Home', 'Test Away'].join(',');
const csv = [H, row('Pinnacle', 'Test Away', '1.80'), row('Pinnacle', 'Test Home', '2.10'), row('Book A', 'Test Away', '2.20'), row('Book A', 'Test Home', '1.70'), row('Book B', 'Test Away', '2.05'), 'bad,row'].join('\n');
(async () => {
  const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const p = await b.newPage({ viewport: vp }); const tag = `@${vp.width}`;
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const odds = []; p.on('request', (r) => { if (r.url().includes('the-odds-api.com')) odds.push(r.url()); });
    await p.goto(BASE + '/pro#scan/ev'); await p.getByRole('heading', { name: 'Import prices' }).waitFor({ timeout: 8000 });
    await p.locator('.imp input[type=file]').setInputFiles({ name: 'test-prices.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    const res = await p.locator('.imp__res').innerText().catch(() => '');
    ok(`${tag} preview counts rows`, /4\s*rows accepted, 2\s*rejected/.test(res.replace(/\n/g, ' ')), res.slice(0, 160).replace(/\n/g, ' '));
    ok(`${tag} rejected rows say why`, /every team|Empty|missing|values|full UTC/i.test(res));
    await p.getByRole('button', { name: /^Use 4 rows$/ }).click();
    await p.locator('.sc-snap').waitFor({ timeout: 5000 });
    ok(`${tag} snapshot banner says not live`, /Imported snapshot, not live/.test(await p.locator('.sc-snap').innerText()));
    ok(`${tag} no Live badge`, (await p.locator('.pro-live').count()) === 0);
    const txt = await p.locator('.sc').innerText();
    ok(`${tag} +EV row for Test Away at Book A`, /Test Away/.test(txt) && /Book A/.test(txt), '');
    // open detail
    const cell = p.getByText('Test Away moneyline').first();
    if (await cell.count()) { await cell.click(); await p.waitForTimeout(300); }
    const det = await p.locator('.sc-detail').innerText().catch(() => '');
    ok(`${tag} detail explains the fair price`, /How the fair price was made/i.test(det) && /Your book/i.test(det) && /Used/i.test(det), det.slice(0, 200).replace(/\n/g, ' '));
    ok(`${tag} one reference → disagreement unavailable`, /unavailable with one reference/.test(det));
    await p.screenshot({ path: `/tmp/h/free/import-${vp.width}.png`, fullPage: false });
    ok(`${tag} page width fits`, (await p.evaluate(() => document.documentElement.scrollWidth)) <= vp.width + 1);
    // reload keeps snapshot
    await p.reload(); await p.locator('.sc-snap').waitFor({ timeout: 5000 }).catch(() => {});
    ok(`${tag} snapshot kept after reload`, await p.locator('.sc-snap').isVisible());
    await p.getByRole('button', { name: 'Remove imported prices' }).click(); await p.waitForTimeout(300);
    ok(`${tag} remove returns to the import screen`, await p.getByRole('heading', { name: 'Import prices' }).isVisible());
    ok(`${tag} no odds requests`, odds.length === 0); ok(`${tag} no page errors`, !errs.length, errs.join(' | '));
    await p.close();
  }
  console.log(out.join('\n')); await b.close();
})().catch((e) => { console.log(out.join('\n')); console.error(e); process.exit(1); });
