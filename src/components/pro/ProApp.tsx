import { useEffect, useMemo, useState } from 'react';
import type { Player } from '../landing/realData';
import {
    LEAGUES, STATS, type League, type Game, type Stat, type OddsEvent, type MyPick,
    loadGames, slatePlayers, avgLine, rate, streak, val, getKey, setKey, loadOdds, evRows, arbRows, toAmerican, readPicks, writePicks,
} from './data';
import './pro.css';

type Tab = 'insights' | 'games' | 'props' | 'ev' | 'arb';
const NAV: { id: Tab; label: string; d: string }[] = [
    { id: 'insights', label: 'Insights', d: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z' },
    { id: 'games', label: 'Games', d: 'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5' },
    { id: 'props', label: 'Props', d: 'M4 20V10m6 10V4m6 16v-7m6 7H2' },
    { id: 'ev', label: 'EV+', d: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
    { id: 'arb', label: 'Arbitrage', d: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4m4 4H7' },
];
const TITLES: Record<Tab, string> = { insights: 'Insights', games: 'Games', props: 'Props', ev: 'EV+', arb: 'Arbitrage' };
const tabFromHash = (): Tab => { const h = window.location.hash.slice(1) as Tab; return NAV.some((n) => n.id === h) ? h : 'insights'; };
const time = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

export function ProApp({ onNavigate }: { onNavigate: (p: string) => void }) {
    const [tab, setTab] = useState<Tab>(tabFromHash);
    const [lg, setLg] = useState<League>(LEAGUES[0]);
    const [picks, setPicks] = useState<MyPick[]>(readPicks);
    useEffect(() => { const f = () => setTab(tabFromHash()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
    const open = (t: Tab) => { window.location.hash = t; setTab(t); window.scrollTo(0, 0); };
    const toggle = (p: MyPick) => setPicks((cur) => { const next = cur.some((x) => x.id === p.id) ? cur.filter((x) => x.id !== p.id) : [...cur, p]; writePicks(next); return next; });
    const has = (id: string) => picks.some((p) => p.id === id);
    const rail = tab === 'insights' || tab === 'props';

    return (
        <div className="pro">
            <aside className="pro-side" aria-label="PickLabs Pro">
                <a className="pro-logo" href="/" aria-label="PickLabs home"><img src="/picklabs-logo.svg" alt="PickLabs" /></a>
                <nav>
                    {NAV.map((n) => (
                        <button key={n.id} className={tab === n.id ? 'on' : ''} aria-current={tab === n.id ? 'page' : undefined} onClick={() => open(n.id)}><Icon d={n.d} /><span>{n.label}</span></button>
                    ))}
                </nav>
                <div className="pro-side__foot">
                    <button onClick={() => onNavigate('app')}><Icon d="M15 18l-6-6 6-6" /><span>Back to app</span></button>
                </div>
            </aside>

            <div className={`pro-main${rail ? ' has-rail' : ''}`}>
                <div className="pro-col">
                    <header className="pro-head">
                        <h1>{TITLES[tab]}</h1>
                        <div className="pro-leagues" role="tablist" aria-label="League">
                            {LEAGUES.map((l) => (
                                <button key={l.id} role="tab" aria-selected={lg.id === l.id} className={lg.id === l.id ? 'on' : ''} onClick={() => setLg(l)}>{l.label}</button>
                            ))}
                        </div>
                    </header>
                    {tab === 'insights' && <Insights lg={lg} has={has} toggle={toggle} />}
                    {tab === 'games' && <Games lg={lg} />}
                    {tab === 'props' && <Props lg={lg} has={has} toggle={toggle} />}
                    {(tab === 'ev' || tab === 'arb') && <Odds lg={lg} kind={tab} />}
                </div>
                {rail && (
                    <aside className="pro-rail" aria-label="My Picks">
                        <h2>My Picks <small>{picks.length}</small></h2>
                        {picks.length === 0 ? <p className="pro-muted">Tap + on any insight or prop to keep it here. Saved in this browser.</p> : (
                            <ul>{picks.map((p) => <li key={p.id}><div><b>{p.label}</b><small>{p.sub}</small></div><button aria-label={`Remove ${p.label}`} onClick={() => toggle(p)}>×</button></li>)}</ul>
                        )}
                        {picks.length > 0 && <button className="pro-copy" onClick={() => void navigator.clipboard?.writeText(picks.map((p) => `${p.label} (${p.sub})`).join('\n'))}>Copy my picks</button>}
                    </aside>
                )}
            </div>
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
const Face = ({ p }: { p: Player }) => (
    <span className="pro-face"><img src={p.headshot} alt="" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />{p.teamLogo && <img className="pro-face__team" src={p.teamLogo} alt="" loading="lazy" />}</span>
);
const Pct = ({ v }: { v?: number | null }) => v == null ? <span className="pro-pct">—</span> : <span className={`pro-pct ${v >= 60 ? 'hi' : v <= 40 ? 'lo' : ''}`}>{v}%</span>;
function Empty({ children }: { children: React.ReactNode }) { return <div className="pro-empty">{children}</div>; }
function Loading({ text }: { text: string }) { return <div className="pro-empty" role="status"><span className="pro-spin" />{text}</div>; }
const SoonProps = ({ lg }: { lg: League }) => <Empty>Player research for {lg.label} is coming next. Right now it covers the NBA, from each player's real game log. Games works for every league.</Empty>;

/* ---------- Insights ---------- */
function Insights({ lg, has, toggle }: { lg: League; has: (id: string) => boolean; toggle: (p: MyPick) => void }) {
    const { games, err, res } = useResearch(lg);
    const list = useMemo(() => {
        if (!res) return [];
        const out: { id: string; p: Player; g: Game; s: Stat; line: number; over: boolean; r: { pct: number; hits: number; n: number }; avg: number }[] = [];
        for (const p of res.players) for (const s of ['pts', 'reb', 'ast', 'pra'] as Stat[]) {
            const line = avgLine(p, s); const r = rate(p, s, line, 10); if (!r) continue;
            const over = r.pct >= 50; const strength = over ? r.pct : 100 - r.pct;
            if (strength < 70) continue;
            const last = p.games.slice(-10); const avg = last.reduce((t, g) => t + val(g, s), 0) / last.length;
            out.push({ id: `${p.id}-${s}-${line}`, p, g: res.game[p.id], s, line, over, r, avg });
        }
        return out.sort((a, b) => Math.abs(b.r.pct - 50) - Math.abs(a.r.pct - 50));
    }, [res]);
    if (!lg.props) return <SoonProps lg={lg} />;
    if (err) return <Empty>{err}. Try again in a moment.</Empty>;
    if (!games) return <Loading text="Loading today's games…" />;
    if (!games.some((g) => g.state !== 'post')) return <Empty>No {lg.label} games left today.</Empty>;
    if (!res) return <Loading text="Reading each player's game log…" />;
    if (!list.length) return <Empty>No strong trends today. Nobody on the slate cleared or missed his line in at least 7 of his last 10 games.</Empty>;
    return (
        <>
            <p className="pro-note">The line here is each player's season average. Bars are his last 10 games: lime over, red under.</p>
            <div className="pro-list">
                {list.map((x) => {
                    const st = STATS.find((s) => s.id === x.s)!;
                    const pick = `${x.over ? 'Over' : 'Under'} ${x.line} ${st.long}`;
                    const n = x.over ? x.r.hits : x.r.n - x.r.hits;
                    return (
                        <article className="pro-card" key={x.id}>
                            <div className="pro-card__top"><Face p={x.p} /><div><b>{x.p.name}</b> <small>{x.p.team}</small><small className="pro-muted">{x.g.away.abbr} @ {x.g.home.abbr} · {time(x.g.date)}</small></div></div>
                            <p className="pro-card__say">{x.p.name} has {x.over ? 'gone over' : 'stayed under'} {x.line} {st.long.toLowerCase()} in {n} of his last {x.r.n} games ({x.avg.toFixed(1)} per game).</p>
                            <div className="pro-card__foot">
                                <span className="pro-card__pick">{pick}</span>
                                <Strip p={x.p} s={x.s} line={x.line} />
                                <Pct v={x.over ? x.r.pct : 100 - x.r.pct} />
                                <button className={`pro-add${has(x.id) ? ' on' : ''}`} aria-pressed={has(x.id)} aria-label={`Add ${x.p.name} ${pick} to My Picks`} onClick={() => toggle({ id: x.id, label: `${x.p.name} ${pick}`, sub: `${x.g.away.abbr} @ ${x.g.home.abbr}` })}>{has(x.id) ? '✓' : '+'}</button>
                            </div>
                        </article>
                    );
                })}
            </div>
        </>
    );
}

/* ---------- Games ---------- */
function Games({ lg }: { lg: League }) {
    const days = useMemo(() => Array.from({ length: 11 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), []);
    const [di, setDi] = useState(0);
    const [q, setQ] = useState('');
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
                        </article>
                    ))}
                </div>
            )}
            <p className="pro-note">Sportsbook prices for each game are on EV+ once you add your odds key.</p>
        </>
    );
}

/* ---------- Props ---------- */
type SortK = 'l5' | 'l10' | 'l20' | 'szn' | 'avg';
function Props({ lg, has, toggle }: { lg: League; has: (id: string) => boolean; toggle: (p: MyPick) => void }) {
    const { games, err, res } = useResearch(lg);
    const [s, setS] = useState<Stat>('pts');
    const [sort, setSort] = useState<SortK>('l10');
    const [openId, setOpenId] = useState('');
    const rows = useMemo(() => (res?.players ?? []).map((p) => {
        const line = avgLine(p, s); const last = p.games.slice(-10);
        return { p, line, l5: rate(p, s, line, 5)?.pct ?? 0, l10: rate(p, s, line, 10)?.pct ?? 0, l20: rate(p, s, line, 20)?.pct ?? 0, szn: rate(p, s, line)?.pct ?? 0, avg: last.reduce((t, g) => t + val(g, s), 0) / last.length, st: streak(p, s, line) };
    }).sort((a, b) => b[sort] - a[sort]), [res, s, sort]);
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
            <div className="pro-table-wrap">
                <table className="pro-table">
                    <thead><tr><th>Player · line (season avg)</th><Th k="avg">Avg L10</Th><Th k="l5">L5</Th><Th k="l10">L10</Th><Th k="l20">L20</Th><Th k="szn">SZN</Th><th>Streak</th><th><span className="sr-only">Add</span></th></tr></thead>
                    <tbody>
                        {rows.map((r) => {
                            const id = `${r.p.id}-${s}-${r.line}`; const g = res.game[r.p.id];
                            return [
                                <tr key={id} onClick={() => setOpenId(openId === id ? '' : id)} className={openId === id ? 'open' : ''}>
                                    <td><div className="pro-who"><Face p={r.p} /><div><b>{r.p.name}</b><small>{st.long} · {r.line} · {g.away.abbr} @ {g.home.abbr}</small></div></div></td>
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

/* ---------- EV+ and Arbitrage ---------- */
function Odds({ lg, kind }: { lg: League; kind: 'ev' | 'arb' }) {
    const [key, setK] = useState(getKey);
    const [draft, setDraft] = useState('');
    const [data, setData] = useState<{ events: OddsEvent[]; left: string | null; at: Date } | null>(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const [minEv, setMinEv] = useState(1);
    const [kellyX, setKellyX] = useState(0.25);
    const [book, setBook] = useState('all');
    const load = () => { if (!key) return; setBusy(true); setErr(''); loadOdds(lg, key).then((d) => setData({ ...d, at: new Date() })).catch((e) => setErr(e.message)).finally(() => setBusy(false)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { setData(null); load(); }, [key, lg.id]);
    const ev = useMemo(() => (data ? evRows(data.events) : []), [data]);
    const arb = useMemo(() => (data ? arbRows(data.events) : []), [data]);
    const books = useMemo(() => [...new Set(ev.map((r) => r.book))].sort(), [ev]);
    const hasSharp = !!data?.events.some((e) => e.bookmakers.some((b) => b.key === 'pinnacle'));

    if (!key) return (
        <div className="pro-connect">
            <h2>Connect sportsbook prices</h2>
            <p>{kind === 'ev' ? 'EV+ compares every book\'s price with Pinnacle\'s price after taking out Pinnacle\'s cut, and lists the bets priced better than fair.' : 'Arbitrage finds games where the best prices across books cover every side for a guaranteed return.'} It needs live prices from many books, which come from your own key for The Odds API.</p>
            <ol><li>Get a key at the-odds-api.com. A free key is enough to try it.</li><li>Paste it here. It stays in this browser tab only and is removed when you close the tab.</li></ol>
            <form onSubmit={(e) => { e.preventDefault(); const k = draft.trim(); if (k) { setKey(k); setK(k); setDraft(''); } }}>
                <label className="field"><span>Your The Odds API key</span><input type="password" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
                <button className="pro-btn" type="submit">Connect</button>
            </form>
            <p className="pro-muted">Each refresh uses 6 requests from your key (3 bet types × 2 regions).</p>
        </div>
    );

    return (
        <>
            <div className="pro-filters">
                {kind === 'ev' && <>
                    <label>Min edge <select value={minEv} onChange={(e) => setMinEv(Number(e.target.value))}>{[0, 1, 2, 3, 5].map((v) => <option key={v} value={v}>{v}%</option>)}</select></label>
                    <label>Kelly <select value={kellyX} onChange={(e) => setKellyX(Number(e.target.value))}>{[1, 0.5, 0.25, 0.1].map((v) => <option key={v} value={v}>{v === 1 ? 'Full' : `${v}×`}</option>)}</select></label>
                    <label>Book <select value={book} onChange={(e) => setBook(e.target.value)}><option value="all">All books</option>{books.map((b) => <option key={b}>{b}</option>)}</select></label>
                </>}
                <button className="pro-btn ghost" onClick={load} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh'}</button>
                <button className="pro-btn ghost" onClick={() => { setKey(''); setK(''); setData(null); }}>Remove key</button>
                {data && <span className="pro-muted">Updated {data.at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}{data.left ? ` · ${data.left} requests left on your key` : ''}</span>}
            </div>
            {err ? <Empty>{err}</Empty> : !data ? <Loading text="Loading prices…" /> : !data.events.length ? <Empty>No upcoming {lg.label} games have prices right now.</Empty> : kind === 'ev' ? (
                !hasSharp ? <Empty>Pinnacle has no prices for these {lg.label} games yet, so there is no fair price to compare against.</Empty> : (() => {
                    const list = ev.filter((r) => r.ev >= minEv && (book === 'all' || r.book === book));
                    return !list.length ? <Empty>No bets at {minEv}% edge or more right now.</Empty> : (
                        <div className="pro-table-wrap"><table className="pro-table pro-table--ev">
                            <thead><tr><th>Edge</th><th>Pick · game</th><th>Book price</th><th>Fair</th><th>Pinnacle cut</th><th>Bet size (Kelly)</th></tr></thead>
                            <tbody>{list.map((r) => (
                                <tr key={r.id}>
                                    <td><span className="pro-ev">{r.ev.toFixed(2)}%</span></td>
                                    <td><b>{r.pick}</b><small className="pro-muted">{r.market} · {r.game} · {time(r.start)}</small></td>
                                    <td className="num"><b>{toAmerican(r.price)}</b> <small className="pro-muted">{r.book}</small></td>
                                    <td className="num">{toAmerican(r.fair)}</td>
                                    <td className="num">{r.vig.toFixed(1)}%</td>
                                    <td className="num">{(r.kelly * kellyX).toFixed(2)}% of bankroll</td>
                                </tr>
                            ))}</tbody>
                        </table></div>
                    );
                })()
            ) : !arb.length ? <Empty>No arbitrage across the books on your key right now. These are rare and close quickly.</Empty> : (
                <div className="pro-list">{arb.map((a) => (
                    <article className="pro-card" key={a.id}>
                        <div className="pro-card__top"><span className="pro-ev">{a.profit.toFixed(2)}%</span><div><b>{a.game}</b><small className="pro-muted pro-block">{a.market} · {time(a.start)}</small></div></div>
                        <ul className="pro-legs">{a.legs.map((l) => <li key={l.pick}><b>{l.pick}</b><span>{l.book}</span><span className="num">{toAmerican(l.price)}</span><span className="num">Stake ${l.stake.toFixed(2)}</span></li>)}</ul>
                        <small className="pro-muted">Stakes shown for $100 total. Prices move fast; check both books before placing anything.</small>
                    </article>
                ))}</div>
            )}
            <p className="pro-note">Prices from your The Odds API key. Fair price = Pinnacle's price with its cut removed. These are estimates, not guarantees. 21+.</p>
        </>
    );
}
