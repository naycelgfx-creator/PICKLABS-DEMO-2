import { useEffect, useMemo, useRef, useState } from 'react';
import { Area, AreaChart, CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { HOME_PLAYERS, usePlayers, seasonLine, shortDate } from './realData';
import type { Player } from './realData';

/*
 * "The numbers, charted": five chart styles (glowing area, layered area, dither donut, halftone line,
 * radar), drawn with Recharts and SVG in the PickLabs colors. Every value is a real game from this season.
 */

const LIME = '#a3fe00', VIO = '#8b5cf6', BLUE = '#5ee6ff', MUT = '#7f8893';
const axis = { stroke: MUT, fontSize: 11, tickLine: false, axisLine: false } as const;

function useOnce<T extends Element>() {
    const ref = useRef<T>(null);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        const el = ref.current; if (!el) return;
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
        io.observe(el); return () => io.disconnect();
    }, []);
    return [ref, seen] as const;
}

function Tip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: { opp?: string; atVs?: string } }[]; label?: string }) {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload;
    return (
        <div className="ch-tip">
            <b>{label}{row?.opp ? ` · ${row.atVs === '@' ? '@' : 'vs'} ${row.opp}` : ''}</b>
            {payload.map((p) => <span key={p.name}><i style={{ background: p.color }} />{p.name}<em>{p.value}</em></span>)}
        </div>
    );
}

function Head({ p, title, sub }: { p?: Player; title: string; sub: string }) {
    return (
        <div className="ch-head">
            {p && <span className="sc-face" style={{ width: 38, height: 38 }}><img src={p.headshot} alt="" loading="lazy" />{p.teamLogo && <img className="sc-face__tm" src={p.teamLogo} alt="" loading="lazy" />}</span>}
            <div><b>{title}</b><small>{sub}</small></div>
        </div>
    );
}

/* 1 ─ Area with glowing dots: one player's points, every game this season */
function GlowDot(props: { cx?: number; cy?: number; payload?: { pts: number }; line: number }) {
    const { cx, cy, payload, line } = props;
    if (cx === undefined || cy === undefined || !payload) return null;
    const hit = payload.pts > line;
    return <g><circle cx={cx} cy={cy} r={7} fill={hit ? LIME : VIO} opacity={0.18} /><circle cx={cx} cy={cy} r={3.2} fill={hit ? LIME : VIO} stroke="#0b0c10" strokeWidth={1.5} /></g>;
}
function SeasonArea({ p, on }: { p: Player; on: boolean }) {
    const line = seasonLine(p.games);
    const data = p.games.map((g) => ({ d: shortDate(g.date), pts: g.pts, opp: g.opp, atVs: g.atVs }));
    const over = p.games.filter((g) => g.pts > line).length;
    return (
        <div className="ch-card wide">
            <Head p={p} title={`${p.name} · points this season`} sub={`${p.games.length} games · line ${line} · over in ${over} of ${p.games.length}`} />
            <div className="ch-plot tall">
                {on && <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                            <linearGradient id="chA1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={LIME} stopOpacity={0.35} /><stop offset="100%" stopColor={LIME} stopOpacity={0} /></linearGradient>
                            <filter id="chGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                        </defs>
                        <CartesianGrid vertical={false} stroke="rgba(255,255,255,.06)" />
                        <XAxis dataKey="d" {...axis} interval="preserveStartEnd" minTickGap={24} />
                        <YAxis {...axis} width={40} />
                        <ReferenceLine y={line} stroke="rgba(255,255,255,.6)" strokeDasharray="4 4" label={{ value: `Line ${line}`, position: 'insideTopRight', fill: '#fff', fontSize: 11 }} />
                        <Tooltip content={<Tip />} cursor={{ stroke: 'rgba(255,255,255,.2)' }} />
                        <Area type="monotone" dataKey="pts" name="Points" stroke={LIME} strokeWidth={2.5} fill="url(#chA1)" filter="url(#chGlow)" dot={(d: { index?: number; cx?: number; cy?: number; payload?: { pts: number } }) => <GlowDot key={d.index} {...d} line={line} />} activeDot={{ r: 6, fill: LIME, stroke: '#0b0c10', strokeWidth: 2 }} animationDuration={1400} />
                    </AreaChart>
                </ResponsiveContainer>}
            </div>
        </div>
    );
}

