import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { NBA_STATS, boxValue, noVig, posGroup, rankOf, seasonAvg, spreads, zoneGrade, zoneTable, ZONES, type Shot, type ZoneId } from './engine/matchup';
import './playertools.css';
import { NflDefense, NflSimilar, Usage } from './NflTools';
import { WeatherView } from './WeatherTool';

/*
 * Player matchup panel, shared by picklabs.bet and the iPhone app: Odds, Usage, Similar, Defense, Shooting, Injuries, Weather, Rankings.
 * Football's Usage, Similar and Defense come from nflverse play-by-play (NflTools.tsx); Weather from Open-Meteo (WeatherTool.tsx).
 * Everything comes from ESPN's free public feeds (through the website's relay; the app reads them directly):
 *   Odds — DraftKings lines that ESPN publishes with each game (win chances are the moneylines with the margin removed).
 *   Similar / Defense — the opponent's last 10 box scores: players at the same position, against their own season averages.
 *   Shooting — play-by-play shot locations: his last 10 games, and what the opponent allowed in its last 10.
 *   Rankings — league standings. Injuries — ESPN's injury report for the game.
 * Nothing is estimated or filled in. Missing data says so.
 */
export type Tile = 'odds' | 'usage' | 'similar' | 'defense' | 'shooting' | 'injuries' | 'weather' | 'rankings';
export interface Team { id: string; abbr: string; name?: string; logo?: string }
export interface ToolsProps {
    league: { id: string; path: string };
    player: { id: string; name: string; pos?: string };
    stat: { id: string; label: string; keys?: string[] };
    mine: Team; opp: Team;
    gameId?: string;
    tiles?: Tile[];
}

/* eslint-disable @typescript-eslint/no-explicit-any -- ESPN's JSON is loosely shaped; every field is read with a fallback. */
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/', WEB = 'https://site.web.api.espn.com/apis/common/v3/sports/', STAND = 'https://site.api.espn.com/apis/v2/sports/';
const memo = new Map<string, Promise<any>>();
function espn(u: string): Promise<any> {
    let p = memo.get(u);
    if (!p) {
        p = fetch(`/api/espn?u=${encodeURIComponent(u)}`, { headers: { accept: 'application/json' } }).then((r) => { if (!r.ok) throw new Error(`ESPN answered ${r.status}`); return r.json(); });
        p.catch(() => memo.delete(u)); memo.set(u, p);
    }
    return p;
}
async function inBatches<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>): Promise<(R | null)[]> {
    const out: (R | null)[] = [];
    for (let i = 0; i < xs.length; i += n) out.push(...(await Promise.all(xs.slice(i, i + n).map((x) => f(x).catch(() => null)))));
    return out;
}
const summary = (path: string, id: string) => espn(`${SITE}${path}/summary?event=${id}`);
const NBA_ALIAS: Record<string, string> = { pts: 'points', points: 'points', reb: 'reb', ast: 'ast', '3pm': '3pm', pra: 'pra', pr: 'pr', pa: 'pa', ra: 'ra', stl: 'stl', blk: 'blk' };
const nbaStat = (id: string) => NBA_STATS[NBA_ALIAS[id.toLowerCase()] ?? ''];
const daysAgo = (iso: string) => { const d = Math.round((Date.now() - Date.parse(iso)) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
const f1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : (Math.round(v * 10) / 10).toString());
const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const am = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : v > 0 ? `+${v}` : `${v}`);

/** Tonight's game between the two teams, from the player's team schedule, when the page didn't pass one in. */
async function findGame(path: string, mine: Team, opp: Team): Promise<string | null> {
    const s = await espn(`${SITE}${path}/teams/${mine.id}/schedule`);
    const e = (s.events ?? []).find((x: any) => !x.competitions?.[0]?.status?.type?.completed && x.competitions?.[0]?.competitors?.some((c: any) => String(c.team?.id) === String(opp.id)));
    return e ? String(e.id) : null;
}
/** The opponent's last 10 finished games, newest first, as ESPN summaries. */
async function oppGames(path: string, opp: Team) {
    const s = await espn(`${SITE}${path}/teams/${opp.id}/schedule`);
    const done = (s.events ?? []).filter((x: any) => x.competitions?.[0]?.status?.type?.completed).slice(-10).reverse();
    const sums = await inBatches(done, 4, (e: any) => summary(path, String(e.id)));
    return sums.filter(Boolean) as any[];
}

