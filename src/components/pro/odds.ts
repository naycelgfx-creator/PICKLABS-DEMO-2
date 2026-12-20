/*
 * Odds math for EV+, Arbitrage and Middles. Prices come only from the visitor's own The Odds API key.
 * All numbers here are calculated from those prices; nothing is estimated or filled in.
 */
import type { League } from './data';

export interface Outcome { name: string; price: number; point?: number; description?: string }
export interface Market { key: string; outcomes: Outcome[] }
export interface Book { key: string; title: string; markets: Market[] }
export interface OddsEvent { id: string; commence_time: string; home_team: string; away_team: string; bookmakers: Book[] }

const API = 'https://api.the-odds-api.com/v4/sports/';
async function call(url: string, key: string) {
    let r: Response;
    try { r = await fetch(url, { headers: { 'x-api-key': key } }); }
    catch { throw new Error('The odds service could not be reached. Check your connection and try again.'); }
    if (r.status === 401) throw new Error('The odds service did not accept this key. Check that it was copied in full.');
    if (r.status === 429) throw new Error('This key has used up its odds requests for now.');
    if (r.status === 422) throw new Error('The odds service has no such market for this league.');
    if (!r.ok) throw new Error(`The odds service answered ${r.status}.`);
    return { body: await r.json(), left: r.headers.get('x-requests-remaining') };
}

/** Moneyline, spread and total for every upcoming game. Uses 6 requests (3 bet types × 2 regions). */
export async function loadGameOdds(lg: League, key: string) {
    const q = new URLSearchParams({ regions: 'us,eu', markets: 'h2h,spreads,totals', oddsFormat: 'decimal' });
    const { body, left } = await call(`${API}${lg.odds}/odds/?${q}`, key);
    return { events: body as OddsEvent[], left };
}

export const PROP_MARKETS: Record<string, { label: string; stat: 'pts' | 'reb' | 'ast' | 'fg3' | 'pra' }> = {
    player_points: { label: 'Points', stat: 'pts' }, player_rebounds: { label: 'Rebounds', stat: 'reb' }, player_assists: { label: 'Assists', stat: 'ast' },
    player_threes: { label: 'Threes', stat: 'fg3' }, player_points_rebounds_assists: { label: 'Pts + Reb + Ast', stat: 'pra' },
};
/** NBA player props, one game at a time. Each game uses 5 requests (5 prop types × the US region). */
export async function loadPropOdds(lg: League, key: string, onProgress?: (done: number, total: number) => void) {
    const { body: list } = await call(`${API}${lg.odds}/events/?`, key);
    const upcoming = (list as OddsEvent[]).filter((e) => new Date(e.commence_time).getTime() > Date.now() - 3 * 3600e3).slice(0, 15);
    const q = new URLSearchParams({ regions: 'us', markets: Object.keys(PROP_MARKETS).join(','), oddsFormat: 'decimal' });
    const out: OddsEvent[] = []; let left: string | null = null;
    for (let i = 0; i < upcoming.length; i++) {
        onProgress?.(i, upcoming.length);
        try { const r = await call(`${API}${lg.odds}/events/${upcoming[i].id}/odds/?${q}`, key); out.push(r.body as OddsEvent); left = r.left; }
        catch (e) { if (out.length === 0 && i === upcoming.length - 1) throw e; }
    }
    return { events: out, left };
}
export const propCost = (games: number) => games * 5;

