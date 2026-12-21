import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvReader, zoneTally, depthOf, ZONES } from '../../api/_receiving.mjs';

const read = (text, chunks = 1) => { const rows = []; const r = csvReader((f) => rows.push(f)); const n = Math.ceil(text.length / chunks); for (let i = 0; i < text.length; i += n) r.push(text.slice(i, i + n)); r.end(); return rows; };

test('CSV reader handles quotes, doubled quotes, commas and line breaks inside quotes, in any chunking', () => {
    const text = 'a,b,c\r\n1,"x, y","he said ""hi"""\n2,"line\nbreak",\n';
    for (const k of [1, 3, 7, text.length]) assert.deepEqual(read(text, k), [['a', 'b', 'c'], ['1', 'x, y', 'he said "hi"'], ['2', 'line\nbreak', '']]);
});

test('depth bands follow air yards from the line of scrimmage', () => {
    assert.deepEqual([-3, 0, 9.9, 10, 19, 20, 55].map(depthOf), ['b', '0', '0', '10', '10', '20', '20']);
    assert.equal(ZONES.length, 12);
});

const HEAD = 'play_type,pass_attempt,sack,qb_spike,two_point_attempt,receiver_player_id,receiver_player_name,air_yards,pass_location,complete_pass,posteam,defteam,game_id,game_date';
const play = (o) => [o.type ?? 'pass', o.att ?? '1', o.sack ?? '0', '0', o.two ?? '0', o.rid ?? 'G1', 'A.Player', o.air ?? '5', o.loc ?? 'left', o.c ?? '1', o.off ?? 'LA', o.def ?? 'WAS', o.gid ?? 'g1', o.date ?? '2026-12-01'].join(',');

test('only real targets count; sacks, two-point tries and passes with no direction or air yards do not', () => {
    const t = zoneTally();
    for (const f of read([HEAD, play({}), play({ c: '0', air: '-2', loc: 'right' }), play({ sack: '1' }), play({ two: '1' }), play({ loc: 'NA' }), play({ air: 'NA' }), play({ rid: 'NA' }), play({ type: 'run' }), play({ air: '25', loc: 'middle', gid: 'g2', date: '2026-12-08', off: 'KC' })].join('\n'))) t.row(f);
    const out = t.result(2026, new Map([['G1', '123']]));
    assert.equal(out.targets, 3);
    const p = out.players['123'];
    assert.deepEqual([p.z['0-l'], p.z['b-r'], p.z['20-m']], [[1, 1], [1, 0], [1, 1]]);
    assert.equal(p.g, 2); assert.equal(p.tm, 'KC', 'team is the one from his latest game');
    assert.deepEqual(out.defenses.WSH['0-l'], [1, 1], 'WAS is spelled WSH like ESPN');
    assert.equal(out.through, '2026-12-08');
});

test('receivers without an ESPN id are left out instead of guessed', () => {
    const t = zoneTally();
    for (const f of read([HEAD, play({ rid: 'G9' })].join('\n'))) t.row(f);
    assert.deepEqual(t.result(2026, new Map()).players, {});
});

test('a changed file layout is reported, not read wrong', () => {
    const t = zoneTally();
    assert.throws(() => t.row(['play_type', 'something_else']), /missing/);
});