/** One tile failing (odd data from a feed) shows a message instead of taking the whole panel down. */
class Guard extends Component<{ children: ReactNode }, { err: string | null }> {
    state = { err: null as string | null };
    static getDerivedStateFromError(e: Error) { return { err: e.message || 'unknown error' }; }
    componentDidCatch(e: Error) { console.error('[PickLabs] matchup tile', e); }
    render() { return this.state.err ? <div className="pro-empty">This part couldn't be shown ({this.state.err}). Pick another tile or try again later.</div> : this.props.children; }
}

let lastTab: Tile | null = null; // the tile picked last, kept when the page redraws
export function PlayerTools(props0: ToolsProps) {
    const pos = usePosition(props0);
    const props = { ...props0, player: { ...props0.player, pos } };
    const { league, opp } = props;
    const nba = league.id === 'nba', nfl = league.id === 'nfl';
    const outdoor = /football|baseball|soccer/.test(league.path);
    const all: [Tile, string][] = [['odds', 'Odds'], ['usage', 'Usage'], ['similar', 'Similar'], ['defense', 'Defense'], ['shooting', 'Shooting'], ['injuries', 'Injuries'], ['weather', 'Weather'], ['rankings', 'Rankings']];
    const fits = (t: Tile) => (t === 'usage' ? nfl : t === 'similar' || t === 'defense' ? nba || nfl : t === 'shooting' ? nba : t === 'weather' ? outdoor : true);
    const show = all.filter(([t]) => (props.tiles ?? all.map((x) => x[0])).includes(t) && fits(t));
    const cols = show.length <= 4 ? show.length : show.length === 5 || show.length === 6 || show.length === 9 ? 3 : 4;
    const [tab, setTabRaw] = useState<Tile>(() => (lastTab && show.some(([t]) => t === lastTab) ? lastTab : show[0]?.[0] ?? 'odds'));
    const setTab = (t: Tile) => { lastTab = t; setTabRaw(t); };
    if (!show.length) return null;
    return (
        <section className="pro-pv__panel ptl" aria-label={`Matchup tools against ${opp.abbr}`}>
            <div className="ptl__tiles" role="tablist" aria-label="Matchup tools" style={{ '--ptl-cols': cols } as React.CSSProperties}>
                {show.map(([t, l]) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}><Icon t={t} /><span>{l}</span></button>)}
            </div>
            <div className="ptl__body" role="tabpanel"><Guard key={tab}>
                {tab === 'odds' && <Odds {...props} />}
                {tab === 'usage' && <Usage {...props} />}
                {tab === 'similar' && (nfl ? <NflSimilar {...props} /> : <Similar {...props} />)}
                {tab === 'defense' && (nfl ? <NflDefense {...props} /> : <Defense {...props} />)}
                {tab === 'weather' && <Weather {...props} />}
                {tab === 'shooting' && <Shooting {...props} />}
                {tab === 'rankings' && <Rankings {...props} />}
                {tab === 'injuries' && <Injuries {...props} />}
            </Guard></div>
        </section>
    );
}

/** The player's position, from the page or (when it doesn't know) from ESPN's athlete record. */
function usePosition(p: ToolsProps) {
    const got = useAsync(async () => (p.player.pos ? p.player.pos : (await espn(`${WEB}${p.league.path}/athletes/${p.player.id}`))?.athlete?.position?.abbreviation ?? ''), [p.player.id, p.player.pos]);
    return p.player.pos || got.data || undefined;
}
function useAsync<T>(f: () => Promise<T>, deps: unknown[]) {
    const [s, set] = useState<{ data?: T; err?: string }>({});
    useEffect(() => { let live = true; set({}); f().then((data) => live && set({ data })).catch((e) => live && set({ err: (e as Error).message })); return () => { live = false; }; },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        deps);
    return s;
}
const Wait = ({ text }: { text: string }) => <div className="pro-empty" role="status"><span className="pro-spin" />{text}</div>;
const Fail = ({ text }: { text: string }) => <div className="pro-empty">{text}</div>;

function useGame({ league, mine, opp, gameId }: ToolsProps) {
    return useAsync(async () => {
        const id = gameId ?? (await findGame(league.path, mine, opp));
        if (!id) return null;
        return summary(league.path, id);
    }, [league.path, mine.id, opp.id, gameId]);
}

