import { test, expect, type Page, type Frame } from '@playwright/test';

const offline = async (page: Page) => {
  await page.route('**/*', (route) => (route.request().url().startsWith('http://localhost') ? route.continue()
    : route.fulfill({ status: 200, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } })));
};
const liveFrame = async (page: Page): Promise<Frame> => {
  await expect.poll(() => page.frames().some((f) => f.url().endsWith('/app/live/index.html')), { timeout: 30_000 }).toBe(true);
  const f = page.frames().find((x) => x.url().endsWith('/app/live/index.html'))!;
  await f.waitForSelector('.pv-side nav button', { state: 'attached', timeout: 30_000 });
  // The menu is put together a moment after the page appears, so wait until its sections are in place.
  await expect.poll(() => f.evaluate(() => document.querySelectorAll('.pv-side nav [data-pl-group]').length), { timeout: 45_000 }).toBeGreaterThanOrEqual(9);
  return f;
};
// The website shows the app inside its own page, so the tests open it the same way: inside a frame.
const embedded = async (page: Page) => {
  await page.route('http://localhost:4173/__wrap', (route) => route.fulfill({ status: 200, contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><iframe src="/app/live/index.html"></iframe>' }));
  await page.goto('/__wrap');
  return liveFrame(page);
};
const menu = (f: Frame) => f.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pv-side nav button')]
  .filter((b) => !b.closest('.pl-folded') && b.style.display !== 'none').map((b) => b.innerText.trim().split('\n')[0]));

test.beforeEach(async ({ page }) => { await offline(page); });

test('home page and sign-in page render', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/'); await expect(page.locator('h1').first()).toBeVisible();
  await page.goto('/login'); await expect(page.locator('h1').first()).toHaveText(/log in/i);
  await page.goto('/pricing'); await expect(page.locator('h1').first()).toBeVisible();
  expect(errors).toEqual([]);
});

const GROUPS = ['Picks', 'Games', 'Players & Props', 'Teams', 'Injuries', 'Odds', 'Analytics', 'Track Record', 'My Bets'];
const visibleMenu = (f: Frame) => f.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pv-side nav.pl-merged > button')]
  .filter((b) => getComputedStyle(b).display !== 'none' && !b.hidden).map((b) => (b.querySelector('span')?.textContent || b.textContent || '').trim()));
const openGroup = (f: Frame, g: string) => f.evaluate((n) => document.querySelector<HTMLElement>(`[data-pl-group="${n}"]`)!.click(), g);
const groupsReady = (f: Frame) => expect.poll(() => f.evaluate(() => document.querySelectorAll('[data-pl-group]').length), { timeout: 30_000 }).toBeGreaterThanOrEqual(9);

test('one menu: same-job screens grouped, no duplicates, removed screens stay removed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await embedded(page); await groupsReady(f);
  const items = await visibleMenu(f);
  expect(new Set(items).size).toBe(items.length);
  expect(items.length).toBeLessThanOrEqual(14);
  for (const g of GROUPS) expect(items).toContain(g);
  for (const kept of ['Settings', 'Forecast Lab', 'Account']) expect(items).toContain(kept);
  for (const gone of ['Formula 1', 'Video Center', 'Sports News', 'Boosts', 'Arbitrage', 'Middle Bets', 'Daily Top Picks', 'Props']) expect(items).not.toContain(gone);
});

test('grouped screens: the tab row switches between the screens of one section', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await embedded(page); await groupsReady(f);
  await openGroup(f, 'Odds');
  const tabs = f.locator('.pl-subtabs:not([hidden]) button');
  await expect(tabs.first()).toBeVisible();
  expect(await tabs.allInnerTexts()).toEqual(expect.arrayContaining(['All books', 'EV+', 'Calculator']));
  await tabs.filter({ hasText: 'Calculator' }).click();
  await expect(f.locator('.pl-subtabs button[aria-selected="true"]')).toHaveText('Calculator');
  await expect(f.locator('[data-pl-group="Odds"]')).toHaveClass(/\bon\b/);
});

