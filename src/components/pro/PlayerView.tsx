import { useEffect, useMemo, useState } from 'react';
import type { League, Game } from './data';
import { loadAthlete, statsFor, values, halfLine, median, type Athlete, type StatDef } from './research';
import { ReceivingChart } from './ReceivingChart';
import { PlayerTools } from './PlayerTools';
import { hitRate } from './engine/identity';
import { predictProp } from './engine/predict';
import { FairCheck } from './FairCheck';
import { Learn, useMode } from './Learn';
import { applySplit, restDays, describeSplit, minutesOf, NO_FILTER, SMALL_SAMPLE, type SplitFilter } from './engine/splits';

const time = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' });

/** Player photo, or a jersey in his team's color with his number when there is no photo. */
export function Avatar({ src, jersey, color, logo, size = 44, label }: { src?: string; jersey?: string; color?: string; logo?: string; size?: number; label?: string }) {
    const [bad, setBad] = useState(!src);
    useEffect(() => setBad(!src), [src]);
    return (
        <span className="pro-av" style={{ width: size, height: size }} aria-hidden={label ? undefined : true} aria-label={label}>
            {!bad ? <img src={src} alt="" loading="lazy" onError={() => setBad(true)} /> : <Jersey n={jersey} color={color} />}
            {logo && <img className="pro-av__team" src={logo} alt="" loading="lazy" />}
        </span>
    );
}
export function Jersey({ n, color = '#3a3f4d' }: { n?: string; color?: string }) {
    return (
        <svg className="pro-jersey" viewBox="0 0 64 64" role="img" aria-label={n ? `Jersey number ${n}` : 'Jersey'}>
            <path d="M20 8 8 14l4 14 7-3v31h26V25l7 3 4-14-12-6c-2 4-6 6-12 6s-10-2-12-6Z" fill={color} stroke="rgba(255,255,255,.35)" strokeWidth="1.5" />
            <path d="M20 8c2 4 6 6 12 6s10-2 12-6" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2" />
            {n && <text x="32" y="44" textAnchor="middle" fontFamily="'Barlow Condensed', sans-serif" fontWeight="900" fontStyle="italic" fontSize="20" fill="#fff" stroke="rgba(0,0,0,.35)" strokeWidth=".8">{n}</text>}
        </svg>
    );
}

type Split = 'l5' | 'l10' | 'l20' | 'h2h' | 'this' | 'last' | 'custom';
const SPLITS: { id: Split; label: string }[] = [{ id: 'l5', label: 'L5' }, { id: 'l10', label: 'L10' }, { id: 'l20', label: 'L20' }, { id: 'h2h', label: 'H2H' }, { id: 'this', label: 'This season' }, { id: 'last', label: 'Last season' }, { id: 'custom', label: 'Custom dates' }];

