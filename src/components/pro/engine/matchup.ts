/*
 * Pure helpers for the player matchup panel (Odds, Similar, Defense, Shooting, Rankings). No network here, so every
 * rule can be tested. Inputs are ESPN public-feed values; nothing is estimated beyond what each function says.
 */

/** American odds to the bookmaker's implied chance (still includes its margin). */
export function implied(american: number): number | null {
    if (!Number.isFinite(american) || american === 0 || Math.abs(american) < 100) return null;
    return american < 0 ? -american / (-american + 100) : 100 / (american + 100);
}

/** Two moneylines to win chances with the bookmaker's margin removed (each implied chance divided by their sum). */
export function noVig(a: number, b: number): [number, number] | null {
    const pa = implied(a), pb = implied(b);
    if (pa == null || pb == null) return null;
    return [pa / (pa + pb), pb / (pa + pb)];
}

/** Spread for each team from ESPN's "details" text such as "BKN -1.5" (the favorite and its number). */
export function spreads(details: string | undefined, homeAbbr: string, awayAbbr: string, homeSpread?: number): { home: number | null; away: number | null } {
    const m = /^([A-Z]{2,4})\s+(-?\d+(?:\.\d+)?)$/.exec(String(details ?? '').trim());
    if (m) {
        const n = Number(m[2]);
        if (m[1] === homeAbbr) return { home: n, away: -n };
        if (m[1] === awayAbbr) return { home: -n, away: n };
    }
    if (/^even|pk|pick/i.test(String(details ?? ''))) return { home: 0, away: 0 };
    return Number.isFinite(homeSpread) ? { home: homeSpread!, away: -homeSpread! } : { home: null, away: null };
}

/** NBA position to the group ESPN box scores use: G, F or C. */
export function posGroup(pos: string | undefined): 'G' | 'F' | 'C' | null {
    const p = String(pos ?? '').toUpperCase().trim();
    if (!p) return null;
    if (p === 'C' || p === 'FC' || p === 'C-F') return 'C';
    if (p.endsWith('G') || p === 'G-F' || p === 'GF') return 'G';
    if (p.endsWith('F') || p === 'F-C' || p === 'F-G') return 'F';
    return null;
}

/** NBA stats on the player page: the box-score columns they add up, and the season-average field for each part. */
export const NBA_STATS: Record<string, { box: string[]; avg: (string | null)[] }> = {
    points: { box: ['PTS'], avg: ['avgPoints'] }, reb: { box: ['REB'], avg: ['avgRebounds'] }, ast: { box: ['AST'], avg: ['avgAssists'] },
    '3pm': { box: ['3PT'], avg: [null] }, pra: { box: ['PTS', 'REB', 'AST'], avg: ['avgPoints', 'avgRebounds', 'avgAssists'] },
    pr: { box: ['PTS', 'REB'], avg: ['avgPoints', 'avgRebounds'] }, pa: { box: ['PTS', 'AST'], avg: ['avgPoints', 'avgAssists'] },
    ra: { box: ['REB', 'AST'], avg: ['avgRebounds', 'avgAssists'] }, stl: { box: ['STL'], avg: ['avgSteals'] }, blk: { box: ['BLK'], avg: ['avgBlocks'] },
};

/** A box-score cell to a number: "9-19" (made-attempted) gives the made part; "--" or blanks give null. */
export function cell(v: string | undefined): number | null {
    const s = String(v ?? '').trim();
    const m = /^(\d+)-(\d+)$/.exec(s); if (m) return Number(m[1]);
    return /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
/** Sum of the given columns for one player row; null if any part is missing. */
export function boxValue(labels: string[], stats: string[], cols: string[]): number | null {
    let t = 0;
    for (const c of cols) { const i = labels.indexOf(c); const v = i < 0 ? null : cell(stats[i]); if (v == null) return null; t += v; }
    return t;
}
/** Season average for a stat from ESPN's athlete overview (names + values); null when a part isn't published. */
export function seasonAvg(names: string[], values: string[], parts: (string | null)[]): number | null {
    let t = 0;
    for (const p of parts) { if (!p) return null; const i = names.indexOf(p); const v = i < 0 ? NaN : Number(values[i]); if (!Number.isFinite(v)) return null; t += v; }
    return Math.round(t * 10) / 10;
}

/** Rank among teams, 1 = best. lowerIsBetter for things like points allowed. Ties share a rank. */
export function rankOf(value: number, all: number[], lowerIsBetter: boolean): number {
    return all.filter((x) => (lowerIsBetter ? x < value : x > value)).length + 1;
}

// ── NBA shot zones (same as the iPhone app). ESPN play-by-play: x 0–50 ft across the court, y in feet from the baseline end. ──
export const HOOP = { x: 25, y: 0.75 };
export const ZONES = [
    { id: 'rim', name: 'At the rim', pts: 2 }, { id: 'paint', name: 'In the paint', pts: 2 }, { id: 'key', name: 'Top of the key', pts: 2 },
    { id: 'lbase', name: 'Left baseline', pts: 2 }, { id: 'lelbow', name: 'Left elbow', pts: 2 }, { id: 'rbase', name: 'Right baseline', pts: 2 }, { id: 'relbow', name: 'Right elbow', pts: 2 },
    { id: 'lcorner', name: 'Left corner three', pts: 3 }, { id: 'rcorner', name: 'Right corner three', pts: 3 }, { id: 'lwing', name: 'Left wing three', pts: 3 }, { id: 'rwing', name: 'Right wing three', pts: 3 }, { id: 'top3', name: 'Top three', pts: 3 },
] as const;
export type ZoneId = typeof ZONES[number]['id'];
export function zoneOf(x: number, y: number, three: boolean): ZoneId | undefined {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 50 || y < -6 || y > 42) return undefined;
    const dx = x - HOOP.x, d = Math.hypot(dx, y - HOOP.y);
    if (three) return y <= 9.5 ? (dx < 0 ? 'lcorner' : 'rcorner') : Math.abs(dx) <= 8 ? 'top3' : dx < 0 ? 'lwing' : 'rwing';
    if (d <= 4) return 'rim';
    if (Math.abs(dx) <= 8) return y <= 14.5 ? 'paint' : 'key';
    return dx < 0 ? (y <= 9.5 ? 'lbase' : 'lelbow') : y <= 9.5 ? 'rbase' : 'relbow';
}
export interface Shot { x: number; y: number; three: boolean; made: boolean }
export interface ZoneRow { made: number; att: number; pts: number; pct: number | null }
export function zoneTable(shots: Shot[]): Record<ZoneId, ZoneRow> {
    const t = Object.fromEntries(ZONES.map((z) => [z.id, { made: 0, att: 0, pts: 0, pct: null }])) as Record<ZoneId, ZoneRow>;
    for (const s of shots) { const z = zoneOf(s.x, s.y, s.three); if (!z) continue; t[z].att++; if (s.made) { t[z].made++; t[z].pts += s.three ? 3 : 2; } }
    for (const z of ZONES) { const r = t[z.id]; r.pct = r.att ? r.made / r.att : null; }
    return t;
}
/** How a defense's allowed FG% in a zone compares with all shots in the same games: weak, neutral, tough, or none (under 8 shots). */
export const zoneGrade = (allowed: ZoneRow | undefined, base: ZoneRow | undefined, minAtt = 8) =>
    !allowed || allowed.att < minAtt || !base || !base.att || allowed.pct == null || base.pct == null ? 'none' : allowed.pct - base.pct > 0.03 ? 'weak' : allowed.pct - base.pct < -0.03 ? 'tough' : 'neutral';
