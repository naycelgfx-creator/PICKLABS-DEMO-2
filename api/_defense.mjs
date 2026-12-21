// Pure helpers for /api/defense (tested in tests/engine/defense.test.mjs).
// Defense by position: what each NBA team allowed to guards, forwards and centers per game, counted from real box scores.
// Pace and defensive rating: estimated from each team's own season averages (possessions = FGA - OREB + TOV + 0.44 x FTA).

export const STATS = ['points', 'totalRebounds', 'assists', 'threePointFieldGoalsMade', 'steals', 'blocks', 'turnovers'];
export const fam = (p) => (/C/.test(p) ? 'C' : /F/.test(p) ? 'F' : /G/.test(p) ? 'G' : '');

function num(v) { const x = Number(String(v ?? '').replace(/[^0-9.-]/g, '')); return Number.isFinite(x) ? x : 0; }
/** One game's box score -> { teamAbbr: { opp, pos: { G: {points,...}, F: {...}, C: {...} } } } of what each team ALLOWED. */
export function allowedInGame(summary) {
  const teams = Array.isArray(summary?.boxscore?.players) ? summary.boxscore.players : [];
  if (teams.length !== 2) return null;
  const scored = teams.map((t) => {
    const st = t.statistics?.[0] ?? {}; const names = st.names ?? st.labels ?? [];
    const col = (k) => names.indexOf(k);
    const by = { G: zero(), F: zero(), C: zero() };
    for (const a of st.athletes ?? []) {
      if (a.didNotPlay || !Array.isArray(a.stats) || !a.stats.length) continue;
      const f = fam(a.athlete?.position?.abbreviation ?? ''); if (!f) continue;
      const s = a.stats;
      by[f].points += num(s[col('PTS')]); by[f].totalRebounds += num(s[col('REB')]); by[f].assists += num(s[col('AST')]);
      by[f].threePointFieldGoalsMade += num(String(s[col('3PT')] ?? '').split('-')[0]); by[f].steals += num(s[col('STL')]);
      by[f].blocks += num(s[col('BLK')]); by[f].turnovers += num(s[col('TO')]);
    }
    return { abbr: String(t.team?.abbreviation ?? ''), by };
  });
  if (!scored[0].abbr || !scored[1].abbr) return null;
  return { [scored[0].abbr]: { opp: scored[1].abbr, pos: scored[1].by }, [scored[1].abbr]: { opp: scored[0].abbr, pos: scored[0].by } };
}
function zero() { return Object.fromEntries(STATS.map((k) => [k, 0])); }

/** Sum games into per-game averages and ranks (rank 1 = allows the fewest; highest rank = allows the most). */
export function summarize(games) {
  const acc = {};
  for (const g of games) for (const [abbr, v] of Object.entries(g)) {
    const a = acc[abbr] ??= { gp: 0, pos: { G: zero(), F: zero(), C: zero() } };
    a.gp++;
    for (const f of ['G', 'F', 'C']) for (const k of STATS) a.pos[f][k] += v.pos[f][k];
  }
  const teams = {};
  for (const [abbr, a] of Object.entries(acc)) teams[abbr] = { gp: a.gp, pos: Object.fromEntries(['G', 'F', 'C'].map((f) => [f, Object.fromEntries(STATS.map((k) => [k, a.pos[f][k] / a.gp]))])) };
  const rank = {};
  for (const f of ['G', 'F', 'C']) for (const k of STATS) {
    const order = Object.keys(teams).sort((x, y) => teams[x].pos[f][k] - teams[y].pos[f][k]);
    order.forEach((abbr, i) => { ((rank[abbr] ??= {})[f] ??= {})[k] = i + 1; });
  }
  return { teams, rank, n: Object.keys(teams).length };
}

/** Possessions a game and defensive rating from a team's season averages and points allowed a game. */
export function paceAndRating(avg, allowed) {
  const poss = avg.fga - avg.oreb + avg.tov + 0.44 * avg.fta;
  if (!(poss > 0)) return null;
  return { pace: Math.round(poss * 10) / 10, defRtg: Number.isFinite(allowed) ? Math.round((allowed / poss) * 1000) / 10 : null };
}
