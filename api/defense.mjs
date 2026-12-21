// GET /api/defense — NBA defense numbers for the Props Explorer, from public ESPN data, cached at the edge for 6 hours.
// - byPos: what each team allowed to guards, forwards and centers a game over the last 14 days of completed games (box scores).
// - pace / defRtg: possessions a game and points allowed per 100 possessions, estimated from each team's season averages.
// Nothing is guessed: a team the feeds don't answer for is left out.
import { allowedInGame, summarize, paceAndRating } from './_defense.mjs';

const BASE = 'https://site.api.espn.com/apis';
const DAYS = 14;
const get = (u) => fetch(u, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
async function pool(xs, n, f) { const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) { const k = i++; out[k] = await f(xs[k]); } })); return out; }
const ymd = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  if ((req.query.league ?? 'nba') !== 'nba') return res.status(400).json({ error: 'Only the NBA for now' });
  const days = Array.from({ length: DAYS }, (_, i) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 1 - i); return ymd(d); });
  const boards = await pool(days, 7, (d) => get(`${BASE}/site/v2/sports/basketball/nba/scoreboard?dates=${d}`));
  const events = boards.flatMap((b) => (b?.events ?? []).filter((e) => e.status?.type?.completed).map((e) => String(e.id)));
  const games = (await pool(events, 10, async (id) => allowedInGame(await get(`${BASE}/site/v2/sports/basketball/nba/summary?event=${id}`)))).filter(Boolean);
  const byPos = summarize(games);

  const standings = await get(`${BASE}/v2/sports/basketball/nba/standings`);
  const entries = []; const walk = (n) => { if (n?.standings?.entries) entries.push(...n.standings.entries); for (const c of n?.children ?? []) walk(c); }; walk(standings);
  const teams = entries.map((e) => ({ id: String(e.team?.id ?? ''), abbr: String(e.team?.abbreviation ?? ''), allowed: Number((e.stats ?? []).find((s) => s.name === 'avgPointsAgainst')?.value) })).filter((t) => t.id && t.abbr);
  const stats = await pool(teams, 10, async (t) => {
    const j = await get(`${BASE}/site/v2/sports/basketball/nba/teams/${t.id}/statistics`);
    const all = (j?.results?.stats?.categories ?? []).flatMap((c) => c.stats ?? []);
    const v = (k) => Number(all.find((s) => s.name === k)?.value);
    const pr = paceAndRating({ fga: v('avgFieldGoalsAttempted'), oreb: v('avgOffensiveRebounds'), tov: v('avgTurnovers'), fta: v('avgFreeThrowsAttempted') }, t.allowed);
    return pr ? { abbr: t.abbr, ...pr } : null;
  });
  const pace = Object.fromEntries(stats.filter(Boolean).map((x) => [x.abbr, { pace: x.pace, defRtg: x.defRtg }]));

  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=21600, stale-while-revalidate=86400');
  return res.status(200).json({
    league: 'nba', asOf: new Date().toISOString(), days: DAYS, games: games.length, byPos, pace,
    source: 'ESPN public box scores, standings and team statistics',
  });
}
