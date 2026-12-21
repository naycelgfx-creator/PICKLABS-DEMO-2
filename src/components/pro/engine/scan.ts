/*
 * Market scanner: turns prices from the odds service into +EV, arbitrage and middle opportunities with the shared math.
 * Pure functions (no network), so they can be tested and reused by the iPhone app.
 */
import { consensus, variation, weightedSd, evPct, kelly, arbitrage, middle, balancedStakes, afterCommission, normName, type DevigMethod, type BookLine } from './math';

export interface Outcome { name: string; price: number; point?: number; description?: string }
export interface Market { key: string; last_update?: string; outcomes: Outcome[] }
export interface Book { key: string; title: string; last_update?: string; markets: Market[] }
export interface OddsEvent { id: string; sport_key?: string; sport_title?: string; commence_time: string; home_team: string; away_team: string; bookmakers: Book[] }

export const MARKET_LABEL: Record<string, string> = {
    h2h: 'Moneyline', spreads: 'Spread', totals: 'Total', h2h_3_way: 'Moneyline (3-way)',
    player_points: 'Points', player_rebounds: 'Rebounds', player_assists: 'Assists', player_threes: 'Threes', player_points_rebounds_assists: 'Pts + Reb + Ast',
    player_pass_yds: 'Pass yards', player_pass_tds: 'Pass TDs', player_rush_yds: 'Rush yards', player_receptions: 'Receptions', player_reception_yds: 'Rec yards', player_anytime_td: 'Anytime TD',
    player_shots_on_goal: 'Shots on goal', player_goals: 'Goals', batter_hits: 'Hits', batter_total_bases: 'Total bases', pitcher_strikeouts: 'Strikeouts',
};
export const marketLabel = (k: string) => MARKET_LABEL[k] ?? k.replace(/_/g, ' ');

/* ---------- Settings ---------- */
export interface ScanSettings {
    fair: 'consensus' | string;          // 'consensus' or one book key
    weights: Record<string, number>;      // consensus weights 0–100; books not listed count as 0 (only chosen books are used)
    required: string[];                   // books that must be present for a fair price
    method: DevigMethod;
    minFairBooks: number;                 // books needed for a fair price
    staleMin: number;                     // drop a book's price when it is older than this many minutes (0 = keep all)
    commission: Record<string, number>;   // per-book commission on winnings, 0–0.2
    myBooks: Set<string> | null;          // books you can bet at (null = all)
}
export const DEFAULT_SETTINGS: ScanSettings = { fair: 'consensus', weights: { pinnacle: 50 }, required: [], method: 'average', minFairBooks: 1, staleMin: 30, commission: {}, myBooks: null };

/* ---------- Helpers ---------- */
const sideKey = (o: Outcome) => `${o.description ?? ''}|${o.name}|${o.point ?? ''}`;
const groupKey = (m: string, o: Outcome) => `${o.description ?? ''}|${m.startsWith('h2h') ? '' : Math.abs(o.point ?? 0)}`;
export function pickLabel(m: string, o: Outcome) {
    if (o.description) return `${o.description} ${o.name}${o.point != null ? ` ${o.point}` : ''} ${marketLabel(m)}`;
    if (m.startsWith('h2h')) return `${o.name} moneyline`;
    if (m === 'spreads') return `${o.name} ${o.point! > 0 ? '+' : ''}${o.point}`;
    return `${o.name} ${o.point}${m === 'totals' ? '' : ` ${marketLabel(m)}`}`;
}
const updatedAt = (b: Book, m: Market) => Date.parse(m.last_update ?? b.last_update ?? '') || 0;
export function isStale(b: Book, m: Market, now: number, staleMin: number) { if (!staleMin) return false; const t = updatedAt(b, m); return !t || now - t > staleMin * 60000; }
// Game lines and player props may arrive in separate responses. Keep one
// complete snapshot per book and market, never mix sides from different times.
export function dedupeEvents(events: OddsEvent[]) {
    const games = new Map<string, OddsEvent>();
    for (const e of events) {
        const time = Date.parse(e.commence_time);
        const key = JSON.stringify([e.sport_key || e.sport_title, normName(e.away_team) || e.away_team,
            normName(e.home_team) || e.home_team, Number.isFinite(time) ? time : e.id]);
        const current = games.get(key);
        if (!current) { games.set(key, e); continue; }
        const books = new Map<string, Book>();
        for (const book of [...current.bookmakers, ...e.bookmakers]) {
            const prev = books.get(book.key);
            const markets = new Map<string, Market>();
            for (const source of prev ? [prev, book] : [book]) {
                for (const market of source.markets) {
                    const old = markets.get(market.key);
                    if (!old || updatedAt(source, market) > updatedAt(prev ?? source, old)) {
                        markets.set(market.key, { ...market, last_update: market.last_update ?? source.last_update ?? '' });
                    }
                }
            }
            books.set(book.key, { ...book, markets: [...markets.values()] });
        }
        games.set(key, { ...current, bookmakers: [...books.values()] });
    }
    return [...games.values()];
}
export function bookList(events: OddsEvent[]) { const m = new Map<string, string>(); for (const e of events) for (const b of e.bookmakers) m.set(b.key, b.title); return [...m].map(([key, title]) => ({ key, title })).sort((a, b) => a.title.localeCompare(b.title)); }
export const countPrices = (events: OddsEvent[]) => events.reduce((n, e) => n + e.bookmakers.reduce((k, b) => k + b.markets.reduce((j, m) => j + m.outcomes.length, 0), 0), 0);

