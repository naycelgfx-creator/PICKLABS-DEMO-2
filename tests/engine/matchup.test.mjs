import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-matchup-${process.pid}.mjs`);
await build({ entryPoints: ['src/components/pro/engine/matchup.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const M = await import(pathToFileURL(out).href);

test('moneylines become win chances with the margin removed', () => {
    const [h, a] = M.noVig(-112, -106);
    assert.ok(Math.abs(h + a - 1) < 1e-12);
    assert.equal(Math.round(h * 1000), 507); // 112/212 = .52830, 106/206 = .51456, .52830 / 1.04286 = .50659
    const [f, d] = M.noVig(-400, 310);
    assert.equal(Math.round(f * 100), 77); assert.equal(Math.round(d * 100), 23);
    assert.equal(M.noVig(50, -110), null, 'odds between -100 and +100 are not American odds');
});

test('spread for each side comes from the favorite in the details text', () => {
    assert.deepEqual(M.spreads('BKN -1.5', 'BKN', 'WSH'), { home: -1.5, away: 1.5 });
    assert.deepEqual(M.spreads('LAL -10.5', 'IND', 'LAL'), { home: 10.5, away: -10.5 });
    assert.deepEqual(M.spreads('EVEN', 'A', 'B'), { home: 0, away: 0 });
    assert.deepEqual(M.spreads(undefined, 'A', 'B', -3), { home: -3, away: 3 });
    assert.deepEqual(M.spreads(undefined, 'A', 'B'), { home: null, away: null });
});

test('positions group the way box scores do', () => {
    assert.deepEqual(['C', 'PG', 'SG', 'G', 'SF', 'PF', 'F', 'G-F', 'F-C', '', undefined].map(M.posGroup), ['C', 'G', 'G', 'G', 'F', 'F', 'F', 'G', 'F', null, null]);
});

test('box cells: made-attempted gives makes, dashes give nothing', () => {
    const labels = ['MIN', 'PTS', '3PT', 'REB', 'AST'];
    assert.equal(M.boxValue(labels, ['36', '24', '2-7', '5', '3'], ['PTS', 'REB', 'AST']), 32);
    assert.equal(M.boxValue(labels, ['36', '24', '2-7', '5', '3'], ['3PT']), 2);
    assert.equal(M.boxValue(labels, ['--', '--', '--', '--', '--'], ['PTS']), null);
    assert.equal(M.boxValue(labels, ['36', '24', '2-7', '5', '3'], ['BLK']), null, 'a missing column is not zero');
});

test('season averages add up only when every part is published', () => {
    const names = ['avgPoints', 'avgRebounds', 'avgAssists'], vals = ['21.9', '5.3', '3.5'];
    assert.equal(M.seasonAvg(names, vals, ['avgPoints', 'avgRebounds', 'avgAssists']), 30.7);
    assert.equal(M.seasonAvg(names, vals, [null]), null);
    assert.equal(M.seasonAvg(names, vals, ['avgBlocks']), null);
});

test('ranks: 1 is best, ties share', () => {
    const allowed = [110, 120.5, 105, 110];
    assert.equal(M.rankOf(105, allowed, true), 1); assert.equal(M.rankOf(110, allowed, true), 2); assert.equal(M.rankOf(120.5, allowed, true), 4);
    assert.equal(M.rankOf(120.5, allowed, false), 1);
});

test('shot zones and defense grades match the iPhone app rules', () => {
    assert.equal(M.zoneOf(25, 2, false), 'rim'); assert.equal(M.zoneOf(25, 10, false), 'paint'); assert.equal(M.zoneOf(25, 18, false), 'key');
    assert.equal(M.zoneOf(5, 5, true), 'lcorner'); assert.equal(M.zoneOf(45, 5, true), 'rcorner'); assert.equal(M.zoneOf(25, 28, true), 'top3');
    assert.equal(M.zoneOf(25, 50, true), undefined, 'backcourt heaves are left out');
    const t = M.zoneTable([{ x: 25, y: 2, three: false, made: true }, { x: 25, y: 2, three: false, made: false }, { x: 5, y: 5, three: true, made: true }]);
    assert.deepEqual([t.rim.made, t.rim.att, t.rim.pct, t.lcorner.pts], [1, 2, 0.5, 3]);
    const row = (made, att) => ({ made, att, pts: 0, pct: att ? made / att : null });
    assert.equal(M.zoneGrade(row(6, 10), row(50, 100)), 'weak');
    assert.equal(M.zoneGrade(row(4, 10), row(50, 100)), 'tough');
    assert.equal(M.zoneGrade(row(5, 10), row(50, 100)), 'neutral');
    assert.equal(M.zoneGrade(row(5, 7), row(50, 100)), 'none');
});
