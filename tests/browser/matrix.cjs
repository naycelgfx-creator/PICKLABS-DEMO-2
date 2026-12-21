// Layout, accessibility and lab performance across screen sizes. Guest only; no live data needed.
const { chromium, devices } = require('playwright');
const axe = require('axe-core');
const BASE = process.env.BASE_URL || 'http://localhost:4173'; const MODE = process.env.MODE || 'full';
const ROUTES = ['/', '/pro', '/pro#scan/ev', '/pro#scan/calc', '/pro#scan/saved', '/pro#props', '/pro#games', '/record', '/pricing', '/login', '/signup'];
const WIDTHS = [320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1440, 1920, 2560];
(async () => {
  const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const rows = [];
  if (MODE === 'full') {
    for (const w of WIDTHS) {
      const p = await b.newPage({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
      for (const r of ROUTES) {
        const errs = []; p.removeAllListeners('pageerror'); p.on('pageerror', (e) => errs.push(e.message));
        await p.goto(BASE + r, { waitUntil: 'load' }); await p.waitForTimeout(700);
        const sw = await p.evaluate(() => document.documentElement.scrollWidth);
        let a11y = '';
        if (w === 390 || w === 1440) {
          await p.addScriptTag({ content: axe.source });
          const res = await p.evaluate(async () => { const r = await window.axe.run(document, { resultTypes: ['violations'] }); return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}(${v.nodes.length})`); });
          a11y = res.join(' ');
        }
        rows.push({ w, r, overflow: sw > w + 1 ? `OVERFLOW ${sw}` : 'ok', errs: errs.length, a11y });
      }
      await p.close();
    }
    for (const x of rows) console.log(`${String(x.w).padEnd(5)} ${x.r.padEnd(18)} ${x.overflow.padEnd(14)} errors:${x.errs} ${x.a11y ? 'axe: ' + x.a11y : ''}`);
  }
  // Lab performance (Chromium, this machine, local server; not field data).
  const perf = async (r) => {
    const ctx = await b.newContext({ ...devices['Pixel 7'] }); const p = await ctx.newPage(); let js = 0, reqs = 0;
    p.on('response', async (res) => { reqs++; if (/\.js(\?|$)/.test(res.url())) { const len = Number(res.headers()['content-length'] || 0) || (await res.body().catch(() => Buffer.alloc(0))).length; js += len; } });
    await p.addInitScript(() => { window.__lcp = 0; window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await p.goto(BASE + r, { waitUntil: 'load' }); await p.waitForTimeout(2500);
    const m = await p.evaluate(() => ({ lcp: Math.round(window.__lcp), cls: Number(window.__cls.toFixed(3)) }));
    await ctx.close(); return { r, ...m, jsKB: Math.round(js / 1024), reqs };
  };
  for (const r of ['/', '/pro', '/record']) { const x = await perf(r); console.log(`PERF ${x.r.padEnd(8)} LCP ${x.lcp} ms  CLS ${x.cls}  JS ${x.jsKB} KB  requests ${x.reqs}`); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
