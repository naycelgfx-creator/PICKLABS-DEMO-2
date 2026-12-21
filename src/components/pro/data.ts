/*
 * Data for the PickLabs Pro screens.
 * - Schedules, records and player game logs come from the public sports feed through the site's relay.
 * - Sportsbook prices come only from the visitor's own The Odds API key, kept in this browser tab
 *   (sessionStorage). Nothing is invented: when a number can't be loaded the screen says so.
 */
import { loadPlayer, type Player } from '../landing/realData';
import { scoped } from '../../lib/profile';

export interface League { id: string; label: string; path: string; odds: string; logo: string; props?: boolean; groups?: string }
export const LEAGUES: League[] = [
    { id: 'nba', label: 'NBA', logo: '/leagues/nba.png', path: 'basketball/nba', odds: 'basketball_nba', props: true },
    { id: 'nfl', label: 'NFL', logo: '/leagues/nfl.png', path: 'football/nfl', odds: 'americanfootball_nfl' },
    { id: 'ncaaf', label: 'NCAAF', logo: '/leagues/ncaaf.png', path: 'football/college-football', odds: 'americanfootball_ncaaf', groups: '80' },
    { id: 'ncaab', label: 'NCAAMB', logo: '/leagues/ncaab.png', path: 'basketball/mens-college-basketball', odds: 'basketball_ncaab', groups: '50' },
    { id: 'nhl', label: 'NHL', logo: '/leagues/nhl.png', path: 'hockey/nhl', odds: 'icehockey_nhl' },
    { id: 'mlb', label: 'MLB', logo: '/leagues/mlb.png', path: 'baseball/mlb', odds: 'baseball_mlb' },
    { id: 'soccer', label: 'Soccer', logo: '/leagues/epl.png', path: 'soccer/eng.1', odds: 'soccer_epl' },
];

const relay = (u: string) => `/api/espn?u=${encodeURIComponent(u)}`;
export async function getJson(u: string) {
    const r = await fetch(relay(u), { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`The sports feed answered ${r.status}`);
    return r.json();
}

export interface Side { id: string; abbr: string; name: string; logo: string; record: string; homeRec: string; roadRec: string; score: string; home: boolean; leaders: { stat: string; id: string; name: string; value: string; jersey?: string }[]; color: string; alt?: string }
export interface Game { id: string; date: string; state: 'pre' | 'in' | 'post'; detail: string; away: Side; home: Side }

const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
export { ymd };

/* eslint-disable @typescript-eslint/no-explicit-any -- the feed's JSON is loosely shaped; every field below is read with a fallback. */
const sched = new Map<string, Promise<Game[]>>();
export function loadGames(lg: League, day: Date): Promise<Game[]> {
    const key = lg.id + ymd(day);
    let p = sched.get(key);
    if (!p) {
        const q = new URLSearchParams({ dates: ymd(day), ...(lg.groups ? { groups: lg.groups, limit: '300' } : {}) });
        p = getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/scoreboard?${q}`).then((s) =>
            (s.events ?? []).map((e: any): Game => {
                const c = e.competitions?.[0] ?? {};
                const side = (k: any): Side => ({
                    id: String(k.team?.id ?? ''), abbr: k.team?.abbreviation ?? '', name: k.team?.displayName ?? '',
                    logo: k.team?.logo ?? k.team?.logos?.[0]?.href ?? '', record: k.records?.[0]?.summary ?? '', homeRec: k.records?.find((r: any) => /home/i.test(r.type ?? r.name ?? ''))?.summary ?? '', roadRec: k.records?.find((r: any) => /road|away/i.test(r.type ?? r.name ?? ''))?.summary ?? '', score: k.score ?? '',
                    home: k.homeAway === 'home', color: k.team?.color ? `#${k.team.color}` : '#3a3f4d', alt: k.team?.alternateColor ? `#${k.team.alternateColor}` : undefined,
                    // NBA and NHL list leaders per team; the NFL lists them per game with each player's team.
                    leaders: [...(k.leaders ?? []), ...(c.leaders ?? []).map((l: any) => ({ ...l, leaders: (l.leaders ?? []).filter((a: any) => String(a.team?.id ?? '') === String(k.team?.id ?? '')) }))].flatMap((l: any) => {
                        const a = l.leaders?.[0]; if (!a?.athlete?.id) return [];
                        return [{ stat: l.abbreviation ?? l.shortDisplayName ?? l.name, jersey: a.athlete.jersey ?? '', id: String(a.athlete.id), name: a.athlete.shortName ?? a.athlete.displayName, value: a.displayValue ?? '' }];
                    }),
                });
                const cs = c.competitors ?? [];
                const home = cs.find((k: any) => k.homeAway === 'home') ?? cs[0] ?? {};
                const away = cs.find((k: any) => k.homeAway === 'away') ?? cs[1] ?? {};
                return { id: String(e.id), date: e.date, state: e.status?.type?.state ?? 'pre', detail: e.status?.type?.shortDetail ?? '', away: side(away), home: side(home) };
            }));
        const expire = () => { if (sched.get(key) === p) sched.delete(key); };
        p.then(() => setTimeout(expire, 60000), expire);
        sched.set(key, p);
    }
    return p;
}