/* ── Odds ── */
function Odds(p: ToolsProps) {
    const g = useGame(p);
    if (g.err) return <Fail text={`Couldn't load the game: ${g.err}`} />;
    if (g.data === undefined) return <Wait text="Loading the game's lines…" />;
    if (!g.data) return <Fail text={`No upcoming ${p.mine.abbr} vs ${p.opp.abbr} game in ESPN's schedule.`} />;
    const s = g.data, pc = s.pickcenter?.[0];
    const comps = s.header?.competitions?.[0]?.competitors ?? [];
    const home = comps.find((c: any) => c.homeAway === 'home'), away = comps.find((c: any) => c.homeAway === 'away');
    if (!pc || !home || !away) return <Fail text="ESPN hasn't published lines for this game yet." />;
    const ml = { home: Number(pc.homeTeamOdds?.moneyLine), away: Number(pc.awayTeamOdds?.moneyLine) };
    const win = noVig(ml.home, ml.away);
    const sp = spreads(pc.details, home.team?.abbreviation, away.team?.abbreviation, Number(pc.spread));
    const side = (c: any, w: number | null, isHome: boolean) => ({ abbr: c.team?.abbreviation, name: c.team?.displayName, logo: c.team?.logo ?? c.team?.logos?.[0]?.href, rec: c.record?.[0]?.summary ?? '', w, home: isHome,
        ml: isHome ? ml.home : ml.away, spread: isHome ? sp.home : sp.away, spOdds: Number(isHome ? pc.homeTeamOdds?.spreadOdds : pc.awayTeamOdds?.spreadOdds) });
    const A = side(away, win ? win[1] : null, false), H = side(home, win ? win[0] : null, true);
    const fav = win ? (win[0] >= win[1] ? H : A) : null;
    return (
        <div className="ptl-odds">
            <div className="ptl__head"><h3>Matchup Odds</h3><small>{pc.provider?.name ?? 'Sportsbook'} · via ESPN</small></div>
            <div className="ptl-odds__top">
                <TeamCol t={A} good={fav === A} />
                {win ? <Donut a={win[1]} h={win[0]} label={`${A.abbr} ${pct(win[1])}, ${H.abbr} ${pct(win[0])}`} /> : <p className="pro-muted">No moneylines yet.</p>}
                <TeamCol t={H} good={fav === H} />
            </div>
            {[A, H].map((t) => (
                <div key={t.abbr} className="ptl-odds__team">
                    <h4>{t.logo && <img src={t.logo} alt="" width={28} height={28} />}{t.name}{t.home && <span className="ptl-home" aria-label="home team">⌂</span>}</h4>
                    <div className="ptl-odds__grid">
                        <div><small>ML</small><b>{am(t.ml)}</b></div>
                        <div><small>Spread</small><b>{t.spread == null ? '—' : t.spread > 0 ? `+${t.spread}` : t.spread}</b><em>{am(t.spOdds)}</em></div>
                        <div><small>Total</small><b>{pc.overUnder ?? '—'}</b><em>O {am(Number(pc.overOdds))} / U {am(Number(pc.underOdds))}</em></div>
                    </div>
                </div>
            ))}
            <p className="pro-note">Lines from {pc.provider?.name ?? 'the sportsbook'}, as published in ESPN's public game feed. Win chances are the two moneylines with the bookmaker's margin taken out. Lines move; check your sportsbook before betting.</p>
        </div>
    );
}
function TeamCol({ t, good }: { t: { abbr: string; logo?: string; rec: string; w: number | null; home: boolean }; good: boolean }) {
    return (
        <div className="ptl-odds__col">
            {t.logo && <img src={t.logo} alt="" width={56} height={56} />}
            <b>{t.abbr}{t.home && <span className="ptl-home" aria-label="home team"> ⌂</span>}</b>
            <small>{t.rec}</small>
            <span className={`ptl-pill ${good ? 'g' : 'r'}`}>{pct(t.w)}</span>
        </div>
    );
}
function Donut({ a, h, label }: { a: number; h: number; label: string }) {
    const r = 54, c = 2 * Math.PI * r, gap = 6;
    return (
        <svg className="ptl-donut" viewBox="0 0 140 140" role="img" aria-label={`Win chances: ${label}`}>
            <defs><pattern id="ptl-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#e0614f" /><rect width="2.5" height="6" fill="#f08a7b" /></pattern></defs>
            <circle cx="70" cy="70" r={r} fill="none" stroke="#1d232b" strokeWidth="22" />
            <circle cx="70" cy="70" r={r} fill="none" stroke={a >= h ? '#5fc46c' : 'url(#ptl-hatch)'} strokeWidth="22" strokeDasharray={`${Math.max(0, a * c - gap)} ${c}`} transform="rotate(-90 70 70)" />
            <circle cx="70" cy="70" r={r} fill="none" stroke={h > a ? '#5fc46c' : 'url(#ptl-hatch)'} strokeWidth="22" strokeDasharray={`${Math.max(0, h * c - gap)} ${c}`} transform={`rotate(${-90 + a * 360} 70 70)`} />
        </svg>
    );
}

/* ── Similar and Defense share the opponent's last 10 box scores ── */
interface SimRow { id: string; name: string; short: string; team: string; logo?: string; date: string; at: boolean; min: number; v: number; won: boolean | null; avg?: number | null; pos: string }
function useSimilar(p: ToolsProps, group: 'G' | 'F' | 'C' | null) {
    const st = nbaStat(p.stat.id);
    const games = useAsync(() => oppGames(p.league.path, p.opp), [p.league.path, p.opp.id]);
    const rows = useMemo(() => {
        if (!games.data || !st) return null;
        const out: SimRow[] = [];
        for (const s of games.data) {
            const comps = s.header?.competitions?.[0]?.competitors ?? [];
            const date = s.header?.competitions?.[0]?.date ?? '';
            const oppHome = comps.find((c: any) => String(c.team?.id) === String(p.opp.id))?.homeAway === 'home';
            for (const tb of s.boxscore?.players ?? []) {
                if (String(tb.team?.id) === String(p.opp.id)) continue;
                const won = comps.find((c: any) => String(c.team?.id) === String(tb.team?.id))?.winner ?? null;
                const sec = tb.statistics?.[0]; const labels: string[] = sec?.labels ?? [];
                for (const a of sec?.athletes ?? []) {
                    if (a.didNotPlay || !a.stats?.length) continue;
                    const pos = a.athlete?.position?.abbreviation ?? '';
                    const min = boxValue(labels, a.stats, ['MIN']); const v = boxValue(labels, a.stats, st.box);
                    if (!min || v == null) continue;
                    out.push({ id: String(a.athlete?.id), name: a.athlete?.displayName ?? '', short: a.athlete?.shortName ?? a.athlete?.displayName ?? '', team: tb.team?.abbreviation ?? '', logo: tb.team?.logo, date, at: oppHome, min, v, won, pos });
                }
            }
        }
        return out;
    }, [games.data, st, p.opp.id]);
    const pick = useMemo(() => (rows && group ? rows.filter((r) => posGroup(r.pos) === group && r.min >= 10) : []), [rows, group]);
    // Each player's season average for this stat (ESPN athlete overview), fetched once per player.
    const avgs = useAsync(async () => {
        if (!st || !pick.length) return new Map<string, number | null>();
        const ids = [...new Set(pick.map((r) => r.id))].slice(0, 24);
        const got = await inBatches(ids, 4, async (id) => {
            const o = await espn(`${WEB}${p.league.path}/athletes/${id}/overview`);
            const sp = (o.statistics?.splits ?? []).find((x: any) => /regular season/i.test(x.displayName ?? '')) ?? o.statistics?.splits?.[0];
            return [id, sp ? seasonAvg(o.statistics?.names ?? [], sp.stats ?? [], st.avg) : null] as const;
        });
        return new Map(got.filter(Boolean) as [string, number | null][]);
    }, [pick.map((r) => r.id).join(','), p.stat.id]);
    return { games, st, pick: pick.map((r) => ({ ...r, avg: avgs.data?.get(r.id) })), avgsReady: !!avgs.data };
}

