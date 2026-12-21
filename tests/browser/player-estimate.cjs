const { chromium } = require('playwright');
// Test-only fixture: one NHL game and one player with 40 made-up games. Exists only inside this test.
const ok = (n, p, d = '') => console.log(`${p ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
const board = { events: [{ id: 'g1', date: new Date(Date.now() + 3 * 3600e3).toISOString(), status: { type: { state: 'pre', detail: '' } }, competitions: [{ competitors: [
  { homeAway: 'home', team: { id: '1', abbreviation: 'TSA', displayName: 'Test A', color: 'c8102e' }, records: [{ summary: '1-0' }], leaders: [{ name: 'points', abbreviation: 'PTS', leaders: [{ displayValue: '9', athlete: { id: '77', displayName: 'Test Skater', jersey: '9' } }] }] },
  { homeAway: 'away', team: { id: '2', abbreviation: 'TSB', displayName: 'Test B', color: '0033a0' }, records: [{ summary: '0-1' }], leaders: [] }] }] }] };
const shots = (i) => [2, 4, 3, 5, 1, 3, 4, 2, 6, 3][i % 10];
const ev = {}, rows = [];
for (let i = 0; i < 40; i++) { const id = String(1000 + i); ev[id] = { gameDate: new Date(Date.UTC(2026, 9, 5) + i * 2 * 86400e3).toISOString(), atVs: i % 2 ? '@' : 'vs', opponent: { abbreviation: ['TSB', 'XYZ', 'QRS'][i % 3] } }; rows.push({ eventId: id, stats: [String(shots(i)), '0', '1', '1'] }); }
const log = { names: ['shotsTotal', 'goals', 'assists', 'points'], events: ev, seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ events: rows }] }] };
const info = { athlete: { displayName: 'Test Skater', shortName: 'T. Skater', position: { abbreviation: 'C' }, jersey: '9', headshot: {}, team: { abbreviation: 'TSA', displayName: 'Test A', color: 'c8102e', logos: [] } } };
(async () => { const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  for (const mode of ['pro', 'simple']) {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route('**/api/espn**', (r) => { const u = decodeURIComponent(r.request().url());
      if (u.includes('/scoreboard')) return r.fulfill({ json: board }); if (u.includes('/gamelog?season')) return r.fulfill({ json: {} }); if (u.includes('/gamelog')) return r.fulfill({ json: log });
      if (u.includes('/athletes/77')) return r.fulfill({ json: info }); return r.fulfill({ status: 404, body: '' }); });
    await p.addInitScript((m) => localStorage.setItem('pl_mode', m), mode);
    await p.goto((process.env.BASE_URL || 'http://localhost:4173') + '/pro#props'); await p.getByRole('tab', { name: 'NHL' }).click();
    await p.getByText('Test Skater').first().waitFor({ timeout: 8000 }); await p.getByRole('button', { name: 'Test Skater' }).first().click();
    await p.locator('.pro-est').waitFor({ timeout: 8000 });
    const t = await p.locator('.pro-est').innerText();
    ok(`${mode}: projection and chance shown`, /Projected/i.test(t) && /Estimated chance over/i.test(t), t.slice(0, 120).replace(/\n/g, ' '));
    ok(`${mode}: says estimate is not the hit rate`, /not the hit rate/i.test(t));
    ok(`${mode}: walk-forward check reported`, /Checked on 30 earlier games|Not enough evidence/.test(t), (t.match(/(Checked on[^.]*|Not enough[^.]*)/) || [''])[0]);
    ok(`${mode}: Brier table ${mode === 'pro' ? 'shown' : 'hidden'}`, mode === 'pro' ? /Coin flip/.test(t) : !/Coin flip/.test(t));
    ok(`${mode}: advanced filters ${mode === 'pro' ? 'shown' : 'hidden'}`, /\bRest\b/.test(await p.locator('.pro-pv__filters').innerText()) === (mode === 'pro'));
    await p.locator('.pl-learn__q').first().click(); ok(`${mode}: help term opens`, await p.locator('.pl-learn__pop').isVisible()); await p.keyboard.press('Escape'); ok(`${mode}: Escape closes help`, !(await p.locator('.pl-learn__pop').count()));
    if (mode === 'pro') await p.locator('.pro-est').screenshot({ path: '/tmp/h/free/est.png' });
    await p.locator('.pro-pv__splits button').filter({hasText:'Custom dates'}).click();
    await p.locator('.pro-pv__filters input[type=date]').first().fill('2099-01-01');
    await p.getByText('No games in this split', {exact:false}).waitFor({timeout:3000});
    if (await p.locator('.pro-pv__sum').count()) throw Error('Empty sample displayed as zero');
    ok(`${mode}: no summary for empty dates`,true);
    await p.locator('.pro-pv__splits button').filter({hasText:'L10'}).click();
    await p.locator('.pro-pv__sum').waitFor({timeout:3000});
    ok(`${mode}: last 10 clears hidden dates`,true);
    ok(`${mode}: no page errors`, !errs.length, errs.join(' | ')); await p.close();
  }
  await b.close(); })().catch((e) => { console.error(e); process.exit(1); });
