/*
 * More ways to bring in prices, all turned into the same PickLabs CSV layout and checked by validate():
 *   Excel (.xlsx), read in the browser with no library (an .xlsx is a zip of XML files);
 *   JSON (an array of rows with the CSV column names, or { rows: [...] });
 *   Quick entry (one market, American odds, several books);
 *   Screenshot reading: finds books, teams, lines and American odds with a confidence for each, and never fills in a
 *   number it isn't sure of. The person reviews everything before it is checked and saved.
 * Imported prices are snapshots from the time they were seen; they are never shown as live.
 */
import { CSV_COLUMNS, CSV_OPTIONAL, toCsv } from './csv';
import type { OddsEvent } from './scan';

export const ALL_COLUMNS = [...CSV_COLUMNS, ...CSV_OPTIONAL] as string[];
const EOCD = 0x06054b50, CEN = 0x02014b50, LOC = 0x04034b50;

/* ---------- Excel (.xlsx) ---------- */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser can\'t open Excel files. Save the sheet as CSV and import that instead.');
    const s = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
}
/** Every file in a zip, read from its central directory. */
export async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Map<string, string>> {
    const v = new DataView(buf), u8 = new Uint8Array(buf), out = new Map<string, string>(), dec = new TextDecoder();
    let e = -1; for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === EOCD) { e = i; break; }
    if (e < 0) throw new Error('This isn\'t a valid Excel (.xlsx) file.');
    let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true);
    for (let k = 0; k < n; k++) {
        if (v.getUint32(p, true) !== CEN) throw new Error('This Excel file is damaged.');
        const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
        const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
        p += 46 + nl + xl + cl;
        if (!want(name)) continue;
        if (v.getUint32(off, true) !== LOC) throw new Error('This Excel file is damaged.');
        const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = u8.subarray(start, start + csize);
        if (method !== 0 && method !== 8) throw new Error('This Excel file uses a packing method PickLabs can\'t read. Save it as CSV instead.');
        out.set(name, dec.decode(method === 8 ? await inflate(raw) : raw));
    }
    return out;
}
const colIndex = (ref: string) => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const c of m?.[1] ?? 'A') n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };
const xmlText = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d))).replace(/&amp;/g, '&');
/** The first worksheet of an .xlsx as rows of text. Dates stored as numbers are turned into UTC times for the time columns. */
export async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
    const files = await unzip(buf, (n) => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
    const wb = files.get('xl/workbook.xml'), rels = files.get('xl/_rels/workbook.xml.rels');
    let sheetPath = 'xl/worksheets/sheet1.xml';
    const rid = wb ? /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb)?.[1] : undefined;
    if (rid && rels) { const t = new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels)?.[1] ?? new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`).exec(rels)?.[1]; if (t) sheetPath = t.startsWith('/') ? t.slice(1) : `xl/${t.replace(/^\.\//, '')}`; }
    const sheet = files.get(sheetPath); if (!sheet) throw new Error('No worksheet found in this Excel file.');
    const shared = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
    const rows: string[][] = [];
    for (const r of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
        const row: string[] = [];
        for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
            const attrs = c[1], body = c[2] ?? '', ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1], t = /\bt="([^"]+)"/.exec(attrs)?.[1];
            const vRaw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1], inline = /<is>[\s\S]*?<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1];
            const val = t === 's' ? shared[Number(vRaw)] ?? '' : t === 'inlineStr' ? xmlText(inline ?? '') : xmlText(vRaw ?? '');
            row[ref ? colIndex(ref) : row.length] = val;
        }
        rows.push(Array.from(row, (x) => x ?? ''));
    }
    // Excel keeps dates as day counts from 1899-12-30; turn those in the time columns into ISO UTC.
    const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
    for (const col of ['start_utc', 'observed_utc']) { const i = head.indexOf(col); if (i < 0) continue; for (const r of rows.slice(1)) if (/^\d+(\.\d+)?$/.test(r[i] ?? '')) r[i] = new Date(Math.round((Number(r[i]) - 25569) * 864e5)).toISOString().replace('.000', ''); }
    return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}
export const rowsToCsv = (rows: string[][]) => (rows.length ? toCsv(rows[0], rows.slice(1)) : '');

/* ---------- JSON ---------- */
export function jsonToCsv(text: string): string {
    let data: unknown;
    try { data = JSON.parse(text); } catch { throw new Error('This isn\'t valid JSON.'); }
    const list = Array.isArray(data) ? data : (data as { rows?: unknown })?.rows;
    if (!Array.isArray(list) || !list.length) throw new Error('JSON must be a list of price rows, or { "rows": [ … ] }, using the template\'s column names.');
    if (list.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) throw new Error('Each JSON row must be an object such as { "event_id": "…", "book": "…", … }.');
    return toCsv(ALL_COLUMNS, list.map((r) => ALL_COLUMNS.map((c) => { const v = (r as Record<string, unknown>)[c]; return v == null ? '' : typeof v === 'object' ? '' : String(v); })));
}