test('speed: the PickLabs half of the app is not downloaded until one of its screens is opened', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await embedded(page); await groupsReady(f);
  await page.waitForTimeout(3000);
  expect(page.frames().some((x) => x.url().includes('/app/main/'))).toBe(false);
  await openGroup(f, 'Picks');
  await expect.poll(() => page.frames().some((x) => x.url().includes('/app/main/')), { timeout: 30_000 }).toBe(true);
});

test('phone: the menu button exists inside the website view, opens the drawer and a pick closes it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const f = await embedded(page); await groupsReady(f);
  const burger = f.locator('#pl-bar #pl-menu'); await expect(burger).toBeVisible();
  const box = await burger.boundingBox(); expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44);
  await expect(f.locator('#pl-tabs')).toBeHidden();
  await burger.click(); await expect.poll(() => f.evaluate(() => document.body.classList.contains('pl-nav'))).toBe(true);
  await f.locator('[data-pl-group="Odds"]').click();
  await expect.poll(() => f.evaluate(() => document.body.classList.contains('pl-nav'))).toBe(false);
});

test('phone: no screen is wider than the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const f = await embedded(page); await groupsReady(f);
  for (const g of ['Players & Props', 'Odds', 'My Bets', 'Injuries']) {
    await openGroup(f, g); await page.waitForTimeout(900);
    expect(await f.evaluate(() => document.documentElement.scrollWidth - innerWidth), g).toBeLessThanOrEqual(2);
  }
  await f.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pv-side nav.pl-merged > button')].find((b) => (b.textContent || '').trim() === 'Settings')!.click());
  await page.waitForTimeout(900);
  expect(await f.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'Settings').toBeLessThanOrEqual(2);
});

test('players: one compact row per player, everything shown without flipping', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await embedded(page); await groupsReady(f);
  await openGroup(f, 'Players & Props');
  await expect.poll(() => page.frames().some((x) => x.url().includes('/app/main/')), { timeout: 30_000 }).toBe(true);
  const m = page.frames().find((x) => x.url().includes('/app/main/'))!; await m.waitForSelector('.content', { timeout: 30_000 });
  // No sports data in tests, so a stand-in player with the app's own class names checks the stylesheet.
  const r = await m.evaluate(() => {
    const host = document.createElement('div'); host.className = 'row';
    host.innerHTML = `<div class="pcard-wrap" style="--tc1:#c8102e;--tc2:#fdb927"><div class="pcard">
      <div class="pface"><div class="pinner"><div class="p-top"><span>PICKLABS</span></div><div class="p-photo"></div><div class="p-numpos"><span>7</span><i></i><span>G</span></div><div class="p-name">Test Player</div><div class="p-team">Team</div><div class="p-stats"><div><small>PTS</small><b>1</b></div><div><small>REB</small><b>1</b></div><div><small>AST</small><b>1</b></div></div></div></div>
      <div class="pface back"><div class="pinner"><div class="p-back"><div class="row"><i></i><div style="flex:1"><b>Test Player</b><div>G · #7</div></div></div><div class="pline"><small>PTS</small><b>1</b><span>1</span><span>1</span></div></div></div></div></div></div>`;
    document.querySelector('.content')!.append(host);
    const box = (s: string) => host.querySelector(s)!.getBoundingClientRect();
    return { card: box('.pcard-wrap'), front: box('.pface:not(.back)'), back: box('.pface.back'), name: box('.p-name') };
  });
  // Player band on top, projection details right underneath, both visible at once.
  expect(r.card.height).toBeLessThan(260);
  expect(r.back.width).toBeGreaterThan(300);
  expect(r.back.top).toBeGreaterThanOrEqual(r.front.bottom - 1);
  expect(r.name.height).toBeGreaterThan(10);
});