function Similar(p: ToolsProps) {
    const [pick0, setGrp] = useState<'G' | 'F' | 'C' | null>(null);
    const grp = pick0 ?? posGroup(p.player.pos) ?? 'G';
    const { games, st, pick, avgsReady } = useSimilar(p, grp);
    if (!st) return <Fail text={`Similar players works for points, rebounds, assists, threes, steals, blocks and their combos.`} />;
    if (games.err) return <Fail text={`Couldn't load ${p.opp.abbr}'s recent games: ${games.err}`} />;
    if (!games.data) return <Wait text={`Reading ${p.opp.abbr}'s last 10 box scores…`} />;
    const scored = pick.filter((r) => r.avg != null);
    const above = scored.filter((r) => r.v > r.avg!).length;
    const diff = scored.length ? scored.reduce((t, r) => t + (r.v - r.avg!), 0) / scored.length : null;
    const base = scored.length ? scored.reduce((t, r) => t + r.avg!, 0) / scored.length : null;
    const name = { G: 'Guards', F: 'Forwards', C: 'Centers' }[grp];
    return (
        <div>
            <div className="ptl__head">
                <h3>Other {name} vs {p.opp.abbr}{p.opp.logo && <img src={p.opp.logo} alt="" width={26} height={26} />}</h3>
                <label className="ptl-select"><span className="sr-only">Position</span><select value={grp} onChange={(e) => setGrp(e.target.value as 'G' | 'F' | 'C')}><option value="G">G</option><option value="F">F</option><option value="C">C</option></select></label>
            </div>
            <div className="ptl-chips">
                {avgsReady && scored.length ? <>
                    <span className={`ptl-pill ${above * 2 >= scored.length ? 'g' : 'r'}`}>{above}/{scored.length} beat their average</span>
                    <span className={`ptl-pill ${(diff ?? 0) >= 0 ? 'g' : 'r'}`}>Avg diff: {diff! >= 0 ? '+' : ''}{f1(diff)} ({base ? `${diff! >= 0 ? '+' : ''}${f1((diff! / base) * 100)}%` : '—'})</span>
                </> : pick.length ? <span className="ptl-pill">Loading season averages…</span> : null}
            </div>
            {!pick.length ? <Fail text={`No ${name.toLowerCase()} with 10+ minutes in ${p.opp.abbr}'s last ${games.data.length} games.`} /> : (
                <div className="ptl-table" role="table" aria-label={`${name} against ${p.opp.abbr}: ${p.stat.label}`}>
                    <div className="ptl-tr ptl-th" role="row"><span role="columnheader">Player</span><span role="columnheader">Minutes</span><span role="columnheader">Result</span></div>
                    {pick.map((r, i) => {
                        const hit = r.avg != null ? r.v > r.avg : null;
                        return (
                            <div key={r.id + r.date + i} className="ptl-tr" role="row">
                                <span role="cell" className="ptl-who">
                                    <span className="ptl-face"><img src={`https://a.espncdn.com/i/headshots/nba/players/full/${r.id}.png`} alt="" width={44} height={44} onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />{r.won != null && <i className={r.won ? 'w' : 'l'}>{r.won ? 'W' : 'L'}</i>}</span>
                                    <span><b>{r.short}</b> {r.logo && <img src={r.logo} alt="" width={18} height={18} />} <small>{r.team}</small><small className="ptl-when">{daysAgo(r.date)} {r.at ? '@' : 'vs'} {p.opp.abbr}</small></span>
                                </span>
                                <span role="cell" className="ptl-min">{Math.round(r.min)} mins</span>
                                <span role="cell" className="ptl-res">
                                    <b className={hit == null ? '' : hit ? 'g' : 'r'}>{f1(r.v)}</b> <small>{p.stat.label}</small>
                                    {r.avg != null && <i className="ptl-bar" aria-hidden="true"><u className={hit ? 'g' : 'r'} style={{ width: `${Math.min(100, (r.v / Math.max(r.avg * 1.6, r.v, 1)) * 100)}%` }} /><s style={{ left: `${Math.min(100, (r.avg / Math.max(r.avg * 1.6, r.v, 1)) * 100)}%` }} /></i>}
                                    <small>Season avg: {r.avg === undefined ? '…' : f1(r.avg)}</small>
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
            <p className="pro-note">From ESPN box scores of {p.opp.abbr}'s last {games.data.length} games: every {name.toLowerCase().slice(0, -1)} who played 10+ minutes against them. "Beat their average" compares the game with that player's own season average (ESPN), since past sportsbook lines aren't in a free feed.</p>
        </div>
    );
}

/* ── Defense: what this opponent allows to the position, plus points allowed ── */
function Defense(p: ToolsProps) {
    const grp = posGroup(p.player.pos) ?? 'G';
    const { games, st, pick, avgsReady } = useSimilar(p, grp);
    const ranks = useAsync(() => teamRanks(p.league.path), [p.league.path]);
    if (!st) return <Fail text="Defense by position works for points, rebounds, assists, threes, steals, blocks and their combos." />;
    if (games.err) return <Fail text={`Couldn't load ${p.opp.abbr}'s recent games: ${games.err}`} />;
    if (!games.data) return <Wait text={`Reading ${p.opp.abbr}'s last 10 box scores…`} />;
    const name = { G: 'guards', F: 'forwards', C: 'centers' }[grp];
    const perGame = new Map<string, number>(); for (const r of pick) perGame.set(r.date, (perGame.get(r.date) ?? 0) + r.v);
    const allowed = perGame.size ? [...perGame.values()].reduce((t, v) => t + v, 0) / perGame.size : null;
    const scored = pick.filter((r) => r.avg != null);
    const vsAvg = scored.length ? scored.reduce((t, r) => t + (r.v - r.avg!), 0) / scored.length : null;
    const me = ranks.data?.find((t) => String(t.id) === String(p.opp.id));
    return (
        <div>
            <div className="ptl__head"><h3>Defense Rank{p.opp.logo && <img src={p.opp.logo} alt="" width={26} height={26} />} {p.opp.abbr}</h3></div>
            <div className="ptl-kpis">
                <div><small>{p.stat.label} allowed to {name}</small><b>{f1(allowed)}</b><em>per game, last {games.data.length}</em></div>
                <div><small>{name[0].toUpperCase() + name.slice(1)} vs their average</small><b className={vsAvg == null ? '' : vsAvg >= 0 ? 'g' : 'r'}>{vsAvg == null ? (avgsReady ? '—' : '…') : `${vsAvg >= 0 ? '+' : ''}${f1(vsAvg)}`}</b><em>{scored.length} player games</em></div>
                <div><small>Points allowed</small><b>{f1(me?.pa)}</b><em>{me ? <>Rank <RankTag r={me.paRank} n={ranks.data!.length} /> of {ranks.data!.length}</> : ranks.err ? 'unavailable' : '…'}</em></div>
            </div>
            <p className="ptl-legend">Rank 1 allows the fewest. <RankTag r={1} n={30} /> hardest · <RankTag r={15} n={30} /> middle · <RankTag r={30} n={30} /> easiest</p>
            <p className="pro-note">{p.stat.label} allowed is the total by {name} with 10+ minutes per game, over {p.opp.abbr}'s last {games.data.length} games (ESPN box scores). "vs their average" is how far those players finished from their own season averages. Points allowed and rank come from ESPN standings.</p>
        </div>
    );
}
function RankTag({ r, n }: { r: number; n: number }) {
    const q = r / n, cls = q <= 0.2 ? 'r1' : q <= 0.34 ? 'r2' : q <= 0.5 ? 'r3' : q <= 0.7 ? 'r4' : 'r5';
    return <span className={`ptl-rank ${cls}`}>#{r}</span>;
}

/* ── Rankings (standings) ── */
interface TeamRank { id: string; abbr: string; name: string; logo?: string; pf: number | null; pa: number | null; diff: number | null; win: number | null; pfRank: number; paRank: number; diffRank: number; winRank: number; rec: string; home: string; road: string; l10: string }
async function teamRanks(path: string): Promise<TeamRank[]> {
    const s = await espn(`${STAND}${path}/standings`);
    const entries: any[] = [];
    const walk = (n: any) => { for (const c of n.children ?? []) walk(c); for (const e of n.standings?.entries ?? []) entries.push(e); };
    walk(s);
    const val = (e: any, k: string) => { const x = (e.stats ?? []).find((y: any) => y.name === k || y.type === k); const v = Number(x?.value); return Number.isFinite(v) ? v : null; };
    const disp = (e: any, k: string) => (e.stats ?? []).find((y: any) => y.name === k || y.displayName === k || y.type === k)?.displayValue ?? '';
    const rows = entries.map((e) => {
        const g = (val(e, 'wins') ?? 0) + (val(e, 'losses') ?? 0) + (val(e, 'ties') ?? 0) + (val(e, 'otLosses') ?? 0);
        const pf = val(e, 'avgPointsFor') ?? (g ? (val(e, 'pointsFor') ?? NaN) / g : null), pa = val(e, 'avgPointsAgainst') ?? (g ? (val(e, 'pointsAgainst') ?? NaN) / g : null);
        return { id: String(e.team?.id), abbr: e.team?.abbreviation ?? '', name: e.team?.displayName ?? '', logo: e.team?.logos?.[0]?.href, pf: Number.isFinite(pf) ? pf : null, pa: Number.isFinite(pa) ? pa : null,
            diff: pf != null && pa != null && Number.isFinite(pf - pa) ? pf - pa : null, win: val(e, 'winPercent'), rec: disp(e, 'overall') || `${val(e, 'wins') ?? 0}-${val(e, 'losses') ?? 0}`, home: disp(e, 'Home'), road: disp(e, 'Road'), l10: disp(e, 'Last Ten Games') };
    });
    const col = (k: 'pf' | 'pa' | 'diff' | 'win') => rows.map((r) => r[k]).filter((x): x is number => x != null);
    return rows.map((r) => ({ ...r, pfRank: r.pf == null ? NaN : rankOf(r.pf, col('pf'), false), paRank: r.pa == null ? NaN : rankOf(r.pa, col('pa'), true), diffRank: r.diff == null ? NaN : rankOf(r.diff, col('diff'), false), winRank: r.win == null ? NaN : rankOf(r.win, col('win'), false) }));
}
function Rankings(p: ToolsProps) {
    const r = useAsync(() => teamRanks(p.league.path), [p.league.path]);
    if (r.err) return <Fail text={`Couldn't load standings: ${r.err}`} />;
    if (!r.data) return <Wait text="Loading league standings…" />;
    const a = r.data.find((t) => String(t.id) === String(p.mine.id)), b = r.data.find((t) => String(t.id) === String(p.opp.id)), n = r.data.length;
    if (!a || !b) return <Fail text="These teams aren't in ESPN's standings right now." />;
    const row = (label: string, x: number | null, xr: number, y: number | null, yr: number, fmt = f1) => (
        <tr><td>{fmt(x)} {Number.isFinite(xr) && <RankTag r={xr} n={n} />}</td><th scope="row">{label}</th><td>{fmt(y)} {Number.isFinite(yr) && <RankTag r={yr} n={n} />}</td></tr>
    );
    return (
        <div>
            <div className="ptl__head"><h3>Rankings</h3><small>{n} teams · 1 is best</small></div>
            <table className="ptl-rk">
                <thead><tr><th scope="col">{a.logo && <img src={a.logo} alt="" width={28} height={28} />}{a.abbr}</th><th /><th scope="col">{b.logo && <img src={b.logo} alt="" width={28} height={28} />}{b.abbr}</th></tr></thead>
                <tbody>
                    <tr><td>{a.rec}</td><th scope="row">Record</th><td>{b.rec}</td></tr>
                    {row('Win %', a.win, a.winRank, b.win, b.winRank, (v) => (v == null ? '—' : v.toFixed(3).replace(/^0/, '')))}
                    {row('Points scored', a.pf, a.pfRank, b.pf, b.pfRank)}
                    {row('Points allowed', a.pa, a.paRank, b.pa, b.paRank)}
                    {row('Point margin', a.diff, a.diffRank, b.diff, b.diffRank, (v) => (v == null ? '—' : `${v > 0 ? '+' : ''}${f1(v)}`))}
                    {(a.home || b.home) && <tr><td>{a.home || '—'}</td><th scope="row">Home</th><td>{b.home || '—'}</td></tr>}
                    {(a.road || b.road) && <tr><td>{a.road || '—'}</td><th scope="row">Road</th><td>{b.road || '—'}</td></tr>}
                    {(a.l10 || b.l10) && <tr><td>{a.l10 || '—'}</td><th scope="row">Last 10</th><td>{b.l10 || '—'}</td></tr>}
                </tbody>
            </table>
            <p className="pro-note">From ESPN league standings, per game.</p>
        </div>
    );
}

/* ── Injuries (ESPN injury report in the game feed) ── */
function Injuries(p: ToolsProps) {
    const g = useGame(p);
    if (g.err) return <Fail text={`Couldn't load the injury report: ${g.err}`} />;
    if (g.data === undefined) return <Wait text="Loading the injury report…" />;
    if (!g.data) return <Fail text={`No upcoming ${p.mine.abbr} vs ${p.opp.abbr} game in ESPN's schedule.`} />;
    const teams: any[] = g.data.injuries ?? [];
    const of = (abbr: string) => teams.find((t) => t.team?.abbreviation === abbr)?.injuries ?? [];
    const cls = (st: string) => (/out|injured reserve|suspend/i.test(st) ? 'r' : /day-to-day|questionable|doubtful|probable/i.test(st) ? 'y' : '');
    return (
        <div>
            <div className="ptl__head"><h3>Injuries</h3><small>ESPN injury report</small></div>
            {[p.mine, p.opp].map((t) => {
                const list = of(t.abbr);
                return (
                    <div key={t.abbr} className="ptl-inj">
                        <h4>{t.logo && <img src={t.logo} alt="" width={26} height={26} />}{t.name ?? t.abbr}<small>{list.length ? `${list.length} listed` : 'none listed'}</small></h4>
                        {list.map((x: any, i: number) => {
                            const d = x.details ?? {}, what = [d.side && d.side !== 'Not Specified' ? d.side : '', d.type, d.detail].filter(Boolean).join(' ');
                            return (
                                <div key={i} className={`ptl-injr${String(x.athlete?.id) === String(p.player.id) ? ' me' : ''}`}>
                                    <span><b>{x.athlete?.displayName}</b> <small>{x.athlete?.position?.abbreviation}</small>{what && <small className="ptl-when">{what}{d.returnDate && Date.parse(d.returnDate) >= Date.now() - 864e5 ? ` · expected back ${new Date(d.returnDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}</small>}</span>
                                    <span className={`ptl-pill ${cls(x.status ?? '')}`}>{x.status}</span>
                                </div>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
}

/* ── Weather (stadium from ESPN's game feed, forecast from Open-Meteo) ── */
function Weather(p: ToolsProps) {
    const g = useGame(p);
    const v = g.data?.gameInfo?.venue, date = g.data?.header?.competitions?.[0]?.date;
    const venue = v && date ? { name: v.fullName ?? '', city: v.address?.city ?? '', state: v.address?.state, country: v.address?.country, date } : null;
    return <WeatherView venue={g.data === null ? null : venue} loading={g.data === undefined && !g.err} err={g.err} />;
}

/* ── Shooting: his made shots by zone, colored by what the opponent allows there ── */
function Shooting(p: ToolsProps) {
    const data = useAsync(async () => {
        const log = await espn(`${WEB}${p.league.path}/athletes/${p.player.id}/gamelog`);
        const evs = Object.entries(log.events ?? {}).map(([id, e]: [string, any]) => ({ id, date: e.gameDate ?? '' })).sort((a, b) => a.date.localeCompare(b.date)).slice(-10).map((x) => x.id);
        const [mineSums, theirs] = await Promise.all([inBatches(evs, 4, (id) => summary(p.league.path, id)), oppGames(p.league.path, p.opp)]);
        const shotsOf = (s: any, keep: (pl: any) => boolean): Shot[] => (s?.plays ?? []).filter((x: any) => x.shootingPlay && !/free throw/i.test(x.text ?? '') && Number.isFinite(x.coordinate?.x) && keep(x))
            .map((x: any) => ({ x: x.coordinate.x, y: x.coordinate.y, made: !!x.scoringPlay, three: /three point/i.test(x.text ?? '') || x.pointsAttempted === 3 }));
        const mine = mineSums.flatMap((s) => shotsOf(s, (x) => String(x.participants?.[0]?.athlete?.id) === String(p.player.id)));
        const allowed = theirs.flatMap((s) => shotsOf(s, (x) => String(x.team?.id) !== String(p.opp.id)));
        const base = theirs.flatMap((s) => shotsOf(s, () => true));
        return { mine: zoneTable(mine), allowed: zoneTable(allowed), base: zoneTable(base), games: evs.length, oppGames: theirs.length };
    }, [p.league.path, p.player.id, p.opp.id]);
    const [sel, setSel] = useState<ZoneId | null>(null);
    if (data.err) return <Fail text={`Couldn't load shot locations: ${data.err}`} />;
    if (!data.data) return <Wait text="Reading play-by-play for his last 10 games and theirs…" />;
    const { mine, allowed, base } = data.data;
    const madeTotal = ZONES.reduce((t, z) => t + mine[z.id].made, 0);
    if (!madeTotal) return <Fail text="No made shots with a location in his last 10 games." />;
    const grade = (z: ZoneId) => zoneGrade(allowed[z], base[z]);
    const share = (z: ZoneId) => mine[z].made / madeTotal;
    const inside = ZONES.filter((z) => z.pts === 2).reduce((t, z) => t + mine[z.id].made, 0) / madeTotal;
    const z = sel ?? (ZONES.map((q) => q.id).sort((a, b) => mine[b].made - mine[a].made)[0] as ZoneId);
    const zn = ZONES.find((q) => q.id === z)!;
    return (
        <div>
            <div className="ptl__head"><h3>Shooting vs {p.opp.abbr}</h3><small>last {data.data.games} games</small></div>
            <Court mine={mine} grade={grade} share={share} sel={z} onSel={setSel} />
            <p className="ptl-legend"><span className="ptl-key">%</span> Share of his made shots · Color: {p.opp.abbr} defense there <i className="ptl-sw weak" />weak <i className="ptl-sw neutral" />neutral <i className="ptl-sw tough" />tough <i className="ptl-sw none" />too few shots</p>
            <div className="ptl-kpis">
                <div><small>{zn.name}</small><b>{pct(share(z))}</b><em>of his makes ({mine[z].made}/{mine[z].att}, {pct(mine[z].pct)})</em></div>
                <div><small>{p.opp.abbr} allow there</small><b>{pct(allowed[z].pct)}</b><em>{allowed[z].made}/{allowed[z].att} · games' average {pct(base[z].pct)}</em></div>
                <div><small>Shot diet</small><b>{pct(inside)}</b><em>inside the arc / {pct(1 - inside)} from three</em></div>
            </div>
            <p className="pro-note">From ESPN play-by-play shot locations (free throws left out): his last {data.data.games} games, and every shot by {p.opp.abbr}'s opponents in their last {data.data.oppGames}. A zone is weak when {p.opp.abbr} allow 3+ points better shooting than the average of all shots in those games, tough when 3+ worse, and gray under 8 shots. League-wide zone ranks aren't in a free feed, so this compares with those games instead.</p>
        </div>
    );
}
const ZPOS: Record<ZoneId, [number, number]> = { rim: [25, 5.25], paint: [25, 13.5], key: [25, 24.5], lbase: [10, 6], lelbow: [9.5, 19], rbase: [40, 6], relbow: [40.5, 19], lcorner: [1.5, 8], rcorner: [48.5, 8], lwing: [6, 31], rwing: [44, 31], top3: [25, 35] };
const GCOL: Record<string, string> = { weak: '#5fc46c', neutral: '#e8b84a', tough: '#e0614f', none: '#3a424c' };
function Court({ mine, grade, share, sel, onSel }: { mine: Record<ZoneId, { made: number }>; grade: (z: ZoneId) => string; share: (z: ZoneId) => number; sel: ZoneId; onSel: (z: ZoneId) => void }) {
    const rect = (id: ZoneId, x: number, y: number, w: number, h: number, clip?: boolean) => <rect key={id} x={x} y={y} width={w} height={h} fill={GCOL[grade(id)]} clipPath={clip ? 'url(#ptl-inarc)' : undefined} />;
    return (
        <svg className="ptl-court" viewBox="0 0 50 42" role="group" aria-label="Half court by zone">
            <defs><clipPath id="ptl-inarc"><path d="M3,0 L3,14 A23.75,23.75 0 0 0 47,14 L47,0 Z" /></clipPath></defs>
            {rect('lwing', 0, 14, 17, 28)}{rect('top3', 17, 0, 16, 42)}{rect('rwing', 33, 14, 17, 28)}{rect('lcorner', 0, 0, 3, 14)}{rect('rcorner', 47, 0, 3, 14)}
            {rect('lbase', 3, 0, 14, 14, true)}{rect('lelbow', 3, 14, 14, 28, true)}{rect('rbase', 33, 0, 14, 14, true)}{rect('relbow', 33, 14, 14, 28, true)}{rect('key', 17, 19, 16, 23, true)}{rect('paint', 17, 0, 16, 19, true)}
            <circle cx="25" cy="5.25" r="4" fill={GCOL[grade('rim')]} />
            <g fill="none" stroke="#0b0d10" strokeWidth=".35"><path d="M3,0 L3,14 A23.75,23.75 0 0 0 47,14 L47,0" /><rect x="17" y="0" width="16" height="19" /><circle cx="25" cy="5.25" r="4" /><path d="M19,19 A6,6 0 0 0 31,19" /></g>
            {ZONES.map((q) => {
                const [x, y] = ZPOS[q.id], on = sel === q.id, s = share(q.id);
                return (
                    <g key={q.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${q.name}: ${Math.round(s * 100)}% of his made shots, defense ${grade(q.id)}`} onClick={() => onSel(q.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel(q.id); } }} className="ptl-zl">
                        <rect x={Math.min(Math.max(x - 3.6, 0.2), 42.6)} y={Math.min(Math.max(y - 2, 0.2), 37.8)} width="7.2" height="4" rx="1.2" fill={on ? '#fff' : 'rgba(10,12,15,.78)'} />
                        <text x={Math.min(Math.max(x, 3.8), 46.2)} y={Math.min(Math.max(y, 2.2), 39.8) + 1.1} textAnchor="middle" fontSize="2.6" fontWeight="800" fill={on ? '#0b0d10' : '#fff'}>{Math.round(s * 100)}%</text>
                    </g>
                );
            })}
            <text x="25" y="41.2" textAnchor="middle" fontSize="1.6" fill="rgba(255,255,255,.55)">{mine.rim.made + mine.paint.made} makes in the paint</text>
        </svg>
    );
}

function Icon({ t }: { t: Tile }) {
    const d: Record<Tile, string> = {
        odds: 'M12 3a9 9 0 1 0 9 9h-9z M14 2.5A8 8 0 0 1 21.5 10H14z',
        similar: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M17 11a3 3 0 1 0 0-6M22 21v-1a5 5 0 0 0-4-4.9',
        defense: 'M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z',
        shooting: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
        rankings: 'M10 6h11M10 12h11M10 18h11M4 5l1.5-1V9M3.5 13a1.5 1.5 0 1 1 2.5 1.1L3.5 17H6',
        injuries: 'M12 21s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.2-8 11-8 11zM8 12h2l1.5-2.5 2 5 1.5-2.5h1',
        usage: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
        weather: 'M7 18a4 4 0 0 1-.6-7.9A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM6 3.5v1.6M2.6 6.6l1.1 1.1M10 6.6l-1.1 1.1',
    };
    return <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d[t]} /></svg>;
}
