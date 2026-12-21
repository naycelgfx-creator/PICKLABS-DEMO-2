/*
 * NBA shot and matchup data from public play-by-play and box scores (ESPN game summaries, through the site's relay).
 * Every number is counted from real plays: shot locations, ESPN's own shot descriptions, and box-score lines.
 * Pure helpers are exported for tests.
 */
import { getJson, type League } from './data';
import { thisSeason } from './explorer';
import type { StatDef } from './research';

/* eslint-disable @typescript-eslint/no-explicit-any -- the feed's JSON is loosely shaped; fields are read with fallbacks. */
export interface Shot { player: string; team: string; made: boolean; three: boolean; x: number; y: number; ft: number | null; type: string; text: string; assisted: boolean; freeThrow: boolean; value: number }
export interface BoxLine { id: string; name: string; short: string; pos: string; team: string; teamId: string; min: number; s: Record<string, number> }
export interface Summary { id: string; date: string; home: string; away: string; homeId: string; awayId: string; shots: Shot[]; box: BoxLine[] }

const summaries = new Map<string, Promise<Summary>>();
export function loadSummary(lg: League, event: string): Promise<Summary> {
    let p = summaries.get(event);
    if (!p) {
        p = getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/summary?event=${event}`).then((s: any) => toSummary(event, s));
        p.catch(() => summaries.delete(event)); summaries.set(event, p);
    }
    return p;
}

export function toSummary(event: string, s: any): Summary {
    const comp = s.header?.competitions?.[0] ?? {};
    const cs: any[] = comp.competitors ?? [];
    const home = cs.find((c) => c.homeAway === 'home') ?? {}, away = cs.find((c) => c.homeAway === 'away') ?? {};
    const teamOf = new Map<string, string>(); // athlete id -> team abbreviation
    const box: BoxLine[] = [];
    for (const t of (s.boxscore?.players ?? []) as any[]) {
        const abbr = String(t.team?.abbreviation ?? ''); const tid = String(t.team?.id ?? '');
        const st = t.statistics?.[0] ?? {}; const names: string[] = st.names ?? st.labels ?? [];
        for (const a of (st.athletes ?? []) as any[]) {
            const id = String(a.athlete?.id ?? ''); if (!id) continue; teamOf.set(id, abbr);
            if (a.didNotPlay || !(a.stats ?? []).length) continue;
            box.push({ id, name: a.athlete?.displayName ?? '', short: a.athlete?.shortName ?? a.athlete?.displayName ?? '', pos: a.athlete?.position?.abbreviation ?? '', team: abbr, teamId: tid, min: Number(a.stats[names.indexOf('MIN')] ?? 0) || 0, s: boxStats(names, a.stats) });
        }
    }
    const shots: Shot[] = [];
    for (const pl of (s.plays ?? []) as any[]) {
        if (!pl.shootingPlay) continue;
        const parts: any[] = pl.participants ?? []; const shooter = String(parts[0]?.athlete?.id ?? ''); if (!shooter) continue;
        const text = String(pl.text ?? ''); const type = String(pl.type?.text ?? '');
        const freeThrow = /free throw/i.test(type) || /free throw/i.test(text);
        const ft = text.match(/(\d+)-foot/); const x = Number(pl.coordinate?.x), y = Number(pl.coordinate?.y);
        shots.push({
            player: shooter, team: teamOf.get(shooter) ?? '', made: !!pl.scoringPlay, three: /three point/i.test(text) || Number(pl.scoreValue) === 3,
            x: Number.isFinite(x) ? x : NaN, y: Number.isFinite(y) ? y : NaN, ft: ft ? Number(ft[1]) : null, type, text, assisted: /assists\)/i.test(text), freeThrow, value: Number(pl.scoreValue) || 0,
        });
    }
    return { id: event, date: String(comp.date ?? ''), home: String(home.team?.abbreviation ?? ''), away: String(away.team?.abbreviation ?? ''), homeId: String(home.team?.id ?? ''), awayId: String(away.team?.id ?? ''), shots, box };
}

/** Box-score columns to the same stat names the game logs use, so the stat catalog works on both. */
export function boxStats(names: string[], vals: string[]): Record<string, number> {
    const out: Record<string, number> = {};
    const num = (v: string) => { const x = Number(String(v).replace(/[^0-9.-]/g, '')); return Number.isFinite(x) ? x : undefined; };
    names.forEach((n, i) => {
        const v = String(vals[i] ?? ''); const pair = v.split('-');
        const set = (k: string, x: number | undefined) => { if (x !== undefined) out[k] = x; };
        switch (n) {
            case 'MIN': set('minutes', num(v)); break; case 'PTS': set('points', num(v)); break; case 'REB': set('totalRebounds', num(v)); break;
            case 'AST': set('assists', num(v)); break; case 'STL': set('steals', num(v)); break; case 'BLK': set('blocks', num(v)); break;
            case 'TO': set('turnovers', num(v)); break; case 'PF': set('fouls', num(v)); break;
            case 'FG': if (pair.length === 2) { set('fieldGoalsMade', num(pair[0])); set('fieldGoalsAttempted', num(pair[1])); } break;
            case '3PT': if (pair.length === 2) { set('threePointFieldGoalsMade', num(pair[0])); set('threePointFieldGoalsAttempted', num(pair[1])); } break;
            case 'FT': if (pair.length === 2) { set('freeThrowsMade', num(pair[0])); set('freeThrowsAttempted', num(pair[1])); } break;
        }
    });
    return out;
}

/* ---------- Zones (court feet: x 0–50 across, y from the baseline; the rim sits near x 25, y 0 in this feed) ---------- */
export type Zone = 'ra' | 'paint' | 'mid' | 'lc3' | 'rc3' | 'ab3';
export const ZONES: { id: Zone; label: string }[] = [
    { id: 'ra', label: 'Restricted area' }, { id: 'paint', label: 'Paint (outside restricted area)' }, { id: 'mid', label: 'Mid-range' },
    { id: 'lc3', label: 'Left corner 3' }, { id: 'rc3', label: 'Right corner 3' }, { id: 'ab3', label: 'Above the break 3' },
];
export function zoneOf(s: Shot): Zone | null {
    if (s.freeThrow) return null;
    const hasXY = Number.isFinite(s.x) && Number.isFinite(s.y) && s.x >= 0 && s.x <= 50 && s.y >= 0 && s.y < 60;
    const dist = s.ft ?? (hasXY ? Math.hypot(s.x - 25, s.y) : null);
    if (s.three) {
        if (hasXY && s.y <= 9) return s.x < 25 ? 'lc3' : 'rc3';
        return 'ab3';
    }
    if (dist == null) return null;
    if (dist <= 4) return 'ra';
    if (hasXY ? Math.abs(s.x - 25) <= 8 && s.y <= 19 : dist <= 14) return 'paint';
    return 'mid';
}
export interface ZoneRow { id: Zone; label: string; fga: number; fgm: number; share: number | null; pct: number | null }
export function zoneTable(shots: Shot[]): { rows: ZoneRow[]; fga: number } {
    const fg = shots.filter((s) => !s.freeThrow); const zs = fg.map((s) => ({ s, z: zoneOf(s) })).filter((x) => x.z);
    const fga = zs.length;
    return { fga, rows: ZONES.map((z) => { const xs = zs.filter((x) => x.z === z.id); const m = xs.filter((x) => x.s.made).length; return { id: z.id, label: z.label, fga: xs.length, fgm: m, share: fga ? Math.round((xs.length / fga) * 100) : null, pct: xs.length ? Math.round((m / xs.length) * 100) : null }; }) };
}

/* ---------- Shot types from ESPN's own shot descriptions ---------- */
export type Kind = 'close' | 'cs' | 'pull' | 'other';
export const KINDS: { id: Kind; label: string; help: string }[] = [
    { id: 'close', label: 'Within 10 ft', help: 'Layups, dunks, floaters, hooks and any shot 10 feet or closer' },
    { id: 'cs', label: 'Assisted jumpers', help: 'Jump shots beyond 10 feet that were assisted (made) or plain jump shots without a dribble move (missed)' },
    { id: 'pull', label: 'Off the dribble', help: 'Shots ESPN describes as pull-up, step-back, fadeaway, turnaround or running jumpers' },
    { id: 'other', label: 'Other jumpers', help: 'Unassisted made jump shots ESPN gives no move for' },
];
export function kindOf(s: Shot): Kind | null {
    if (s.freeThrow) return null;
    const t = `${s.type} ${s.text}`.toLowerCase();
    const dist = s.ft ?? (Number.isFinite(s.x) && Number.isFinite(s.y) ? Math.hypot(s.x - 25, s.y) : null);
    if (/layup|dunk|tip|hook|finger roll|alley oop|putback/.test(t) || (dist != null && dist <= 10)) return 'close';
    if (/pull ?up|step ?back|fade ?away|turnaround|running|driving/.test(t)) return 'pull';
    if (s.assisted || !s.made) return 'cs';
    return 'other';
}
export function kindTable(shots: Shot[]) {
    const xs = shots.map((s) => ({ s, k: kindOf(s) })).filter((x) => x.k); const n = xs.length;
    return { n, rows: KINDS.map((k) => { const a = xs.filter((x) => x.k === k.id); const m = a.filter((x) => x.s.made).length; return { ...k, fga: a.length, share: n ? Math.round((a.length / n) * 100) : null, pct: a.length ? Math.round((m / a.length) * 100) : null }; }) };
}

/** Where his points came from, counted from made shots and free throws. */
export function scoring(shots: Shot[], games: number) {
    const made = shots.filter((s) => s.made);
    const pts = (f: (s: Shot) => boolean) => made.filter(f).reduce((t, s) => t + (s.value || (s.freeThrow ? 1 : s.three ? 3 : 2)), 0);
    const rows = [
        { label: 'Threes', p: pts((s) => !s.freeThrow && s.three) },
        { label: 'Within 10 ft', p: pts((s) => !s.freeThrow && !s.three && kindOf(s) === 'close') },
        { label: 'Two-point jumpers', p: pts((s) => !s.freeThrow && !s.three && kindOf(s) !== 'close') },
        { label: 'Free throws', p: pts((s) => s.freeThrow) },
    ];
    const total = rows.reduce((t, r) => t + r.p, 0);
    const fgm = made.filter((s) => !s.freeThrow); const ast = fgm.filter((s) => s.assisted).length;
    return { games, total, rows: rows.map((r) => ({ ...r, perGame: games ? r.p / games : 0, share: total ? Math.round((r.p / total) * 100) : 0 })), assistedPct: fgm.length ? Math.round((ast / fgm.length) * 100) : null };
}

/* ---------- Loading ---------- */
async function pool<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
    const out: R[] = []; let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) { const k = i++; out[k] = await f(xs[k]); } }));
    return out;
}
/** The player's shots in his last n games this season. */
export async function playerShots(lg: League, playerId: string, eventIds: string[]) {
    const sums = (await pool(eventIds, 4, (e) => loadSummary(lg, e).catch(() => null))).filter(Boolean) as Summary[];
    return { games: sums.length, shots: sums.flatMap((s) => s.shots.filter((x) => x.player === playerId)), usage: usageRate(sums, playerId) };
}
/**
 * Usage rate over these games: the share of his team's possessions he used while on the floor (Basketball-Reference formula),
 * 100 x ((FGA + 0.44 FTA + TOV) x (team minutes / 5)) / (minutes x (team FGA + 0.44 team FTA + team TOV)), summed over the games.
 */
export function usageRate(sums: Summary[], playerId: string): number | null {
    let num = 0, den = 0;
    for (const s of sums) {
        const me = s.box.find((b) => b.id === playerId); if (!me || !me.min) continue;
        const team = s.box.filter((b) => b.teamId === me.teamId);
        const t = (k: string) => team.reduce((a, b) => a + (b.s[k] ?? 0), 0);
        const tmMin = t('minutes'); const tmPoss = t('fieldGoalsAttempted') + 0.44 * t('freeThrowsAttempted') + t('turnovers');
        const mine = (me.s.fieldGoalsAttempted ?? 0) + 0.44 * (me.s.freeThrowsAttempted ?? 0) + (me.s.turnovers ?? 0);
        if (!(tmMin > 0 && tmPoss > 0)) continue;
        num += mine * (tmMin / 5); den += me.min * tmPoss;
    }
    return den > 0 ? Math.round((1000 * num) / den) / 10 : null;
}
/** The opponent's last n completed games: summaries, newest first. */
export async function teamRecent(lg: League, teamId: string, n: number): Promise<Summary[]> {
    const sch: any = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/teams/${teamId}/schedule`);
    const done = ((sch.events ?? []) as any[]).filter((e) => e.competitions?.[0]?.status?.type?.completed).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, n);
    return (await pool(done.map((e) => String(e.id)), 4, (e) => loadSummary(lg, e).catch(() => null))).filter(Boolean) as Summary[];
}
/** Shots taken against a team (by its opponents) in these games. */
export const shotsAgainst = (sums: Summary[], team: string) => sums.flatMap((s) => s.shots.filter((x) => x.team && x.team !== team));

