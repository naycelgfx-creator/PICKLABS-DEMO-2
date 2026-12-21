const { chromium } = require('playwright');
const out = []; const ok = (n, p, d = '') => out.push(`${p ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
(async () => { const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  for (const [w, rm] of [[1440, 'no-preference'], [390, 'no-preference'], [390, 'reduce']]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 }, reducedMotion: rm }); const tag = `@${w}${rm === 'reduce' ? ' reduced' : ''}`; const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('http://localhost:4173/'); await p.waitForTimeout(1500);
    const painted = await p.evaluate(() => { const c = document.querySelector('.fx-trails'); const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 40) if (x[i] > 0) n++; return n; });
    ok(`${tag} light trails drawn`, painted > 100, String(painted));
    await p.screenshot({ path: `/tmp/h/free/fx-hero-${w}${rm === 'reduce' ? '-r' : ''}.png` });
    const seen = new Set(); for (let k = 0; k < 8; k++) { seen.add(await p.locator('.fx-ask__ghost').innerText()); await p.waitForTimeout(400); } const g1 = [...seen][0], g2 = seen.size > 1 ? 'changed' : g1;
    ok(`${tag} typing ${rm === 'reduce' ? 'still' : 'moves'}`, rm === 'reduce' ? seen.size === 1 : seen.size > 1, `${g1} | ${g2}`);
    await p.locator('.fx-how').scrollIntoViewIfNeeded(); await p.mouse.wheel(0, 700); await p.waitForTimeout(500);
    const lit = await p.locator('.fx-words span.on').count(); ok(`${tag} words light up`, lit > 3, String(lit));
    await p.locator('.fx-steps').scrollIntoViewIfNeeded(); await p.mouse.wheel(0, 500); await p.waitForTimeout(500);
    ok(`${tag} timeline steps activate`, (await p.locator('.fx-step.on').count()) >= 1);
    await p.screenshot({ path: `/tmp/h/free/fx-how-${w}${rm === 'reduce' ? '-r' : ''}.png` });
    ok(`${tag} width fits`, (await p.evaluate(() => document.documentElement.scrollWidth)) <= w + 1);
    await p.goto('http://localhost:4173/'); await p.locator('.fx-ask input').fill('convert +150 to a probability'); await p.locator('.fx-ask__run').click(); await p.waitForTimeout(800);
    ok(`${tag} ask box routes to the calculator`, p.url().endsWith('/pro#scan/calc') && (await p.locator('.sc-tabs [aria-selected="true"]').innerText().catch(() => '')).includes('Calculator'), p.url());
    await p.goto('http://localhost:4173/'); await p.getByRole('link', { name: 'Track record' }).last().click(); await p.waitForTimeout(500);
    ok(`${tag} shortcut opens track record`, new URL(p.url()).pathname === '/record');
    ok(`${tag} no page errors`, !errs.length, errs.join(' | ')); await p.close(); }
  console.log(out.join('\n')); await b.close(); })();
