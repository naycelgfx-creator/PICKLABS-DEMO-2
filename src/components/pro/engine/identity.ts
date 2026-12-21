/*
 * Matching a sportsbook's player name to a real player. A name only matches a player on one of the two teams in that
 * game, and if two players on those rosters share the name, there is no match (better no stats than the wrong player).
 */
import { normName } from './math';
export interface RosterTeam { team: string; players: { id: string; name: string }[] }
export function matchPlayer(name: string, eventTeams: string[], rosters: RosterTeam[]): string | null {
    const want = normName(name); const teams = new Set(eventTeams.map(normName));
    const hits = rosters.filter((r) => teams.has(normName(r.team))).flatMap((r) => r.players.filter((p) => normName(p.name) === want));
    const ids = [...new Set(hits.map((h) => h.id))];
    return ids.length === 1 ? ids[0] : null;
}
/** Hit rate at a line, with pushes counted separately and left out of the rate. */
export function hitRate(values: number[], line: number, side: 'over' | 'under') {
    let hits = 0, misses = 0, pushes = 0;
    for (const v of values) { if (v === line) pushes++; else if ((side === 'over') === v > line) hits++; else misses++; }
    const n = hits + misses; return { hits, misses, pushes, n, pct: n ? hits / n : null };
}
