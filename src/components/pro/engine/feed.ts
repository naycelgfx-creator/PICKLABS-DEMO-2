/*
 * Prices from The Odds API with the visitor's own key, kept in this browser tab only (sessionStorage).
 * Requests are shared while in flight, cached briefly, and retried with growing waits on network or server errors.
 * A refused key (401) or a used-up quota (429) is never retried.
 */
import type { OddsEvent } from './scan';
import { scoped } from '../../../lib/profile';

const API = 'https://api.the-odds-api.com/v4/sports/';
const KEY = 'pl_odds_key';
export const getKey = () => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export const setKey = (k: string) => { cache.clear(); try { if (k) sessionStorage.setItem(KEY, k); else sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } };

/*
 * Hard request budget. The odds service charges per request (bet types × regions). PickLabs never polls until a key is
 * added, and it stops before a request that would go past the visitor's limit for this tab. Lists of sports and
 * events cost nothing and are not counted.
 */
const BUDGET = 'pl_odds_budget', SPENT = 'pl_odds_spent';
export const DEFAULT_BUDGET = 50;
export const getBudget = () => { try { const n = Number(localStorage.getItem(scoped(BUDGET))); return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_BUDGET; } catch { return DEFAULT_BUDGET; } };
export const setBudget = (n: number) => { try { localStorage.setItem(scoped(BUDGET), String(Math.max(1, Math.min(10000, Math.floor(n))))); } catch { /* storage blocked */ } };
export const getSpent = () => { try { return Number(sessionStorage.getItem(SPENT)) || 0; } catch { return 0; } };
const addSpent = (n: number) => { try { sessionStorage.setItem(SPENT, String(getSpent() + n)); } catch { /* storage blocked */ } };
export const resetSpent = () => { try { sessionStorage.removeItem(SPENT); } catch { /* storage blocked */ } };
/** What a request will cost: bet types × regions for price requests, nothing for lists. */
export function requestCost(url: string): number {
    const u = new URL(url);
    if (!/\/odds\/?$/.test(u.pathname)) return 0;
    const n = (k: string) => (u.searchParams.get(k) ?? '').split(',').filter(Boolean).length;
    return Math.max(1, n('markets')) * Math.max(1, n('regions'));
}

export interface Health { ok: boolean; at: number; message: string; left: string | null; used: string | null; ms: number; spent: number; budget: number }
export const health: Health = { ok: true, at: 0, message: '', left: null, used: null, ms: 0, spent: 0, budget: DEFAULT_BUDGET };
type Listener = () => void; const listeners = new Set<Listener>();
export const onHealth = (f: Listener) => { listeners.add(f); return () => { listeners.delete(f); }; };
const setHealth = (h: Partial<Health>) => { Object.assign(health, h, { at: Date.now() }); listeners.forEach((f) => f()); };

class Refused extends Error {}
const inflight = new Map<string, Promise<unknown>>();
let reserved = 0;
async function call<T>(url: string, key: string): Promise<T> {
    const id = JSON.stringify([key, url]); const cur = inflight.get(id); if (cur) return cur as Promise<T>;
    const run = (async () => {
        const cost = requestCost(url), budget = getBudget();
        if (cost > 0 && getSpent() + reserved + cost > budget) {
            const msg = `Stopped before loading prices: this would use ${cost} requests and you have ${Math.max(0, budget - getSpent() - reserved)} left of your limit of ${budget} for this session. Raise the limit in Settings, or use saved or imported prices.`;
            setHealth({ ok: false, message: msg, spent: getSpent(), budget }); throw new Refused(msg);
        }
        reserved += cost;
        try {
            let wait = 800; const t0 = performance.now();
            for (let attempt = 0; ; attempt++) {
                try {
                    const r = await fetch(url, { headers: { 'x-api-key': key } });
                    if (r.status === 401) throw new Refused('The odds service did not accept this key. Check that it was copied in full.');
                    if (r.status === 429) throw new Refused('This key has used up its odds requests for now. The free plan resets monthly.');
                    if (r.status === 422) throw new Refused('The odds service has no such market for this sport.');
                    if (!r.ok) throw new Error(`The odds service answered ${r.status}.`);
                    const body = await r.json();
                    const charged = Number(r.headers.get('x-requests-last')); addSpent(Number.isFinite(charged) && r.headers.has('x-requests-last') ? charged : cost);
                    setHealth({ ok: true, message: '', left: r.headers.get('x-requests-remaining'), used: r.headers.get('x-requests-used'), ms: Math.round(performance.now() - t0), spent: getSpent(), budget });
                    return body as T;
                } catch (e) {
                    if (e instanceof Refused || attempt >= 2) { setHealth({ ok: false, message: (e as Error).message || 'The odds service could not be reached.' }); throw e instanceof Refused ? e : new Error('The odds service could not be reached. Check your connection and try again.'); }
                    await new Promise((res) => setTimeout(res, wait)); wait *= 2.5; // 0.8 s, then 2 s
                }
            }
        } finally { reserved -= cost; }
    })();
    inflight.set(id, run); run.finally(() => inflight.delete(id)).catch(() => {});
    return run;
}

