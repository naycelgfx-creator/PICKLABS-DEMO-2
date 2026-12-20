import { useEffect, useState } from 'react';

/*
 * Real player data for the homepage: name, photo, team and this season's game log, from the public
 * sports feed through the site's own relay (/api/espn). Nothing here is made up: if a request fails,
 * the scene shows a dash instead of a number.
 */

export interface Game { date: string; opp: string; atVs: string; pts: number; reb: number; ast: number; fg3: number; stl: number; blk: number; min: number }
export interface Player { id: string; name: string; short: string; headshot: string; team: string; teamLogo: string; games: Game[] }

/** Players shown on the homepage (NBA). */
export const HOME_PLAYERS = ['3934672', '4065648', '3112335', '1966', '3975', '4066261'];

const BASE = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/';
const relay = (u: string) => `/api/espn?u=${encodeURIComponent(u)}`;
const cache = new Map<string, Promise<Player>>();

async function getJson(u: string) {
    const r = await fetch(relay(u), { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
}

function parseLog(p: { names?: string[]; events?: Record<string, { gameDate?: string; atVs?: string; opponent?: { abbreviation?: string } }>; seasonTypes?: { displayName?: string; categories?: { events?: { eventId: string | number; stats?: string[] }[] }[] }[] }): Game[] {
    const names = p.names ?? [];
    const iP = names.indexOf('points'), iR = names.indexOf('totalRebounds'), iA = names.indexOf('assists');
    const i3 = names.indexOf('threePointFieldGoalsMade-threePointFieldGoalsAttempted'), iS = names.indexOf('steals'), iB = names.indexOf('blocks'), iM = names.indexOf('minutes');
    const n0 = (v: string | undefined) => { const x = Number(String(v ?? '').split('-')[0]); return Number.isFinite(x) ? x : 0; };
    const seen = new Set<string>(); const out: Game[] = [];
    for (const st of p.seasonTypes ?? []) {
        if (!/regular/i.test(st.displayName ?? '')) continue;
        for (const c of st.categories ?? []) for (const e of c.events ?? []) {
            const id = String(e.eventId); if (seen.has(id)) continue; seen.add(id);
            const m = p.events?.[id] ?? {}; const s = e.stats ?? [];
            const pts = Number(s[iP]), reb = Number(s[iR]), ast = Number(s[iA]);
            if (!m.gameDate || !Number.isFinite(pts)) continue;
            out.push({ date: m.gameDate, opp: m.opponent?.abbreviation ?? '', atVs: m.atVs ?? '', pts, reb, ast, fg3: n0(s[i3]), stl: n0(s[iS]), blk: n0(s[iB]), min: n0(s[iM]) });
        }
    }
    return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function loadPlayer(id: string): Promise<Player> {
    let p = cache.get(id);
    if (!p) {
        p = (async () => {
            const [info, log] = await Promise.all([getJson(BASE + id), getJson(BASE + id + '/gamelog')]);
            const a = info?.athlete ?? {};
            const team = a.team ?? {};
            const games = parseLog(log);
            if (!games.length) throw new Error('No games yet');
            return {
                id, name: a.displayName ?? '', short: a.shortName ?? a.displayName ?? '',
                headshot: a.headshot?.href ?? `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`,
                team: team.abbreviation ?? '', teamLogo: team.logos?.[0]?.href ?? team.logo ?? '', games,
            };
        })();
        p.catch(() => cache.delete(id));
        cache.set(id, p);
    }
    return p;
}

/** Loads the players once `go` is true. Missing players are simply left out. */
export function usePlayers(ids: string[], go: boolean) {
    const [list, setList] = useState<Player[] | null>(null);
    const [failed, setFailed] = useState(false);
    const key = ids.join(',');
    useEffect(() => {
        if (!go) return;
        let live = true;
        Promise.allSettled(key.split(',').map(loadPlayer)).then((r) => {
            if (!live) return;
            const ok = r.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));
            setList(ok); setFailed(ok.length === 0);
        });
        return () => { live = false; };
    }, [key, go]);
    return { list, failed };
}

/** The line used on the homepage: his season points average, as a half-point line. */
export function seasonLine(games: Game[], stat: 'pts' | 'reb' | 'ast' = 'pts') {
    const avg = games.reduce((s, g) => s + g[stat], 0) / games.length;
    return Math.floor(avg) + 0.5 <= avg ? Math.floor(avg) + 0.5 : Math.floor(avg) - 0.5;
}
export function hitRate(games: Game[], line: number, n?: number, stat: 'pts' | 'reb' | 'ast' = 'pts') {
    const g = n ? games.slice(-n) : games;
    if (!g.length) return undefined;
    const hits = g.filter((x) => x[stat] > line).length;
    return { pct: Math.round((hits / g.length) * 100), hits, n: g.length };
}
export const teamLogo = (abbr: string) => abbr ? `https://a.espncdn.com/i/teamlogos/nba/500/${abbr.toLowerCase()}.png` : '';
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
