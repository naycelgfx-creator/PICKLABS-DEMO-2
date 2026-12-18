import { test, expect, type Page, type Frame } from '@playwright/test';

const offline = async (page: Page) => {
  await page.route('**/*', (route) => (route.request().url().startsWith('http://localhost') ? route.continue()
    : route.fulfill({ status: 200, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } })));
};
const liveFrame = async (page: Page): Promise<Frame> => {
  await expect.poll(() => page.frames().some((f) => f.url().endsWith('/app/live/index.html')), { timeout: 30_000 }).toBe(true);
  const f = page.frames().find((x) => x.url().endsWith('/app/live/index.html'))!;
  await f.waitForSelector('.pv-side nav button', { timeout: 30_000 });
  // The menu is put together a moment after the page appears, so wait until it is complete.
  await expect.poll(() => f.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pv-side nav button')]
    .filter((b) => !b.closest('.pl-folded')).some((b) => b.innerText.trim().split('\n')[0] === 'Players')), { timeout: 45_000 }).toBe(true);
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

test('one menu: no duplicates, removed screens stay removed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await embedded(page); const items = await menu(f);
  expect(items.length).toBeGreaterThanOrEqual(25);
  expect(new Set(items).size).toBe(items.length);
  for (const gone of ['Formula 1', 'Video Center', 'Sports News', 'Boosts', 'Arbitrage', 'Middle Bets']) expect(items).not.toContain(gone);
  for (const kept of ['Props', 'Live Board', 'Players', 'Daily Top Picks', 'Settings', 'Account']) expect(items).toContain(kept);
});

test('phone: the menu button exists inside the website view, opens the drawer and a pick closes it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const f = await embedded(page);
  const burger = f.locator('#pl-bar #pl-menu'); await expect(burger).toBeVisible();
  const box = await burger.boundingBox(); expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44);
  await expect(f.locator('#pl-tabs')).toBeHidden();
  await burger.click(); await expect.poll(() => f.evaluate(() => document.body.classList.contains('pl-nav'))).toBe(true);
  await f.locator('.pv-side nav button[data-pl-ext="mirror"]', { hasText: 'Calculator' }).click();
  await expect.poll(() => f.evaluate(() => document.body.classList.contains('pl-nav'))).toBe(false);
});

test('phone: no screen is wider than the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const f = await embedded(page);
  for (const name of ['Insights', 'Props', 'EV+', 'Odds Screen', 'Settings']) {
    await f.evaluate((n) => [...document.querySelectorAll<HTMLElement>('.pv-side nav button')].find((b) => !b.closest('.pl-folded') && b.innerText.trim().split('\n')[0] === n)!.click(), name);
    await page.waitForTimeout(900);
    expect(await f.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(2);
  }
});

test('player card: the back of the card has room for its content (was empty once)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await embedded(page);
  await f.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pv-side nav button')].find((b) => b.innerText.trim() === 'Players')!.click());
  await expect.poll(() => page.frames().some((x) => x.url().includes('/app/main/')), { timeout: 30_000 }).toBe(true);
  const m = page.frames().find((x) => x.url().includes('/app/main/'))!; await m.waitForSelector('.content', { timeout: 30_000 });
  // No sports data in tests, so a stand-in card with the app's own class names checks the stylesheet.
  const sizes = await m.evaluate(() => {
    const host = document.createElement('div'); host.className = 'row';
    host.innerHTML = `<div class="pcard-wrap" style="--tc1:#c8102e;--tc2:#fdb927"><div class="pcard flip">
      <div class="pface"><div class="pinner"><div class="p-top"><span>PICKLABS</span></div><div class="p-photo"></div><div class="p-numpos"><span>7</span><i></i><span>G</span></div><div class="p-name">Test Player</div><div class="p-team">Team</div><div class="p-stats"><div><small>PTS</small><b>1</b></div></div></div></div>
      <div class="pface back"><div class="pinner"><div class="p-back"><div class="row"><div><b>Test Player</b></div></div><div class="pline"><small>PTS</small><b>1</b><span>1</span><span>1</span></div></div></div></div></div></div>`;
    document.querySelector('.content')!.append(host);
    const r = (s: string) => host.querySelector(s)!.getBoundingClientRect();
    return { card: r('.pcard-wrap').height, back: r('.pface.back .p-back').height, photo: r('.p-photo').height, name: r('.p-name').height };
  });
  expect(sizes.card).toBeGreaterThan(250);
  expect(sizes.back).toBeGreaterThan(sizes.card * 0.7);
  expect(sizes.photo).toBeGreaterThan(sizes.card * 0.3);
  expect(sizes.name).toBeGreaterThan(20);
});
