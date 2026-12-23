/*
 * Data for the Props Explorer (table + Explore mode). Everything here is read from public feeds through the
 * site's relay, or from prices the visitor imported or loaded with their own key. Nothing is estimated or made up:
 * a value that can't be loaded stays empty and the screen says so.
 */
import { getJson, loadGames, normName, type League, type Game, type Side } from './data';
import { parse, CATALOG, halfLine, type LogGame, type StatDef } from './research';
import { get } from './engine/store';
import type { OddsEvent } from './engine/scan';

export interface RosterPlayer {
    id: string; name: string; short: string; pos: string; headshot: string; jersey: string;
    teamId: string; team: string; teamName: string; teamLogo: string; color: string;
    injury?: Injury;
}
export interface Injury { status: string; note: string; date: string }

/* Positions worth a prop row in each league (the feeds' own position codes). */
const KEEP: Record<string, (pos: string) => boolean> = {
    nba: () => true,
    nfl: (p) => ['QB', 'RB', 'WR', 'TE', 'FB'].includes(p),
    nhl: (p) => p !== 'G',
};

/* eslint-disable @typescript-eslint/no-explicit-any -- the feeds' JSON is loosely shaped; every field is read with a fallback. */
const rosters = new Map<string, Promise<RosterPlayer[]>>();
export function loadTeam(lg: League, side: Side): Promise<RosterPlayer[]> {
    const k = lg.id + side.id; let p = rosters.get(k);
    if (!p) {
        p = getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/teams/${side.id}/roster`).then((r) => {
            const out: RosterPlayer[] = [];
            for (const grp of (r.athletes ?? []) as any[]) {
                const list: any[] = grp.items ? grp.items : [grp];
                // NFL rosters keep injured-reserve players in their own group.
                const out_ = /injured|suspended|practice/i.test(String(grp.position ?? ''));
                if (/practice|suspended/i.test(String(grp.position ?? ''))) continue;
                for (const a of list) {
                    if (!a?.id) continue;
                    const pos = a.position?.abbreviation ?? '';
                    if (!(KEEP[lg.id] ?? (() => true))(pos)) continue;
                    out.push({
                        id: String(a.id), name: a.displayName ?? a.fullName ?? '', short: a.shortName ?? a.displayName ?? '', pos,
                        headshot: a.headshot?.href ?? '', jersey: a.jersey ?? '', teamId: side.id, team: side.abbr, teamName: side.name, teamLogo: side.logo, color: side.color,
                        ...(out_ ? { injury: { status: 'Injured reserve', note: '', date: '' } } : {}),
                    });
                }
            }
            return out;
        });
        p.catch(() => rosters.delete(k)); rosters.set(k, p);
    }
    return p;
}

const injuries = new Map<string, Promise<Map<string, Injury>>>();
/** The league's injury report: athlete id -> status. Empty when the feed has none for the league. */
export function loadInjuries(lg: League): Promise<Map<string, Injury>> {
    let p = injuries.get(lg.id);
    if (!p) {
        p = getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/injuries`).then((r) => {
            const m = new Map<string, Injury>();
            for (const t of (r.injuries ?? []) as any[]) for (const i of (t.injuries ?? []) as any[]) {
                const href = (i.athlete?.links ?? []).map((l: any) => String(l.href ?? '')).find((h: string) => /\/id\/\d+/.test(h)) ?? '';
                const id = String(i.athlete?.id ?? href.match(/\/id\/(\d+)/)?.[1] ?? '');
                if (id) m.set(id, { status: String(i.status ?? i.type?.description ?? ''), note: String(i.shortComment ?? ''), date: String(i.date ?? '') });
            }
            return m;
        }).catch(() => new Map());
        injuries.set(lg.id, p);
        p.then(() => setTimeout(() => injuries.delete(lg.id), 10 * 60_000));
    }
    return p;
}

export interface Defense { abbr: string; allowed: number; rank: number; record: string; last10: string }
const defense = new Map<string, Promise<Map<string, Defense>>>();
/**
 * Points (goals in hockey) each team allows per game this season, from the standings.
 * rank 1 = allows the fewest (toughest), rank N = allows the most (softest).
 */
