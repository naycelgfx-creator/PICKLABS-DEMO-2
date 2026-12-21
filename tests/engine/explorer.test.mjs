import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-explorer-${process.pid}.mjs`);
await build({ stdin: { contents: "export { hits, streakOf, avg, implied, refLine, series, MARKET_FOR } from './src/components/pro/explorer.ts'; export { CATALOG } from './src/components/pro/research.ts';", resolveDir: process.cwd(), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const X = await import(pathToFileURL(out).href);
const out2 = join(tmpdir(), `pl-explorer2-${process.pid}.mjs`);
await build({ entryPoints: ['src/components/pro/explorer.ts'], outfile: out2, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });

test('hit rate leaves pushes out of both counts', () => {
    assert.deepEqual(X.hits([10, 12, 15, 12, 9], 12), { over: 1, under: 2, push: 2, n: 3, pct: 33 });
    assert.equal(X.hits([], 5).pct, null);
    assert.equal(X.hits([7, 7], 7).pct, null);
});
test('streak counts the latest run and skips games on the line', () => {
    assert.deepEqual(X.streakOf([5, 20, 22, 21], 19.5), { over: true, n: 3 });
    assert.deepEqual(X.streakOf([30, 10, 12, 15], 19.5), { over: false, n: 3 });
    assert.deepEqual(X.streakOf([30, 10, 20, 20], 20), { over: false, n: 1 });
    assert.equal(X.streakOf([], 3), null);
});
test('reference line is the season average rounded to a half point', () => {
    assert.equal(X.refLine([20, 21, 22]), 20.5);
    assert.equal(X.refLine([20.6, 20.6]), 20.5);
    assert.equal(X.refLine([0, 0]), 0.5);
});
test('implied chance from decimal odds', () => {
    assert.equal(X.implied(1.909), 52);
    assert.equal(X.implied(undefined), null);
    assert.equal(X.implied(1), null);
});
test('every stat with a market name exists in the catalog', () => {
    for (const [lg, m] of Object.entries(X.MARKET_FOR)) for (const id of Object.keys(m)) assert.ok(X.CATALOG[lg].some((d) => d.id === id), `${lg}:${id}`);
});
test('series skips games where the stat was not recorded', () => {
    const d = X.CATALOG.nba.find((x) => x.id === 'pra');
    const gs = [{ id: '1', s: { points: 10, totalRebounds: 5, assists: 2 } }, { id: '2', s: { points: 8 } }];
    assert.deepEqual(X.series(gs, d).map((x) => x.v), [17]);
});

const Y = await import(pathToFileURL(out).href);
test('matchup grade runs from F (toughest) to A+ (softest)', async () => {
    const { grade } = await import(pathToFileURL(out2).href);
    assert.equal(grade({ rank: 30, n: 30 }), 'A+'); assert.equal(grade({ rank: 1, n: 30 }), 'F'); assert.equal(grade({ rank: 16, n: 30 }), 'B'); assert.equal(grade(undefined), null);
});
test('rest days and defense vs position', async () => {
    const { restDays, defVsPos, teamRank, posFamily } = await import(pathToFileURL(out2).href);
    const r = restDays([{ id: 'a', date: '2026-12-01T00:30Z' }, { id: 'b', date: '2026-12-02T00:30Z' }, { id: 'c', date: '2026-12-05T00:30Z' }]);
    assert.equal(r.get('b'), 0); assert.equal(r.get('c'), 2); assert.equal(r.has('a'), false);
    assert.equal(posFamily('PF'), 'F');
    const dp = { byPos: { n: 3, teams: { AAA: { gp: 2, pos: { G: { points: 40, totalRebounds: 8, assists: 10 } } }, BBB: { gp: 2, pos: { G: { points: 50, totalRebounds: 9, assists: 12 } } }, CCC: { gp: 2, pos: { G: { points: 45, totalRebounds: 7, assists: 9 } } } } }, pace: { AAA: { pace: 98, defRtg: 110 }, BBB: { pace: 101, defRtg: 115 } } };
    const pts = Y.CATALOG.nba.find((x) => x.id === 'points'); const pra = Y.CATALOG.nba.find((x) => x.id === 'pra');
    assert.deepEqual(defVsPos(dp, pts, 'BBB', 'PG'), { value: 50, rank: 3, n: 3 });
    assert.deepEqual(defVsPos(dp, pra, 'AAA', 'G'), { value: 58, rank: 1, n: 3 });
    assert.equal(defVsPos(dp, pts, 'AAA', ''), undefined);
    assert.deepEqual(teamRank(dp, 'BBB', 'pace'), { value: 101, rank: 2, n: 2 });
});
test('new stats: fantasy score, double double, steals + blocks', () => {
    const c = (id) => Y.CATALOG.nba.find((x) => x.id === id).calc;
    const s = { points: 20, totalRebounds: 10, assists: 5, blocks: 1, steals: 2, turnovers: 3 };
    assert.equal(c('fpp')(s), 45.5); assert.equal(c('dd')(s), 1); assert.equal(c('td')(s), 0); assert.equal(c('sb')(s), 3);
    assert.equal(c('fpp')({ points: 10 }), undefined);
});

test('stat allowed to all positions together', async () => {
    const { teamAllowed } = await import(pathToFileURL(out2).href);
    const z = { points: 0 };
    const dp = { byPos: { teams: { AAA: { pos: { G: { points: 40 }, F: { points: 30 }, C: { points: 20 } } }, BBB: { pos: { G: { points: 50 }, F: { points: 30 }, C: { points: 25 } } } } } };
    const pts = Y.CATALOG.nba.find((x) => x.id === 'points');
    assert.deepEqual(teamAllowed(dp, pts, 'BBB'), { value: 105, rank: 2, n: 2 });
    assert.equal(teamAllowed(null, pts, 'BBB'), undefined); void z;
});