export interface Similar { date: string; id: string; name: string; team: string; pos: string; min: number; result: number; avg: number | null; diffPct: number | null }
/** Players at the same position who played at least 15 minutes against this team, with their own season average for the stat. */
export async function similarVs(lg: League, sums: Summary[], team: string, pos: string, d: StatDef, excludeId: string): Promise<Similar[]> {
    const lines = sums.flatMap((s) => s.box.filter((b) => b.team !== team && b.id !== excludeId && b.min >= 15 && samePos(b.pos, pos)).map((b) => ({ s, b })));
    return pool(lines, 4, async ({ s, b }) => {
        const result = d.calc(b.s);
        const log = await thisSeason(lg, b.id).catch(() => []);
        const vals = log.filter((g) => g.season === 'this').map((g) => d.calc(g.s)).filter((v): v is number => v !== undefined);
        const avg = vals.length ? vals.reduce((a, c) => a + c, 0) / vals.length : null;
        return { date: s.date, id: b.id, name: b.short || b.name, team: b.team, pos: b.pos, min: b.min, result: result ?? NaN, avg, diffPct: avg && result !== undefined ? Math.round(((result - avg) / avg) * 100) : null };
    }).then((xs) => xs.filter((x) => Number.isFinite(x.result)).sort((a, b) => (a.date < b.date ? 1 : -1)));
}
export const samePos = (a: string, b: string) => { const g = (p: string) => (/C/.test(p) ? 'C' : /F/.test(p) ? 'F' : /G/.test(p) ? 'G' : p); return !!a && !!b && g(a) === g(b); };
/* eslint-enable @typescript-eslint/no-explicit-any */
