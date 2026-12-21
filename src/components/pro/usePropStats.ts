import { useEffect, useState } from 'react';
import { LEAGUES, loadGames, loadRoster } from './data';
import { loadAthlete, CATALOG } from './research';
import { matchPlayer, hitRate, type RosterTeam } from './engine/identity';
import type { EvRow } from './engine/scan';

/* Hit rates for player-prop rows at the sportsbook's own line, from the player's real game log. */
export const STAT: Record<string, Record<string, string>> = {
    nba: { player_points: 'points', player_rebounds: 'reb', player_assists: 'ast', player_threes: '3pm', player_points_rebounds_assists: 'pra' },
    nfl: { player_pass_yds: 'passyds', player_rush_yds: 'rushyds', player_receptions: 'rec', player_reception_yds: 'recyds' },
    nhl: { player_points: 'pts', player_shots_on_goal: 'sog', player_goals: 'g' },
};
export interface PropStat { l5: number | null; l10: number | null; szn: number | null; h2h: number | null; pushes10: number; avg10: number | null; headshot: string; jersey: string; color: string }
export function usePropStats(rows: EvRow[]) {
    const [out, setOut] = useState<Record<string, PropStat | null>>({});
    const want = rows.filter((r) => r.player && r.point != null).slice(0, 60);
    const sig = want.map((r) => r.id).join(',');
    useEffect(() => {
        if (!want.length) return; let live = true;
        (async () => {
            const rosterCache = new Map<string, RosterTeam[]>();
            for (const r of want) {
                if (out[r.id] !== undefined) continue;
                const lg = LEAGUES.find((l) => r.sport && (l.label === r.sport || l.odds.endsWith(r.sport.toLowerCase())));
                const stat = lg ? STAT[lg.id]?.[r.marketKey] : undefined; const def = lg ? CATALOG[lg.id]?.find((d) => d.id === stat) : undefined;
                if (!lg || !def) { if (live) setOut((o) => ({ ...o, [r.id]: null })); continue; }
                let rosters = rosterCache.get(lg.id);
                if (!rosters) {
                    const days = [0, 1].map((d) => { const x = new Date(); x.setDate(x.getDate() + d); return x; });
                    const games = (await Promise.all(days.map((d) => loadGames(lg, d).catch(() => [])))).flat();
                    const teams = new Map<string, string>(); for (const g of games) for (const s of [g.home, g.away]) teams.set(s.id, s.name);
                    rosters = await Promise.all([...teams].map(async ([id, name]) => ({ team: name, players: await loadRoster(lg, id).catch(() => []) })));
                    rosterCache.set(lg.id, rosters);
                }
                const id = matchPlayer(r.player!, [r.home, r.away], rosters);
                if (!id) { if (live) setOut((o) => ({ ...o, [r.id]: null })); continue; }
                try {
                    const a = await loadAthlete(lg, id);
                    const vals = a.games.flatMap((g) => { const v = def.calc(g.s); return v === undefined ? [] : [{ g, v }]; });
                    const side = r.side.toLowerCase() === 'under' ? 'under' : 'over'; const line = r.point!;
                    const pct = (xs: { v: number }[]) => hitRate(xs.map((x) => x.v), line, side).pct;
                    // Head-to-head: games against the other team in this game (matched on the game log's team code).
                    const games = await loadGames(lg, new Date(r.start)).catch(() => []);
                    const g = games.find((x) => [x.home.name, x.away.name].includes(r.home) || [x.home.name, x.away.name].includes(r.away));
                    const oppAbbr = g ? (g.home.abbr === a.team ? g.away.abbr : g.home.abbr) : '';
                    const vs = oppAbbr ? vals.filter((x) => x.g.opp === oppAbbr) : [];
                    const thisS = vals.filter((x) => x.g.season === 'this'); const l10 = vals.slice(-10);
                    const st: PropStat = { l5: pct(thisS.slice(-5)), l10: pct(l10), szn: pct(thisS), h2h: vs.length ? pct(vs) : null, pushes10: hitRate(l10.map((x) => x.v), line, side).pushes, avg10: l10.length ? l10.reduce((t, x) => t + x.v, 0) / l10.length : null, headshot: a.headshot, jersey: a.jersey, color: a.teamColor };
                    if (live) setOut((o) => ({ ...o, [r.id]: st }));
                } catch { if (live) setOut((o) => ({ ...o, [r.id]: null })); }
            }
        })();
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sig]);
    return out;
}
