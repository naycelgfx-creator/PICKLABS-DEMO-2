// Unit tests for the PickLabs odds engine. Run: npm run test:engine
// Every expected number is worked out independently here (by hand or with a plain, slower formula), not copied from the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), `pl-engine-${process.pid}.mjs`);
await build({ entryPoints: ['src/components/pro/engine/math.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const E = await import(pathToFileURL(out).href);
const near = (a, b, tol = 1e-9, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${b}, got ${a}`);

test('odds formats', () => {
    near(E.toDecimal(-110, 'american'), 1 + 100 / 110); near(E.toDecimal(150, 'american'), 2.5); near(E.toDecimal('5/2', 'fractional'), 3.5);
    assert.ok(Number.isNaN(E.toDecimal(50, 'american')), 'American odds between -100 and +100 are invalid');
    assert.equal(E.toAmerican(2.5), 150); assert.equal(E.toAmerican(1.5), -200); assert.equal(E.toFractional(3.5), '5/2'); assert.equal(E.fmt(2.5, 'american'), '+150');
});

test('multiplicative and additive by hand', () => {
    const d = 1 + 100 / 110; // -110 both sides
    const m = E.devig([d, d], 'multiplicative'); near(m.probs[0], 0.5); near(m.overround, 2 / d);
    // -150 / +130: implied 0.6 and 0.434782..., sum 1.034782...
    const a = 1 / 1.6666666666666667 * 1, b = 1 / 2.3;
    const mm = E.devig([1 + 100 / 150, 2.3], 'multiplicative'); near(mm.probs[0], 0.6 / (0.6 + b)); near(mm.probs[1], b / (0.6 + b));
    const ad = E.devig([1 + 100 / 150, 2.3], 'additive'); const cut = (0.6 + b - 1) / 2; near(ad.probs[0], 0.6 - cut); near(ad.probs[1], b - cut);
    assert.equal(E.devig([1.5, 1.5, 51], 'additive'), null, 'additive can go below zero (cut 0.118 > 0.0196); it must refuse');
    void a;
});

test('power: every probability is r^k and they add to 1', () => {
    const prices = [E.toDecimal(-230, 'american'), E.toDecimal(330, 'american'), E.toDecimal(750, 'american')];
    const r = prices.map((d) => 1 / d); const p = E.devig(prices, 'power');
    near(p.probs.reduce((s, x) => s + x, 0), 1, 1e-12);
    p.probs.forEach((x, i) => near(x, r[i] ** p.param, 1e-12));
    assert.ok(p.param > 1);
});

test('shin matches a plain textbook solver', () => {
    for (const am of [[-110, -110], [-230, 330, 750], [-1000, 600], [-150, 130]]) {
        const prices = am.map((x) => E.toDecimal(x, 'american')); const r = prices.map((d) => 1 / d); const S = r.reduce((s, x) => s + x, 0);
        // Shin (1993): p_i(z) = (sqrt(z² + 4(1−z) r_i² / S) − z) / (2(1−z)); find z where Σp = 1 by plain bisection.
        const pz = (z) => r.map((x) => (Math.sqrt(z * z + 4 * (1 - z) * x * x / S) - z) / (2 * (1 - z)));
        let lo = 0, hi = 0.999; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (pz(mid).reduce((s, x) => s + x, 0) > 1) lo = mid; else hi = mid; }
        const ref = pz((lo + hi) / 2); const got = E.devig(prices, 'shin');
        got.probs.forEach((x, i) => near(x, ref[i], 1e-9, `shin ${am}`));
    }
    // Equal prices: Shin gives exactly 50/50.
    const d = E.toDecimal(-110, 'american'); E.devig([d, d], 'shin').probs.forEach((x) => near(x, 0.5, 1e-12));
});

test('probit: Φ(Φ⁻¹(r) − c) adds to 1; average is the mean of the five', () => {
    near(E.normCdf(0), 0.5, 1e-15); near(E.normCdf(1.959963984540054), 0.975, 1e-12); near(E.invNorm(0.975), 1.959963985, 1e-6);
    const prices = [E.toDecimal(-150, 'american'), E.toDecimal(130, 'american')];
    const p = E.devig(prices, 'probit'); near(p.probs[0] + p.probs[1], 1, 1e-9);
    const each = ['multiplicative', 'additive', 'power', 'shin', 'probit'].map((m) => E.devig(prices, m).probs[0]);
    near(E.devig(prices, 'average').probs[0], each.reduce((s, x) => s + x, 0) / 5, 1e-12);
});

test('power and shin refuse a market priced under 100%', () => {
    assert.equal(E.devig([2.1, 2.1], 'power'), null); assert.equal(E.devig([2.1, 2.1], 'shin'), null);
});

test('weighted consensus leaves out the target book', () => {
    const lines = [{ book: 'pinnacle', prices: [1.9, 1.9] }, { book: 'circa', prices: [1.8, 2.0] }, { book: 'fanduel', prices: [2.5, 1.5] }];
    const c = E.consensus(lines, 'multiplicative', { pinnacle: 50, circa: 50 }, 'fanduel');
    const p2 = (1 / 1.8) / (1 / 1.8 + 1 / 2.0);
    near(c.probs[0], (0.5 * 50 + p2 * 50) / 100); assert.deepEqual(c.books, ['pinnacle', 'circa']);
    assert.equal(E.consensus(lines, 'multiplicative', { pinnacle: 0, circa: 0, fanduel: 1 }, 'fanduel'), null);
});

test('EV and Kelly with worked numbers', () => {
    // 50% at +110 (2.10): EV = 0.5 × 2.1 − 1 = 5%; Kelly = (1.1 × 0.5 − 0.5) / 1.1 = 4.545...%
    near(E.evPct(0.5, 2.1), 5, 1e-12); near(E.kelly(0.5, 2.1), 0.05 / 1.1, 1e-12); near(E.kelly(0.5, 2.1, 0.5), 0.025 / 1.1, 1e-12);
    assert.equal(E.kelly(0.4, 2.1), 0, 'no bet when the edge is negative');
});

test('arbitrage: sum, theoretical profit, stakes, rounding and recalculation', () => {
    // +110 / +112: S = 1/2.1 + 1/2.12 = 0.94788...
    const S = 1 / 2.1 + 1 / 2.12; const r = E.arbitrage([{ price: 2.1 }, { price: 2.12 }], 100);
    near(r.sum, S); near(r.theoreticalPct, (1 / S - 1) * 100); near(r.stakes[0], 100 * (1 / 2.1) / S); near(r.returns[0], r.returns[1], 1e-9);
    const rr = E.arbitrage([{ price: 2.1 }, { price: 2.12 }], 100, 1); // whole dollars
    assert.deepEqual(rr.stakes, [50, 50]); near(rr.minProfit, Math.min(50 * 2.1, 50 * 2.12) - 100);
    // Three-way (soccer): 2.9 / 3.6 / 3.0 → S = 0.9227...
    const t = E.arbitrage([{ price: 2.9 }, { price: 3.6 }, { price: 3.0 }], 300); near(t.sum, 1 / 2.9 + 1 / 3.6 + 1 / 3.0); assert.ok(t.minProfit > 0);
    // Exchange commission 5% on winnings: 2.1 → 1 + 1.1 × 0.95 = 2.045
    near(E.afterCommission(2.1, 0.05), 2.045); const c = E.arbitrage([{ price: 2.1, commission: 0.05 }, { price: 2.12 }], 100); near(c.sum, 1 / 2.045 + 1 / 2.12);
    // A $30 limit on one book scales both stakes down so every result stays equal.
    const lim = E.arbitrage([{ price: 2.1, max: 30 }, { price: 2.12 }], 100); near(lim.stakes[0], 30, 1e-9); assert.ok(lim.capped); near(lim.returns[0], lim.returns[1], 1e-9);
});

test('middles: totals window, pushes, best and worst case, break-even', () => {
    // Over 221.5 at 1.95 ($100), Under 223.5 at 1.90 ($100): 222 and 223 win both.
    const m = E.middle({ price: 1.95, dir: 'gt', at: 221.5, stake: 100 }, { price: 1.90, dir: 'lt', at: 223.5, stake: 100 });
    assert.deepEqual(m.window, [222, 223]); near(m.both, 95 + 90); near(m.gap, 2);
    near(m.miss[0], 90 - 100); near(m.miss[1], 95 - 100); near(m.maxProfit, 185); near(m.maxLoss, -10);
    near(m.breakEven, 10 / (185 + 10)); // p × 185 + (1 − p) × (−10) = 0
    // Whole numbers: Over 221 / Under 223 → 221 pushes the over, 223 pushes the under, only 222 wins both.
    const w = E.middle({ price: 1.95, dir: 'gt', at: 221, stake: 100 }, { price: 1.90, dir: 'lt', at: 223, stake: 100 });
    assert.deepEqual(w.window, [222, 222]); assert.ok(w.scenarios.some((s) => s.kind === 'push' && s.from === 221 && Math.abs(s.profit - 90) < 1e-9));
    // Spread: team A +7.5 (lt 7.5) and team B −6.5 (gt 6.5); B winning by exactly 7 wins both.
    const s = E.middle({ price: 1.91, dir: 'lt', at: 7.5, stake: 100 }, { price: 1.91, dir: 'gt', at: 6.5, stake: 100 });
    assert.deepEqual(s.window, [7, 7]);
    assert.equal(E.middle({ price: 2, dir: 'gt', at: 224.5, stake: 1 }, { price: 2, dir: 'lt', at: 223.5, stake: 1 }), null, 'no middle when the numbers cross the wrong way');
    // Expected result from a real distribution: 222 happened 1 time in 10, everything else outside.
    const ev = E.middleEV({ price: 1.95, dir: 'gt', at: 221.5, stake: 100 }, { price: 1.90, dir: 'lt', at: 223.5, stake: 100 }, new Map([[222, 1], [210, 5], [230, 4]]));
    near(ev.hitRate, 0.1); near(ev.ev, (185 + 5 * -10 + 4 * -5) / 10, 1e-9); // 210: under wins alone (+90 − 100); 230: over wins alone (+95 − 100)
});

test('balanced middle stakes make both misses equal', () => {
    const [a, b] = E.balancedStakes(1.95, 1.90, 200); near(a + b, 200); near(a * 0.95 - b, b * 0.90 - a, 1e-9);
});

test('CLV', () => { near(E.clv(2.1, 0.5), 0.05); });
