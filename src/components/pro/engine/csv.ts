/*
 * Imported price snapshots (CSV). Pure functions: parse, check every row, show what was accepted and why rows
 * were rejected, and turn accepted rows into the same shape the scanner uses for live prices.
 * Imported prices are a snapshot: they are never shown as live.
 */
import type { OddsEvent, Book, Market, Outcome } from './scan';

export const CSV_COLUMNS = ['event_id', 'start_utc', 'sport', 'league', 'participant_id', 'market', 'period', 'settlement_rule', 'line', 'outcome', 'book', 'decimal_odds', 'observed_utc'] as const;
/** Optional columns that name the teams. Without them the event is named from its team outcomes. */
export const CSV_OPTIONAL = ['home_team', 'away_team'] as const;
export const MAX_FILE_BYTES = 2_000_000;
export const MAX_ROWS = 20_000;
const GAME_MARKETS = new Set(['h2h', 'spreads', 'totals']);
const FULL_GAME = new Set(['game', 'full', 'full_game', 'ft', '']);

export interface Row { n: number; event_id: string; start_utc: string; sport: string; league: string; participant_id: string; market: string; period: string; settlement_rule: string; line: number | null; outcome: string; book: string; decimal_odds: number; observed_utc: string; home_team: string; away_team: string }
export interface Rejected { n: number; reason: string; raw: string }
export interface ImportResult { accepted: Row[]; rejected: Rejected[]; events: OddsEvent[]; observedFrom: number; observedTo: number }

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
    const s = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (q) {
            if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
            else cell += c;
        } else if (c === '"' && cell === '') q = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
        else cell += c;
    }
    if (q) throw new Error('The file ends inside a quoted value. Check for a missing closing quote.');
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/** A cell that a spreadsheet would run as a formula gets a leading apostrophe, so it stays plain text. */
export function safeCell(v: unknown): string {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(safeCell).join(',')).join('\r\n') + '\r\n';
export const templateCsv = () => toCsv([...CSV_COLUMNS, ...CSV_OPTIONAL], []);