/* ---------- helpers ---------- */
export const toAmerican = (d: number) => (d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${Math.round(-100 / (d - 1))}`);
const amer = (d: number) => (d >= 2 ? (d - 1) * 100 : -100 / (d - 1));
export type OddsFmt = 'american' | 'decimal' | 'percent';
export const fmtOdds = (d: number, f: OddsFmt) => (f === 'decimal' ? d.toFixed(2) : f === 'percent' ? `${(100 / d).toFixed(1)}%` : toAmerican(d));
/** Width: how far apart the two sides are, in cents (−110/−110 is 20). */
export function width(a: number, b: number) {
    const x = amer(a), y = amer(b);
    if (x < 0 && y < 0) return Math.round(Math.abs(x) + Math.abs(y) - 200);
    return Math.round(Math.abs(Math.min(x, y)) - Math.max(x, y));
}
const MKT: Record<string, string> = { h2h: 'Moneyline', spreads: 'Spread', totals: 'Total' };
export const marketLabel = (m: string) => MKT[m] ?? PROP_MARKETS[m]?.label ?? m;
const sideKey = (o: Outcome) => `${o.description ?? ''}|${o.name}|${o.point ?? ''}`;
const groupKey = (m: string, o: Outcome) => `${o.description ?? ''}|${m === 'h2h' ? '' : Math.abs(o.point ?? 0)}`;
export function pickLabel(m: string, o: Outcome) {
    if (o.description) return `${o.name} ${o.point} ${PROP_MARKETS[m]?.label ?? m}`;
    if (m === 'h2h') return `${o.name} moneyline`;
    if (m === 'spreads') return `${o.name} ${o.point! > 0 ? '+' : ''}${o.point}`;
    return `${o.name} ${o.point} total points`;
}

/* ---------- removing the bookmaker's cut ---------- */
export type Devig = 'multiplicative' | 'additive' | 'power';
export const DEVIGS: { id: Devig; label: string; help: string }[] = [
    { id: 'multiplicative', label: 'Multiplicative', help: 'Scales every side by the same factor so they add up to 100%.' },
    { id: 'additive', label: 'Additive', help: 'Takes the same amount off every side.' },
    { id: 'power', label: 'Power', help: 'Raises every side to the same power; takes more off long shots.' },
];
export function fair(prices: number[], how: Devig): number[] {
    const q = prices.map((d) => 1 / d); const s = q.reduce((a, b) => a + b, 0);
    if (how === 'additive') { const cut = (s - 1) / q.length; return q.map((x) => Math.max(0.001, x - cut)); }
    if (how === 'power') {
        let lo = 1, hi = 3;
        for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2; const t = q.reduce((a, x) => a + x ** k, 0); if (t > 1) lo = k; else hi = k; }
        const k = (lo + hi) / 2; return q.map((x) => x ** k);
    }
    return q.map((x) => x / s);
}

/* ---------- EV+ ---------- */
export interface EvRow { id: string; eventId: string; game: string; home: string; away: string; start: string; market: string; marketKey: string; pick: string; player?: string; side: string; point?: number; book: string; bookKey: string; price: number; sharpPrice: number; fairOdds: number; ev: number; kelly: number; vig: number; width: number }

export function books(events: OddsEvent[]) {
    const m = new Map<string, string>();
    for (const e of events) for (const b of e.bookmakers) m.set(b.key, b.title);
    return [...m].map(([key, title]) => ({ key, title })).sort((a, b) => a.title.localeCompare(b.title));
}
export function countLines(events: OddsEvent[]) { let n = 0; for (const e of events) for (const b of e.bookmakers) for (const m of b.markets) n += m.outcomes.length; return n; }

export function evRows(events: OddsEvent[], sharp: string, how: Devig, mine: Set<string> | null): EvRow[] {
    const rows: EvRow[] = [];
    for (const e of events) {
        const ref = e.bookmakers.find((b) => b.key === sharp);
        if (!ref) continue;
        for (const m of ref.markets) {
            const groups = new Map<string, Outcome[]>();
            for (const o of m.outcomes) { const g = groupKey(m.key, o); groups.set(g, [...(groups.get(g) ?? []), o]); }
            for (const outs of groups.values()) {
                if (outs.length < 2) continue; // both sides needed to remove the cut
                const ps = fair(outs.map((o) => o.price), how);
                const vig = (outs.reduce((s, o) => s + 1 / o.price, 0) - 1) * 100;
                const w = outs.length === 2 ? width(outs[0].price, outs[1].price) : 0;
                outs.forEach((o, i) => {
                    const p = ps[i];
                    for (const b of e.bookmakers) {
                        if (b.key === sharp || (mine && !mine.has(b.key))) continue;
                        const bo = b.markets.find((x) => x.key === m.key)?.outcomes.find((x) => sideKey(x) === sideKey(o));
                        if (!bo) continue;
                        const ev = p * bo.price - 1;
                        if (ev <= 0) continue;
                        rows.push({
                            id: `${e.id}|${m.key}|${sideKey(o)}|${b.key}`, eventId: e.id, game: `${e.away_team} @ ${e.home_team}`, home: e.home_team, away: e.away_team, start: e.commence_time,
                            market: marketLabel(m.key), marketKey: m.key, pick: pickLabel(m.key, o), player: o.description, side: o.name, point: o.point,
                            book: b.title, bookKey: b.key, price: bo.price, sharpPrice: o.price, fairOdds: 1 / p, ev: ev * 100, kelly: (ev / (bo.price - 1)) * 100, vig, width: w,
                        });
                    }
                });
            }
        }
    }
    return rows;
}

/* ---------- Arbitrage ---------- */
export interface ArbRow { id: string; game: string; start: string; market: string; legs: { pick: string; book: string; price: number; stake: number }[]; profit: number }
export function arbRows(events: OddsEvent[], bankroll: number, mine: Set<string> | null): ArbRow[] {
    const rows: ArbRow[] = [];
    for (const e of events) {
        const mkts = new Set(e.bookmakers.flatMap((b) => b.markets.map((m) => m.key)));
        for (const mk of mkts) {
            const best = new Map<string, { o: Outcome; book: string }>();
            for (const b of e.bookmakers) {
                if (mine && !mine.has(b.key)) continue;
                for (const o of b.markets.find((x) => x.key === mk)?.outcomes ?? []) { const k = sideKey(o); const cur = best.get(k); if (!cur || o.price > cur.o.price) best.set(k, { o, book: b.title }); }
            }
            const groups = new Map<string, { o: Outcome; book: string }[]>();
            for (const v of best.values()) { const g = groupKey(mk, v.o); groups.set(g, [...(groups.get(g) ?? []), v]); }
            for (const [g, legs] of groups) {
                if (legs.length < 2) continue;
                if (mk === 'spreads' && (legs.length !== 2 || (legs[0].o.point ?? 0) !== -(legs[1].o.point ?? 0))) continue;
                if (mk !== 'h2h' && mk !== 'spreads' && legs.length !== 2) continue;
                const inv = legs.reduce((s, l) => s + 1 / l.o.price, 0);
                if (inv >= 1) continue;
                rows.push({ id: `${e.id}${mk}${g}`, game: `${e.away_team} @ ${e.home_team}`, start: e.commence_time, market: marketLabel(mk), legs: legs.map((l) => ({ pick: pickLabel(mk, l.o), book: l.book, price: l.o.price, stake: (bankroll / l.o.price) / inv })), profit: (1 / inv - 1) * 100 });
            }
        }
    }
    return rows.sort((a, b) => b.profit - a.profit);
}

/* ---------- Middles ---------- */
export interface MiddleRow { id: string; game: string; start: string; market: string; a: { pick: string; book: string; price: number }; b: { pick: string; book: string; price: number }; gap: number; hits: string; both: number; miss: number }
/** Two bets on opposite sides at different numbers, so a result in between wins both. Shown with $100 on each side. */
export function middleRows(events: OddsEvent[], mine: Set<string> | null): MiddleRow[] {
    const rows: MiddleRow[] = [];
    for (const e of events) {
        const mkts = new Set(e.bookmakers.flatMap((b) => b.markets.map((m) => m.key)).filter((k) => k !== 'h2h'));
        for (const mk of mkts) {
            const all: { o: Outcome; book: string }[] = [];
            for (const b of e.bookmakers) { if (mine && !mine.has(b.key)) continue; for (const o of b.markets.find((x) => x.key === mk)?.outcomes ?? []) if (o.point != null) all.push({ o, book: b.title }); }
            const seen = new Set<string>();
            for (const x of all) for (const y of all) {
                if (x.book === y.book || (x.o.description ?? '') !== (y.o.description ?? '')) continue;
                let gap = 0, hits = '';
                if (mk === 'spreads') {
                    if (x.o.name === y.o.name) continue;
                    gap = x.o.point! + y.o.point!;
                    // m = y's points minus x's points. Bet on x wins when m < x.point; bet on y wins when m > -y.point.
                    const lo = Math.floor(-y.o.point!) + 1, hi = Math.ceil(x.o.point!) - 1;
                    const say = (k: number) => (k > 0 ? `${y.o.name} by ${k}` : k < 0 ? `${x.o.name} by ${-k}` : 'a tie');
                    hits = lo === hi ? say(lo) : `${say(lo)} to ${say(hi)}`;
                } else {
                    if (x.o.name !== 'Over' || y.o.name !== 'Under') continue;
                    gap = y.o.point! - x.o.point!;
                    const lo = Math.floor(x.o.point!) + 1, hi = Math.ceil(y.o.point!) - 1;
                    hits = lo === hi ? `exactly ${lo}` : `${lo} to ${hi}`;
                }
                if (gap <= 0) continue;
                const k = [[x.book, x.o.name, x.o.point].join(':'), [y.book, y.o.name, y.o.point].join(':')].sort().join('|') + (x.o.description ?? ''); if (seen.has(k)) continue; seen.add(k);
                const both = 100 * (x.o.price - 1) + 100 * (y.o.price - 1);
                const miss = Math.max(100 * (x.o.price - 1) - 100, 100 * (y.o.price - 1) - 100);
                rows.push({ id: e.id + k, game: `${e.away_team} @ ${e.home_team}`, start: e.commence_time, market: marketLabel(mk), a: { pick: pickLabel(mk, x.o), book: x.book, price: x.o.price }, b: { pick: pickLabel(mk, y.o), book: y.book, price: y.o.price }, gap, hits, both, miss });
            }
        }
    }
    return rows.sort((p, q) => q.gap - p.gap || q.miss - p.miss);
}