/* eslint-enable @typescript-eslint/no-explicit-any */

/* ---------- Player research (NBA game logs) ---------- */

export type Stat = 'pts' | 'reb' | 'ast' | 'pra' | 'fg3';
export const STATS: { id: Stat; label: string; long: string }[] = [
    { id: 'pts', label: 'PTS', long: 'Points' }, { id: 'reb', label: 'REB', long: 'Rebounds' }, { id: 'ast', label: 'AST', long: 'Assists' },
    { id: 'pra', label: 'PRA', long: 'Pts + Reb + Ast' }, { id: 'fg3', label: '3PM', long: 'Three pointers made' },
];
export const val = (g: Player['games'][number], s: Stat) => (s === 'pra' ? g.pts + g.reb + g.ast : g[s]);
/** The line used when no sportsbook line is loaded: his season average, as a half-point. */
export function avgLine(p: Player, s: Stat) {
    const avg = p.games.reduce((t, g) => t + val(g, s), 0) / p.games.length;
    const f = Math.floor(avg);
    return avg - f >= 0.5 ? f + 0.5 : Math.max(0.5, f - 0.5);
}
export function rate(p: Player, s: Stat, line: number, n?: number) {
    const g = n ? p.games.slice(-n) : p.games;
    if (!g.length) return null;
    const hits = g.filter((x) => val(x, s) > line).length;
    return { pct: Math.round((hits / g.length) * 100), hits, n: g.length };
}
export function streak(p: Player, s: Stat, line: number) {
    let n = 0; const g = [...p.games].reverse();
    const first = g[0] && val(g[0], s) > line;
    for (const x of g) { if ((val(x, s) > line) === first) n++; else break; }
    return { over: !!first, n };
}

/** Players worth researching today: each team's leaders on the schedule. */
export async function slatePlayers(games: Game[], max = 36): Promise<{ players: Player[]; game: Record<string, Game> }> {
    const ids: string[] = []; const game: Record<string, Game> = {};
    for (const g of games) for (const sd of [g.away, g.home]) for (const l of sd.leaders) if (!ids.includes(l.id)) { ids.push(l.id); game[l.id] = g; }
    const pick = ids.slice(0, max);
    const out: Player[] = [];
    // Six at a time, so the relay isn't flooded.
    for (let i = 0; i < pick.length; i += 6) {
        const r = await Promise.allSettled(pick.slice(i, i + 6).map(loadPlayer));
        for (const x of r) if (x.status === 'fulfilled' && x.value.games.length >= 5) out.push(x.value);
    }
    return { players: out, game };
}

/* ---------- Sportsbook prices (visitor's own The Odds API key) ---------- */

const KEY = 'pl_odds_key';
export const getKey = () => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export const setKey = (k: string) => { try { if (k) sessionStorage.setItem(KEY, k); else sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } };

/* ---------- My Picks (kept in this browser) ---------- */
export interface MyPick { id: string; label: string; sub: string }
const PK = 'pl_my_picks';
export const readPicks = (profile?: string): MyPick[] => { try { return JSON.parse(localStorage.getItem(scoped(PK, profile)) ?? '[]'); } catch { return []; } };
export const writePicks = (p: MyPick[], profile?: string) => { try { localStorage.setItem(scoped(PK, profile), JSON.stringify(p)); } catch { /* storage blocked */ } };

/* ---------- Rosters: match a sportsbook's player name to his game log ---------- */
const rosters = new Map<string, Promise<{ id: string; name: string }[]>>();
export function loadRoster(lg: League, teamId: string) {
    const k = lg.id + teamId; let p = rosters.get(k);
    if (!p) {
        p = getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/teams/${teamId}/roster`).then((r) => {
            const list = (r.athletes ?? []).flatMap((a: { id?: string; displayName?: string; items?: { id?: string; displayName?: string }[] }) => (a.items ? a.items : [a]));
            return list.filter((a: { id?: string }) => a.id).map((a: { id: string; displayName?: string }) => ({ id: String(a.id), name: a.displayName ?? '' }));
        });
        p.catch(() => rosters.delete(k)); rosters.set(k, p);
    }
    return p;
}
export const normName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
