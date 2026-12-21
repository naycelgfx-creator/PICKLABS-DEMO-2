/*
 * Past results for middles: final totals and winning margins of this season's completed games, from every team's
 * public schedule (read through the site relay). Used to show how often a middle window actually happened.
 */
import { get, put } from './store';

const ESPN: Record<string, string> = { basketball_nba: 'basketball/nba', americanfootball_nfl: 'football/nfl', icehockey_nhl: 'hockey/nhl', baseball_mlb: 'baseball/mlb', basketball_wnba: 'basketball/wnba' };
export const hasResults = (sport: string) => !!ESPN[sport];
const relay = (u: string) => `/api/espn?u=${encodeURIComponent(u)}`;
const getJson = async (u: string) => { const r = await fetch(relay(u)); if (!r.ok) throw new Error(`The sports feed answered ${r.status}`); return r.json(); };

export interface Results { totals: Map<number, number>; margins: Map<number, number>; games: number; at: number }
type Raw = { at: number; games: [string, number, number][] }; // [event id, home score, away score]
const mem = new Map<string, Promise<Results>>();
export function loadResults(sport: string): Promise<Results> {
    let p = mem.get(sport);
    if (!p) {
        p = (async () => {
            const path = ESPN[sport]; if (!path) throw new Error('No past results for this sport.');
            const key = `results:${sport}`; let raw = await get<Raw | null>(key, null);
            if (!raw || Date.now() - raw.at > 12 * 3600e3) {
                const teams = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${path}/teams`);
                const ids: string[] = (teams.sports?.[0]?.leagues?.[0]?.teams ?? []).map((t: { team: { id: string } }) => t.team.id);
                const seen = new Map<string, [string, number, number]>();
                for (let i = 0; i < ids.length; i += 6) await Promise.allSettled(ids.slice(i, i + 6).map(async (id) => {
                    const s = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${path}/teams/${id}/schedule`);
                    for (const e of s.events ?? []) {
                        const c = e.competitions?.[0]; if (!c?.status?.type?.completed || seen.has(e.id)) continue;
                        const h = c.competitors?.find((x: { homeAway: string }) => x.homeAway === 'home'), a = c.competitors?.find((x: { homeAway: string }) => x.homeAway === 'away');
                        const hs = Number(h?.score?.value ?? h?.score), as = Number(a?.score?.value ?? a?.score);
                        if (Number.isFinite(hs) && Number.isFinite(as)) seen.set(e.id, [e.id, hs, as]);
                    }
                }));
                raw = { at: Date.now(), games: [...seen.values()] }; await put(key, raw);
            }
            const totals = new Map<number, number>(), margins = new Map<number, number>();
            for (const [, h, a] of raw.games) { totals.set(h + a, (totals.get(h + a) ?? 0) + 1); const m = Math.abs(h - a); margins.set(m, (margins.get(m) ?? 0) + 1); }
            return { totals, margins, games: raw.games.length, at: raw.at };
        })();
        p.catch(() => mem.delete(sport)); mem.set(sport, p);
    }
    return p;
}
/**
 * How often a total landed inside [lo, hi]. For margins the feed can't say which team was favored, so this counts games
 * decided by that many points by either team: a window of 7 to 7 counts every 7-point game.
 */
export function frequency(r: Results, variable: 'total' | 'margin', lo: number, hi: number) {
    let a = lo, b = hi;
    if (variable === 'margin') { a = lo > 0 ? lo : hi < 0 ? -hi : 0; b = Math.max(Math.abs(lo), Math.abs(hi)); }
    const d = variable === 'total' ? r.totals : r.margins; let n = 0;
    for (const [v, c] of d) if (v >= a && v <= b) n += c;
    return { hits: n, games: r.games, pct: r.games ? n / r.games : 0, from: a, to: b };
}
