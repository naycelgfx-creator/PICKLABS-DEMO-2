import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedInGame, summarize, paceAndRating, fam } from '../../api/_defense.mjs';
const names = ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST', 'TO', 'STL', 'BLK', 'OREB', 'DREB', 'PF', '+/-'];
const ath = (pos, pts, reb, ast, three) => ({ athlete: { position: { abbreviation: pos } }, stats: ['30', String(pts), '5-10', `${three}-5`, '0-0', String(reb), String(ast), '2', '1', '0', '0', '0', '1', '0'] });
const box = (a, b, ra, rb) => ({ boxscore: { players: [{ team: { abbreviation: a }, statistics: [{ names, athletes: ra }] }, { team: { abbreviation: b }, statistics: [{ names, athletes: rb }] }] } });

test('position families', () => { assert.equal(fam('PG'), 'G'); assert.equal(fam('SF'), 'F'); assert.equal(fam('C'), 'C'); assert.equal(fam(''), ''); });
test('a team is charged with what the other team scored, by position', () => {
    const g = allowedInGame(box('AAA', 'BBB', [ath('G', 20, 3, 5, 2), ath('C', 10, 12, 1, 0)], [ath('G', 30, 4, 8, 4), ath('G', 5, 1, 1, 1), { athlete: { position: { abbreviation: 'F' } }, didNotPlay: true, stats: [] }]));
    assert.equal(g.AAA.opp, 'BBB'); assert.equal(g.AAA.pos.G.points, 35); assert.equal(g.AAA.pos.G.threePointFieldGoalsMade, 5); assert.equal(g.AAA.pos.F.points, 0);
    assert.equal(g.BBB.pos.C.totalRebounds, 12); assert.equal(g.BBB.pos.G.assists, 5);
});
test('per-game averages and ranks (1 allows the fewest)', () => {
    const g1 = allowedInGame(box('AAA', 'BBB', [ath('G', 20, 0, 0, 0)], [ath('G', 30, 0, 0, 0)]));
    const g2 = allowedInGame(box('AAA', 'CCC', [ath('G', 10, 0, 0, 0)], [ath('G', 40, 0, 0, 0)]));
    const s = summarize([g1, g2]);
    assert.equal(s.teams.AAA.gp, 2); assert.equal(s.teams.AAA.pos.G.points, 35);
    assert.equal(s.rank.CCC.G.points, 1); assert.equal(s.rank.AAA.G.points, 3); assert.equal(s.n, 3);
});
test('a box score without two teams is skipped', () => { assert.equal(allowedInGame({}), null); });
test('pace and defensive rating', () => {
    const r = paceAndRating({ fga: 88, oreb: 10, tov: 14, fta: 22 }, 112);
    assert.equal(r.pace, 101.7); assert.equal(r.defRtg, 110.1);
    assert.equal(paceAndRating({ fga: NaN, oreb: 1, tov: 1, fta: 1 }, 100), null);
});