/* ---------- Sports that have prices now (this list costs no requests) ---------- */
export interface Sport { key: string; group: string; title: string; description: string; active: boolean; has_outrights: boolean }
export const GROUPS = ['Basketball', 'American Football', 'Baseball', 'Ice Hockey', 'Soccer', 'Tennis', 'Mixed Martial Arts', 'Boxing'];
export async function loadSports(key: string): Promise<Sport[]> {
    const list = await call<Sport[]>(`${API}?all=false`, key);
    return list.filter((s) => GROUPS.includes(s.group) && !s.has_outrights).sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.title.localeCompare(b.title));
}

/* ---------- Game lines ---------- */
export const REGIONS: { id: string; label: string; books: string }[] = [
    { id: 'us', label: 'US', books: 'DraftKings, FanDuel, BetMGM, Caesars, BetRivers, Fanatics and more' },
    { id: 'us2', label: 'US 2', books: 'Hard Rock Bet, ESPN BET and more' },
    { id: 'eu', label: 'EU', books: 'Pinnacle and European books' },
    { id: 'uk', label: 'UK', books: 'UK books' },
];
const cache = new Map<string, { key: string; at: number; events: OddsEvent[] }>();
/** Each refresh costs 3 bet types × the number of regions. */
export const gameCost = (regions: string[]) => regions.length * 3;
export async function loadGames(sport: string, key: string, regions: string[], force = false) {
    const markets = 'h2h,spreads,totals';
    const id = `g|${sport}|${regions.join(',')}`; const hit = cache.get(id);
    if (!force && hit?.key === key && Date.now() - hit.at < 60000) return { events: hit.events, fromCache: true };
    const q = new URLSearchParams({ regions: regions.join(','), markets, oddsFormat: 'decimal', dateFormat: 'iso' });
    const events = (await call<OddsEvent[]>(`${API}${sport}/odds/?${q}`, key)).map((e) => ({ ...e, sport_key: e.sport_key ?? sport }));
    cache.set(id, { key, at: Date.now(), events }); return { events, fromCache: false };
}

/* ---------- Player props (one game at a time) ---------- */
export const PROP_MARKETS: Record<string, string[]> = {
    basketball_nba: ['player_points', 'player_rebounds', 'player_assists', 'player_threes', 'player_points_rebounds_assists'],
    basketball_wnba: ['player_points', 'player_rebounds', 'player_assists'],
    basketball_ncaab: ['player_points', 'player_rebounds', 'player_assists'],
    americanfootball_nfl: ['player_pass_yds', 'player_rush_yds', 'player_receptions', 'player_reception_yds', 'player_anytime_td'],
    americanfootball_ncaaf: ['player_pass_yds', 'player_rush_yds', 'player_reception_yds'],
    icehockey_nhl: ['player_points', 'player_shots_on_goal', 'player_goals'],
    baseball_mlb: ['batter_hits', 'batter_total_bases', 'pitcher_strikeouts'],
};
export const propCost = (sport: string, games: number, regions: string[]) => games * (PROP_MARKETS[sport]?.length ?? 0) * regions.filter((r) => r === 'us' || r === 'us2').length;
export async function loadProps(sport: string, key: string, regions: string[], maxGames: number, onStep?: (i: number, n: number) => void, current = () => true) {
    const mk = PROP_MARKETS[sport]; if (!mk) return { events: [] as OddsEvent[] };
    if (!regions.some(r => r === "us" || r === "us2") || !current()) return { events: [] as OddsEvent[] };
    const list = await call<OddsEvent[]>(`${API}${sport}/events/?dateFormat=iso`, key);
    const soon = list.filter((e) => Date.parse(e.commence_time) > Date.now() - 3 * 3600e3).sort((a, b) => a.commence_time.localeCompare(b.commence_time)).slice(0, maxGames);
    const reg = regions.filter((r) => r === 'us' || r === 'us2'); if (!reg.length) return { events: [] as OddsEvent[] };
    const q = new URLSearchParams({ regions: reg.join(','), markets: mk.join(','), oddsFormat: 'decimal', dateFormat: 'iso' });
    const out: OddsEvent[] = [];
    for (let i = 0; i < soon.length && current(); i++) {
        onStep?.(i + 1, soon.length);
        try { out.push({ ...(await call<OddsEvent>(`${API}${sport}/events/${soon[i].id}/odds/?${q}`, key)), sport_key: sport }); }
        catch (e) { if (e instanceof Refused) throw e; }
    }
    return { events: out };
}
