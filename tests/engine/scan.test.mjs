// Scanner tests: stale prices, duplicate events, consensus that leaves out the book being priced, arbitrage and middles from event data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-scan-${process.pid}.mjs`);
await build({ entryPoints: ['src/components/pro/engine/scan.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const S = await import(pathToFileURL(out).href);
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

const NOW = Date.parse('2026-12-20T20:00:00Z'); const iso = (minAgo) => new Date(NOW - minAgo * 60000).toISOString();
const h2h = (key, title, a, b, ago = 1) => ({ key, title, last_update: iso(ago), markets: [{ key: 'h2h', last_update: iso(ago), outcomes: [{ name: 'Celtics', price: a }, { name: 'Knicks', price: b }] }] });
const ev = (books, id = 'e1') => ({ id, sport_title: 'NBA', commence_time: '2026-12-21T00:00:00Z', home_team: 'Knicks', away_team: 'Celtics', bookmakers: books });
const base = { ...S.DEFAULT_SETTINGS, weights: { pinnacle: 1 }, method: 'multiplicative', staleMin: 30 };

test('EV against Pinnacle, worked by hand', () => {
    const rows = S.evScan([ev([h2h('pinnacle', 'Pinnacle', 1.95, 1.95), h2h('fanduel', 'FanDuel', 1.9, 2.12)])], base, NOW);
    assert.equal(rows.length, 1); const r = rows[0];
    assert.equal(r.bookKey, 'fanduel'); assert.equal(r.side, 'Knicks'); near(r.fairProb, 0.5); near(r.ev, 6); near(r.kelly, 0.06 / 1.12);
    assert.deepEqual(r.fairBooks, ['pinnacle']);
});
test('a book is never its own fair price; stale prices are dropped', () => {
    const rows = S.evScan([ev([h2h('pinnacle', 'Pinnacle', 1.8, 2.3)])], base, NOW); assert.equal(rows.length, 0);
    const stale = S.evScan([ev([h2h('pinnacle', 'Pinnacle', 1.95, 1.95), h2h('fanduel', 'FanDuel', 1.9, 2.12, 45)])], base, NOW); assert.equal(stale.length, 0, '45-minute-old price must be ignored with a 30-minute limit');
    const kept = S.evScan([ev([h2h('pinnacle', 'Pinnacle', 1.95, 1.95), h2h('fanduel', 'FanDuel', 1.9, 2.12, 45)])], { ...base, staleMin: 0 }, NOW); assert.equal(kept.length, 1);
});
test('the same game listed twice counts once', () => {
    const a = ev([h2h('pinnacle', 'Pinnacle', 1.95, 1.95), h2h('fanduel', 'FanDuel', 1.9, 2.12)], 'e1'); const b = ev([h2h('pinnacle', 'Pinnacle', 1.95, 1.95)], 'e2');
    assert.equal(S.dedupeEvents([a, b]).length, 1); assert.equal(S.evScan([a, b], base, NOW).length, 1);
});
test('arbitrage needs two different books and a sum under 1', () => {
    const rows = S.arbScan([ev([h2h('draftkings', 'DraftKings', 2.1, 1.8), h2h('fanduel', 'FanDuel', 1.9, 2.12)])], base, 100, 0, NOW);
    assert.equal(rows.length, 1); near(rows[0].sum, 1 / 2.1 + 1 / 2.12); assert.equal(new Set(rows[0].legs.map((l) => l.bookKey)).size, 2);
    assert.ok(rows[0].rules.length >= 2, 'settlement warnings are attached');
    assert.equal(S.arbScan([ev([h2h('draftkings', 'DraftKings', 2.1, 2.12)])], base, 100, 0, NOW).length, 0, 'one book alone is not an arbitrage');
});
test('spread middle: +7.5 and −6.5 at two books land on 7', () => {
    const sp = (key, title, team, pt, price) => ({ key, title, last_update: iso(1), markets: [{ key: 'spreads', last_update: iso(1), outcomes: [{ name: team, price, point: pt }, { name: team === 'Celtics' ? 'Knicks' : 'Celtics', price: 1.91, point: -pt }] }] });
    const rows = S.middleScan([ev([sp('draftkings', 'DraftKings', 'Celtics', 7.5, 1.91), sp('fanduel', 'FanDuel', 'Celtics', 6.5, 1.91)])], base, 200, NOW);
    const m = rows.find((r) => r.a.at === 7.5 && r.b.at === 6.5); assert.ok(m, 'middle found'); assert.deepEqual(m.window, [7, 7]); assert.equal(m.marginTeam, 'Knicks');
});
test('price history records only changes and reports movement', () => {
    const hist = {}; const e1 = ev([h2h('fanduel', 'FanDuel', 1.9, 2.12)]);
    S.addSnapshot(hist, [e1], NOW); assert.equal(S.addSnapshot(hist, [e1], NOW + 1), 0);
    const e2 = ev([{ ...h2h('fanduel', 'FanDuel', 1.8, 2.25), last_update: iso(-5) }]); e2.bookmakers[0].markets[0].last_update = iso(-5);
    assert.equal(S.addSnapshot(hist, [e2], NOW + 2), 2); const mv = S.moves(hist, [e2]); assert.equal(mv.length, 2); near(mv.find((m) => m.selection.startsWith('Celtics')).changePct, (1 / 1.8 - 1 / 1.9) * 100);
});
