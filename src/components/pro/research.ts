/*
 * Player research for any league with public game logs (NBA, NFL, NHL): this season and last season,
 * every stat the feed records, plus a few combined stats. Nothing is estimated.
 */
import type { League, Game as SlateGame } from './data';

export interface LogGame { id: string; date: string; opp: string; atVs: string; season: 'this' | 'last'; s: Record<string, number>; res?: 'W' | 'L'; sc?: [number, number] }
export interface Athlete { id: string; name: string; short: string; pos: string; jersey: string; headshot: string; team: string; teamName: string; teamColor: string; teamLogo: string; games: LogGame[]; seasonLabel: string }

const relay = (u: string) => `/api/espn?u=${encodeURIComponent(u)}`;
async function getJson(u: string) { const r = await fetch(relay(u), { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(`The sports feed answered ${r.status}`); return r.json(); }

type Raw = { names?: string[]; events?: Record<string, { gameDate?: string; atVs?: string; gameResult?: string; score?: string; opponent?: { abbreviation?: string } }>; seasonTypes?: { displayName?: string; categories?: { events?: { eventId: string | number; stats?: string[] }[] }[] }[] };
export function parse(raw: Raw, season: 'this' | 'last'): LogGame[] {
    const names = raw.names ?? []; const seen = new Set<string>(); const out: LogGame[] = [];
    for (const st of raw.seasonTypes ?? []) {
        if (!/regular/i.test(st.displayName ?? '')) continue;
        for (const c of st.categories ?? []) for (const e of c.events ?? []) {
            const id = String(e.eventId); if (seen.has(id)) continue; seen.add(id);
            const m = raw.events?.[id]; if (!m?.gameDate) continue;
            const s: Record<string, number> = {};
            names.forEach((n, i) => {
                const v = String(e.stats?.[i] ?? '');
                // "made-attempted" style columns become two stats.
                const parts = n.split(/[-/]/); const vals = v.split(/[-/]/);
                if (parts.length === 2 && vals.length === 2) { s[parts[0]] = Number(vals[0]); s[parts[1]] = Number(vals[1]); }
                else { const x = Number(v.replace(/[^0-9.-]/g, '')); if (v !== '' && Number.isFinite(x)) s[n] = x; }
            });
            const res = m.gameResult === 'W' || m.gameResult === 'L' ? m.gameResult : undefined;
            // Final score as ESPN writes it ("112-105"); kept only when it reads cleanly.
            const sm = /^(\d+)-(\d+)/.exec(String(m.score ?? '').trim());
            const sc: [number, number] | undefined = sm ? [Number(sm[1]), Number(sm[2])] : undefined;
            out.push({ id, date: m.gameDate, opp: m.opponent?.abbreviation ?? '', atVs: m.atVs ?? '', season, s, ...(res ? { res } : {}), ...(sc ? { sc } : {}) });
        }
    }
    return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

const cache = new Map<string, Promise<Athlete>>();
export function loadAthlete(lg: League, id: string): Promise<Athlete> {
    const key = lg.id + id; let p = cache.get(key);
    if (!p) {
        p = (async () => {
            const base = `https://site.web.api.espn.com/apis/common/v3/sports/${lg.path}/athletes/${id}`;
            const [info, log] = await Promise.all([getJson(base), getJson(base + '/gamelog')]);
            const label: string = (log.seasonTypes ?? []).find((s: { displayName?: string }) => /regular/i.test(s.displayName ?? ''))?.displayName ?? '';
            const y = label.match(/(\d{4})(-\d{2})?/);
            const prevParam = y ? (y[2] ? y[1] : String(Number(y[1]) - 1)) : '';
            const prev = prevParam ? await getJson(`${base}/gamelog?season=${prevParam}`).catch(() => ({})) : {};
            const a = info?.athlete ?? {}; const t = a.team ?? {};
            const games = [...parse(prev, 'last'), ...parse(log, 'this')];
            return {
                id, name: a.displayName ?? '', short: a.shortName ?? a.displayName ?? '', pos: a.position?.abbreviation ?? '', jersey: a.jersey ?? '',
                headshot: a.headshot?.href ?? '', team: t.abbreviation ?? '', teamName: t.displayName ?? '', teamColor: t.color ? `#${t.color}` : '#3a3f4d',
                teamLogo: t.logos?.[0]?.href ?? t.logo ?? '', games, seasonLabel: label.replace(/ Regular Season/i, ''),
            };
        })();
        p.catch(() => cache.delete(key)); cache.set(key, p);
    }
    return p;
}

/* ---------- Stats each league's feed records ---------- */
export interface StatDef { id: string; label: string; long: string; calc: (s: Record<string, number>) => number | undefined }
const one = (k: string) => (s: Record<string, number>) => s[k];
/** How many of points, rebounds, assists, steals and blocks reached 10. */
const tens = (s: Record<string, number>) => (['points', 'totalRebounds', 'assists'].some((k) => s[k] === undefined) ? undefined : ['points', 'totalRebounds', 'assists', 'steals', 'blocks'].filter((k) => (s[k] ?? 0) >= 10).length);
const sum = (...k: string[]) => (s: Record<string, number>) => (k.some((x) => s[x] === undefined) ? undefined : k.reduce((t, x) => t + s[x], 0));
export const CATALOG: Record<string, StatDef[]> = {
    nba: [
        { id: 'points', label: 'PTS', long: 'Points', calc: one('points') }, { id: 'reb', label: 'REB', long: 'Rebounds', calc: one('totalRebounds') },
        { id: 'ast', label: 'AST', long: 'Assists', calc: one('assists') }, { id: '3pm', label: '3PM', long: 'Threes made', calc: one('threePointFieldGoalsMade') },
        { id: 'pra', label: 'PRA', long: 'Pts + Reb + Ast', calc: sum('points', 'totalRebounds', 'assists') }, { id: 'pr', label: 'PR', long: 'Pts + Reb', calc: sum('points', 'totalRebounds') },
        { id: 'pa', label: 'PA', long: 'Pts + Ast', calc: sum('points', 'assists') }, { id: 'ra', label: 'RA', long: 'Reb + Ast', calc: sum('totalRebounds', 'assists') },
        { id: 'stl', label: 'STL', long: 'Steals', calc: one('steals') }, { id: 'blk', label: 'BLK', long: 'Blocks', calc: one('blocks') },
        { id: 'sb', label: 'STL+BLK', long: 'Steals + Blocks', calc: sum('steals', 'blocks') },
        { id: 'tov', label: 'TOV', long: 'Turnovers', calc: one('turnovers') },
        { id: 'fta', label: 'FTA', long: 'Free throws attempted', calc: one('freeThrowsAttempted') },
        { id: 'fga', label: 'FGA', long: 'Shots attempted', calc: one('fieldGoalsAttempted') },
        // PrizePicks' published NBA scoring: point 1, rebound 1.2, assist 1.5, block 3, steal 3, turnover -1.
        { id: 'fpp', label: 'FANTASY', long: 'Fantasy score (PrizePicks)', calc: (s) => (['points', 'totalRebounds', 'assists', 'blocks', 'steals', 'turnovers'].some((k) => s[k] === undefined) ? undefined : Math.round((s.points + 1.2 * s.totalRebounds + 1.5 * s.assists + 3 * s.blocks + 3 * s.steals - s.turnovers) * 10) / 10) },
        { id: 'dd', label: 'DD', long: 'Double double', calc: (s) => tens(s) === undefined ? undefined : (tens(s)! >= 2 ? 1 : 0) },
        { id: 'td', label: 'TD', long: 'Triple double', calc: (s) => tens(s) === undefined ? undefined : (tens(s)! >= 3 ? 1 : 0) },
    ],
    nfl: [
        { id: 'passyds', label: 'PASS YDS', long: 'Passing yards', calc: one('passingYards') }, { id: 'passtd', label: 'PASS TD', long: 'Passing TDs', calc: one('passingTouchdowns') },
        { id: 'comp', label: 'COMP', long: 'Completions', calc: one('completions') }, { id: 'patt', label: 'PASS ATT', long: 'Pass attempts', calc: one('passingAttempts') },
        { id: 'int', label: 'INT', long: 'Interceptions thrown', calc: one('interceptions') },
        { id: 'rec', label: 'REC', long: 'Receptions', calc: one('receptions') }, { id: 'recyds', label: 'REC YDS', long: 'Receiving yards', calc: one('receivingYards') },
        { id: 'tar', label: 'TAR', long: 'Targets', calc: one('receivingTargets') }, { id: 'lngrec', label: 'LNG REC', long: 'Longest reception', calc: one('longReception') },
        { id: 'rushyds', label: 'RUSH YDS', long: 'Rushing yards', calc: one('rushingYards') }, { id: 'rushatt', label: 'RUSH ATT', long: 'Rush attempts', calc: one('rushingAttempts') },
        { id: 'lngrush', label: 'LNG RUSH', long: 'Longest rush', calc: one('longRushing') },
        { id: 'rryds', label: 'RUSH+REC YDS', long: 'Rush + rec yards', calc: sum('rushingYards', 'receivingYards') },
        { id: 'pryds', label: 'PASS+RUSH YDS', long: 'Pass + rush yards', calc: sum('passingYards', 'rushingYards') },
        { id: 'tds', label: 'TDS', long: 'Rush + rec TDs', calc: (s) => (s.rushingTouchdowns === undefined && s.receivingTouchdowns === undefined ? undefined : (s.rushingTouchdowns ?? 0) + (s.receivingTouchdowns ?? 0)) },
    ],
    nhl: [
        { id: 'sog', label: 'SOG', long: 'Shots on goal', calc: one('shotsTotal') }, { id: 'pts', label: 'PTS', long: 'Points', calc: one('points') },
        { id: 'g', label: 'G', long: 'Goals', calc: one('goals') }, { id: 'a', label: 'A', long: 'Assists', calc: one('assists') },
        { id: 'ppp', label: 'PPP', long: 'Power-play points', calc: sum('powerPlayGoals', 'powerPlayAssists') },
    ],
};
export const statsFor = (lg: League, a: Athlete) => (CATALOG[lg.id] ?? []).filter((d) => {
    const v = a.games.filter((g) => g.season === 'this').map((g) => d.calc(g.s)).filter((x) => x !== undefined) as number[];
    return v.length > 0 && v.some((x) => x > 0);
});
export const values = (a: Athlete, d: StatDef, gs = a.games) => gs.flatMap((g) => { const v = d.calc(g.s); return v === undefined ? [] : [{ g, v }]; });
export function halfLine(xs: number[]) { if (!xs.length) return 0.5; const avg = xs.reduce((a, b) => a + b, 0) / xs.length; const f = Math.floor(avg); return avg - f >= 0.5 ? f + 0.5 : Math.max(0.5, f - 0.5); }
export const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** The players worth a look on a slate: leaders the feed names for each team (team or game level). */
export async function slateLeaders(lg: League, games: SlateGame[]) {
    void lg;
    const out: { id: string; name: string; stat: string; game: SlateGame }[] = [];
    for (const g of games) for (const sd of [g.away, g.home]) for (const l of sd.leaders) if (!out.some((x) => x.id === l.id)) out.push({ id: l.id, name: l.name, stat: l.stat, game: g });
    return out;
}
