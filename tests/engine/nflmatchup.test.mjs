import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameTally, matchupSlice } from '../../api/_receiving.mjs';

const H = ['play_type', 'pass_attempt', 'rush_attempt', 'sack', 'qb_spike', 'qb_kneel', 'two_point_attempt', 'receiver_player_id', 'receiver_player_name', 'rusher_player_id', 'rusher_player_name',
    'passer_player_id', 'passer_player_name', 'posteam', 'defteam', 'game_id', 'game_date', 'passing_yards', 'rushing_yards', 'receiving_yards', 'complete_pass', 'pass_touchdown', 'rush_touchdown', 'interception'];
const row = (o) => H.map((k) => String(o[k] ?? (k.endsWith('_id') || k.endsWith('_name') ? 'NA' : '0')));
const base = { posteam: 'CHI', defteam: 'GB', game_id: 'g1', game_date: '2026-12-01' };
function build(rows) {
    const t = gameTally(); t.row(H); for (const r of rows) t.row(row({ ...base, ...r }));
    const espn = new Map([['qb1', '10'], ['rb1', '20'], ['wr1', '30']]), pos = new Map([['qb1', 'QB'], ['rb1', 'RB'], ['wr1', 'WR']]);
    return t.result(2026, espn, pos);
}
const plays = [
    { play_type: 'pass', pass_attempt: 1, passer_player_id: 'qb1', passer_player_name: 'Q', receiver_player_id: 'wr1', receiver_player_name: 'W', complete_pass: 1, passing_yards: 20, receiving_yards: 20, pass_touchdown: 1 },
    { play_type: 'pass', pass_attempt: 1, passer_player_id: 'qb1', receiver_player_id: 'rb1', complete_pass: 0 },
    { play_type: 'pass', pass_attempt: 1, sack: 1, passer_player_id: 'qb1' },
    { play_type: 'run', rush_attempt: 1, rusher_player_id: 'rb1', rusher_player_name: 'R', rushing_yards: 7 },
    { play_type: 'run', rush_attempt: 1, rusher_player_id: 'qb1', qb_kneel: 1, rushing_yards: -1 },
    { play_type: 'pass', pass_attempt: 1, two_point_attempt: 1, receiver_player_id: 'wr1', complete_pass: 1 },
];

test('pass/run split counts sacks as dropbacks and leaves out kneels and two-point tries', () => {
    const s = matchupSlice(build(plays), 'CHI', 'GB');
    assert.equal(s.usage.pass, 3); assert.equal(s.usage.run, 1);
    const rb = s.usage.players.find((p) => p.id === '20'), wr = s.usage.players.find((p) => p.id === '30');
    assert.equal(rb.ra, 1); assert.equal(rb.ry, 7); assert.equal(rb.tg, 1); assert.equal(rb.rec, 0);
    assert.equal(wr.tg, 1); assert.equal(wr.rec, 1); assert.equal(wr.recyd, 20);
});

test('defense allowed totals by position, with sacks', () => {
    const d = matchupSlice(build(plays), 'CHI', 'GB').defense.GB;
    assert.equal(d.g, 1); assert.equal(d.sacks, 1);
    assert.equal(d.all.pyd, 20); assert.equal(d.all.cmp, 1); assert.equal(d.all.att, 2); assert.equal(d.all.ptd, 1);
    assert.equal(d.by.WR.recyd, 20); assert.equal(d.by.RB.ry, 7); assert.equal(d.by.QB.ry, 0);
});

test('lines against the defense carry each player season average', () => {
    const s = matchupSlice(build([...plays, { game_id: 'g2', game_date: '2026-12-08', defteam: 'DET', play_type: 'run', rush_attempt: 1, rusher_player_id: 'rb1', rushing_yards: 13 }]), 'CHI', 'GB');
    const rb = s.vs.find((v) => v.id === '20');
    assert.equal(rb.s.ry, 7); assert.equal(rb.gp, 2); assert.equal(rb.avg.ry, 10);
    assert.equal(s.vsGames, 1);
});

test('air yards, deep throws, dropbacks and pass rate over expected are counted when the file has them', () => {
    const H2 = [...H, 'air_yards', 'qb_dropback', 'pass_oe', 'passer_id'];
    const r2 = (o) => H2.map((k) => String(o[k] ?? (k.endsWith('_id') || k.endsWith('_name') ? 'NA' : '0')));
    const t = gameTally(); t.row(H2);
    const qb = { passer_player_id: 'qb1', passer_id: 'qb1', passer_player_name: 'Q', qb_dropback: 1 };
    t.row(r2({ ...base, ...qb, play_type: 'pass', pass_attempt: 1, receiver_player_id: 'wr1', complete_pass: 1, passing_yards: 30, receiving_yards: 30, air_yards: 25, pass_oe: 20 }));
    t.row(r2({ ...base, ...qb, play_type: 'pass', pass_attempt: 1, receiver_player_id: 'wr1', air_yards: 5, pass_oe: -10 }));
    t.row(r2({ ...base, ...qb, play_type: 'pass', pass_attempt: 1, sack: 1, air_yards: 'NA', pass_oe: 30 }));          // sack: a dropback, no air yards
    t.row(r2({ ...base, play_type: 'run', rush_attempt: 1, rusher_player_id: 'rb1', rushing_yards: 4, pass_oe: 'NA' })); // no pass_oe: left out
    const m = t.result(2026, new Map([['qb1', '10'], ['wr1', '30'], ['rb1', '20']]), new Map([['qb1', 'QB'], ['wr1', 'WR'], ['rb1', 'RB']]));
    const s = matchupSlice(m, 'CHI', 'GB');
    const q = s.usage.players.find((p) => p.id === '10').s;
    assert.deepEqual([q.att, q.ay, q.ayn, q.dp, q.db], [2, 30, 2, 1, 3]);
    const w = s.usage.players.find((p) => p.id === '30').s;
    assert.deepEqual([w.tg, w.ay, w.ayn, w.dp], [2, 30, 2, 1]);
    assert.equal(s.usage.proe, 13.3);           // (20 - 10 + 30) / 3
    assert.equal(s.defense.GB.proe, 13.3);
    assert.equal(s.defense.GB.by.QB.db, 3);
});

test('league list keeps only regulars at each position', async () => {
    const { leagueOf } = await import('../../api/_receiving.mjs');
    const t = gameTally(); t.row(H);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) t.row(row({ ...base, game_id: `g${i}`, play_type: 'pass', pass_attempt: 1, passer_player_id: 'qb1', receiver_player_id: 'wr1' }));
    const m = t.result(2026, new Map(), new Map([['qb1', 'QB'], ['wr1', 'WR']]));
    const L = leagueOf(m);
    assert.equal(L.players.WR.length, 1);       // 20 targets in 5 games
    assert.equal(L.players.QB.length, 0);       // 20 throws: under 60
    assert.equal(L.players.WR[0].s.tg, 20);
});