/** Every book's prices for one group (both sides of one line), as full two- or three-way markets. */
function groupLines(e: OddsEvent, mk: string, gk: string, sides: string[], now: number, staleMin: number) {
    const lines: (BookLine & { title: string })[] = [];
    for (const b of e.bookmakers) {
        const m = b.markets.find((x) => x.key === mk); if (!m || isStale(b, m, now, staleMin)) continue;
        const prices = sides.map((s) => m.outcomes.find((o) => sideKey(o) === s)?.price);
        if (prices.some((p) => !p)) continue;
        lines.push({ book: b.key, title: b.title, prices: prices as number[], updated: updatedAt(b, m) });
        void gk;
    }
    return lines;
}
/** Groups of sides that together cover every result of one line: [sideKeys] per (market, player, line). */
function groups(e: OddsEvent) {
    const out = new Map<string, { mk: string; gk: string; sides: Map<string, Outcome> }>();
    for (const b of e.bookmakers) for (const m of b.markets) for (const o of m.outcomes) {
        const gk = groupKey(m.key, o); const k = `${m.key}#${gk}`;
        const g = out.get(k) ?? { mk: m.key, gk, sides: new Map() }; g.sides.set(sideKey(o), o); out.set(k, g);
    }
    // A spread group needs opposite numbers (+x and −x); a total or prop needs Over and Under at the same number.
    return [...out.values()].filter((g) => g.sides.size >= 2);
}

