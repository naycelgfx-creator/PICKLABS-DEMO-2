/*
 * NBA panels for Explore mode: shooting zones (player, or what the opponent allows), shot types, how he scores,
 * and same-position players against tonight's opponent. Counted from real play-by-play and box scores.
 */
import { useEffect, useState } from 'react';
import type { League } from './data';
import type { LogGame, StatDef } from './research';
import { playerShots, teamRecent, shotsAgainst, similarVs, zoneTable, kindTable, scoring, type Shot, type Summary, type Similar, type Zone } from './shots';

interface P { id: string; short: string; pos: string; teamAbbr: string; oppId: string; oppAbbr: string; oppName: string }
const GAMES = 10, OPP_GAMES = 8;

export function ShotPanels({ lg, p, d, log }: { lg: League; p: P; d: StatDef; log: LogGame[] | null }) {
    const [mine, setMine] = useState<{ games: number; shots: Shot[]; usage: number | null } | null>(null);
    const [opp, setOpp] = useState<Summary[] | null>(null);
    const [err, setErr] = useState('');
    const [view, setView] = useState<'player' | 'opp'>('player');
    const ids = (log ?? []).filter((g) => g.season === 'this').slice(-GAMES).map((g) => g.id).join(',');
    useEffect(() => {
        if (!ids) return; let live = true; setMine(null);
        playerShots(lg, p.id, ids.split(',')).then((r) => live && setMine(r)).catch((e) => live && setErr((e as Error).message));
        return () => { live = false; };
    }, [lg, p.id, ids]);
    useEffect(() => {
        let live = true; setOpp(null);
        teamRecent(lg, p.oppId, OPP_GAMES).then((r) => live && setOpp(r)).catch(() => live && setOpp([]));
        return () => { live = false; };
    }, [lg, p.oppId]);
    const shots = view === 'player' ? mine?.shots ?? null : opp ? shotsAgainst(opp, p.oppAbbr) : null;
    const zt = shots ? zoneTable(shots) : null;
    const oz = opp ? zoneTable(shotsAgainst(opp, p.oppAbbr)) : null;
    return (
        <>
            <section className="px-card">
                <div className="px-cardhead">
                    <h3>Shooting zones <small>{view === 'player' ? `${p.short}, last ${mine?.games ?? GAMES} games` : `What ${p.oppAbbr} allowed, last ${opp?.length ?? OPP_GAMES} games`}</small></h3>
                    <div className="px-seg xs" role="group" aria-label="Whose shots">
                        <button aria-pressed={view === 'player'} className={view === 'player' ? 'on' : ''} onClick={() => setView('player')}>Player</button>
                        <button aria-pressed={view === 'opp'} className={view === 'opp' ? 'on' : ''} onClick={() => setView('opp')}>Opp defense</button>
                    </div>
                </div>
                {err && <p className="pro-muted">Play-by-play didn't load ({err}).</p>}
                {!zt && !err && <p className="pro-muted" role="status">Reading play-by-play…</p>}
                {zt && (zt.fga ? <Court rows={zt.rows} compare={view === 'player' ? oz?.rows : undefined} oppAbbr={p.oppAbbr} /> : <p className="pro-muted">No field-goal attempts in these games.</p>)}
                {zt && zt.fga > 0 && <p className="px-legend">{zt.fga} shots. Each zone shows the share of shots taken there and the percentage made{view === 'player' && oz ? `, then what ${p.oppAbbr} allows there` : ''}.</p>}
            </section>
            <section className="px-card">
                <h3>Shot types <small>last {mine?.games ?? GAMES} games</small></h3>
                {!mine ? <p className="pro-muted" role="status">Reading play-by-play…</p> : <Kinds shots={mine.shots} />}
            </section>
            <section className="px-card">
                <h3>How he scores <small>last {mine?.games ?? GAMES} games</small></h3>
                {!mine ? <p className="pro-muted" role="status">Reading play-by-play…</p> : <Scoring shots={mine.shots} games={mine.games} usage={mine.usage} />}
            </section>
            <SimilarPanel lg={lg} p={p} d={d} opp={opp} />
        </>
    );
}

function Court({ rows, compare, oppAbbr }: { rows: ReturnType<typeof zoneTable>['rows']; compare?: ReturnType<typeof zoneTable>['rows']; oppAbbr: string }) {
    const r = (z: Zone) => rows.find((x) => x.id === z)!;
    const c = (z: Zone) => compare?.find((x) => x.id === z);
    const max = Math.max(1, ...rows.map((x) => x.share ?? 0));
    const fill = (z: Zone) => `rgba(163,254,0,${0.08 + 0.55 * ((r(z).share ?? 0) / max)})`;
    // Court drawn with the rim at the top: 50 ft wide, 32 ft deep, scale 8 px per foot.
    const S = 8, W = 50 * S, H = 32 * S, rim = { x: 25 * S, y: 4 * S };
    const arcR = 23.75 * S;
    const cornerY = 9 * S; // the corner three runs straight for about 9 ft from the baseline
    const badge = (z: Zone, x: number, y: number) => {
        const a = r(z), b = c(z);
        return (
            <g key={z} transform={`translate(${x},${y})`}>
                <rect x={-46} y={-14} width={92} height={b ? 40 : 26} rx={7} className="bdg" />
                <text y={4} textAnchor="middle" className="bt">{a.share ?? 0}% · {a.pct ?? '—'}{a.pct != null ? '%' : ''}</text>
                {b && <text y={20} textAnchor="middle" className="bs">{oppAbbr} allows {b.pct ?? '—'}{b.pct != null ? '%' : ''}</text>}
                <title>{`${a.label}: ${a.fga} shots (${a.share ?? 0}% of his attempts), ${a.fgm} made${b ? `. ${oppAbbr} allowed ${b.pct ?? '—'}% here` : ''}`}</title>
            </g>
        );
    };
    return (
        <svg className="px-court" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rows.map((x) => `${x.label}: ${x.share ?? 0}% of shots, ${x.pct ?? 'no'}${x.pct != null ? '%' : ''} made`).join('; ')}>
            <rect x={0} y={0} width={W} height={H} fill={fill('ab3')} className="ln" />
            <rect x={0} y={0} width={3 * S} height={cornerY} fill={fill('lc3')} className="ln" />
            <rect x={W - 3 * S} y={0} width={3 * S} height={cornerY} fill={fill('rc3')} className="ln" />
            <path d={`M ${3 * S} 0 L ${3 * S} ${cornerY} A ${arcR} ${arcR} 0 0 0 ${W - 3 * S} ${cornerY} L ${W - 3 * S} 0 Z`} fill={fill('mid')} className="ln" />
            <rect x={17 * S} y={0} width={16 * S} height={19 * S} fill={fill('paint')} className="ln" />
            <path d={`M ${rim.x - 4 * S} 0 L ${rim.x - 4 * S} ${rim.y} A ${4 * S} ${4 * S} 0 0 0 ${rim.x + 4 * S} ${rim.y} L ${rim.x + 4 * S} 0 Z`} fill={fill('ra')} className="ln" />
            <circle cx={rim.x} cy={rim.y - 1.25 * S} r={0.75 * S} className="rim" />
            {badge('lc3', 3 * S + 48, 3 * S)}{badge('rc3', W - 3 * S - 48, 3 * S)}
            {badge('ra', rim.x, rim.y + 3 * S)}{badge('paint', rim.x, 15 * S)}
            {badge('mid', 8 * S + 16, 17 * S)}{badge('ab3', rim.x, 29 * S - (compare ? 10 : 0))}
        </svg>
    );
}