/* 2 ─ Layered area: points, rebounds, assists, last 15 games */
function StatLayers({ p, on }: { p: Player; on: boolean }) {
    const data = p.games.slice(-15).map((g) => ({ d: shortDate(g.date), Points: g.pts, Rebounds: g.reb, Assists: g.ast, opp: g.opp, atVs: g.atVs }));
    const S: [string, string][] = [['Points', LIME], ['Rebounds', VIO], ['Assists', BLUE]];
    return (
        <div className="ch-card">
            <Head p={p} title={`${p.name} · last 15 games`} sub="Points, rebounds and assists" />
            <div className="ch-plot">
                {on && <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
                        <defs>{S.map(([k, c]) => <linearGradient key={k} id={`chL${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.4} /><stop offset="100%" stopColor={c} stopOpacity={0.02} /></linearGradient>)}</defs>
                        <CartesianGrid vertical={false} stroke="rgba(255,255,255,.06)" />
                        <XAxis dataKey="d" {...axis} interval="preserveStartEnd" minTickGap={28} />
                        <YAxis {...axis} width={36} />
                        <Tooltip content={<Tip />} cursor={{ stroke: 'rgba(255,255,255,.2)' }} />
                        {S.map(([k, c], i) => <Area key={k} type="monotone" dataKey={k} stroke={c} strokeWidth={2} fill={`url(#chL${k})`} animationDuration={1200} animationBegin={i * 200} />)}
                    </AreaChart>
                </ResponsiveContainer>}
            </div>
            <div className="ch-legend">{S.map(([k, c]) => <span key={k}><i style={{ background: c }} />{k}</span>)}</div>
        </div>
    );
}

/* 3 ─ Dither donut: how often each player went over his line this season (tap a name to switch) */
function DitherDonut({ list, on }: { list: Player[]; on: boolean }) {
    const [i, setI] = useState(0);
    const [hover, setHover] = useState<'over' | 'under' | null>(null);
    const p = list[i % list.length];
    const line = seasonLine(p.games);
    const over = p.games.filter((g) => g.pts > line).length, n = p.games.length, pct = over / n;
    const R = 70, r = 46, C = 2 * Math.PI * ((R + r) / 2), w = R - r;
    return (
        <div className="ch-card">
            <Head p={p} title="Over the line" sub={`${p.name} · points over ${line}, this season`} />
            <div className="ch-donut">
                <svg viewBox="0 0 180 180" aria-label={`${p.name} went over ${line} points in ${over} of ${n} games`}>
                    <defs>
                        <pattern id="chDitherL" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#3d5f00" /><rect width="2" height="2" fill={LIME} /><rect x="2" y="2" width="2" height="2" fill={LIME} /></pattern>
                        <pattern id="chDitherV" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#1d1533" /><rect width="2" height="2" fill={VIO} /></pattern>
                    </defs>
                    <g transform="rotate(-90 90 90)">
                        <circle cx="90" cy="90" r={(R + r) / 2} fill="none" stroke="url(#chDitherV)" strokeWidth={hover === 'under' ? w + 6 : w} style={{ transition: 'stroke-width .3s' }} onMouseEnter={() => setHover('under')} onMouseLeave={() => setHover(null)} />
                        <circle cx="90" cy="90" r={(R + r) / 2} fill="none" stroke="url(#chDitherL)" strokeWidth={hover === 'over' ? w + 6 : w} strokeDasharray={`${on ? C * pct : 0} ${C}`} style={{ transition: 'stroke-dasharray 1s cubic-bezier(.34,1.56,.64,1), stroke-width .3s' }} onMouseEnter={() => setHover('over')} onMouseLeave={() => setHover(null)} />
                    </g>
                    <text x="90" y="88" textAnchor="middle" className="ch-donut__v">{Math.round(pct * 100)}%</text>
                    <text x="90" y="108" textAnchor="middle" className="ch-donut__l">{hover === 'under' ? `${n - over} under` : `${over} of ${n} over`}</text>
                </svg>
                <div className="ch-pick">{list.map((q, j) => <button key={q.id} type="button" aria-pressed={j === i % list.length} onClick={() => setI(j)}>{q.short}</button>)}</div>
            </div>
        </div>
    );
}

/* 4 ─ Halftone line: two players head to head, game by game; tap a name in the legend to hide it */
function HeadToHead({ a, b, on }: { a: Player; b: Player; on: boolean }) {
    const [hide, setHide] = useState<Record<string, boolean>>({});
    const n = Math.min(12, a.games.length, b.games.length);
    const data = Array.from({ length: n }, (_, k) => ({ g: `G${k + 1}`, [a.short]: a.games[a.games.length - n + k].pts, [b.short]: b.games[b.games.length - n + k].pts }));
    const S: [string, string, string][] = [[a.short, LIME, 'chHtL'], [b.short, VIO, 'chHtV']];
    return (
        <div className="ch-card">
            <Head title="Head to head" sub={`Points in each player's last ${n} games`} />
            <div className="ch-plot halftone">
                {on && <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                        <defs>{S.map(([, c, id]) => <pattern key={id} id={id} width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.2" fill={c} opacity=".55" /></pattern>)}</defs>
                        <CartesianGrid vertical={false} stroke="rgba(255,255,255,.06)" />
                        <XAxis dataKey="g" {...axis} />
                        <YAxis {...axis} width={36} />
                        <Tooltip content={<Tip />} cursor={{ stroke: '#fff', strokeDasharray: '3 3' }} />
                        {S.map(([k, c]) => !hide[k] && <Line key={k} type="monotone" dataKey={k} stroke={c} strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: c, stroke: '#0b0c10', strokeWidth: 2 }} animationDuration={1400} style={{ filter: `drop-shadow(0 0 6px ${c}66)` }} />)}
                    </LineChart>
                </ResponsiveContainer>}
            </div>
            <div className="ch-legend">{S.map(([k, c]) => <button key={k} type="button" aria-pressed={!hide[k]} onClick={() => setHide((h) => ({ ...h, [k]: !h[k] }))}><i style={{ background: c }} />{k}</button>)}</div>
        </div>
    );
}

/* 5 ─ Radar: season averages, two players on the same six stats */
function RadarCompare({ a, b, on }: { a: Player; b: Player; on: boolean }) {
    const avg = (p: Player, k: 'pts' | 'reb' | 'ast' | 'fg3' | 'stl' | 'blk') => p.games.reduce((s, g) => s + g[k], 0) / p.games.length;
    const keys: ['pts' | 'reb' | 'ast' | 'fg3' | 'stl' | 'blk', string][] = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fg3', '3PM'], ['stl', 'STL'], ['blk', 'BLK']];
    const data = keys.map(([k, label]) => {
        const x = avg(a, k), y = avg(b, k), top = Math.max(x, y) || 1;
        return { stat: label, [a.short]: Math.round((x / top) * 100), [b.short]: Math.round((y / top) * 100), raw: { [a.short]: x.toFixed(1), [b.short]: y.toFixed(1) } };
    });
    return (
        <div className="ch-card">
            <Head title="Season averages" sub={`${a.short} vs ${b.short} · each stat scaled to the higher of the two`} />
            <div className="ch-plot">
                {on && <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={data} outerRadius="72%">
                        <PolarGrid stroke="rgba(255,255,255,.12)" strokeDasharray="3 3" />
                        <PolarAngleAxis dataKey="stat" tick={{ fill: '#b7bec6', fontSize: 11, fontWeight: 700 }} />
                        <Tooltip content={({ active, payload }) => active && payload?.length ? <div className="ch-tip"><b>{payload[0].payload.stat} per game</b>{payload.map((q) => <span key={String(q.name)}><i style={{ background: String(q.color) }} />{q.name}<em>{payload[0].payload.raw[String(q.name)]}</em></span>)}</div> : null} />
                        <Radar name={a.short} dataKey={a.short} stroke={LIME} fill={LIME} fillOpacity={0.18} strokeWidth={2} animationDuration={1200} />
                        <Radar name={b.short} dataKey={b.short} stroke={VIO} fill={VIO} fillOpacity={0.2} strokeWidth={2} animationDuration={1200} />
                    </RadarChart>
                </ResponsiveContainer>}
            </div>
            <div className="ch-legend"><span><i style={{ background: LIME }} />{a.name}</span><span><i style={{ background: VIO }} />{b.name}</span></div>
        </div>
    );
}

export default function ChartsSection() {
    const [ref, seen] = useOnce<HTMLDivElement>();
    const { list, failed } = usePlayers(HOME_PLAYERS, seen);
    const by = useMemo(() => new Map((list ?? []).map((p) => [p.id, p])), [list]);
    const brunson = by.get(HOME_PLAYERS[0]), tatum = by.get(HOME_PLAYERS[1]), jokic = by.get(HOME_PLAYERS[2]);
    const two = [brunson, tatum].filter(Boolean) as Player[];
    return (
        <div ref={ref} className="ch-grid">
            {!list ? <div className="ch-card wide"><div className="sc-skel"><span /><span /><span /></div></div>
                : failed || !brunson ? <div className="ch-card wide"><p className="sp-na">Live player data didn't load. —</p></div>
                    : <>
                        <SeasonArea p={brunson} on={seen} />
                        {jokic && <StatLayers p={jokic} on={seen} />}
                        <DitherDonut list={list} on={seen} />
                        {two.length === 2 && <HeadToHead a={two[0]} b={two[1]} on={seen} />}
                        {jokic && tatum && <RadarCompare a={jokic} b={tatum} on={seen} />}
                    </>}
            <p className="ch-src">Every chart uses real games from the 2026-27 regular season (public sports data). Lines are each player's season points average.</p>
        </div>
    );
}
