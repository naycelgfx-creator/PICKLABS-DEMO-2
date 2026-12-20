/*
 * Data for the PickLabs Pro screens.
 * - Schedules, records and player game logs come from the public sports feed through the site's relay.
 * - Sportsbook prices come only from the visitor's own The Odds API key, kept in this browser tab
 *   (sessionStorage). Nothing is invented: when a number can't be loaded the screen says so.
 */
import { loadPlayer, type Player } from '../landing/realData';

export interface League { id: string; label: string; path: string; odds: string; props?: boolean; groups?: string }
export const LEAGUES: League[] = [
    { id: 'nba', label: 'NBA', path: 'basketball/nba', odds: 'basketball_nba', props: true },
    { id: 'nfl', label: 'NFL', path: 'football/nfl', odds: 'americanfootball_nfl' },
    { id: 'ncaaf', label: 'NCAAF', path: 'football/college-football', odds: 'americanfootball_ncaaf', groups: '80' },
    { id: 'ncaab', label: 'NCAAMB', path: 'basketball/mens-college-basketball', odds: 'basketball_ncaab', groups: '50' },
    { id: 'nhl', label: 'NHL', path: 'hockey/nhl', odds: 'icehockey_nhl' },
    { id: 'mlb', label: 'MLB', path: 'baseball/mlb', odds: 'baseball_mlb' },
    { id: 'soccer', label: 'Soccer', path: 'soccer/eng.1', odds: 'soccer_epl' },
];

const relay = (u: string) => `/api/espn?u=${encodeURIComponent(u)}`;
async function getJson(u: string) {
    const r = await fetch(relay(u), { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`The sports feed answered ${r.status}`);
    return r.json();
}

export interface Side { id: string; abbr: string; name: string; logo: string; record: string; score: string; home: boolean; leaders: { stat: string; id: string; name: string; value: string }[] }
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
                    logo: k.team?.logo ?? k.team?.logos?.[0]?.href ?? '', record: k.records?.[0]?.summary ?? '', score: k.score ?? '',
                    home: k.homeAway === 'home',
                    leaders: (k.leaders ?? []).flatMap((l: any) => {
                        const a = l.leaders?.[0]; if (!a?.athlete?.id) return [];
                        return [{ stat: l.abbreviation ?? l.shortDisplayName ?? l.name, id: String(a.athlete.id), name: a.athlete.shortName ?? a.athlete.displayName, value: a.displayValue ?? '' }];
                    }),
                });
                const cs = c.competitors ?? [];
                const home = cs.find((k: any) => k.homeAway === 'home') ?? cs[0] ?? {};
                const away = cs.find((k: any) => k.homeAway === 'away') ?? cs[1] ?? {};
                return { id: String(e.id), date: e.date, state: e.status?.type?.state ?? 'pre', detail: e.status?.type?.shortDetail ?? '', away: side(away), home: side(home) };
            }));
        p.catch(() => sched.delete(key));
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

export interface Outcome { name: string; price: number; point?: number }
export interface Book { key: string; title: string; markets: { key: string; outcomes: Outcome[] }[] }
export interface OddsEvent { id: string; commence_time: string; home_team: string; away_team: string; bookmakers: Book[] }

export async function loadOdds(lg: League, key: string): Promise<{ events: OddsEvent[]; left: string | null }> {
    const q = new URLSearchParams({ regions: 'us,eu', markets: 'h2h,spreads,totals', oddsFormat: 'decimal' });
    let r: Response;
    try { r = await fetch(`https://api.the-odds-api.com/v4/sports/${lg.odds}/odds/?${q}`, { headers: { 'x-api-key': key } }); }
    catch { throw new Error('The odds service could not be reached. Check your connection and try again.'); }
    if (r.status === 401) throw new Error('The odds service did not accept this key. Check that it was copied in full.');
    if (r.status === 429) throw new Error('This key has used up its odds requests for now.');
    if (!r.ok) throw new Error(`The odds service answered ${r.status}.`);
    return { events: await r.json(), left: r.headers.get('x-requests-remaining') };
}