/* ---------- Positive EV ---------- */
export type Quality = 'good' | 'fair' | 'thin';
export interface EvRow {
    id: string; eventId: string; sport: string; event: string; home: string; away: string; start: string; marketKey: string; market: string; selection: string; player?: string; side: string; point?: number;
    book: string; bookKey: string; price: number; fairProb: number; fairOdds: number; implied: number; ev: number; kelly: number; vig: number; width: number | null; fairBooks: string[]; weights: Record<string, number>; variation: number; sd: number; updated: number; ageMin: number; quality: Quality;
}
export function evScan(events: OddsEvent[], s: ScanSettings, now = Date.now()): EvRow[] {
    const rows: EvRow[] = [];
    for (const e of dedupeEvents(events)) for (const g of groups(e)) {
        const sides = [...g.sides.keys()].sort();
        const lines = groupLines(e, g.mk, g.gk, sides, now, s.staleMin);
        const fairOf = (exclude: string) => {
            if (s.fair === 'consensus') {
                const chosen = lines.filter((l) => (s.weights[l.book] ?? 0) > 0);
                if (chosen.filter((l) => l.book !== exclude).length < s.minFairBooks) return null;
                return consensus(chosen, s.method, s.weights, exclude, s.required ?? []);
            }
            if (exclude === s.fair) return null;
            return consensus(lines.filter((l) => l.book === s.fair), s.method, { [s.fair]: 1 }, exclude);
        };
        for (const l of lines) {
            if (s.myBooks && !s.myBooks.has(l.book)) continue;
            const fair = fairOf(l.book); if (!fair) continue;
            const refs = lines.filter((x) => fair.books.includes(x.book));
            const vig = refs.length ? (refs.reduce((t, x) => t + x.prices.reduce((u, d) => u + 1 / d, 0) - 1, 0) / refs.length) * 100 : 0;
            sides.forEach((sk, i) => {
                const p = fair.probs[i]; const price = afterCommission(l.prices[i], s.commission[l.book]);
                const ev = evPct(p, price); if (!(ev > 0)) return;
                const o = g.sides.get(sk)!; const age = (now - (l.updated || now)) / 60000;
                const w = refs.length && sides.length === 2 ? width(refs[0].prices[0], refs[0].prices[1]) : null;
                rows.push({
                    id: `${e.id}|${g.mk}|${sk}|${l.book}`, eventId: e.id, sport: e.sport_title ?? '', event: `${e.away_team} @ ${e.home_team}`, home: e.home_team, away: e.away_team, start: e.commence_time,
                    marketKey: g.mk, market: marketLabel(g.mk), selection: pickLabel(g.mk, o), player: o.description, side: o.name, point: o.point,
                    book: l.title, bookKey: l.book, price: l.prices[i], fairProb: p, fairOdds: 1 / p, implied: 1 / l.prices[i], ev, kelly: kelly(p, price), vig, width: w, fairBooks: fair.books, weights: fair.weights, variation: variation(fair.perBook, i), sd: weightedSd(fair.perBook, fair.weights, i), updated: l.updated ?? 0, ageMin: age,
                    quality: fair.books.length >= 2 && age < 10 && vig < 6 ? 'good' : fair.books.length >= 1 && age < 30 ? 'fair' : 'thin',
                });
            });
        }
    }
    return rows;
}
/** Width in cents between the two sides (−110/−110 is 20). */
export function width(a: number, b: number) {
    const am = (d: number) => (d >= 2 ? (d - 1) * 100 : -100 / (d - 1)); const x = am(a), y = am(b);
    if (x < 0 && y < 0) return Math.round(Math.abs(x) + Math.abs(y) - 200);
    return Math.round(Math.abs(Math.min(x, y)) - Math.max(x, y));
}
/** The same EV row under every cut-removal method, for the detail panel. */
export function evByMethod(lines: BookLine[], idx: number, price: number, weights: Record<string, number>, exclude: string) {
    return (['multiplicative', 'additive', 'shin', 'power', 'probit', 'average', 'worst'] as DevigMethod[]).map((m) => {
        const c = consensus(lines, m, weights, exclude); if (!c) return { method: m, ev: null, fair: null, kelly: null };
        const p = c.probs[idx]; return { method: m, ev: evPct(p, price), fair: 1 / p, kelly: kelly(p, price) };
    });
}
export function linesFor(e: OddsEvent, row: { marketKey: string; player?: string; point?: number; side: string }, now: number, staleMin: number) {
    const g = groups(e).find((x) => x.mk === row.marketKey && [...x.sides.values()].some((o) => o.name === row.side && (o.description ?? '') === (row.player ?? '') && o.point === row.point));
    if (!g) return null;
    const sides = [...g.sides.keys()].sort();
    return { sides, outcomes: sides.map((k) => g.sides.get(k)!), lines: groupLines(e, g.mk, g.gk, sides, now, staleMin) };
}

