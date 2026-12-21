// The numbered checks from the PickLabs platform spec, each worked out by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-spec-${process.pid}.mjs`);
await build({ stdin: { contents: "export * from './src/components/pro/engine/math.ts'; export * from './src/components/pro/engine/scan.ts'; export * from './src/components/pro/engine/identity.ts';", resolveDir: process.cwd(), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const E = await import(pathToFileURL(out).href);
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const NOW = Date.parse('2026-12-20T20:00:00Z'); const iso = (m) => new Date(NOW - m * 60000).toISOString();

test('1: -110/-110 is 50/50 with a 4.7619% overround', () => {
    const d = E.toDecimal(-110, 'american'); const r = E.devig([d, d], 'multiplicative');
    near(r.probs[0], 0.5); near(r.probs[1], 0.5); near((r.overround - 1) * 100, 4.761904761904762, 1e-9);
});
test('2: 55% at 2.00 is +10% EV; Kelly 10% / 5% / 2.5%', () => {
    near(E.evPct(0.55, 2), 10, 1e-12); near(E.kelly(0.55, 2), 0.10, 1e-12); near(E.kelly(0.55, 2, 0.5), 0.05, 1e-12); near(E.kelly(0.55, 2, 0.25), 0.025, 1e-12);
});
test('3: two outcomes at 2.10, $100 → $50 each, $105 back, $5 (5%)', () => {
    const r = E.arbitrage([{ price: 2.1 }, { price: 2.1 }], 100);
    near(r.stakes[0], 50); near(r.stakes[1], 50); near(r.returns[0], 105); near(r.returns[1], 105); near(r.minProfit, 5); near(r.profitPct, 5); near(r.theoreticalPct, 5, 1e-9);
});
test('4: Over 20.5 and Under 23.5 both win at 21, 22, 23', () => {
    const m = E.middle({ price: 1.91, dir: 'gt', at: 20.5, stake: 100 }, { price: 1.91, dir: 'lt', at: 23.5, stake: 100 });
    assert.deepEqual(m.window, [21, 23]); for (const v of [21, 22, 23]) assert.ok(E.legResult({ price: 1.91, dir: 'gt', at: 20.5, stake: 100 }, v) > 0 && E.legResult({ price: 1.91, dir: 'lt', at: 23.5, stake: 100 }, v) > 0);
    for (const v of [20, 24]) assert.ok(E.legResult({ price: 1.91, dir: 'gt', at: 20.5, stake: 100 }, v) < 0 || E.legResult({ price: 1.91, dir: 'lt', at: 23.5, stake: 100 }, v) < 0);
});
test('5: three books weighted 50/50/50 count one third each', () => {
    const lines = ['a', 'b', 'c'].map((k, i) => ({ book: k, prices: [1.9 + i * 0.05, 1.9 - i * 0.04] }));
    const c = E.consensus(lines, 'multiplicative', { a: 50, b: 50, c: 50 });
    for (const k of ['a', 'b', 'c']) near(c.weights[k], 1 / 3, 1e-12);
    const each = lines.map((l) => E.devig(l.prices, 'multiplicative').probs[0]); near(c.probs[0], each.reduce((s, x) => s + x, 0) / 3, 1e-12);
});
const h2h = (key, a, b, ago = 1) => ({ key, title: key, last_update: iso(ago), markets: [{ key: 'h2h', last_update: iso(ago), outcomes: [{ name: 'A', price: a }, { name: 'B', price: b }] }] });
const ev = (books) => ({ id: 'e', sport_title: 'NBA', commence_time: '2026-12-21T00:00:00Z', home_team: 'B', away_team: 'A', bookmakers: books });
test('6: a missing required reference book suppresses the opportunity', () => {
    const s = { ...E.DEFAULT_SETTINGS, weights: { pinnacle: 50, circa: 50 }, required: ['circa'], method: 'multiplicative', staleMin: 0 };
    assert.equal(E.evScan([ev([h2h('pinnacle', 1.95, 1.95), h2h('fanduel', 1.9, 2.12)])], s, NOW).length, 0);
    assert.equal(E.evScan([ev([h2h('pinnacle', 1.95, 1.95), h2h('circa', 1.95, 1.95), h2h('fanduel', 1.9, 2.12)])], s, NOW).length, 1);
});
test('7: expired (stale) odds drop out of active results', () => {
    const s = { ...E.DEFAULT_SETTINGS, weights: { pinnacle: 50 }, method: 'multiplicative', staleMin: 30 };
    assert.equal(E.evScan([ev([h2h('pinnacle', 1.95, 1.95), h2h('fanduel', 1.9, 2.12, 90)])], s, NOW).length, 0);
    assert.equal(E.arbScan([ev([h2h('draftkings', 2.1, 1.8, 90), h2h('fanduel', 1.9, 2.12)])], s, 100, 0, NOW).length, 0);
});
test('8: the same player name on a different team never matches', () => {
    const rosters = [{ team: 'Boston Celtics', players: [{ id: '1', name: 'Jaylen Brown' }] }, { team: 'Utah Jazz', players: [{ id: '2', name: 'Jaylen Brown' }] }, { team: 'New York Knicks', players: [] }];
    assert.equal(E.matchPlayer('Jaylen Brown', ['Boston Celtics', 'New York Knicks'], rosters), '1');
    assert.equal(E.matchPlayer('Jaylen Brown', ['Miami Heat', 'New York Knicks'], rosters), null);
    const both = [{ team: 'Boston Celtics', players: [{ id: '1', name: 'Jaylen Brown' }] }, { team: 'New York Knicks', players: [{ id: '3', name: 'Jaylen Brown' }] }];
    assert.equal(E.matchPlayer('Jaylen Brown', ['Boston Celtics', 'New York Knicks'], both), null, 'two players with that name in the game: no guess');
});
test('9: a regulation (3-way) market is never compared with a 2-way market', () => {
    const three = { key: 'x', title: 'x', last_update: iso(1), markets: [{ key: 'h2h_3_way', last_update: iso(1), outcomes: [{ name: 'A', price: 2.9 }, { name: 'B', price: 3.6 }, { name: 'Draw', price: 3.0 }] }] };
    const two = { key: 'y', title: 'y', last_update: iso(1), markets: [{ key: 'h2h', last_update: iso(1), outcomes: [{ name: 'A', price: 2.2 }, { name: 'B', price: 2.2 }] }] };
    const rows = E.arbScan([ev([three, two])], { ...E.DEFAULT_SETTINGS, staleMin: 0 }, 100, 0, NOW);
    assert.ok(rows.every((r) => r.legs.every((l) => (r.marketKey === 'h2h_3_way') === (l.bookKey === 'x'))), 'legs only combine within the same market');
});
test('pushes are counted apart from the hit rate', () => {
    const r = E.hitRate([3, 4, 4, 5, 2], 4, 'over'); assert.equal(r.pushes, 2); assert.equal(r.hits, 1); assert.equal(r.n, 3); near(r.pct, 1 / 3);
});
test('worst case uses the lowest fair probability of the five methods', () => {
    const p = [E.toDecimal(-150, 'american'), E.toDecimal(130, 'american')];
    const each = ['multiplicative', 'additive', 'power', 'shin', 'probit'].map((m) => E.devig(p, m).probs[1]);
    near(E.devig(p, 'worst').probs[1], Math.min(...each), 1e-15);
});
