/*
 * Game-log splits for the player view. Pure functions, tested in tests/engine/brief.test.mjs.
 * Only facts the game log records are used: date, home or away, opponent and the box-score stats.
 */
export interface SplitGame { date: string; atVs: string; opp: string; s: Record<string, number> }
export interface SplitFilter { where: 'all' | 'home' | 'away'; minMinutes: number; rest: 'all' | 'b2b' | '1' | '2+'; opp: string; from: string; to: string }
export const NO_FILTER: SplitFilter = { where: 'all', minMinutes: 0, rest: 'all', opp: '', from: '', to: '' };
export const SMALL_SAMPLE = 10;

/** Minutes played, when the feed records them (basketball); otherwise null. */
export function minutesOf(s: Record<string, number>): number | null {
    const v = s.minutes ?? s.MIN ?? s.min; return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
/** Days off before each game, counted from his previous game in the log (games he missed are not in the log). */
export function restDays<T extends { date: string }>(games: T[]): Map<T, number | null> {
    const out = new Map<T, number | null>(); const sorted = [...games].sort((a, b) => (a.date < b.date ? -1 : 1));
    sorted.forEach((g, i) => {
        if (!i) { out.set(g, null); return; }
        const d0 = new Date(sorted[i - 1].date), d1 = new Date(g.date);
        const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        out.set(g, Math.round((day(d1) - day(d0)) / 86400e3) - 1);
    });
    return out;
}
export function applySplit<T extends SplitGame>(games: T[], f: SplitFilter, rest = restDays(games)): T[] {
    return games.filter((g) => {
        if (f.where === 'home' && g.atVs === '@') return false;
        if (f.where === 'away' && g.atVs !== '@') return false;
        if (f.minMinutes > 0) { const m = minutesOf(g.s); if (m == null || m < f.minMinutes) return false; }
        if (f.rest !== 'all') { const r = rest.get(g); if (r == null) return false; if (f.rest === 'b2b' && r !== 0) return false; if (f.rest === '1' && r !== 1) return false; if (f.rest === '2+' && r < 2) return false; }
        if (f.opp && g.opp !== f.opp) return false;
        const d = g.date.slice(0, 10);
        if (f.from && d < f.from) return false;
        if (f.to && d > f.to) return false;
        return true;
    });
}
/** Plain words for every active filter, so the screen can list them. */
export function describeSplit(f: SplitFilter): string[] {
    const out: string[] = [];
    if (f.where !== 'all') out.push(f.where === 'home' ? 'Home games' : 'Road games');
    if (f.minMinutes > 0) out.push(`${f.minMinutes}+ minutes`);
    if (f.rest !== 'all') out.push(f.rest === 'b2b' ? 'Second game of a back-to-back' : f.rest === '1' ? 'One day of rest' : 'Two or more days of rest');
    if (f.opp) out.push(`vs ${f.opp}`);
    if (f.from || f.to) out.push(`${f.from || 'start'} to ${f.to || 'today'}`);
    return out;
}