export function loadDefense(lg: League): Promise<Map<string, Defense>> {
    let p = defense.get(lg.id);
    if (!p) {
        p = getJson(`https://site.api.espn.com/apis/v2/sports/${lg.path}/standings`).then((r) => {
            const entries: any[] = [];
            const walk = (n: any) => { if (n?.standings?.entries) entries.push(...n.standings.entries); for (const c of n?.children ?? []) walk(c); };
            walk(r);
            const rows = entries.flatMap((e) => {
                const st = (k: string) => (e.stats ?? []).find((x: any) => x.name === k || x.type === k);
                const allowed = Number(st('avgPointsAgainst')?.value ?? NaN);
                const num = (k: string) => Number(st(k)?.value ?? 0) || 0;
                const gp = Number(st('gamesPlayed')?.value ?? NaN) || num('wins') + num('losses') + num('ties') + num('otLosses');
                const total = Number(st('pointsAgainst')?.value ?? NaN);
                const per = Number.isFinite(allowed) ? allowed : Number.isFinite(total) && gp > 0 ? total / gp : NaN;
                if (!e.team?.abbreviation || !Number.isFinite(per)) return [];
                return [{ abbr: String(e.team.abbreviation), allowed: per, rank: 0, record: String(st('overall')?.displayValue ?? ''), last10: String(st('Last Ten Games')?.displayValue ?? '') }];
            });
            rows.sort((a, b) => a.allowed - b.allowed).forEach((x, i) => { x.rank = i + 1; });
            return new Map(rows.map((x) => [x.abbr, x]));
        }).catch(() => new Map());
        defense.set(lg.id, p);
    }
    return p;
}