/* ---------- Why each book was used or left out of a fair price ---------- */
export type RefStatus = 'used' | 'target' | 'stale' | 'incomplete' | 'zero' | 'not-source' | 'failed';
export interface RefEntry { book: string; title: string; status: RefStatus; reason: string; prices: (number | null)[]; updated: number; ageMin: number | null; weight: number; effective: number; probs: number[] | null; commission: number }
export interface Explanation { sides: string[]; labels: string[]; entries: RefEntry[]; eligible: number; missingRequired: string[]; fair: number[] | null; problem: string | null }
/** Every book that lists this market, with whether it went into the fair price and why not. Nothing is substituted. */
export function explainLine(e: OddsEvent, row: { marketKey: string; player?: string; point?: number; side: string; bookKey: string }, s: ScanSettings, now = Date.now()): Explanation | null {
    const g = groups(e).find((x) => x.mk === row.marketKey && [...x.sides.values()].some((o) => o.name === row.side && (o.description ?? '') === (row.player ?? '') && o.point === row.point));
    if (!g) return null;
    const sides = [...g.sides.keys()].sort(); const labels = sides.map((k) => { const o = g.sides.get(k)!; return `${o.name}${o.point != null ? ` ${o.point > 0 && g.mk === 'spreads' ? '+' : ''}${o.point}` : ''}`; });
    const usable = groupLines(e, g.mk, g.gk, sides, now, s.staleMin);
    const chosen = s.fair === 'consensus' ? usable.filter((l) => (s.weights[l.book] ?? 0) > 0) : usable.filter((l) => l.book === s.fair);
    const w = s.fair === 'consensus' ? s.weights : { [s.fair]: 1 };
    const c = consensus(chosen, s.method, w, row.bookKey, s.fair === 'consensus' ? (s.required ?? []) : []);
    const present = new Set(chosen.map((l) => l.book));
    const missingRequired = (s.fair === 'consensus' ? s.required ?? [] : []).filter((b) => b !== row.bookKey && !present.has(b));
    const entries: RefEntry[] = [];
    for (const b of e.bookmakers) {
        const m = b.markets.find((x) => x.key === g.mk); if (!m) continue;
        const prices = sides.map((k) => m.outcomes.find((o) => sideKey(o) === k)?.price ?? null);
        if (prices.every((p) => p == null)) continue;
        const t = updatedAt(b, m); const ageMin = t ? (now - t) / 60000 : null; const weight = w[b.key] ?? 0;
        const base = { book: b.key, title: b.title, prices, updated: t, ageMin, weight, effective: c?.weights[b.key] ?? 0, probs: c?.perBook[b.key] ?? null, commission: s.commission[b.key] ?? 0 };
        let status: RefStatus; let reason: string;
        if (b.key === row.bookKey) { status = 'target'; reason = 'This is the book you would bet at, so it is never part of its own fair price.'; }
        else if (prices.some((p) => p == null)) { status = 'incomplete'; reason = 'Only one side is listed here, so the cut can\'t be removed.'; }
        else if (isStale(b, m, now, s.staleMin)) { status = 'stale'; reason = ageMin == null ? 'No update time, so its age is unknown.' : `Price is ${Math.round(ageMin)} min old; your limit is ${s.staleMin} min.`; }
        else if (s.fair !== 'consensus' && b.key !== s.fair) { status = 'not-source'; reason = 'Your fair price uses one book only, and this is not it.'; }
        else if (!(weight > 0)) { status = 'zero'; reason = 'Weight 0: not chosen as a reference book.'; }
        else if (!c || !c.books.includes(b.key)) { status = 'failed'; reason = 'The cut-removal method could not produce probabilities from these prices.'; }
        else { status = 'used'; reason = `Weight ${weight}, ${(base.effective * 100).toFixed(1)}% of the fair price.`; }
        entries.push({ ...base, status, reason });
    }
    const eligible = entries.filter((x) => x.status === 'used').length;
    const problem = missingRequired.length ? `A required book has no usable price: ${missingRequired.join(', ')}.` : !c ? (eligible === 0 ? 'No reference book has a usable price for this line, so there is no fair price.' : 'The fair price could not be calculated.') : eligible < s.minFairBooks ? `Only ${eligible} reference book; you asked for at least ${s.minFairBooks}.` : null;
    return { sides, labels, entries, eligible, missingRequired, fair: c ? c.probs : null, problem };
}

