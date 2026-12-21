import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-explorer-${process.pid}.mjs`);
await build({ stdin: { contents: "export { hits, streakOf, avg, implied, refLine, series, MARKET_FOR } from './src/components/pro/explorer.ts'; export { CATALOG } from './src/components/pro/research.ts';", resolveDir: process.cwd(), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const X = await import(pathToFileURL(out).href);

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