export function PlayerView({ lg, id, game, startStat, startLine, onBack, onCompare }: { lg: League; id: string; game?: Game; startStat?: string; startLine?: number; onBack: () => void; onCompare?: (name: string) => void }) {
    const [a, setA] = useState<Athlete | null>(null);
    const [err, setErr] = useState('');
    const [statId, setStatId] = useState(startStat ?? '');
    const [split, setSplit] = useState<Split>('l10');
    const [line, setLine] = useState<number | null>(startLine ?? null);
    const [side, setSide] = useState<'over' | 'under'>('over');
    const [flt, setFlt] = useState<SplitFilter>(NO_FILTER);
    const setF = (p: Partial<SplitFilter>) => setFlt((cur) => ({ ...cur, ...p }));
    useEffect(() => { let live = true; setA(null); setErr(''); loadAthlete(lg, id).then((x) => live && setA(x)).catch((e) => live && setErr(e.message)); return () => { live = false; }; }, [lg, id]);
    const stats = useMemo(() => (a ? statsFor(lg, a) : []), [a, lg]);
    const d: StatDef | undefined = stats.find((s) => s.id === statId) ?? stats[0];
    const mine = game ? (game.home.abbr === a?.team ? game.home : game.away) : undefined;
    const opp = game ? (game.home.abbr === a?.team ? game.away : game.home) : undefined;
    const logAll = useMemo(() => (a && d ? values(a, d) : []), [a, d]);
    const rest = useMemo(() => restDays(logAll.map((x) => x.g)), [logAll]);
    // Filters (home/away, minutes, rest, opponent, dates) apply to every split.
    const all = useMemo(() => { const keep = new Set(applySplit(logAll.map((x) => x.g), flt, rest)); return logAll.filter((x) => keep.has(x.g)); }, [logAll, flt, rest]);
    const hasMinutes = logAll.some((x) => minutesOf(x.g.s) != null);
    const opps = useMemo(() => [...new Set(logAll.map((x) => x.g.opp).filter(Boolean))].sort(), [logAll]);
    const active = describeSplit(flt);
    const mode = useMode();
    const est = useMemo(() => predictProp(logAll.map((x) => ({ date: x.g.date, value: x.v })), line ?? halfLine(logAll.filter((x) => x.g.season === 'this').map((x) => x.v))), [logAll, line]);
    const lastGame = logAll.length ? logAll[logAll.length - 1].g.date : null;
    const thisSzn = all.filter((x) => x.g.season === 'this');
    // The reference line is the season average before any filter, so filtering never moves the line.
    const ln = line ?? halfLine(logAll.filter((x) => x.g.season === 'this').map((x) => x.v));
    const pick = (s: Split) => s === 'l5' ? thisSzn.slice(-5) : s === 'l10' ? all.slice(-10) : s === 'l20' ? all.slice(-20) : s === 'h2h' ? all.filter((x) => opp && x.g.opp === opp.abbr) : s === 'this' ? thisSzn : s === 'last' ? all.filter((x) => x.g.season === 'last') : all;
    // Pushes (landing exactly on the line) are counted separately and left out of the rate.
    const rate = (xs: { v: number }[]) => { const h = hitRate(xs.map((x) => x.v), ln, side); return h.pct == null ? null : { pct: Math.round(h.pct * 100), hits: h.hits, n: h.n, pushes: h.pushes }; };
    const shown = pick(split);
    const vs = shown.map((x) => x.v);
    const avg = vs.length ? vs.reduce((t, v) => t + v, 0) / vs.length : 0;
    const max = Math.max(ln, ...vs, 1);
    const r10 = rate(all.slice(-10));

    if (err) return <div className="pro-empty">{err}. Try again in a moment. <button className="pro-btn ghost" onClick={onBack}>Back</button></div>;
    if (!a) return <div className="pro-empty" role="status"><span className="pro-spin" />Loading his game log…</div>;
    if (!d) return <div className="pro-empty">No game log stats for {a.name} this season. <button className="pro-btn ghost" onClick={onBack}>Back</button></div>;

    return (
        <div className="pro-pv">
            <div className="pro-pv__top"><button className="pro-back" onClick={onBack}>← Back</button>{onCompare && <button className="pro-btn ghost" onClick={() => onCompare(a.name)}>Compare prices in the scanner</button>}</div>
            <header className="pro-pv__head">
                <Avatar src={a.headshot} jersey={a.jersey} color={a.teamColor} logo={a.teamLogo} size={64} />
                <div>
                    {game && <small className="pro-muted">{game.away.abbr} @ {game.home.abbr} · {time(game.date)}</small>}
                    <h2>{a.name} <small>{a.team}{a.pos ? ` · ${a.pos}` : ''}{a.jersey ? ` · #${a.jersey}` : ''}</small></h2>
                    <p>{d.long} · {side === 'over' ? 'Over' : 'Under'} {ln}</p>
                </div>
                <div className="pro-line" role="group" aria-label="Line">
                    <button onClick={() => setLine(Math.max(0.5, ln - 1))} aria-label="Lower the line by 1">−</button>
                    <label><span className="sr-only">Line</span><input inputMode="decimal" value={ln} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setLine(v); }} /></label>
                    <button onClick={() => setLine(ln + 1)} aria-label="Raise the line by 1">+</button>
                    {line !== null && <button className="pro-line__reset" onClick={() => setLine(null)}>Season avg</button>}
                    <div className="pro-seg" role="group" aria-label="Side"><button className={side === 'over' ? 'on' : ''} aria-pressed={side === 'over'} onClick={() => setSide('over')}>Over</button><button className={side === 'under' ? 'on' : ''} aria-pressed={side === 'under'} onClick={() => setSide('under')}>Under</button></div>
                </div>
            </header>

            <div className="pro-stattabs" role="tablist" aria-label="Stat">
                {stats.map((s) => <button key={s.id} role="tab" aria-selected={s.id === d.id} className={s.id === d.id ? 'on' : ''} title={s.long} onClick={() => { setStatId(s.id); setLine(null); }}>{s.label}</button>)}
            </div>

            <section className="pro-pv__panel">
                <div className="pro-pv__splits" role="tablist" aria-label="Games">
                    {SPLITS.map((s) => { const r = rate(pick(s.id)); return (
                        <button key={s.id} role="tab" aria-selected={split === s.id} className={split === s.id ? 'on' : ''} onClick={() => {
                            if (s.id !== 'custom' && (flt.from || flt.to)) setF({ from: '', to: '' });
                            setSplit(s.id);
                        }}>
                            <small>{s.label}</small><b className={r ? (r.pct >= 60 ? 'hi' : r.pct <= 40 ? 'lo' : '') : ''}>{r ? `${r.pct}%` : '—'}</b><em>{r ? `${r.hits} of ${r.n}${r.pushes ? ` · ${r.pushes} push` : ''}` : 'no games'}</em>
                        </button>
                    ); })}
                </div>
                <div className="pro-pv__filters" role="group" aria-label="Filter games">
                    <label className="sc-sel">Where <select value={flt.where} onChange={(e) => setF({ where: e.target.value as SplitFilter['where'] })}><option value="all">All games</option><option value="home">Home</option><option value="away">Road</option></select></label>
                    {mode === 'pro' && hasMinutes && <label className="sc-sel">Minutes <select value={flt.minMinutes} onChange={(e) => setF({ minMinutes: Number(e.target.value) })}><option value={0}>Any</option><option value={10}>10+</option><option value={20}>20+</option><option value={25}>25+</option><option value={30}>30+</option><option value={35}>35+</option></select></label>}
                    {mode === 'pro' && <label className="sc-sel">Rest <select value={flt.rest} onChange={(e) => setF({ rest: e.target.value as SplitFilter['rest'] })}><option value="all">Any</option><option value="b2b">Back-to-back</option><option value="1">1 day</option><option value="2+">2+ days</option></select></label>}
                    <label className="sc-sel">Opponent <select value={flt.opp} onChange={(e) => setF({ opp: e.target.value })}><option value="">All</option>{opps.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                    {split === 'custom' && <><label className="sc-sel">From <input type="date" value={flt.from} onChange={(e) => setF({ from: e.target.value })} /></label><label className="sc-sel">To <input type="date" value={flt.to} onChange={(e) => setF({ to: e.target.value })} /></label></>}
                    {active.length > 0 && <button className="pro-btn ghost" onClick={() => setFlt(NO_FILTER)}>Clear filters</button>}
                </div>
                <p className="pro-pv__meta">
                    <span><b>Line source:</b> {line === null ? 'season average (a reference number, not a sportsbook line)' : startLine != null && line === startLine ? 'season average (a reference number, not a sportsbook line)' : 'your own number'}.</span>
                    <span>Every game below is checked against today's line; the lines offered for those past games are not shown.</span>
                    <span><b>{shown.length}</b> game{shown.length === 1 ? '' : 's'} shown{active.length ? ` · filters: ${active.join(', ')}` : ''}. Games he did not play are not in the feed's game log, so they are not counted.</span>
                    {shown.length > 0 && shown.length < SMALL_SAMPLE && <span className="sc-warn">Small sample: only {shown.length} game{shown.length === 1 ? '' : 's'}. Treat this rate with care.</span>}
                </p>
                {shown.length > 0 && <p className="pro-pv__sum"><b>{avg.toFixed(1)}</b> average · <b>{median(vs).toFixed(1)}</b> median · line <b>{ln}</b>{(() => { const h = hitRate(vs, ln, side); return <> · <b>{h.hits}</b> {side} · <b>{h.misses}</b> {side === 'over' ? 'under' : 'over'} · <b>{h.pushes}</b> push</>; })()}{r10 ? <> · {side} in <b>{r10.hits} of his last {r10.n}</b>{r10.pushes ? ` (${r10.pushes} push)` : ''}</> : null} · hit rates are past results at this line, not a prediction</p>}
                {!shown.length ? <div className="pro-empty">No games in this split{split === 'h2h' && opp ? ` against ${opp.abbr}` : ''}.</div> : (
                    <div className="pro-pvchart" role="img" aria-label={`${a.name} ${d.long.toLowerCase()}, ${shown.length} games, line ${ln}`}>
                        <div className="pro-pvchart__plot" style={{ ['--n' as string]: shown.length }}>
                            <span className="pro-pvchart__line" style={{ bottom: `calc(40px + ${ln / max} * (100% - 62px))` }}><em>{ln}</em></span>
                            {shown.map((x) => (
                                <div key={x.g.id} className="pro-pvchart__col">
                                    <i className={x.v === ln ? 'push' : (side === 'over') === x.v > ln ? 'hit' : 'miss'} style={{ height: `${Math.max(2, (x.v / max) * 100)}%` }}><b>{x.v}</b></i>
                                    <small>{day(x.g.date)}<br />{x.g.atVs === '@' ? '@' : 'vs'} {x.g.opp}</small>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </section>

            <section className="pro-pv__panel pro-est" aria-label="Estimate">
                <h3>Estimate for the next game</h3>
                {!est ? <p className="pro-muted">Not enough games to estimate (needs at least 5).</p> : (<>
                    <div className="pro-est__kpis">
                        <div><small>Projected {d.long.toLowerCase()}</small><b>{est.projection.toFixed(1)}</b><em>{est.range ? `Usually between ${est.range[0].toFixed(1)} and ${est.range[1].toFixed(1)}` : 'Range needs 20+ earlier games'}</em></div>
                        <div><small>Estimated chance {side === 'over' ? 'over' : 'under'} {ln}</small><b>{est.prob == null ? '—' : `${Math.round((side === 'over' ? est.prob : 1 - est.prob) * 100)}%`}</b><em>Estimate, not the hit rate above</em></div>
                        <div><small>Based on</small><b>{est.games}</b><em>most recent games, newer ones count more</em></div>
                    </div>
                    <p className="pro-est__check">
                        <Learn k="accuracy" label="How did this estimate do before?" />{' '}
                        {est.verdict === 'insufficient'
                            ? `Not enough evidence yet: only ${est.tests} earlier games could be checked (20 needed). Treat the chance as a rough guide.`
                            : est.verdict === 'better'
                                ? `Checked on ${est.tests} earlier games, using only the games before each one: it was closer than his plain hit rate and than a coin flip.`
                                : `Checked on ${est.tests} earlier games, using only the games before each one: it was not clearly better than his plain hit rate. Lean on the hit rates above.`}
                    </p>
                    {mode === 'pro' && est.tests > 0 && (
                        <table className="pro-rec pro-est__table"><caption className="sr-only">Past accuracy of the estimate</caption>
                            <thead><tr><th scope="col">Method</th><th scope="col"><Learn k="brier" label="Brier" /></th><th scope="col">Log loss</th></tr></thead>
                            <tbody>
                                <tr><th scope="row">This estimate</th><td className="num">{est.model.brier!.toFixed(3)}</td><td className="num">{est.model.logLoss!.toFixed(3)}</td></tr>
                                <tr><th scope="row">Plain hit rate of earlier games</th><td className="num">{est.seasonRate.brier!.toFixed(3)}</td><td className="num">{est.seasonRate.logLoss!.toFixed(3)}</td></tr>
                                <tr><th scope="row">Coin flip (50%)</th><td className="num">{est.coinFlip.brier!.toFixed(3)}</td><td className="num">{est.coinFlip.logLoss!.toFixed(3)}</td></tr>
                            </tbody>
                        </table>
                    )}
                    {mode === 'pro' && est.mae != null && <p className="pro-muted">Average miss on {d.long.toLowerCase()}: {est.mae.toFixed(1)} for this estimate vs {est.maeLast5!.toFixed(1)} for his last-5 average ({est.maeTests} games). Lower is better.</p>}
                    <p className="pro-muted">Not included: injuries, lineups, minutes limits and teammates' absences (the feed doesn't list them here). Check the team's injury report. Latest game in the log: {lastGame ? new Date(lastGame).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}. Past results don't guarantee anything.</p>
                </>)}
            </section>

            <FairCheck est={est} line={ln} side={side} values={logAll.map((x) => ({ date: x.g.date, value: x.v }))} stat={d.long} player={a.name} setLine={(n) => setLine(n)} />

            <div className="pro-pv__grid">
                <section className="pro-pv__panel">
                    <h3>Insight</h3>
                    {r10 ? <p className="pro-card__say" style={{ margin: 0 }}>{a.name} has gone {side} {ln} {d.long.toLowerCase()} in {r10.hits} of his last {r10.n} games ({(all.slice(-10).reduce((t, x) => t + x.v, 0) / Math.max(1, all.slice(-10).length)).toFixed(1)} per game).</p> : <p className="pro-muted">Not enough games yet.</p>}
                </section>
                {game && mine && opp && (
                    <section className="pro-pv__panel">
                        <h3>Matchup</h3>
                        <table className="pro-rec"><thead><tr><th>{mine.abbr}</th><th />{/* label */}<th>{opp.abbr}</th></tr></thead>
                            <tbody>
                                <tr><td>{mine.record || '—'}</td><th>Overall</th><td>{opp.record || '—'}</td></tr>
                                <tr><td>{mine.homeRec || '—'}</td><th>Home</th><td>{opp.homeRec || '—'}</td></tr>
                                <tr><td>{mine.roadRec || '—'}</td><th>Road</th><td>{opp.roadRec || '—'}</td></tr>
                            </tbody>
                        </table>
                    </section>
                )}
            </div>

            {game && mine && opp && <PlayerTools league={{ id: lg.id, path: lg.path }} player={{ id: a.id, name: a.name, pos: a.pos }} stat={{ id: d.id, label: d.label }} mine={{ id: mine.id, abbr: mine.abbr, name: mine.name, logo: mine.logo }} opp={{ id: opp.id, abbr: opp.abbr, name: opp.name, logo: opp.logo }} gameId={game.id} />}

            {lg.id === 'nfl' && opp && (a.pos === 'WR' || a.pos === 'TE' || a.pos === 'RB') && <ReceivingChart a={a} opp={opp} />}

            <section className="pro-pv__panel">
                <h3>Game log · {d.long}</h3>
                <div className="pro-table-wrap"><table className="pro-table"><thead><tr><th>Date</th><th>Opponent</th><th>Season</th><th>{d.label}</th><th>vs {ln}</th></tr></thead>
                    <tbody>{[...all].reverse().slice(0, 40).map((x) => <tr key={x.g.id}><td>{day(x.g.date)}</td><td>{x.g.atVs === '@' ? '@' : 'vs'} {x.g.opp}</td><td>{x.g.season === 'this' ? 'This' : 'Last'}</td><td className="num"><b>{x.v}</b></td><td><span className={`pro-pill ${x.v === ln ? '' : x.v > ln ? 'hi' : 'lo'}`}>{x.v === ln ? 'Push' : x.v > ln ? 'Over' : 'Under'}</span></td></tr>)}</tbody>
                </table></div>
            </section>
        </div>
    );
}