export const toAmerican = (d: number) => (d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${Math.round(-100 / (d - 1))}`);
const sideKey = (o: Outcome) => `${o.name}|${o.point ?? ''}`;
const MKT: Record<string, string> = { h2h: 'Moneyline', spreads: 'Spread', totals: 'Total' };
const label = (m: string, o: Outcome) => (m === 'h2h' ? `${o.name} ML` : m === 'spreads' ? `${o.name} ${o.point! > 0 ? '+' : ''}${o.point}` : `${o.name} ${o.point}`);

export interface EvRow { id: string; game: string; start: string; market: string; pick: string; book: string; price: number; fair: number; ev: number; kelly: number; vig: number; books: number }

/** Edge against Pinnacle's price with the bookmaker's cut removed (each side scaled so the two add to 100%). */
export function evRows(events: OddsEvent[], sharp = 'pinnacle'): EvRow[] {
    const rows: EvRow[] = [];
    for (const e of events) {
        const ref = e.bookmakers.find((b) => b.key === sharp);
        if (!ref) continue;
        for (const m of ref.markets) {
            // Spreads and totals: group Pinnacle's prices by line so both sides belong to the same number.
            const groups = new Map<string, Outcome[]>();
            for (const o of m.outcomes) { const g = m.key === 'h2h' ? 'all' : String(Math.abs(o.point ?? 0)); groups.set(g, [...(groups.get(g) ?? []), o]); }
            for (const outs of groups.values()) {
                if (outs.length < 2) continue;
                const inv = outs.reduce((s, o) => s + 1 / o.price, 0);
                for (const o of outs) {
                    const p = 1 / o.price / inv;
                    let n = 0;
                    for (const b of e.bookmakers) {
                        if (b.key === sharp) continue;
                        const bo = b.markets.find((x) => x.key === m.key)?.outcomes.find((x) => sideKey(x) === sideKey(o));
                        if (!bo) continue; n++;
                        const ev = p * bo.price - 1;
                        if (ev <= 0) continue;
                        rows.push({ id: `${e.id}${m.key}${sideKey(o)}${b.key}`, game: `${e.away_team} @ ${e.home_team}`, start: e.commence_time, market: MKT[m.key] ?? m.key, pick: label(m.key, o), book: b.title, price: bo.price, fair: 1 / p, ev: ev * 100, kelly: (ev / (bo.price - 1)) * 100, vig: (inv - 1) * 100, books: 0 });
                    }
                    for (const r of rows) if (r.id.startsWith(`${e.id}${m.key}${sideKey(o)}`)) r.books = n;
                }
            }
        }
    }
    return rows.sort((a, b) => b.ev - a.ev);
}

export interface ArbRow { id: string; game: string; start: string; market: string; legs: { pick: string; book: string; price: number; stake: number }[]; profit: number }

/** A sure-profit spot: the best price on every side, across books, adds up to less than 100%. */
export function arbRows(events: OddsEvent[], bankroll = 100): ArbRow[] {
    const rows: ArbRow[] = [];
    for (const e of events) {
        for (const mk of ['h2h', 'spreads', 'totals']) {
            const best = new Map<string, { o: Outcome; book: string }>();
            for (const b of e.bookmakers) for (const o of b.markets.find((x) => x.key === mk)?.outcomes ?? []) {
                const k = sideKey(o); const cur = best.get(k);
                if (!cur || o.price > cur.o.price) best.set(k, { o, book: b.title });
            }
            const groups = new Map<string, { o: Outcome; book: string }[]>();
            for (const v of best.values()) { const g = mk === 'h2h' ? 'all' : String(Math.abs(v.o.point ?? 0)); groups.set(g, [...(groups.get(g) ?? []), v]); }
            for (const [g, legs] of groups) {
                const sides = mk === 'h2h' ? legs : legs.filter((l, _i, a) => a.length === 2);
                if (sides.length < 2) continue;
                // Spreads need opposite numbers (one +x, one -x).
                if (mk === 'spreads' && (sides[0].o.point ?? 0) !== -(sides[1].o.point ?? 0)) continue;
                const inv = sides.reduce((s, l) => s + 1 / l.o.price, 0);
                if (inv >= 1) continue;
                rows.push({
                    id: `${e.id}${mk}${g}`, game: `${e.away_team} @ ${e.home_team}`, start: e.commence_time, market: MKT[mk],
                    legs: sides.map((l) => ({ pick: label(mk, l.o), book: l.book, price: l.o.price, stake: (bankroll * (1 / l.o.price)) / inv })),
                    profit: (1 / inv - 1) * 100,
                });
            }
        }
    }
    return rows.sort((a, b) => b.profit - a.profit);
}

/* ---------- My Picks (kept in this browser) ---------- */
export interface MyPick { id: string; label: string; sub: string }
const PK = 'pl_my_picks';
export const readPicks = (): MyPick[] => { try { return JSON.parse(localStorage.getItem(PK) ?? '[]'); } catch { return []; } };
export const writePicks = (p: MyPick[]) => { try { localStorage.setItem(PK, JSON.stringify(p)); } catch { /* storage blocked */ } };
