import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
const GameRadar = lazy(() => import('./GameRadar'));
import { scoped } from '../../lib/profile';
import type { Player } from '../landing/realData';
import {
    LEAGUES, STATS, type League, type Game, type Stat, type MyPick,
    loadGames, slatePlayers, avgLine, rate, streak, val, readPicks, writePicks,
} from './data';
import { Scanner, SCAN_TABS, type ScanTab } from './Scanner';
import { PlayerView, Avatar } from './PlayerView';
import { loadAthlete, statsFor, values, halfLine, CATALOG, type Athlete } from './research';
import { loadRoster } from './data';
import { FREE_DISCORD } from '../../lib/plans';
import { SAVES_CHANGED } from './DeviceSaves';
import { ModeSwitch, ThemeSwitch } from './Learn';
import { PlayerCard } from './PlayerCard';
import './pro.css';

type Tab = 'insights' | 'games' | 'props' | 'scan';
const NAV: { id: Tab; label: string; d: string }[] = [
    { id: 'insights', label: 'Insights', d: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z' },
    { id: 'games', label: 'Games', d: 'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5' },
    { id: 'props', label: 'Props', d: 'M4 20V10m6 10V4m6 16v-7m6 7H2' },
    { id: 'scan', label: 'Market Scanner', d: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
];
const TITLES: Record<Tab, string> = { insights: 'Insights', games: 'Games', props: 'Props', scan: 'Market Scanner' };
// Old links (#ev, #arb, #mid) open the matching scanner view.
const LEGACY: Record<string, ScanTab> = { ev: 'ev', arb: 'arb', mid: 'mid', calc: 'calc' };
const scanFromHash = (): ScanTab => { const h = window.location.hash.slice(1); const sub = h.startsWith('scan/') ? h.slice(5) : LEGACY[h]; return SCAN_TABS.some((t) => t.id === sub) ? (sub as ScanTab) : 'ev'; };
const tabFromHash = (): Tab => { const h = window.location.hash.slice(1); if (h.startsWith('scan') || LEGACY[h]) return 'scan'; return NAV.some((n) => n.id === h) ? (h as Tab) : 'insights'; };
const time = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
// The scanner's Positive EV search box, for the active profile.
const qKey = () => scoped('pl_scan_ev_q');
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

const GROUPS: { label: string; ids: Tab[] }[] = [{ label: 'Research', ids: ['insights', 'games', 'props'] }, { label: 'Market intelligence', ids: ['scan'] }];
const HELP: Record<Tab, string> = {
    insights: 'Trends from real game logs: players who cleared or missed a line again and again lately, and team home and road records.',
    games: 'Every game on the schedule with records and top players.',
    props: 'Every player on today\'s slate with hit rates over his last 5, 10 and 20 games and the season. Tap a row for a chart.',
    scan: 'Prices from many sportsbooks once you add your own odds key (off until then): bets priced better than fair (Positive EV), prices that cover every side of a market (Arbitrage, not risk-free), gaps between two books\' lines (Middles), line movement, odds comparison, saved opportunities, calculators, history and alerts.',
};

export function ProApp({ onNavigate, signedIn = false }: { onNavigate: (p: string) => void; signedIn?: boolean }) {
    const [tab, setTab] = useState<Tab>(tabFromHash);
    const [scanTab, setScanTabRaw] = useState<ScanTab>(scanFromHash);
    const setScanTab = (t: ScanTab) => { setScanTabRaw(t); window.history.replaceState(null, '', `#scan/${t}`); };
    const [lg, setLg] = useState<League>(LEAGUES[0]);
    const [picks, setPicks] = useState<MyPick[]>(readPicks);
    const [help, setHelp] = useState(false);
    const [sheet, setSheet] = useState(false);
    const [pv, setPv] = useState<{ id: string; game?: Game; stat?: string; line?: number } | null>(null);
    const openPlayer = (id: string, game?: Game, stat?: string, line?: number) => { setPv({ id, game, stat, line }); window.scrollTo(0, 0); };
    // "Compare prices" leaves the player page for the scanner and remembers how to come back to it.
    const back = useRef<{ pv: NonNullable<typeof pv>; tab: Tab; q: string; name: string } | null>(null);
    const compare = (name: string) => {
        if (!pv) return;
        let q = ''; try { q = JSON.parse(localStorage.getItem(qKey()) ?? '""'); localStorage.setItem(qKey(), JSON.stringify(name)); } catch { /* storage blocked */ }
        back.current = { pv, tab, q, name };
        setPv(null); setScanTabRaw('ev'); setTab('scan'); window.location.hash = 'scan/ev'; window.scrollTo(0, 0);
    };
    const goBack = () => {
        const b = back.current; if (!b) return; back.current = null;
        try { localStorage.setItem(qKey(), JSON.stringify(b.q)); } catch { /* storage blocked */ }
        window.history.pushState(null, '', `#${b.tab}`); setTab(b.tab); setPv(b.pv); window.scrollTo(0, 0); // pushState: no hashchange, so the player page stays open
    };
    useEffect(() => { const f = () => setPicks(readPicks()); window.addEventListener(SAVES_CHANGED, f); return () => window.removeEventListener(SAVES_CHANGED, f); }, []);
    useEffect(() => { const f = () => { const t = tabFromHash(); setTab(t); setScanTabRaw(scanFromHash()); const b = back.current; if (b && t !== 'scan') { back.current = null; try { localStorage.setItem(qKey(), JSON.stringify(b.q)); } catch { /* storage blocked */ } setPv(b.pv); } else setPv(null); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
    const open = (t: Tab) => { window.location.hash = t; setTab(t); setHelp(false); setPv(null); window.scrollTo(0, 0); };
    const toggle = (p: MyPick) => setPicks((cur) => { const next = cur.some((x) => x.id === p.id) ? cur.filter((x) => x.id !== p.id) : [...cur, p]; writePicks(next); return next; });
    const has = (id: string) => picks.some((p) => p.id === id);
    const Builder = (
        <div className="pro-builder">
            <h2>Pick Builder <small>{picks.length}</small></h2>
            {picks.length === 0 ? <p className="pro-muted">Tap + on any insight or prop to add it here. Saved on this device.</p> : (
                <ul>{picks.map((p) => <li key={p.id}><div><b>{p.label}</b><small>{p.sub}</small></div><button aria-label={`Remove ${p.label}`} onClick={() => toggle(p)}>×</button></li>)}</ul>
            )}
            {picks.length > 0 && <div className="pro-builder__act"><button className="pro-copy" onClick={() => void navigator.clipboard?.writeText(picks.map((p) => `${p.label} (${p.sub})`).join('\n'))}>Copy my picks</button><button className="pro-btn ghost" onClick={() => { writePicks([]); setPicks([]); }}>Clear</button></div>}
        </div>
    );

    return (
        <div className="pro">
            <aside className="pro-side" aria-label="PickLabs Pro">
                <a className="pro-logo" href="/" aria-label="PickLabs home"><img src="/picklabs-logo.svg" alt="PickLabs" /></a>
                <nav>
                    {GROUPS.map((g) => (
                        <div className="pro-navgroup" key={g.label}>
                            <small>{g.label}</small>
                            {g.ids.map((id) => { const n = NAV.find((x) => x.id === id)!; return (
                                <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => open(id)}><Icon d={n.d} /><span>{n.label}</span></button>
                            ); })}
                        </div>
                    ))}
                </nav>
                <div className="pro-side__builder">{Builder}</div>
                <div className="pro-side__foot">
                    <ModeSwitch />
                    <ThemeSwitch />
                    {!signedIn && <div className="pro-guest"><p><b>Free, no account needed.</b> Your picks are saved on this device.</p><button className="pro-btn ghost" onClick={() => onNavigate('login')}>Log in</button></div>}
                    <a className="pro-discord" href={FREE_DISCORD} target="_blank" rel="noreferrer"><Icon d="M8 7c2.7-1 5.3-1 8 0l1.5 9c-1.2.9-2.4 1.5-3.5 1.8l-.8-1.4M8 7 6.5 16c1.2.9 2.4 1.5 3.5 1.8l.8-1.4M9.5 12.5h.01M14.5 12.5h.01" /><span>Join the free Discord</span></a>
                    <button onClick={() => onNavigate('record')}><Icon d="M4 20V10m6 10V4m6 16v-7m6 7H2" /><span>Track record</span></button>
                    <button onClick={() => onNavigate('app')}><Icon d="M15 18l-6-6 6-6" /><span>PickLabs app</span></button>
                    <p className="pro-rg">21+. Research, not betting advice. Results are never guaranteed. Gambling problem? Call 1-800-GAMBLER.</p>
                </div>
            </aside>

            <div className="pro-main">
                <header className="pro-top">
                    <div className="pro-top__title">
                        <h1>{TITLES[tab]}</h1>
                        <button className="pro-help" aria-expanded={help} aria-label={`What is ${TITLES[tab]}?`} onClick={() => setHelp((v) => !v)}>?</button>
                    </div>
                    {tab !== 'scan' && <div className="pro-leagues" role="tablist" aria-label="League">
                        {LEAGUES.map((l) => (
                            <button key={l.id} role="tab" aria-selected={lg.id === l.id} className={lg.id === l.id ? 'on' : ''} onClick={() => { setLg(l); setPv(null); }}><img src={l.logo} alt="" />{l.label}</button>
                        ))}
                    </div>}
                    {help && <p className="pro-top__help">{HELP[tab]}</p>}
                </header>
                <div className="pro-col">
                    {pv && <PlayerView key={pv.id + lg.id} lg={lg} id={pv.id} game={pv.game} startStat={pv.stat} startLine={pv.line} onBack={() => setPv(null)} onCompare={compare} />}
                    {!pv && tab === 'insights' && <Insights lg={lg} has={has} toggle={toggle} openPlayer={openPlayer} />}
                    {!pv && tab === 'games' && <Games lg={lg} />}
                    {!pv && tab === 'props' && (lg.props ? <Props lg={lg} has={has} toggle={toggle} openPlayer={openPlayer} /> : CATALOG[lg.id] ? <LeagueProps lg={lg} openPlayer={openPlayer} /> : <SoonProps lg={lg} />)}
                    {!pv && tab === 'scan' && back.current && <button className="pro-back" onClick={goBack}>← Back to {back.current.name}</button>}
                    {!pv && tab === 'scan' && <Scanner tab={scanTab} setTab={setScanTab} Empty={Empty} Loading={Loading} />}
                </div>
                <footer className="pro-phonefoot" aria-label="More">
                    <ModeSwitch />
                    <ThemeSwitch />
                    <div className="pro-phonefoot__links">
                        {!signedIn && <button className="pro-btn ghost" onClick={() => onNavigate('login')}>Log in</button>}
                        <button className="pro-btn ghost" onClick={() => onNavigate('record')}>Track record</button>
                        <button className="pro-btn ghost" onClick={() => onNavigate('app')}>PickLabs app</button>
                        <a className="pro-btn ghost" href={FREE_DISCORD} target="_blank" rel="noreferrer">Discord</a>
                    </div>
                    <p className="pro-rg">{signedIn ? '' : 'Free, no account needed; picks are saved on this device. '}21+. Research, not betting advice. Results are never guaranteed. Gambling problem? Call 1-800-GAMBLER.</p>
                </footer>
            </div>

            {tab !== 'scan' && <button className="pro-fab" onClick={() => setSheet(true)} aria-label={`Open Pick Builder, ${picks.length} picks`}>Pick Builder <b>{picks.length}</b></button>}
            {sheet && <div className="pro-sheet" role="dialog" aria-modal="true" aria-label="Pick Builder" onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}><div className="pro-sheet__body"><button className="pro-sheet__x" onClick={() => setSheet(false)} aria-label="Close">×</button>{Builder}</div></div>}
        </div>
    );
}

/* ---------- shared pieces ---------- */
function useSlate(lg: League, day = new Date()) {
    const [games, setGames] = useState<Game[] | null>(null);
    const [err, setErr] = useState('');
    const key = lg.id + day.toDateString();
    useEffect(() => {
        let live = true; setGames(null); setErr('');
        loadGames(lg, day).then((g) => live && setGames(g)).catch((e) => live && setErr(e.message));
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return { games, err };
}
function useResearch(lg: League) {
    const { games, err } = useSlate(lg);
    const [res, setRes] = useState<{ players: Player[]; game: Record<string, Game> } | null>(null);
    useEffect(() => {
        if (!lg.props || !games) return;
        let live = true; setRes(null);
        // Only players whose game hasn't finished yet.
        slatePlayers(games.filter((g) => g.state !== 'post')).then((r) => live && setRes(r));
        return () => { live = false; };
    }, [games, lg.props]);
    return { games, err, res };
}
const Strip = ({ p, s, line, n = 10 }: { p: Player; s: Stat; line: number; n?: number }) => (
    <span className="pro-strip" aria-hidden="true">{p.games.slice(-n).map((g, i) => <i key={i} className={val(g, s) > line ? 'hit' : 'miss'} />)}</span>
);
const Face = ({ p }: { p: Player }) => <Avatar src={p.headshot} logo={p.teamLogo} size={40} />;
const Pct = ({ v }: { v?: number | null }) => v == null ? <span className="pro-pct">—</span> : <span className={`pro-pct ${v >= 60 ? 'hi' : v <= 40 ? 'lo' : ''}`}>{v}%</span>;
function Empty({ children }: { children: React.ReactNode }) { return <div className="pro-empty">{children}</div>; }
function Loading({ text }: { text: string }) { return <div className="pro-empty" role="status"><span className="pro-spin" />{text}</div>; }
const SoonProps = ({ lg }: { lg: League }) => <Empty>Player research for {lg.label} is coming next. Right now it covers the NBA, from each player's real game log. Games works for every league.</Empty>;

/* ---------- Insights ---------- */
type Ins = { id: string; kind: 'player'; p: Player; g: Game; s: Stat; line: number; over: boolean; r: { pct: number; hits: number; n: number }; avg: number } | { id: string; kind: 'team'; g: Game; team: Game['home']; where: 'home' | 'road'; w: number; l: number; pct: number };
type Open = (id: string, game?: Game, stat?: string, line?: number) => void;
const NBA_STAT: Record<Stat, string> = { pts: 'points', reb: 'reb', ast: 'ast', pra: 'pra', fg3: '3pm' };
function Insights({ lg, has, toggle, openPlayer }: { lg: League; has: (id: string) => boolean; toggle: (p: MyPick) => void; openPlayer: Open }) {
    const { games, err, res } = useResearch(lg);
    const [type, setType] = useState<'all' | 'player' | 'team'>('all');
    const [stat, setStat] = useState<'all' | Stat>('all');
    const [minPct, setMinPct] = useState(70);
    const [q, setQ] = useState('');
    const [sortBy, setSortBy] = useState<'strength' | 'time'>('strength');
    const list = useMemo(() => {
        const out: Ins[] = [];
        // Team trends from this season's home and road records (every league).
        for (const g of (games ?? []).filter((x) => x.state !== 'post')) for (const [team, where] of [[g.home, 'home'], [g.away, 'road']] as const) {
            const rec = where === 'home' ? team.homeRec : team.roadRec; const m = rec.match(/^(\d+)-(\d+)/); if (!m) continue;
            const w = +m[1], l = +m[2]; if (w + l < 6) continue;
            const pct = Math.round((Math.max(w, l) / (w + l)) * 100);
            out.push({ id: `t-${g.id}-${team.id}`, kind: 'team', g, team, where, w, l, pct });
        }
        for (const p of res?.players ?? []) for (const s of ['pts', 'reb', 'ast', 'pra', 'fg3'] as Stat[]) {
            const line = avgLine(p, s); const r = rate(p, s, line, 10); if (!r) continue;
            const over = r.pct >= 50; const last = p.games.slice(-10); const avg = last.reduce((t, g) => t + val(g, s), 0) / last.length;
            out.push({ id: `${p.id}-${s}-${line}`, kind: 'player', p, g: res!.game[p.id], s, line, over, r, avg });
        }
        const strength = (x: Ins) => (x.kind === 'team' ? x.pct : x.over ? x.r.pct : 100 - x.r.pct);
        return out.filter((x) => (type === 'all' || x.kind === type) && strength(x) >= minPct && (x.kind === 'team' || stat === 'all' || x.s === stat)
            && (!q || (x.kind === 'team' ? x.team.name : x.p.name).toLowerCase().includes(q.toLowerCase())))
            .sort(sortBy === 'time' ? (a, b) => a.g.date.localeCompare(b.g.date) : (a, b) => strength(b) - strength(a));
    }, [games, res, type, stat, minPct, q, sortBy]);
    if (err) return <Empty>{err}. Try again in a moment.</Empty>;
    if (!games) return <Loading text="Loading today's games…" />;
    if (!games.some((g) => g.state !== 'post')) return <Empty>No {lg.label} games left today.</Empty>;
    return (
        <>
            <div className="pro-filters">
                <label className="pro-find"><span className="sr-only">Search players or teams</span><input placeholder="Search players or teams" value={q} onChange={(e) => setQ(e.target.value)} /></label>
                <label>Type <select value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="all">All</option><option value="player">Players</option><option value="team">Teams</option></select></label>
                {lg.props && <label>Stat <select value={stat} onChange={(e) => setStat(e.target.value as typeof stat)}><option value="all">All</option>{STATS.map((x) => <option key={x.id} value={x.id}>{x.long}</option>)}</select></label>}
                <label>Hit rate <select value={minPct} onChange={(e) => setMinPct(+e.target.value)}>{[60, 70, 80, 90].map((v) => <option key={v} value={v}>{v}%+</option>)}</select></label>
                <label>Sort <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}><option value="strength">Strongest</option><option value="time">Start time</option></select></label>
            </div>
            <p className="pro-note">{lg.props ? (res ? 'Player lines are each player\'s season average; bars are his last 10 games, lime over and red under. ' : 'Reading each player\'s game log… ') : `Player trends for ${lg.label} are coming next. `}Team trends are this season's home and road records.</p>
            {!list.length ? <Empty>No trends match these filters. Try a lower hit rate.</Empty> : (
                <div className="pro-list">
                    {list.slice(0, 150).map((x) => {
                        if (x.kind === 'team') {
                            const good = x.w >= x.l; const sub = `${x.g.away.abbr} @ ${x.g.home.abbr} · ${time(x.g.date)}`;
                            return (
                                <article className="pro-card" key={x.id}>
                                    <div className="pro-card__top">{x.team.logo ? <img className="pro-logo-sm" src={x.team.logo} alt="" /> : null}<div><b>{x.team.name}</b> <small>{x.team.record}</small><small className="pro-muted">{sub}</small></div></div>
                                    <p className="pro-card__say">The {x.team.name} are {x.w}-{x.l} {x.where === 'home' ? 'at home' : 'on the road'} this season.</p>
                                    <div className="pro-card__foot">
                                        <span className="pro-card__pick">{x.team.abbr} {good ? 'to win' : 'to lose'} · {x.where === 'home' ? 'home' : 'road'} record</span>
                                        <span className="pro-strip" aria-hidden="true"><i className="hit" style={{ flex: x.w }} /><i className="miss" style={{ flex: x.l }} /></span>
                                        <Pct v={Math.round((x.w / (x.w + x.l)) * 100)} />
                                        <button className={`pro-add${has(x.id) ? ' on' : ''}`} aria-pressed={has(x.id)} aria-label={`Add ${x.team.name} to Pick Builder`} onClick={() => toggle({ id: x.id, label: `${x.team.name} ${good ? 'moneyline' : 'opponent moneyline'}`, sub })}>{has(x.id) ? '✓' : '+'}</button>
                                    </div>
                                </article>
                            );
                        }
                        const st = STATS.find((s) => s.id === x.s)!;
                        const pick = `${x.over ? 'Over' : 'Under'} ${x.line} ${st.long}`;
                        const n = x.over ? x.r.hits : x.r.n - x.r.hits;
                        return (
                            <article className="pro-card" key={x.id}>
                                <div className="pro-card__top"><Face p={x.p} /><div><button className="pro-name" onClick={() => openPlayer(x.p.id, x.g, NBA_STAT[x.s], x.line)}>{x.p.name}</button> <small>{x.p.team}</small><small className="pro-muted">{x.g.away.abbr} @ {x.g.home.abbr} · {time(x.g.date)}</small></div></div>
                                <p className="pro-card__say">{x.p.name} has {x.over ? 'gone over' : 'stayed under'} {x.line} {st.long.toLowerCase()} in {n} of his last {x.r.n} games ({x.avg.toFixed(1)} per game).</p>
                                <div className="pro-card__foot">
                                    <span className="pro-card__pick">{pick}</span>
                                    <Strip p={x.p} s={x.s} line={x.line} />
                                    <Pct v={x.over ? x.r.pct : 100 - x.r.pct} />
                                    <button className={`pro-add${has(x.id) ? ' on' : ''}`} aria-pressed={has(x.id)} aria-label={`Add ${x.p.name} ${pick} to Pick Builder`} onClick={() => toggle({ id: x.id, label: `${x.p.name} ${pick}`, sub: `${x.g.away.abbr} @ ${x.g.home.abbr}` })}>{has(x.id) ? '✓' : '+'}</button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </>
    );
}

/* ---------- Games ---------- */
function Games({ lg }: { lg: League }) {
    const days = useMemo(() => Array.from({ length: 11 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), []);
    const [di, setDi] = useState(0);
    const [q, setQ] = useState('');
    const [cmp, setCmp] = useState<string | null>(null);
    const { games, err } = useSlate(lg, days[di]);
    const shown = (games ?? []).filter((g) => !q || `${g.away.name} ${g.home.name} ${g.away.abbr} ${g.home.abbr}`.toLowerCase().includes(q.toLowerCase()));
    return (
        <>
            <div className="pro-days" role="tablist" aria-label="Day">
                {days.map((d, i) => (
                    <button key={i} role="tab" aria-selected={di === i} className={di === i ? 'on' : ''} onClick={() => setDi(i)}>
                        <b>{i === 0 ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</b><small>{d.toLocaleDateString('en-US', { weekday: 'short' })}</small>
                    </button>
                ))}
            </div>
            <label className="pro-search"><span className="sr-only">Search teams</span><input placeholder="Search teams" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            {err ? <Empty>{err}. Try again in a moment.</Empty> : !games ? <Loading text="Loading games…" /> : !shown.length ? <Empty>No {lg.label} games {q ? 'match that search' : 'on this day'}.</Empty> : (
                <div className="pro-list">
                    {shown.map((g) => (
                        <article className="pro-game" key={g.id}>
                            <div className="pro-game__when">{g.state === 'pre' ? time(g.date) : g.detail}{g.state === 'in' && <span className="pro-live">Live</span>}</div>
                            <div className="pro-game__teams">
                                {[g.away, g.home].map((t) => (
                                    <div className="pro-team" key={t.id}>
                                        {t.logo ? <img src={t.logo} alt="" loading="lazy" /> : <i />}
                                        <div><b>{t.name}</b><small>{t.record}</small></div>
                                        {g.state !== 'pre' && <strong>{t.score}</strong>}
                                    </div>
                                ))}
                            </div>
                            <div className="pro-game__leaders">
                                {[g.away, g.home].map((t) => (
                                    <div key={t.id}><small>{t.abbr} leaders</small>{t.leaders.slice(0, 3).map((l) => <span key={l.stat}>{l.name} <em>{l.value} {l.stat}</em></span>)}{!t.leaders.length && <span className="pro-muted">—</span>}</div>
                                ))}
                            </div>
                            <button className="pro-btn ghost pro-game__cmp" aria-expanded={cmp === g.id} onClick={() => setCmp(cmp === g.id ? null : g.id)}>{cmp === g.id ? 'Hide team comparison' : 'Compare the teams'}</button>
                            {cmp === g.id && <Suspense fallback={<p className="pro-muted">Loading…</p>}><GameRadar lg={lg} g={g} /></Suspense>}
                        </article>
                    ))}
                </div>
            )}
            <p className="pro-note">Sportsbook prices for each game are in the Market Scanner once you add your odds key or import prices.</p>
        </>
    );
}

/* ---------- Props ---------- */
type SortK = 'l5' | 'l10' | 'l20' | 'szn' | 'avg';
function Props({ lg, has, toggle, openPlayer }: { lg: League; has: (id: string) => boolean; toggle: (p: MyPick) => void; openPlayer: Open }) {
    const { games, err, res } = useResearch(lg);
    const [s, setSRaw] = useState<Stat>(() => { try { return (sessionStorage.getItem('pl_props_stat') as Stat) || 'pts'; } catch { return 'pts'; } });
    const [sort, setSortRaw] = useState<SortK>(() => { try { return (sessionStorage.getItem('pl_props_sort') as SortK) || 'l10'; } catch { return 'l10'; } });
    const setS = (v: Stat) => { setSRaw(v); try { sessionStorage.setItem('pl_props_stat', v); } catch { /* storage blocked */ } };
    const setSort = (v: SortK) => { setSortRaw(v); try { sessionStorage.setItem('pl_props_sort', v); } catch { /* storage blocked */ } };
    const [openId, setOpenId] = useState('');
    const rows = useMemo(() => (res?.players ?? []).map((p) => {
        const line = avgLine(p, s); const last = p.games.slice(-10);
        return { p, line, l5: rate(p, s, line, 5)?.pct ?? null, l10: rate(p, s, line, 10)?.pct ?? null, l20: rate(p, s, line, 20)?.pct ?? null, szn: rate(p, s, line)?.pct ?? null, avg: last.reduce((t, g) => t + val(g, s), 0) / last.length, st: streak(p, s, line) };
    }).sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1)), [res, s, sort]);
    if (!lg.props) return <SoonProps lg={lg} />;
    if (err) return <Empty>{err}. Try again in a moment.</Empty>;
    if (!games) return <Loading text="Loading today's games…" />;
    if (!games.some((g) => g.state !== 'post')) return <Empty>No {lg.label} games left today.</Empty>;
    if (!res) return <Loading text="Reading each player's game log…" />;
    const st = STATS.find((x) => x.id === s)!;
    const Th = ({ k, children }: { k: SortK; children: React.ReactNode }) => <th aria-sort={sort === k ? 'descending' : 'none'}><button className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{children}{sort === k ? ' ↓' : ''}</button></th>;
    return (
        <>
            <div className="pro-filters" role="group" aria-label="Stat">
                {STATS.map((x) => <button key={x.id} className={s === x.id ? 'on' : ''} aria-pressed={s === x.id} onClick={() => setS(x.id)}>{x.long}</button>)}
            </div>
            <div className="pl-cards" aria-label="Players">
                {rows.map((r) => { const id = `${r.p.id}-${s}-${r.line}`; const g = res.game[r.p.id]; return (
                    <PlayerCard key={id} added={has(id)} onAdd={() => toggle({ id, label: `${r.p.name} Over ${r.line} ${st.long}`, sub: `${g.away.abbr} @ ${g.home.abbr}` })} onOpen={() => openPlayer(r.p.id, g, NBA_STAT[s], r.line)}
                        d={{ name: r.p.name, photo: r.p.headshot, teamLogo: r.p.teamLogo, team: r.p.team, opp: r.p.team === g.home.abbr ? g.away.abbr : g.home.abbr, when: time(g.date), market: st.long, line: r.line, lineSource: 'season average, not a sportsbook line', projection: r.avg, rates: { l5: r.l5, l10: r.l10, l20: r.l20, szn: r.szn }, last: r.p.games.slice(-10).map((x) => val(x, s)) }} />
                ); })}
            </div>
            <div className="pro-table-wrap pl-cards-alt">
                <table className="pro-table">
                    <thead><tr><th>Player · reference line <small className="pro-muted">(season average, not a sportsbook line)</small></th><Th k="avg">Avg L10</Th><Th k="l5">L5</Th><Th k="l10">L10</Th><Th k="l20">L20</Th><Th k="szn">SZN</Th><th>Streak</th><th><span className="sr-only">Add</span></th></tr></thead>
                    <tbody>
                        {rows.map((r) => {
                            const id = `${r.p.id}-${s}-${r.line}`; const g = res.game[r.p.id];
                            return [
                                <tr key={id} onClick={() => setOpenId(openId === id ? '' : id)} className={openId === id ? 'open' : ''}>
                                    <td><div className="pro-who"><Face p={r.p} /><div><button className="pro-name" onClick={(e) => { e.stopPropagation(); openPlayer(r.p.id, g, NBA_STAT[s], r.line); }}>{r.p.name}</button><small>{st.long} · {r.line} · {g.away.abbr} @ {g.home.abbr}</small></div></div></td>
                                    <td className="num">{r.avg.toFixed(1)}</td>
                                    <td><Pct v={r.l5} /></td><td><Pct v={r.l10} /></td><td><Pct v={r.l20} /></td><td><Pct v={r.szn} /></td>
                                    <td className="num">{r.st.n} {r.st.over ? 'over' : 'under'}</td>
                                    <td><button className={`pro-add${has(id) ? ' on' : ''}`} aria-pressed={has(id)} aria-label={`Add ${r.p.name} over ${r.line} ${st.long}`} onClick={(e) => { e.stopPropagation(); toggle({ id, label: `${r.p.name} Over ${r.line} ${st.long}`, sub: `${g.away.abbr} @ ${g.home.abbr}` }); }}>{has(id) ? '✓' : '+'}</button></td>
                                </tr>,
                                openId === id && (
                                    <tr key={id + 'c'} className="pro-chart-row"><td colSpan={8}>
                                        <div className="pro-bars" role="img" aria-label={`${r.p.name} ${st.long.toLowerCase()} in his last 10 games against a line of ${r.line}`}>
                                            {r.p.games.slice(-10).map((x, i) => {
                                                const max = Math.max(...r.p.games.slice(-10).map((y) => val(y, s)), r.line) || 1;
                                                return <div key={i}><em>{val(x, s)}</em><i className={val(x, s) > r.line ? 'hit' : 'miss'} style={{ height: `${(val(x, s) / max) * 100}%` }} /><small>{x.atVs === '@' ? '@' : ''}{x.opp}</small></div>;
                                            })}
                                            <span className="pro-bars__line" style={{ bottom: `calc(22px + ${(r.line / (Math.max(...r.p.games.slice(-10).map((y) => val(y, s)), r.line) || 1)) * 140}px)` }}>{r.line}</span>
                                        </div>
                                    </td></tr>
                                ),
                            ];
                        })}
                    </tbody>
                </table>
            </div>
            <p className="pro-note">Tap a row for his last 10 games. Hit rates count games over his season average.</p>
        </>
    );
}


/* ---------- Props for NFL and NHL: every leader on the slate, plus search any player on either roster ---------- */
function LeagueProps({ lg, openPlayer }: { lg: League; openPlayer: Open }) {
    const { games, err } = useSlate(lg);
    const [rows, setRows] = useState<{ a: Athlete; g: Game; stat: string; label: string; line: number; l5: number | null; l10: number | null; szn: number | null; avg: number }[] | null>(null);
    const [q, setQ] = useState('');
    const [roster, setRoster] = useState<{ id: string; name: string; g: Game }[]>([]);
    useEffect(() => {
        if (!games) return; let live = true; setRows(null);
        (async () => {
            const up = games.filter((g) => g.state !== 'post');
            const leaders: { id: string; g: Game }[] = [];
            for (const g of up) for (const sd of [g.away, g.home]) for (const l of sd.leaders) if (!leaders.some((x) => x.id === l.id)) leaders.push({ id: l.id, g });
            const out: NonNullable<typeof rows> = [];
            for (let i = 0; i < leaders.length; i += 6) {
                const got = await Promise.allSettled(leaders.slice(i, i + 6).map((x) => loadAthlete(lg, x.id).then((a) => ({ a, g: x.g }))));
                for (const r of got) if (r.status === 'fulfilled') {
                    const { a, g } = r.value; const d = statsFor(lg, a)[0]; if (!d) continue;
                    const v = values(a, d); const tv = v.filter((x) => x.g.season === 'this'); const line = halfLine(tv.map((x) => x.v));
                    const pct = (xs: { v: number }[]) => (xs.length ? Math.round((xs.filter((x) => x.v > line).length / xs.length) * 100) : null);
                    const l10 = v.slice(-10);
                    out.push({ a, g, stat: d.id, label: d.long, line, l5: pct(tv.slice(-5)), l10: pct(l10), szn: pct(tv), avg: l10.reduce((t, x) => t + x.v, 0) / Math.max(1, l10.length) });
                }
                if (!live) return; setRows([...out]);
            }
            const names: { id: string; name: string; g: Game }[] = [];
            for (const g of up) for (const sd of [g.away, g.home]) for (const p of await loadRoster(lg, sd.id).catch(() => [])) names.push({ ...p, g });
            if (live) setRoster(names);
        })();
        return () => { live = false; };
    }, [games, lg]);
    if (err) return <Empty>{err}. Try again in a moment.</Empty>;
    if (!games) return <Loading text="Loading games…" />;
    if (!games.some((g) => g.state !== 'post')) return <Empty>No {lg.label} games left on today's schedule.</Empty>;
    const found = q.length >= 2 ? roster.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 12) : [];
    return (
        <>
            <div className="pro-filters">
                <label className="pro-find"><span className="sr-only">Search any player playing today</span><input placeholder="Search any player playing today" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            </div>
            {found.length > 0 && <div className="pro-found">{found.map((p) => <button key={p.id} onClick={() => openPlayer(p.id, p.g)}>{p.name} <small>{p.g.away.abbr} @ {p.g.home.abbr}</small></button>)}</div>}
            <p className="pro-note">Each game's leaders, at the stat they lead in. The line is his season average. Tap a name for every stat, last season, head-to-head{lg.id === 'nfl' ? ' and the receiving chart' : ''}.</p>
            {!rows ? <Loading text="Reading game logs…" /> : !rows.length ? <Empty>No game logs found for today's leaders.</Empty> : (
                <div className="pro-table-wrap"><table className="pro-table">
                    <thead><tr><th>Player · stat · line (season avg)</th><th>Avg L10</th><th>L5</th><th>L10</th><th>SZN</th></tr></thead>
                    <tbody>{rows.map((r) => (
                        <tr key={r.a.id} onClick={() => openPlayer(r.a.id, r.g, r.stat, r.line)}>
                            <td><div className="pro-who"><Avatar src={r.a.headshot} jersey={r.a.jersey} color={r.a.teamColor} logo={r.a.teamLogo} size={40} /><div><button className="pro-name" onClick={(e) => { e.stopPropagation(); openPlayer(r.a.id, r.g, r.stat, r.line); }}>{r.a.name}</button><small>{r.a.pos ? `${r.a.pos} · ` : ''}{r.label} · {r.line} · {r.g.away.abbr} @ {r.g.home.abbr}</small></div></div></td>
                            <td className="num">{r.avg.toFixed(1)}</td><td><Pct v={r.l5} /></td><td><Pct v={r.l10} /></td><td><Pct v={r.szn} /></td>
                        </tr>
                    ))}</tbody>
                </table></div>
            )}
        </>
    );
}