/* ---------- Quick entry (American odds) ---------- */
export const LEAGUES: { id: string; label: string; sport: string }[] = [
    { id: 'NBA', label: 'NBA', sport: 'basketball_nba' }, { id: 'NFL', label: 'NFL', sport: 'americanfootball_nfl' }, { id: 'MLB', label: 'MLB', sport: 'baseball_mlb' },
    { id: 'NHL', label: 'NHL', sport: 'icehockey_nhl' }, { id: 'WNBA', label: 'WNBA', sport: 'basketball_wnba' }, { id: 'NCAAF', label: 'College football', sport: 'americanfootball_ncaaf' },
    { id: 'NCAAB', label: 'College basketball', sport: 'basketball_ncaab' }, { id: 'EPL', label: 'Premier League', sport: 'soccer_epl' }, { id: 'MLS', label: 'MLS', sport: 'soccer_usa_mls' },
    { id: 'UCL', label: 'Champions League', sport: 'soccer_uefa_champs_league' }, { id: 'UFC', label: 'UFC / MMA', sport: 'mma_mixed_martial_arts' }, { id: 'ATP', label: 'Tennis (ATP)', sport: 'tennis_atp' },
];
export const PROP_STATS: { id: string; label: string }[] = [
    { id: 'player_points', label: 'Points' }, { id: 'player_rebounds', label: 'Rebounds' }, { id: 'player_assists', label: 'Assists' }, { id: 'player_threes', label: 'Threes' },
    { id: 'player_points_rebounds_assists', label: 'Pts + Reb + Ast' }, { id: 'player_pass_yds', label: 'Passing yards' }, { id: 'player_rush_yds', label: 'Rushing yards' },
    { id: 'player_reception_yds', label: 'Receiving yards' }, { id: 'player_receptions', label: 'Receptions' }, { id: 'player_shots_on_goal', label: 'Shots on goal' },
    { id: 'batter_hits', label: 'Hits' }, { id: 'batter_total_bases', label: 'Total bases' }, { id: 'pitcher_strikeouts', label: 'Strikeouts' },
];
export type QuickMarket = 'h2h' | 'h2h3' | 'spreads' | 'totals' | 'prop';
export interface QuickBook { book: string; a: string; b: string; draw: string }
export interface Quick { league: string; away: string; home: string; start: string; market: QuickMarket; line: string; player: string; stat: string; rule: string; books: QuickBook[] }
export const parseAmerican = (s: string): number | null => {
    const t = s.trim().toUpperCase().replace(/[−–]/g, '-');
    if (t === 'EVEN' || t === 'EV') return 2;
    if (!/^[+-]?\d{3,5}$/.test(t)) return null;
    const n = Number(t); if (Math.abs(n) < 100) return null;
    return n > 0 ? 1 + n / 100 : 1 + 100 / -n;
};
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** One quick-entry market as CSV rows. Throws with a plain reason when something needed is missing. */
export function quickToCsv(q: Quick, now = new Date()): string {
    const lg = LEAGUES.find((l) => l.id === q.league); if (!lg) throw new Error('Pick a league.');
    if (!q.away.trim() || !q.home.trim()) throw new Error('Type both teams (or both players for tennis and fights).');
    const start = new Date(q.start); if (Number.isNaN(start.getTime())) throw new Error('Pick the game\'s start date and time.');
    const books = q.books.filter((b) => b.book.trim() || b.a.trim() || b.b.trim());
    if (!books.length) throw new Error('Add at least one sportsbook with its prices.');
    const line = q.line.trim();
    if ((q.market === 'spreads' || q.market === 'totals' || q.market === 'prop') && !/^[+-]?\d+(\.\d+)?$/.test(line)) throw new Error('Type the line, for example 3.5 or 220.5.');
    if (q.market === 'prop' && !q.player.trim()) throw new Error('Type the player\'s name.');
    const event = `${lg.id.toLowerCase()}-${slug(q.away)}-at-${slug(q.home)}-${start.toISOString().slice(0, 10)}`;
    const seen = now.toISOString().replace(/\.\d+Z$/, 'Z'), st = start.toISOString().replace(/\.\d+Z$/, 'Z');
    const rows: string[][] = [];
    const add = (book: string, market: string, outcome: string, price: string, ln: string, who = '') => {
        const d = parseAmerican(price); if (d == null) throw new Error(`"${price || 'blank'}" at ${book || 'a book'} isn't American odds like -110 or +145.`);
        rows.push([event, st, lg.sport, lg.id, who, market, 'game', q.rule, ln, outcome, book.trim(), d.toFixed(4), seen, q.home.trim(), q.away.trim()]);
    };
    for (const b of books) {
        if (!b.book.trim()) throw new Error('Every price row needs the sportsbook\'s name.');
        if (q.market === 'h2h' || q.market === 'h2h3') { add(b.book, 'h2h', q.away.trim(), b.a, ''); add(b.book, 'h2h', q.home.trim(), b.b, ''); if (q.market === 'h2h3') add(b.book, 'h2h', 'Draw', b.draw, ''); }
        else if (q.market === 'spreads') { const n = Number(line); add(b.book, 'spreads', q.away.trim(), b.a, String(n)); add(b.book, 'spreads', q.home.trim(), b.b, String(-n)); }
        else if (q.market === 'totals') { add(b.book, 'totals', 'Over', b.a, String(Math.abs(Number(line)))); add(b.book, 'totals', 'Under', b.b, String(Math.abs(Number(line)))); }
        else { add(b.book, q.stat, 'Over', b.a, String(Math.abs(Number(line))), q.player.trim()); add(b.book, q.stat, 'Under', b.b, String(Math.abs(Number(line))), q.player.trim()); }
    }
    return toCsv(ALL_COLUMNS, rows);
}

