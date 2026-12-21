/*
 * Positive EV filters and saved presets. Pure functions, so the Sharp Gamelines preset can be regression-tested.
 */
import type { EvRow, ScanSettings } from './scan';
import type { DevigMethod } from './math';

export interface EvFilter {
    q: string; market: string; minEv: number; oddsLo: number; oddsHi: number; when: 'all' | 'pre' | 'live' | 'soon' | 'next24'; maxAge: number; qual: 'all' | 'good' | 'fair';
    kx: number; maxVig: number; maxVar: number; fairLo: number; fairHi: number; betType: 'all' | 'games' | 'props';
}
export const DEFAULT_FILTER: EvFilter = { q: '', market: 'all', minEv: 1, oddsLo: -1000, oddsHi: 1000, when: 'all', maxAge: 0, qual: 'all', kx: 0.5, maxVig: 0, maxVar: 0, fairLo: -10000, fairHi: 10000, betType: 'all' };

export const american = (d: number) => (d >= 2 ? (d - 1) * 100 : -100 / (d - 1));

/** Which rows pass a filter. Variation is in percentage points of fair probability (largest minus smallest reference). */
export function filterEv(rows: EvRow[], f: EvFilter, now = Date.now(), onlyIds?: Set<string>) {
    return rows.filter((r) => {
        const live = Date.parse(r.start) <= now; const am = american(r.price), fam = american(r.fairOdds); const prop = !!r.player;
        if (f.maxVig && r.vig > f.maxVig) return false;
        if (f.maxVar && r.variation > f.maxVar) return false;
        if (fam < f.fairLo || fam > f.fairHi) return false;
        if (f.betType !== 'all' && (f.betType === 'props') !== prop) return false;
        if (f.when === 'next24' && (live || Date.parse(r.start) - now > 24 * 3600e3)) return false;
        if (f.when === 'pre' && live) return false;
        if (f.when === 'live' && !live) return false;
        if (f.when === 'soon' && (live || Date.parse(r.start) - now >= 3 * 3600e3)) return false;
        if (r.ev < f.minEv) return false;
        if (f.market !== 'all' && r.marketKey !== f.market) return false;
        if (am < f.oddsLo || am > f.oddsHi) return false;
        if (f.q && !`${r.selection} ${r.event} ${r.book}`.toLowerCase().includes(f.q.toLowerCase())) return false;
        if (f.maxAge && r.ageMin > f.maxAge) return false;
        if (f.qual !== 'all' && !(r.quality === f.qual || (f.qual === 'fair' && r.quality === 'good'))) return false;
        if (onlyIds && !onlyIds.has(r.id)) return false;
        return true;
    });
}

/* ---------- Presets: versioned, checked before use ---------- */
export const PRESET_VERSION = 1;
export interface Preset { version: number; name: string; filter: EvFilter; settings?: Partial<Pick<ScanSettings, 'fair' | 'method' | 'weights' | 'required' | 'minFairBooks'>>; sports?: string[] }

/** Sharp Gamelines, as supplied: average cut removal, PS3838/Circa/BookMaker at 50 each (one third each when all three
 *  have the line), no required books, one reference book is enough, EV 1%+, cut under 8%, variation under 3 points,
 *  fair odds −300 to +200, game lines only, next 24 hours, MLB/NFL/NBA/NHL, half Kelly. */
export const SHARP_GAMELINES: Preset = {
    version: PRESET_VERSION, name: 'Sharp Gamelines',
    filter: { ...DEFAULT_FILTER, minEv: 1, maxVig: 8, maxVar: 3, fairLo: -300, fairHi: 200, betType: 'games', when: 'next24', kx: 0.5, oddsLo: -10000, oddsHi: 10000 },
    settings: { fair: 'consensus', method: 'average', weights: { ps3838: 50, circa: 50, bookmaker: 50 }, required: [], minFairBooks: 1 },
    sports: ['baseball_mlb', 'americanfootball_nfl', 'basketball_nba', 'icehockey_nhl'],
};
export const SHARP_BOOKS = [{ key: 'ps3838', name: 'PS3838' }, { key: 'circa', name: 'Circa' }, { key: 'bookmaker', name: 'BookMaker' }];

