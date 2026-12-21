const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const out = []; const ok = (name, pass, detail = '') => out.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
(async () => {
  const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const odds = []; p.on('request', (r) => { if (r.url().includes('the-odds-api.com')) odds.push(r.url()); });

  // 1. Guest lands on home, Explore free opens research without login
  await p.goto(BASE + '/'); await p.getByRole('button', { name: 'Explore free' }).first().click();
  await p.waitForURL(/\/pro/); ok('Explore free opens /pro as guest', p.url().includes('/pro'), p.url());
  ok('Guest note shown', await p.locator('.pro-guest').waitFor({ timeout: 8000 }).then(() => true, () => false));
  await p.screenshot({ path: '/tmp/h/free/guest-pro.png' });

  // 2. Old links reach the right scanner tab without login, also after reload
  for (const [h, tab] of [['#scan/calc', 'Calculator'], ['#calc', 'Calculator'], ['#ev', 'Positive EV'], ['#scan/arb', 'Arbitrage'], ['#mid', 'Middles']]) {
    await p.goto(BASE + '/pro' + h); await p.reload();
    const sel = await p.locator('.sc-tabs [aria-selected="true"]').innerText().catch(() => '');
    ok(`Old link /pro${h} opens ${tab}`, sel.includes(tab) && p.url().includes('/pro'), `selected "${sel}" at ${p.url()}`);
  }
  // 3. Other research pages open as guest
  for (const path of ['/picklabs', '/teams', '/players', '/forecast', '/record']) {
    await p.goto(BASE + path); await p.waitForTimeout(400);
    ok(`Guest can open ${path}`, new URL(p.url()).pathname === path, p.url());
  }
  // 4. Account and admin stay protected
  for (const path of ['/account', '/admin']) { await p.goto(BASE + path); await p.waitForTimeout(300); ok(`${path} needs login`, new URL(p.url()).pathname === '/login', p.url()); }

  // 5. Guest saves a pick in Saved tab via import; check device panel
  await p.goto(BASE + '/pro#scan/saved'); await p.waitForTimeout(300);
  ok('Saved on this device panel shown', await p.getByRole('heading', { name: 'Saved on this device' }).isVisible());
  const bundle = { format: 'picklabs-device-saves', version: 1, exportedAt: new Date().toISOString(), picks: [{ id: 'test-pick-1', label: 'TEST pick guest', sub: 'test only' }, { bad: 1 }], saved: [] };
  await p.setInputFiles('.dev-saves input[type=file]', { name: 'saves.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bundle)) });
  await p.waitForTimeout(300);
  const msg = await p.locator('.dev-saves .pro-note').innerText();
  ok('Import accepts valid and skips invalid', /Imported 1 picks/.test(msg) && /1 items were not valid/.test(msg), msg);
  ok('Pick Builder shows imported pick', await p.getByText('TEST pick guest').first().isVisible());
  // bad file
  await p.setInputFiles('.dev-saves input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"other"}') });
  await p.waitForTimeout(200); ok('Wrong file rejected', /not a PickLabs saves file/.test(await p.locator('.dev-saves .pro-note').innerText()));

  // 6. Log in from /pro#scan/saved returns there; signed-in profile does not see guest pick
  await p.getByRole('button', { name: 'Log in' }).first().click(); await p.waitForURL(/\/login/);
  await p.goto(BASE + '/signup');
  // signup does not remember; go back via login link flow instead
  await p.goto(BASE + '/pro#scan/saved'); await p.getByRole('button', { name: 'Log in' }).first().click(); await p.waitForURL(/\/login/);
  const link = p.getByRole('button', { name: /create (an )?account|sign up/i }).first();
  if (await link.count()) await link.click(); else await p.goto(BASE + '/signup');
  await p.locator('input[type=email]').fill('testprofile1@example.test');
  await p.locator('input[type=password]').first().fill('TestOnly!2345');
  await p.locator('button[type=submit]').click(); await p.waitForTimeout(800);
  ok('After sign-up returns to /pro#scan/saved', p.url().endsWith('/pro#scan/saved'), p.url());
  ok('Signed-in profile does not see guest pick', !(await p.getByText('TEST pick guest').count()));
  ok('Copy guest saves offered', await p.getByRole('button', { name: /Copy 1 guest save/ }).isVisible().catch(() => false));
  await p.screenshot({ path: '/tmp/h/free/signed-in-saved.png' });

  // 7. Sign out: back to guest, guest pick visible again
  await p.evaluate(() => sessionStorage.setItem('pl_odds_key', 'test-placeholder'));
  await p.goto(BASE + '/account'); await p.getByRole('button', { name: 'Log out' }).click(); await p.waitForTimeout(300);
  ok('Log out goes home as guest', new URL(p.url()).pathname === '/', p.url());
  ok('Log out forgets the tab odds key', (await p.evaluate(() => sessionStorage.getItem('pl_odds_key'))) === null);
  await p.goto(BASE + '/pro#scan/saved'); await p.waitForTimeout(300);
  ok('Guest pick still there after the account left', await p.getByText('TEST pick guest').first().isVisible());

  ok('No odds requests without a key', odds.length === 0, odds.join(', '));
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(out.join('\n')); await b.close();
})().catch((e) => { console.log(out.join('\n')); console.error(e); process.exit(1); });