/* ---------- Screenshot reading ---------- */
export const BOOK_NAMES = ['FanDuel', 'DraftKings', 'BetMGM', 'Caesars', 'Fanatics', 'bet365', 'BetRivers', 'Hard Rock', 'Pinnacle', 'Circa', 'BookMaker', 'Novig', 'ESPN BET', 'theScore', 'BetOnline', 'Bovada', 'PS3838', 'Underdog', 'PrizePicks', 'Sleeper', 'Kalshi', 'Polymarket'];
const TEAMS = ['Hawks', 'Celtics', 'Nets', 'Hornets', 'Bulls', 'Cavaliers', 'Mavericks', 'Nuggets', 'Pistons', 'Warriors', 'Rockets', 'Pacers', 'Clippers', 'Lakers', 'Grizzlies', 'Heat', 'Bucks', 'Timberwolves', 'Pelicans', 'Knicks', 'Thunder', 'Magic', '76ers', 'Suns', 'Trail Blazers', 'Kings', 'Spurs', 'Raptors', 'Jazz', 'Wizards',
    'Cardinals', 'Falcons', 'Ravens', 'Bills', 'Panthers', 'Bears', 'Bengals', 'Browns', 'Cowboys', 'Broncos', 'Lions', 'Packers', 'Texans', 'Colts', 'Jaguars', 'Chiefs', 'Raiders', 'Chargers', 'Rams', 'Dolphins', 'Vikings', 'Patriots', 'Saints', 'Giants', 'Jets', 'Eagles', 'Steelers', '49ers', 'Seahawks', 'Buccaneers', 'Titans', 'Commanders',
    'Diamondbacks', 'Braves', 'Orioles', 'Red Sox', 'Cubs', 'White Sox', 'Reds', 'Guardians', 'Rockies', 'Tigers', 'Astros', 'Royals', 'Angels', 'Dodgers', 'Marlins', 'Brewers', 'Twins', 'Mets', 'Yankees', 'Athletics', 'Phillies', 'Pirates', 'Padres', 'Mariners', 'Rays', 'Rangers', 'Blue Jays', 'Nationals',
    'Ducks', 'Bruins', 'Sabres', 'Flames', 'Hurricanes', 'Blackhawks', 'Avalanche', 'Blue Jackets', 'Stars', 'Red Wings', 'Oilers', 'Wild', 'Canadiens', 'Predators', 'Devils', 'Islanders', 'Senators', 'Flyers', 'Penguins', 'Sharks', 'Kraken', 'Blues', 'Lightning', 'Maple Leafs', 'Utah', 'Canucks', 'Golden Knights', 'Capitals', 'Mammoth'];