/* ---------- Arbitrage ---------- */
export interface ArbRow { id: string; eventId: string; sport: string; event: string; start: string; marketKey: string; market: string; legs: { selection: string; book: string; bookKey: string; price: number; stake: number; updated: number }[]; sum: number; profitPct: number; minProfit: number; total: number; rules: string[]; oldestMin: number }
export function arbScan(events: OddsEvent[], s: ScanSettings, total: number, round: number, now = Date.now()): ArbRow[] {
    const rows: ArbRow[] = []; const seen = new Set<string>();
    for (const e of dedupeEvents(events)) for (const g of groups(e)) {
        const sides = [...g.sides.keys()].sort();
        if (g.mk === 'spreads') { const pts = [...g.sides.values()].map((o) => o.point ?? 0); if (sides.length !== 2 || pts[0] !== -pts[1]) continue; }
        if (g.mk === 'h2h' && sides.length > 2) continue; // a two-way moneyline with a draw listed is a different market
        const best = sides.map((sk) => {
            let top: { price: number; book: string; bookKey: string; updated: number } | null = null;
            for (const b of e.bookmakers) {
                if (s.myBooks && !s.myBooks.has(b.key)) continue;
                const m = b.markets.find((x) => x.key === g.mk); if (!m || isStale(b, m, now, s.staleMin)) continue;
                const o = m.outcomes.find((x) => sideKey(x) === sk); if (!o) continue;
                const eff = afterCommission(o.price, s.commission[b.key]);
                if (!top || eff > afterCommission(top.price, s.commission[top.bookKey])) top = { price: o.price, book: b.title, bookKey: b.key, updated: updatedAt(b, m) };
            }
            return top;
        });
        if (best.some((x) => !x)) continue;
        const legs = best as NonNullable<typeof best[number]>[];
        if (new Set(legs.map((l) => l.bookKey)).size < 2) continue; // one book can't be an arbitrage against itself
        const r = arbitrage(legs.map((l) => ({ price: l.price, commission: s.commission[l.bookKey] })), total, round);
        if (!r || r.sum >= 1 || r.minProfit <= 0) continue;
        const id = `${e.id}|${g.mk}|${g.gk}`; if (seen.has(id)) continue; seen.add(id);
        const rules = ['Each book can refuse or limit a bet, or change the price before it is placed.'];
        if (g.mk === 'spreads' || g.mk === 'totals' || g.mk === 'h2h') rules.push('Check that both books count overtime the same way.');
        if (g.mk.startsWith('player_') || g.mk.startsWith('batter_') || g.mk.startsWith('pitcher_')) rules.push('Player props: books differ on voids when a player does not play or leaves early.');
        if (g.mk === 'h2h_3_way') rules.push('Three-way markets settle on regulation time only.');
        rows.push({
            id, eventId: e.id, sport: e.sport_title ?? '', event: `${e.away_team} @ ${e.home_team}`, start: e.commence_time, marketKey: g.mk, market: marketLabel(g.mk),
            legs: legs.map((l, i) => ({ selection: pickLabel(g.mk, g.sides.get(sides[i])!), book: l.book, bookKey: l.bookKey, price: l.price, stake: r.stakes[i], updated: l.updated })),
            sum: r.sum, profitPct: r.profitPct, minProfit: r.minProfit, total: r.total, rules, oldestMin: Math.max(...legs.map((l) => (now - (l.updated || now)) / 60000)),
        });
    }
    return rows.sort((a, b) => b.profitPct - a.profitPct);
}

/* ---------- Middles ---------- */
export interface MiddleRow { id: string; eventId: string; sport: string; sportKey: string; event: string; home: string; away: string; start: string; marketKey: string; market: string; player?: string;
    a: { selection: string; book: string; bookKey: string; price: number; stake: number; dir: 'gt' | 'lt'; at: number }; b: { selection: string; book: string; bookKey: string; price: number; stake: number; dir: 'gt' | 'lt'; at: number };
    gap: number; window: [number, number] | null; both: number; maxLoss: number; breakEven: number | null; variable: 'total' | 'margin'; marginTeam?: string }
export function middleScan(events: OddsEvent[], s: ScanSettings, total: number, now = Date.now()): MiddleRow[] {
    const rows: MiddleRow[] = []; const seen = new Set<string>();
    for (const e of dedupeEvents(events)) {
        const mkts = new Set(e.bookmakers.flatMap((b) => b.markets.map((m) => m.key)).filter((k) => !k.startsWith('h2h')));
        for (const mk of mkts) {
            const all: { o: Outcome; book: Book }[] = [];
            for (const b of e.bookmakers) { if (s.myBooks && !s.myBooks.has(b.key)) continue; const m = b.markets.find((x) => x.key === mk); if (!m || isStale(b, m, now, s.staleMin)) continue; for (const o of m.outcomes) if (o.point != null) all.push({ o, book: b }); }
            for (const x of all) for (const y of all) {
                if (x.book.key === y.book.key || (x.o.description ?? '') !== (y.o.description ?? '')) continue;
                let la: { dir: 'gt' | 'lt'; at: number }, lb: { dir: 'gt' | 'lt'; at: number }, variable: 'total' | 'margin' = 'total', marginTeam: string | undefined;
                if (mk === 'spreads') {
                    if (x.o.name === y.o.name || x.o.point! <= 0) continue; // x is the underdog side (+), y the other team
                    // v = y team's winning margin. x (+p) wins when v < p; y (−q) wins when v > q.
                    la = { dir: 'lt', at: x.o.point! }; lb = { dir: 'gt', at: -y.o.point! }; variable = 'margin'; marginTeam = y.o.name;
                } else {
                    if (x.o.name !== 'Over' || y.o.name !== 'Under') continue;
                    la = { dir: 'gt', at: x.o.point! }; lb = { dir: 'lt', at: y.o.point! };
                }
                const [sa, sb] = balancedStakes(afterCommission(x.o.price, s.commission[x.book.key]), afterCommission(y.o.price, s.commission[y.book.key]), total);
                const r = middle({ price: x.o.price, ...la, stake: sa, commission: s.commission[x.book.key] }, { price: y.o.price, ...lb, stake: sb, commission: s.commission[y.book.key] });
                if (!r || !r.window) continue;
                const id = `${e.id}|${mk}|${x.o.description ?? ''}|${x.book.key}:${x.o.point}|${y.book.key}:${y.o.point}`; if (seen.has(id)) continue; seen.add(id);
                rows.push({
                    id, eventId: e.id, sport: e.sport_title ?? '', sportKey: e.sport_key ?? '', event: `${e.away_team} @ ${e.home_team}`, home: e.home_team, away: e.away_team, start: e.commence_time, marketKey: mk, market: marketLabel(mk), player: x.o.description,
                    a: { selection: pickLabel(mk, x.o), book: x.book.title, bookKey: x.book.key, price: x.o.price, stake: sa, ...la }, b: { selection: pickLabel(mk, y.o), book: y.book.title, bookKey: y.book.key, price: y.o.price, stake: sb, ...lb },
                    gap: r.gap, window: r.window, both: r.both, maxLoss: r.maxLoss, breakEven: r.breakEven, variable, marginTeam,
                });
            }
        }
    }
    return rows.sort((p, q) => q.gap - p.gap || q.maxLoss - p.maxLoss);
}