const METHODS: DevigMethod[] = ['multiplicative', 'additive', 'shin', 'power', 'probit', 'average', 'worst'];
const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** Check a preset (for example one shared as a file). Throws with the first problem found; unknown fields are dropped. */
export function parsePreset(input: unknown): Preset {
    const p = input as Partial<Preset>;
    if (!p || typeof p !== 'object') throw new Error('Not a preset.');
    if (p.version !== PRESET_VERSION) throw new Error(`This preset is version ${String(p.version)}; PickLabs reads version ${PRESET_VERSION}.`);
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 60) throw new Error('The preset needs a name of 1–60 characters.');
    const f = p.filter as Partial<EvFilter> | undefined; if (!f || typeof f !== 'object') throw new Error('The preset has no filters.');
    const out: EvFilter = { ...DEFAULT_FILTER };
    const checks: [keyof EvFilter, number, number][] = [['minEv', -100, 1000], ['oddsLo', -100000, 100000], ['oddsHi', -100000, 100000], ['maxAge', 0, 10080], ['kx', 0, 1], ['maxVig', 0, 100], ['maxVar', 0, 100], ['fairLo', -100000, 100000], ['fairHi', -100000, 100000]];
    for (const [k, lo, hi] of checks) { if (f[k] === undefined) continue; if (!num(f[k], lo, hi)) throw new Error(`"${k}" must be a number from ${lo} to ${hi}.`); (out[k] as number) = f[k] as number; }
    if (f.when !== undefined) { if (!['all', 'pre', 'live', 'soon', 'next24'].includes(f.when)) throw new Error('"when" is not a known time range.'); out.when = f.when; }
    if (f.qual !== undefined) { if (!['all', 'good', 'fair'].includes(f.qual)) throw new Error('"qual" is not a known quality level.'); out.qual = f.qual; }
    if (f.betType !== undefined) { if (!['all', 'games', 'props'].includes(f.betType)) throw new Error('"betType" must be all, games or props.'); out.betType = f.betType; }
    if (f.market !== undefined) { if (typeof f.market !== 'string' || f.market.length > 60) throw new Error('"market" is not valid.'); out.market = f.market; }
    if (f.q !== undefined) { if (typeof f.q !== 'string' || f.q.length > 100) throw new Error('"q" is not valid.'); out.q = f.q; }
    if (out.fairLo > out.fairHi || out.oddsLo > out.oddsHi) throw new Error('A lowest value is above its highest value.');
    const res: Preset = { version: PRESET_VERSION, name: p.name.trim(), filter: out };
    if (p.settings) {
        const s = p.settings; const set: Preset['settings'] = {};
        if (s.method !== undefined) { if (!METHODS.includes(s.method)) throw new Error('Unknown cut-removal method.'); set.method = s.method; }
        if (s.fair !== undefined) { if (typeof s.fair !== 'string' || !/^[a-z0-9_]{1,40}$/.test(s.fair)) throw new Error('"fair" is not valid.'); set.fair = s.fair; }
        if (s.weights !== undefined) { if (!s.weights || typeof s.weights !== 'object') throw new Error('"weights" is not valid.'); set.weights = {}; for (const [k, v] of Object.entries(s.weights)) { if (!/^[a-z0-9_]{1,40}$/.test(k) || !num(v, 0, 100)) throw new Error(`Weight for "${k}" must be 0–100.`); set.weights[k] = v; } }
        if (s.required !== undefined) { if (!Array.isArray(s.required) || s.required.some((x) => typeof x !== 'string' || !/^[a-z0-9_]{1,40}$/.test(x))) throw new Error('"required" must be a list of book keys.'); set.required = s.required; }
        if (s.minFairBooks !== undefined) { if (!num(s.minFairBooks, 1, 20) || !Number.isInteger(s.minFairBooks)) throw new Error('"minFairBooks" must be a whole number from 1 to 20.'); set.minFairBooks = s.minFairBooks; }
        res.settings = set;
    }
    if (p.sports !== undefined) { if (!Array.isArray(p.sports) || p.sports.some((x) => typeof x !== 'string' || !/^[a-z0-9_]{1,60}$/.test(x))) throw new Error('"sports" must be a list of sport keys.'); res.sports = p.sports; }
    return res;
}