export interface OcrWord { text: string; confidence: number }
export interface OcrLine { text: string; confidence: number; words: OcrWord[] }
export interface Found<T> { value: T; confidence: number; sure: boolean; from: string }
export interface Findings { books: Found<string>[]; teams: Found<string>[]; odds: Found<string>[]; lines: Found<string>[]; dates: Found<string>[]; names: Found<string>[]; dropped: number }
export const SURE = 85; // word confidence (0–100) needed before a number is used
/** What a screenshot shows, from OCR lines. Lines with money amounts, balances, emails or account details are dropped. */
export function readFindings(lines: OcrLine[]): Findings {
    const f: Findings = { books: [], teams: [], odds: [], lines: [], dates: [], names: [], dropped: 0 };
    const seen = new Set<string>();
    const push = <T,>(list: Found<T>[], value: T, confidence: number, from: string, need = SURE) => { const k = `${Object.values(f).indexOf(list)}|${String(value)}|${from}`; if (seen.has(k)) return; seen.add(k); list.push({ value, confidence: Math.round(confidence), sure: confidence >= need, from }); };
    for (const ln of lines) {
        const text = ln.text.replace(/[−–]/g, '-').trim(); if (!text) continue;
        if (/\$\s?\d|balance|deposit|withdraw|account|@[a-z0-9_.-]+\.[a-z]|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|password|bet slip id|ticket #/i.test(text)) { f.dropped++; continue; }
        const conf = (w: string) => ln.words.find((x) => x.text.replace(/[−–]/g, '-').includes(w))?.confidence ?? ln.confidence;
        for (const b of BOOK_NAMES) if (new RegExp(`\\b${b.replace(/ /g, '\\s?')}\\b`, 'i').test(text)) push(f.books, b, ln.confidence, text, 60);
        for (const t of TEAMS) if (new RegExp(`\\b${t}\\b`, 'i').test(text)) push(f.teams, t, ln.confidence, text, 60);
        for (const m of text.matchAll(/(?<![\w.])([+-]\d{3,4}|EVEN)(?![\w.])/gi)) { const v = m[1].toUpperCase(); if (v !== 'EVEN' && Math.abs(Number(v)) < 100) continue; push(f.odds, v, conf(m[1]), text); }
        for (const m of text.matchAll(/\b(o|u|over|under)\s?(\d{1,3}(?:\.5|\.0)?)\b/gi)) push(f.lines, `${/^o/i.test(m[1]) ? 'Over' : 'Under'} ${m[2]}`, conf(m[2]), text);
        for (const m of text.matchAll(/(?<![\w.])([+-]\d{1,2}(?:\.5)?)(?![\w.\d])/g)) if (Math.abs(Number(m[1])) < 60) push(f.lines, m[1], conf(m[1]), text);
        for (const m of text.matchAll(/\b((?:Today|Tomorrow|Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,?\s*(?:\d{1,2}\/\d{1,2})?\s*,?\s*\d{1,2}:\d{2}\s?[AP]M)\b/gi)) push(f.dates, m[1], ln.confidence, text, 60);
        for (const m of text.matchAll(/\b([A-Z][a-z'.-]+(?:\s[A-Z][a-z'.-]+){1,2})\b/g)) if (!TEAMS.some((t) => m[1].includes(t)) && !BOOK_NAMES.some((b) => m[1].toLowerCase().includes(b.toLowerCase())) && !/^(Today|Tomorrow|Over|Under|Total|Spread|Moneyline|Points|Player|Game|Lines|Odds)\b/.test(m[1])) push(f.names, m[1], ln.confidence, text, 70);
    }
    return f;
}
/** A first quick-entry draft from the findings: only values the reader was sure of; everything stays editable. */
export function draftFromFindings(f: Findings, q: Quick): Quick {
    const sure = <T,>(xs: Found<T>[]) => xs.filter((x) => x.sure).map((x) => x.value);
    const teams = sure(f.teams), odds = sure(f.odds), lines = sure(f.lines), books = sure(f.books);
    const ou = lines.find((l) => /^(Over|Under) /.test(l));
    const market: QuickMarket = ou ? (f.names.length && !teams.length ? 'prop' : 'totals') : lines.length ? 'spreads' : 'h2h';
    return {
        ...q, market,
        away: teams[0] ?? q.away, home: teams[1] ?? q.home,
        player: market === 'prop' ? (sure(f.names)[0] ?? q.player) : q.player,
        line: ou ? ou.replace(/^(Over|Under) /, '') : market === 'spreads' ? lines[0].replace(/^\+/, '') : q.line,
        books: [{ book: books[0] ?? q.books[0]?.book ?? '', a: odds[0] ?? '', b: odds[1] ?? '', draw: '' }, ...q.books.slice(1)],
    };
}

/* ---------- Combining snapshots ---------- */
/** Adds new events and books to earlier ones; a book's newer market replaces its older copy. */
export function mergeEvents(a: OddsEvent[], b: OddsEvent[]): OddsEvent[] {
    const out = new Map(a.map((e) => [e.id, structuredClone(e)]));
    for (const e of b) {
        const cur = out.get(e.id); if (!cur) { out.set(e.id, structuredClone(e)); continue; }
        for (const bk of e.bookmakers) {
            const have = cur.bookmakers.find((x) => x.key === bk.key);
            if (!have) { cur.bookmakers.push(structuredClone(bk)); continue; }
            for (const m of bk.markets) { const i = have.markets.findIndex((x) => x.key === m.key && JSON.stringify(x.outcomes.map((o) => [o.description, Math.abs(o.point ?? 0)]).sort()) === JSON.stringify(m.outcomes.map((o) => [o.description, Math.abs(o.point ?? 0)]).sort())); if (i >= 0) have.markets[i] = structuredClone(m); else have.markets.push(structuredClone(m)); }
        }
    }
    return [...out.values()];
}