/* ---------- Odds comparison ---------- */
export interface CompareRow { id: string; event: string; start: string; market: string; selection: string; prices: Record<string, number>; best: number; bestBooks: string[] }
export function compare(events: OddsEvent[], marketKey: string, now = Date.now(), staleMin = 0): CompareRow[] {
    const out: CompareRow[] = [];
    for (const e of dedupeEvents(events)) {
        const sides = new Map<string, CompareRow>();
        for (const b of e.bookmakers) { const m = b.markets.find((x) => x.key === marketKey); if (!m || isStale(b, m, now, staleMin)) continue; for (const o of m.outcomes) {
            const k = sideKey(o); const r = sides.get(k) ?? { id: `${e.id}|${marketKey}|${k}`, event: `${e.away_team} @ ${e.home_team}`, start: e.commence_time, market: marketLabel(marketKey), selection: pickLabel(marketKey, o), prices: {}, best: 0, bestBooks: [] };
            r.prices[b.key] = o.price; if (o.price > r.best) { r.best = o.price; r.bestBooks = [b.key]; } else if (o.price === r.best) r.bestBooks.push(b.key); sides.set(k, r);
        } }
        out.push(...sides.values());
    }
    return out;
}

/* ---------- Price history (line movement, odds changes, expiry) ---------- */
export type Snapshot = Record<string, [number, number][]>; // key "event|market|side|book" → [[time, price], …]
export function addSnapshot(hist: Snapshot, events: OddsEvent[], t: number, keep = 40) {
    let changed = 0;
    for (const e of events) for (const b of e.bookmakers) for (const m of b.markets) for (const o of m.outcomes) {
        const k = `${e.id}|${m.key}|${sideKey(o)}|${b.key}`; const arr = hist[k] ?? (hist[k] = []);
        const last = arr[arr.length - 1];
        if (!last || last[1] !== o.price) { arr.push([updatedAt(b, m) || t, o.price]); if (last) changed++; if (arr.length > keep) arr.splice(0, arr.length - keep); }
    }
    return changed;
}
export function pruneSnapshot(hist: Snapshot, liveIds: Set<string>) { for (const k of Object.keys(hist)) if (!liveIds.has(k.split('|')[0])) delete hist[k]; }
export interface Move { key: string; event: string; market: string; selection: string; book: string; open: number; now: number; points: [number, number][]; changePct: number }
export function moves(hist: Snapshot, events: OddsEvent[]): Move[] {
    const out: Move[] = []; const byId = new Map(events.map((e) => [e.id, e]));
    for (const [k, pts] of Object.entries(hist)) {
        if (pts.length < 2) continue; const [eid, mk, desc, name, point, book] = k.split('|'); const e = byId.get(eid); if (!e) continue;
        const bk = e.bookmakers.find((b) => b.key === book);
        const open = pts[0][1], cur = pts[pts.length - 1][1];
        out.push({ key: k, event: `${e.away_team} @ ${e.home_team}`, market: marketLabel(mk), selection: pickLabel(mk, { name, price: cur, point: point === '' ? undefined : Number(point), description: desc || undefined }), book: bk?.title ?? book, open, now: cur, points: pts, changePct: (1 / cur - 1 / open) * 100 });
    }
    return out.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
}