function Kinds({ shots }: { shots: Shot[] }) {
    const t = kindTable(shots);
    if (!t.n) return <p className="pro-muted">No field-goal attempts in these games.</p>;
    return (
        <>
            <div className="px-stack" role="img" aria-label={t.rows.map((r) => `${r.label} ${r.share}%`).join(', ')}>
                {t.rows.filter((r) => r.fga).map((r, i) => <span key={r.id} className={`k${i}`} style={{ flexGrow: r.fga }} title={r.help}><b>{r.share}%</b><small>{r.label}</small></span>)}
            </div>
            <table className="px-mini"><thead><tr><th scope="col">Shot type</th><th scope="col">Shots</th><th scope="col">Share</th><th scope="col">Made</th></tr></thead>
                <tbody>{t.rows.map((r) => <tr key={r.id}><td title={r.help}>{r.label}</td><td className="num">{r.fga}</td><td className="num">{r.share ?? '—'}%</td><td className="num">{r.pct == null ? '—' : `${r.pct}%`}</td></tr>)}</tbody>
            </table>
            <p className="px-legend">From ESPN's own shot descriptions in the play-by-play. "Assisted jumpers" stands in for catch-and-shoot; the feed has no tracking data.</p>
        </>
    );
}

function Scoring({ shots, games, usage }: { shots: Shot[]; games: number; usage: number | null }) {
    const s = scoring(shots, games);
    if (!s.total) return <p className="pro-muted">No points in these games.</p>;
    return (
        <>
            <table className="px-mini"><thead><tr><th scope="col">Points from</th><th scope="col">Per game</th><th scope="col">Share</th></tr></thead>
                <tbody>{s.rows.map((r) => <tr key={r.label}><td>{r.label}</td><td className="num">{r.perGame.toFixed(1)}</td><td className="num">{r.share}%</td></tr>)}</tbody>
            </table>
            {usage != null && <p className="px-usage"><b>{usage}%</b> usage rate: the share of his team's possessions he used while on the floor (box scores, same games).</p>}
            <p className="px-legend">{s.assistedPct != null ? `${s.assistedPct}% of his made field goals were assisted. ` : ''}Counted from {games} games of play-by-play.</p>
        </>
    );
}

function SimilarPanel({ lg, p, d, opp }: { lg: League; p: P; d: StatDef; opp: Summary[] | null }) {
    const [rows, setRows] = useState<Similar[] | null>(null);
    useEffect(() => {
        if (!opp) return; let live = true; setRows(null);
        similarVs(lg, opp, p.oppAbbr, p.pos, d, p.id).then((r) => live && setRows(r.slice(0, 12))).catch(() => live && setRows([]));
        return () => { live = false; };
    }, [lg, opp, p.oppAbbr, p.pos, d, p.id]);
    const withAvg = (rows ?? []).filter((r) => r.diffPct != null);
    const avgDiff = withAvg.length ? withAvg.reduce((t, r) => t + (r.result - (r.avg ?? 0)), 0) / withAvg.length : null;
    const avgPct = withAvg.length ? Math.round(withAvg.reduce((t, r) => t + (r.diffPct ?? 0), 0) / withAvg.length) : null;
    const beat = withAvg.filter((r) => r.result > (r.avg ?? Infinity)).length;
    return (
        <section className="px-card">
            <h3>Same position vs {p.oppAbbr} <small>{d.long}, {p.pos} players with 15+ minutes</small></h3>
            {!rows ? <p className="pro-muted" role="status">Reading {p.oppName}'s recent box scores…</p> : !rows.length ? <p className="pro-muted">No {p.pos} players with 15+ minutes against {p.oppAbbr} in their last {OPP_GAMES} games.</p> : (
                <>
                    <dl className="px-trio">
                        <div><dt>Avg vs their own average</dt><dd className={avgDiff == null ? '' : avgDiff > 0 ? 'px-up' : 'px-down'}>{avgDiff == null ? '—' : `${avgDiff > 0 ? '+' : ''}${avgDiff.toFixed(1)}`}</dd></div>
                        <div><dt>Avg change</dt><dd className={avgPct == null ? '' : avgPct > 0 ? 'px-up' : 'px-down'}>{avgPct == null ? '—' : `${avgPct > 0 ? '+' : ''}${avgPct}%`}</dd></div>
                        <div><dt>Beat their average</dt><dd>{withAvg.length ? `${Math.round((beat / withAvg.length) * 100)}% (${beat}/${withAvg.length})` : '—'}</dd></div>
                    </dl>
                    <table className="px-mini"><thead><tr><th scope="col">Date</th><th scope="col">Player</th><th scope="col">Team</th><th scope="col">Result</th><th scope="col">His avg</th><th scope="col">Diff</th></tr></thead>
                        <tbody>{rows.map((r) => <tr key={r.date + r.id}><td>{new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td><td>{r.name} <small>{r.pos}</small></td><td>{r.team}</td><td className="num"><b>{r.result}</b></td><td className="num">{r.avg == null ? '—' : r.avg.toFixed(1)}</td><td className="num">{r.diffPct == null ? '—' : <span className={`px-diff ${r.diffPct >= 0 ? 'up' : 'down'}`}>{r.diffPct > 0 ? '+' : ''}{r.diffPct}%</span>}</td></tr>)}</tbody>
                    </table>
                    <p className="px-legend">Compared with each player's own season average, since there are no sportsbook lines for past games here.</p>
                </>
            )}
        </section>
    );
}
