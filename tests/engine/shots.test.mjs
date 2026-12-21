import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-shots-${process.pid}.mjs`);
await build({ entryPoints: ['src/components/pro/shots.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const S = await import(pathToFileURL(out).href);
// Shapes copied from a real ESPN NBA summary (event 401910145): play text, type, coordinate, participants.
const play = (text, type, x, y, made, value, ids) => ({ shootingPlay: true, text, type: { text: type }, coordinate: { x, y }, scoringPlay: made, scoreValue: value, participants: ids.map((id) => ({ athlete: { id } })) });
const raw = {
    header: { competitions: [{ date: '2026-12-19T00:30Z', competitors: [{ homeAway: 'home', team: { id: '22', abbreviation: 'POR' } }, { homeAway: 'away', team: { id: '30', abbreviation: 'CHA' } }] }] },
    boxscore: { players: [{ team: { id: '22', abbreviation: 'POR' }, statistics: [{ names: ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST', 'TO', 'STL', 'BLK', 'OREB', 'DREB', 'PF', '+/-'], athletes: [{ athlete: { id: '4431736', displayName: 'Toumani Camara', shortName: 'T. Camara', position: { abbreviation: 'F' } }, stats: ['39', '23', '8-15', '7-14', '0-0', '3', '2', '3', '2', '0', '1', '2', '3', '+4'] }] }] }] },
    plays: [
        play('Toumani Camara makes 26-foot three point jumper (Deni Avdija assists)', 'Jump Shot', 11, 23, true, 3, ['4431736', '4683021']),
        play('Toumani Camara makes 24-foot three point jumper', 'Jump Shot', 2, 5, true, 3, ['4431736']),
        play('Toumani Camara misses 1-foot two point shot', 'Driving Finger Roll Layup', 25, 1, false, 0, ['4431736']),
        play('Toumani Camara makes 17-foot pullup jump shot', 'Pullup Jump Shot', 34, 14, true, 2, ['4431736']),
        play('Toumani Camara makes free throw 1 of 2', 'Free Throw - 1 of 2', -214748340, -214748365, true, 1, ['4431736']),
        play('Brandon Miller makes 1-foot two point shot', 'Driving Finger Roll Layup', 25, 1, true, 2, ['4433287']),
    ],
};
const sum = S.toSummary('401910145', raw);

test('box-score columns map to the game-log stat names', () => {
    const b = sum.box[0];
    assert.equal(b.min, 39); assert.equal(b.s.points, 23); assert.equal(b.s.threePointFieldGoalsMade, 7); assert.equal(b.s.totalRebounds, 3); assert.equal(b.team, 'POR');
});
test('shots keep shooter, team, made, three and free throws', () => {
    const mine = sum.shots.filter((s) => s.player === '4431736');
    assert.equal(mine.length, 5);
    assert.equal(mine.filter((s) => s.freeThrow).length, 1);
    assert.equal(mine.filter((s) => s.three).length, 2);
    assert.equal(mine[0].assisted, true);
    assert.equal(sum.shots.find((s) => s.player === '4433287').team, '', 'shooter not in the box score has no team');
});
test('zones: corner and above-the-break threes, restricted area, mid-range', () => {
    const mine = sum.shots.filter((s) => s.player === '4431736');
    assert.deepEqual(mine.map((s) => S.zoneOf(s)), ['ab3', 'lc3', 'ra', 'mid', null]);
    const t = S.zoneTable(mine);
    assert.equal(t.fga, 4);
    assert.equal(t.rows.find((r) => r.id === 'ra').pct, 0);
    assert.equal(t.rows.find((r) => r.id === 'lc3').share, 25);
});
test('shot types from the descriptions', () => {
    const mine = sum.shots.filter((s) => s.player === '4431736');
    assert.deepEqual(mine.map((s) => S.kindOf(s)), ['cs', 'other', 'close', 'pull', null]);
});
test('scoring adds up made shots and free throws', () => {
    const s = S.scoring(sum.shots.filter((x) => x.player === '4431736'), 1);
    assert.equal(s.total, 9);
    assert.deepEqual(s.rows.map((r) => r.p), [6, 0, 2, 1]);
    assert.equal(s.assistedPct, 33);
});
test('positions match by family', () => {
    assert.equal(S.samePos('PF', 'F'), true); assert.equal(S.samePos('C', 'F'), false); assert.equal(S.samePos('', 'G'), false);
});
test('shots against a team leave out its own players', () => {
    assert.equal(S.shotsAgainst([sum], 'POR').length, 0);
    assert.equal(S.shotsAgainst([sum], 'CHA').length, 5);
});
test('usage rate uses the team totals from the same box score', () => {
    const b = (id, team, min, fga, fta, to) => ({ id, teamId: team, min, s: { minutes: min, fieldGoalsAttempted: fga, freeThrowsAttempted: fta, turnovers: to } });
    const sums = [{ box: [b('1', 'A', 40, 20, 5, 3), b('2', 'A', 40, 15, 0, 2), b('3', 'A', 40, 15, 0, 2), b('4', 'A', 40, 15, 0, 2), b('5', 'A', 40, 15, 0, 2), b('9', 'B', 48, 30, 0, 0)] }];
    // 100 * (25.2 * (200 / 5)) / (40 * (80 + 2.2 + 11)) = 27.0
    assert.equal(S.usageRate(sums, '1'), 27);
    assert.equal(S.usageRate(sums, 'x'), null);
});