const iso = (v: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(v) ? Date.parse(v) : NaN;

/** Check every row. Nothing is guessed: a row that can't be used is rejected with the reason. */
export function validate(text: string, now = Date.now()): ImportResult {
    const table = parseCsv(text);
    if (!table.length) throw new Error('The file is empty.');
    const head = table[0].map((h) => h.trim().toLowerCase());
    const missing = CSV_COLUMNS.filter((c) => !head.includes(c));
    if (missing.length) throw new Error(`The file is missing these columns: ${missing.join(', ')}. Download the template to see the layout.`);
    if (table.length - 1 > MAX_ROWS) throw new Error(`The file has ${table.length - 1} rows; the limit is ${MAX_ROWS}.`);
    const col = (r: string[], c: string) => (r[head.indexOf(c)] ?? '').trim();
    const rejected: Rejected[] = []; const ok: Row[] = [];
    const reject = (n: number, r: string[], reason: string) => rejected.push({ n, reason, raw: r.join(',').slice(0, 200) });

    for (let i = 1; i < table.length; i++) {
        const r = table[i]; const n = i + 1;
        if (r.length > head.length) { reject(n, r, 'More values than columns (check for an unquoted comma).'); continue; }
        const v = Object.fromEntries([...CSV_COLUMNS, ...CSV_OPTIONAL].map((c) => [c, col(r, c)])) as Record<string, string>;
        const blank = CSV_COLUMNS.filter((c) => !['line', 'participant_id', 'period', 'settlement_rule'].includes(c) && !v[c]);
        if (blank.length) { reject(n, r, `Empty: ${blank.join(', ')}.`); continue; }
        const start = iso(v.start_utc), seen = iso(v.observed_utc);
        if (Number.isNaN(start)) { reject(n, r, 'start_utc is not a full UTC time like 2026-12-21T00:30:00Z.'); continue; }
        if (Number.isNaN(seen)) { reject(n, r, 'observed_utc is not a full UTC time like 2026-12-20T22:15:00Z.'); continue; }
        if (seen > now + 5 * 60000) { reject(n, r, 'observed_utc is in the future.'); continue; }
        const market = v.market.toLowerCase();
        if (!GAME_MARKETS.has(market) && !/^(player|batter|pitcher)_[a-z_]+$/.test(market)) { reject(n, r, `Unknown market "${v.market}". Use h2h, spreads, totals or a player market such as player_points.`); continue; }
        const period = v.period.toLowerCase();
        if (!FULL_GAME.has(period)) { reject(n, r, `Only full-game prices can be imported for now (period "${v.period}").`); continue; }
        const d = Number(v.decimal_odds);
        if (!Number.isFinite(d) || d <= 1 || d > 1001) { reject(n, r, `decimal_odds must be a number above 1.00 (got "${v.decimal_odds}").`); continue; }
        let line: number | null = null;
        if (v.line !== '') { line = Number(v.line); if (!Number.isFinite(line) || Math.abs(line) > 1000 || Math.round(line * 4) !== line * 4) { reject(n, r, `line must be a number in steps of 0.25 (got "${v.line}").`); continue; } }
        if (market !== 'h2h' && line == null) { reject(n, r, `${market} needs a line.`); continue; }
        if (market === 'h2h' && line != null) { reject(n, r, 'A moneyline (h2h) has no line; leave it empty.'); continue; }
        const outcome = /^over$/i.test(v.outcome) ? 'Over' : /^under$/i.test(v.outcome) ? 'Under' : v.outcome;
        if ((market === 'totals' || !GAME_MARKETS.has(market)) && outcome !== 'Over' && outcome !== 'Under' && market !== 'player_anytime_td') { reject(n, r, `${market} outcomes must be Over or Under.`); continue; }
        if (!GAME_MARKETS.has(market) && !v.participant_id) { reject(n, r, 'A player market needs participant_id (the player).'); continue; }
        ok.push({ n, event_id: v.event_id, start_utc: new Date(start).toISOString(), sport: v.sport, league: v.league, participant_id: v.participant_id, market, period: 'game', settlement_rule: v.settlement_rule.toLowerCase(), line, outcome, book: v.book, decimal_odds: d, observed_utc: new Date(seen).toISOString(), home_team: v.home_team, away_team: v.away_team });
    }

    // Duplicates: the same price point listed twice. Keep the newer observation.
    const byKey = new Map<string, Row>(); const dupes: Row[] = [];
    const key = (x: Row) => [x.event_id, x.market, x.participant_id, x.line ?? '', x.outcome, x.book.toLowerCase()].join('|');
    for (const x of ok) { const k = key(x), cur = byKey.get(k); if (!cur) { byKey.set(k, x); continue; } if (Date.parse(x.observed_utc) > Date.parse(cur.observed_utc)) { dupes.push(cur); byKey.set(k, x); } else dupes.push(x); }
    for (const x of dupes) rejected.push({ n: x.n, reason: 'Duplicate of another row for the same book and outcome; the newer one was kept.', raw: '' });
    let rows = [...byKey.values()];

    // One event must have one start time and one sport; one market at one book must use one settlement rule.
    const evStart = new Map<string, string>(); const rule = new Map<string, string>(); const bad = new Set<Row>();
    for (const x of rows) {
        const s = evStart.get(x.event_id); if (s && s !== `${x.start_utc}|${x.sport}`) { bad.add(x); rejected.push({ n: x.n, reason: 'Same event_id with a different start time or sport.', raw: '' }); continue; } evStart.set(x.event_id, `${x.start_utc}|${x.sport}`);
        const rk = `${x.event_id}|${x.market}|${x.participant_id}`; const rr = rule.get(rk); if (rr != null && rr !== x.settlement_rule) { bad.add(x); rejected.push({ n: x.n, reason: `Settlement rule "${x.settlement_rule || 'none'}" differs from other rows for this market ("${rr || 'none'}"); they can't be compared.`, raw: '' }); continue; } rule.set(rk, x.settlement_rule);
    }
    rows = rows.filter((x) => !bad.has(x));

    // Full outcome sets: every book's line needs all its sides, or it can't be priced fairly.
    const sets = new Map<string, Row[]>();
    for (const x of rows) { const k = `${x.event_id}|${x.market}|${x.participant_id}|${x.book.toLowerCase()}|${x.market === 'h2h' ? '' : Math.abs(x.line ?? 0)}`; (sets.get(k) ?? sets.set(k, []).get(k)!).push(x); }
    const accepted: Row[] = [];
    for (const set of sets.values()) {
        const m = set[0].market; let full: boolean; let why = '';
        if (m === 'h2h') { full = set.length >= 2 && set.length <= 3 && new Set(set.map((x) => x.outcome)).size === set.length; why = 'A moneyline needs every team (and the draw where there is one) at the same book.'; }
        else if (m === 'spreads') { full = set.length === 2 && set[0].outcome !== set[1].outcome && (set[0].line ?? 0) === -(set[1].line ?? 0); why = 'A spread needs both teams at opposite numbers (for example +3.5 and -3.5) at the same book.'; }
        else if (m === 'player_anytime_td') { full = false; why = 'Anytime touchdown is a one-sided market; it can be stored but not priced fairly.'; }
        else { full = set.length === 2 && set.some((x) => x.outcome === 'Over') && set.some((x) => x.outcome === 'Under') && set[0].line === set[1].line; why = 'An over/under needs both Over and Under at the same number at the same book.'; }
        if (full) accepted.push(...set); else for (const x of set) rejected.push({ n: x.n, reason: why, raw: '' });
    }
    accepted.sort((a, b) => a.n - b.n); rejected.sort((a, b) => a.n - b.n);
    const times = accepted.map((x) => Date.parse(x.observed_utc));
    return { accepted, rejected, events: toEvents(accepted), observedFrom: times.length ? Math.min(...times) : 0, observedTo: times.length ? Math.max(...times) : 0 };
}

/** Accepted rows in the scanner's event shape. Each book's market keeps the time it was observed. */
export function toEvents(rows: Row[]): OddsEvent[] {
    const evs = new Map<string, OddsEvent & { _teams: Set<string> }>();
    for (const x of rows) {
        let e = evs.get(x.event_id);
        if (!e) { e = { id: `import:${x.event_id}`, sport_key: x.sport, sport_title: x.league, commence_time: x.start_utc, home_team: x.home_team, away_team: x.away_team, bookmakers: [], _teams: new Set() }; evs.set(x.event_id, e); }
        if (x.market === 'h2h' || x.market === 'spreads') if (x.outcome.toLowerCase() !== 'draw') e._teams.add(x.outcome);
        const bk = x.book.toLowerCase().replace(/[^a-z0-9]+/g, '');
        let b: Book | undefined = e.bookmakers.find((y) => y.key === bk);
        if (!b) { b = { key: bk, title: x.book, markets: [] }; e.bookmakers.push(b); }
        let m: Market | undefined = b.markets.find((y) => y.key === x.market);
        if (!m) { m = { key: x.market, last_update: x.observed_utc, outcomes: [] }; b.markets.push(m); }
        if (Date.parse(x.observed_utc) < Date.parse(m.last_update ?? x.observed_utc)) m.last_update = x.observed_utc; // the oldest side decides the age
        const o: Outcome = { name: x.outcome, price: x.decimal_odds, ...(x.line != null ? { point: x.line } : {}), ...(x.participant_id && !GAME_MARKETS.has(x.market) ? { description: x.participant_id } : {}) };
        m.outcomes.push(o);
    }
    // A moneyline with a draw (soccer) is a three-way market; the scanner prices it as one, apart from two-way lines.
    for (const e of evs.values()) for (const b of e.bookmakers) for (const m of b.markets) if (m.key === 'h2h' && m.outcomes.length === 3) m.key = 'h2h_3_way';
    return [...evs.values()].map(({ _teams, ...e }) => {
        const t = [..._teams];
        return { ...e, away_team: e.away_team || t[0] || e.id.replace(/^import:/, ''), home_team: e.home_team || t[1] || '' };
    });
}