/* ---------- Game logs ---------- */
export interface Log { games: LogGame[]; last?: LogGame[] }
const logs = new Map<string, Promise<LogGame[]>>();
function seasonLog(lg: League, id: string, season?: string): Promise<LogGame[]> {
    const k = `${lg.id}${id}${season ?? ''}`; let p = logs.get(k);
    if (!p) {
        const base = `https://site.web.api.espn.com/apis/common/v3/sports/${lg.path}/athletes/${id}/gamelog`;
        p = getJson(season ? `${base}?season=${season}` : base).then((raw) => ({ raw, games: parse(raw, season ? 'last' : 'this') })).then(({ raw, games }) => {
            if (season) return games;
            // With no season given, the feed answers with the player's latest season, which is last season for
            // someone who hasn't played yet this year. Games more than 150 days old can't be this season's.
            const newest = games.length ? Date.parse(games[games.length - 1].date) : NaN;
            if (Number.isFinite(newest) && Date.now() - newest > STALE_MS) {
                lastSeason.set(lg.id + id, '');
                return games.map((g) => ({ ...g, season: 'last' as const }));
            }
            lastSeason.set(lg.id + id, prevSeasonParam(raw));
            return games;
        });
        p.catch(() => logs.delete(k)); logs.set(k, p);
    }
    return p;
}
const lastSeason = new Map<string, string>();
export const STALE_MS = 150 * 86_400_000;
function prevSeasonParam(raw: any): string {
    const label: string = (raw?.seasonTypes ?? []).find((s: any) => /regular/i.test(s.displayName ?? ''))?.displayName ?? '';
    const y = label.match(/(\d{4})(-\d{2})?/);
    return y ? (y[2] ? y[1] : String(Number(y[1]) - 1)) : '';
}
/** This season's games (one request; enough for the table). */
export const thisSeason = (lg: League, id: string) => seasonLog(lg, id);
/** This season and last season, oldest first (for Explore mode). */
export async function bothSeasons(lg: League, id: string): Promise<LogGame[]> {
    const now = await seasonLog(lg, id);
    const prev = lastSeason.get(lg.id + id);
    const old = prev ? await seasonLog(lg, id, prev).catch(() => []) : [];
    return [...old, ...now];
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ---------- Lines ---------- */
/** Prop market keys (The Odds API names, also used by the import center) for each stat in the catalog. */
export const MARKET_FOR: Record<string, Record<string, string>> = {
    nba: { points: 'player_points', reb: 'player_rebounds', ast: 'player_assists', '3pm': 'player_threes', pra: 'player_points_rebounds_assists', pr: 'player_points_rebounds', pa: 'player_points_assists', ra: 'player_rebounds_assists', stl: 'player_steals', blk: 'player_blocks', sb: 'player_blocks_steals', tov: 'player_turnovers', dd: 'player_double_double', td: 'player_triple_double' },
    nfl: { passyds: 'player_pass_yds', passtd: 'player_pass_tds', comp: 'player_pass_completions', patt: 'player_pass_attempts', int: 'player_pass_interceptions', rec: 'player_receptions', recyds: 'player_reception_yds', rushyds: 'player_rush_yds', rushatt: 'player_rush_attempts', rryds: 'player_rush_reception_yds', lngrec: 'player_reception_longest', lngrush: 'player_rush_longest' },
    nhl: { sog: 'player_shots_on_goal', pts: 'player_points', g: 'player_goals', a: 'player_assists', ppp: 'player_power_play_points' },
};
export interface BookLine { line: number; over?: number; under?: number; overBook?: string; underBook?: string; books: number; source: 'import' }
/** Lines per player and stat from the prices the visitor imported in the Market Scanner (kept in this browser). */
export async function importedLines(lg: League): Promise<{ at: number; lines: Map<string, BookLine> } | null> {
    const snap = await get<{ events: OddsEvent[]; observedTo: number } | null>('import', null);
    if (!snap?.events?.length) return null;
    const want = MARKET_FOR[lg.id] ?? {}; const byMarket = new Map(Object.entries(want).map(([stat, mk]) => [mk, stat]));
    const acc = new Map<string, { pts: number[]; over?: [number, string]; under?: [number, string]; books: Set<string> }>();
    for (const e of snap.events) for (const b of e.bookmakers ?? []) for (const m of b.markets ?? []) {
        const stat = byMarket.get(m.key); if (!stat) continue;
        for (const o of m.outcomes ?? []) {
            if (!o.description || o.point == null) continue;
            const k = `${normName(o.description)}|${stat}`;
            const a = acc.get(k) ?? { pts: [], books: new Set<string>() };
            a.pts.push(o.point); a.books.add(b.title || b.key);
            if (/^over$/i.test(o.name) && (!a.over || o.price > a.over[0])) a.over = [o.price, b.title || b.key];
            if (/^under$/i.test(o.name) && (!a.under || o.price > a.under[0])) a.under = [o.price, b.title || b.key];
            acc.set(k, a);
        }
    }
    const lines = new Map<string, BookLine>();
    for (const [k, a] of acc) {
        const s = [...a.pts].sort((x, y) => x - y); const line = s[s.length >> 1];
        lines.set(k, { line, over: a.over?.[0], under: a.under?.[0], overBook: a.over?.[1], underBook: a.under?.[1], books: a.books.size, source: 'import' });
    }
    return { at: snap.observedTo, lines };
}

/* ---------- Math on a game log (pure, tested) ---------- */
export const statDefs = (lg: League): StatDef[] => CATALOG[lg.id] ?? [];
export const series = (games: LogGame[], d: StatDef) => games.flatMap((g) => { const v = d.calc(g.s); return v === undefined ? [] : [{ g, v }]; });
/** Hits over the line; pushes (exactly the line) are left out of both counts. */
export function hits(xs: number[], line: number) {
    let over = 0, under = 0, push = 0;
    for (const v of xs) { if (v > line) over++; else if (v < line) under++; else push++; }
    const n = over + under;
    return { over, under, push, n, pct: n ? Math.round((over / n) * 100) : null };
}
export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export function streakOf(xs: number[], line: number) {
    const r = [...xs].reverse().filter((v) => v !== line); if (!r.length) return null;
    const over = r[0] > line; let n = 0; for (const v of r) { if ((v > line) === over) n++; else break; }
    return { over, n };
}
export const refLine = (xs: number[]) => halfLine(xs);
/** Implied chance from decimal odds, as a whole percent. */
export const implied = (dec?: number) => (dec && dec > 1 ? Math.round(100 / dec) : null);

/* ---------- The slate ---------- */
export interface Slate { games: Game[]; teams: { game: Game; side: Side; opp: Side; home: boolean }[] }
export async function loadSlate(lg: League, day: Date): Promise<Slate> {
    // Football is weekly: take every game in the next 7 days. Other leagues: that one day.
    const days = lg.id === 'nfl' ? Array.from({ length: 7 }, (_, i) => { const d = new Date(day); d.setDate(d.getDate() + i); return d; }) : [day];
    const all = (await Promise.all(days.map((d) => loadGames(lg, d).catch(() => [] as Game[])))).flat();
    const seen = new Set<string>();
    const games = all.filter((g) => g.state !== 'post' && !seen.has(g.id) && (seen.add(g.id), true)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const teams = games.flatMap((g) => [{ game: g, side: g.away, opp: g.home, home: false }, { game: g, side: g.home, opp: g.away, home: true }]);
    return { games, teams };
}

/* ---------- Defense by position, pace and defensive rating (NBA, /api/defense) ---------- */
export interface DefPos {
    asOf: string; days: number; games: number;
    byPos: { teams: Record<string, { gp: number; pos: Record<'G' | 'F' | 'C', Record<string, number>> }>; n: number };
    pace: Record<string, { pace: number; defRtg: number | null }>;
}
let defPos: Promise<DefPos | null> | null = null;
export function loadDefPos(lg: League): Promise<DefPos | null> {
    if (lg.id !== 'nba') return Promise.resolve(null);
    if (!defPos) { defPos = fetch('/api/defense?league=nba').then((r) => (r.ok ? r.json() : null)).catch(() => null); defPos.then((x) => { if (!x) defPos = null; }); }
    return defPos;
}
export const posFamily = (p: string): 'G' | 'F' | 'C' | '' => (/C/.test(p) ? 'C' : /F/.test(p) ? 'F' : /G/.test(p) ? 'G' : '');
export interface Ranked { value: number; rank: number; n: number }
/** What this team allowed a game to this position in this stat, and its rank (1 = allows the fewest). Undefined when the stat can't be counted from box scores. */
export function defVsPos(dp: DefPos | null, d: StatDef, opp: string, pos: string): Ranked | undefined {
    const f = posFamily(pos); if (!dp || !f || d.id === 'dd' || d.id === 'td' || d.id === 'fta' || d.id === 'fga') return undefined;
    const vals = Object.entries(dp.byPos.teams).flatMap(([abbr, t]) => { const v = d.calc(t.pos[f]); return v === undefined ? [] : [{ abbr, v }]; });
    const me = vals.find((x) => x.abbr === opp); if (!me) return undefined;
    return { value: me.v, rank: vals.filter((x) => x.v < me.v).length + 1, n: vals.length };
}
/** Rank by pace (1 = slowest) or by defensive rating (1 = best defense, fewest points per 100 possessions). */
export function teamRank(dp: DefPos | null, opp: string, key: 'pace' | 'defRtg'): Ranked | undefined {
    if (!dp) return undefined;
    const vals = Object.entries(dp.pace).flatMap(([abbr, t]) => (t[key] == null ? [] : [{ abbr, v: t[key] as number }]));
    const me = vals.find((x) => x.abbr === opp); if (!me) return undefined;
    return { value: me.v, rank: vals.filter((x) => x.v < me.v).length + 1, n: vals.length };
}
/** Letter grade for the matchup from the defense-vs-position rank: the softer the defense, the better the grade for an over. */
export function grade(r?: Ranked): string | null {
    if (!r || r.n < 5) return null;
    const p = (r.rank - 1) / (r.n - 1); // 0 = toughest, 1 = softest
    return p >= 0.9 ? 'A+' : p >= 0.8 ? 'A' : p >= 0.7 ? 'A-' : p >= 0.6 ? 'B+' : p >= 0.5 ? 'B' : p >= 0.4 ? 'C+' : p >= 0.3 ? 'C' : p >= 0.2 ? 'D' : 'F';
}
/** Days of rest before each game (from the dates in the log): 0 = second night of a back-to-back. */
export function restDays(games: LogGame[]): Map<string, number> {
    const m = new Map<string, number>(); const gs = [...games].sort((a, b) => (a.date < b.date ? -1 : 1));
    for (let i = 1; i < gs.length; i++) {
        const a = new Date(gs[i - 1].date), b = new Date(gs[i].date);
        const days = Math.round((Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) - Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate())) / 86_400_000) - 1;
        if (days >= 0 && days < 30) m.set(gs[i].id, days);
    }
    return m;
}
/** What this team allowed a game in this stat to all positions together, and its rank (1 = allows the fewest). */
export function teamAllowed(dp: DefPos | null, d: StatDef, opp: string): Ranked | undefined {
    if (!dp) return undefined;
    const vals = Object.entries(dp.byPos.teams).flatMap(([abbr, t]) => {
        const v = (['G', 'F', 'C'] as const).map((f) => d.calc(t.pos[f]));
        return v.some((x) => x === undefined) ? [] : [{ abbr, v: (v as number[]).reduce((a, b) => a + b, 0) }];
    });
    const me = vals.find((x) => x.abbr === opp); if (!me) return undefined;
    return { value: me.v, rank: vals.filter((x) => x.v < me.v).length + 1, n: vals.length };
}
