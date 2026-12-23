/*
 * Football Explore boxes laid out like PropsMadness: Target Zones (left) and Matchup Radar (right).
 *
 * Target Zones: where the ball goes, by direction (left, middle, right, behind the line), from nflverse play-by-play
 * (CC BY 4.0) through /api/receiving. Each box shows a share of targets and this week's defense rank in that zone
 * (rank 1 allows the lowest catch rate). Receiver alignment (wide, slot, inline) isn't in any free feed for the
 * current season, so the boxes use the throw's direction, which the play-by-play does carry.
 *
 * Matchup Radar: seven stats for the player's position. Each point is a league standing (percentile): the solid line
 * is the player against every regular at his position, the dashed line is the defense against all 32 defenses
 * (farther out = allows more). Green is where the player is ahead, red where the defense is. The number under each
 * label is the player's own value; the chip is the defense's rank (1 allows the least).
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { loadZones, type Pair, type ZoneData } from './ReceivingChart';
import { loadMatchup, nflSeason, type FullLine, type Matchup } from './NflTools';

export interface VizPlayer { id: string; short: string; pos: string; team: string; teamName: string; opp: { abbr: string; name: string } }
type Grp = 'QB' | 'WR' | 'TE' | 'RB';

const seasonLabel = (y: number) => `${String(y).slice(2)}/${String(y + 1).slice(2)} Season`;
const nick = (full: string) => full.split(' ').slice(-1)[0] || full;
/** Rank color: 1..n where 1 is the toughest defense. */
export const tone = (rank: number | null, n: number) => (rank == null ? 'none' : rank <= n / 3 ? 'tough' : rank > (2 * n) / 3 ? 'soft' : 'mid');

function SeasonPick({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
    const now = nflSeason();
    return (
        <label className="nv-season">
            <span className="sr-only">{label}</span>
            <select value={value} onChange={(e) => onChange(Number(e.target.value))}>{[now, now - 1].map((y) => <option key={y} value={y}>{seasonLabel(y)}</option>)}</select>
        </label>
    );
}
function Info({ text }: { text: string }) {
    return <span className="nv-info" tabIndex={0} role="note" aria-label={text} title={text}>i</span>;
}

/* ---------------------------------------------------------------- Target Zones */
const CELLS = [{ k: 'l', label: 'Left' }, { k: 'm', label: 'Middle' }, { k: 'r', label: 'Right' }] as const;
const MIN_FACED = 8; // a defense needs this many passes faced in a zone before it is ranked there
const cellPair = (z: Record<string, Pair> | undefined, k: string): Pair => {
    if (!z) return [0, 0];
    const keys = k === 'b' ? ['b-l', 'b-m', 'b-r'] : ['0', '10', '20'].map((d) => `${d}-${k}`);
    return keys.reduce<Pair>((a, key) => [a[0] + (z[key]?.[0] ?? 0), a[1] + (z[key]?.[1] ?? 0)], [0, 0]);
};
const depthPair = (z: Record<string, Pair> | undefined, k: string, d: string): Pair => (k === 'b' ? [0, 0] : (z?.[`${d}-${k}`] ?? [0, 0]));

export function TargetZones({ p }: { p: VizPlayer }) {
    const [season, setSeason] = useState(nflSeason());
    const [data, setData] = useState<ZoneData | null>(null);
    const [err, setErr] = useState('');
    const [mode, setMode] = useState<'off' | 'vs' | 'def'>('vs');
    const [pick, setPick] = useState<string | null>(null);
    useEffect(() => { let live = true; setData(null); setErr(''); loadZones(season).then((d) => live && setData(d)).catch((e) => live && setErr((e as Error).message)); return () => { live = false; }; }, [season]);

    const view = useMemo(() => {
        if (!data) return null;
        const me = data.players[p.id];
        const mine = me && Object.values(me.z).some((x) => x[0] > 0);
        // The subject: the player when he is a pass catcher, otherwise his team's whole passing game.
        let subj: Record<string, Pair> | undefined = mine ? me.z : undefined;
        if (!subj) {
            const team: Record<string, Pair> = {};
            for (const r of Object.values(data.players)) if (r.tm === p.team) for (const [z, [t, c]] of Object.entries(r.z)) { const x = (team[z] ??= [0, 0]); x[0] += t; x[1] += c; }
            subj = Object.keys(team).length ? team : undefined;
        }
        const def = data.defenses[p.opp.abbr];
        const keys = ['l', 'm', 'r', 'b'];
        const sTot = keys.reduce((a, k) => a + cellPair(subj, k)[0], 0), dTot = keys.reduce((a, k) => a + cellPair(def, k)[0], 0);
        const cells = Object.fromEntries(keys.map((k) => {
            const s = cellPair(subj, k), d = cellPair(def, k), lg = cellPair(data.league, k);
            const ranked = Object.entries(data.defenses).map(([t, z]) => ({ t, v: cellPair(z, k) })).filter((x) => x.v[0] >= MIN_FACED).map((x) => ({ t: x.t, r: x.v[1] / x.v[0] })).sort((a, b) => a.r - b.r);
            const i = ranked.findIndex((x) => x.t === p.opp.abbr);
            return [k, { s, d, lg, share: sTot ? s[0] / sTot : null, faced: dTot ? d[0] / dTot : null, rank: i >= 0 ? i + 1 : null, n: ranked.length }];
        }));
        return { cells, who: mine ? p.short : `${p.team} passing game`, mine, sTot, through: data.through };
    }, [data, p.id, p.team, p.short, p.opp.abbr]);

    const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);
    const Box = ({ k, label, cls }: { k: string; label: string; cls?: string }) => {
        const c = view!.cells[k];
        const share = mode === 'def' ? c.faced : c.share;
        const t = mode === 'off' ? 'off' : tone(c.rank, c.n || 32);
        return (
            <button type="button" className={`tz-box ${t} ${cls ?? ''} ${pick === k ? 'on' : ''}`} aria-pressed={pick === k} onClick={() => setPick(pick === k ? null : k)}
                aria-label={`${label}: ${mode === 'def' ? `${p.opp.abbr} faced` : view!.who} ${pct(share)} of targets here${mode !== 'off' && c.rank ? `, ${p.opp.abbr} rank ${c.rank} of ${c.n}` : ''}`}>
                <span className="tz-pill"><b>{pct(share)}</b>{mode !== 'off' && <><i aria-hidden="true" /><b>{c.rank ? `#${c.rank}` : 'N/A'}</b></>}</span>
                <span className="tz-name">{label}</span>
            </button>
        );
    };
    const detail = pick && view ? (() => {
        const c = view.cells[pick], name = pick === 'b' ? 'Behind the line' : CELLS.find((x) => x.k === pick)!.label;
        const rate = (x: Pair) => (x[0] ? `${Math.round((x[1] / x[0]) * 100)}%` : '—');
        const depth = pick === 'b' ? '' : ` By depth (short 0–9 / medium 10–19 / deep 20+ yards): ${['0', '10', '20'].map((d) => depthPair(view.mine ? data!.players[p.id].z : undefined, pick, d)[0]).join(' / ')} targets.`;
        return `${name}: ${view.who} ${c.s[0]} targets, ${c.s[1]} catches (${rate(c.s)}). ${p.opp.abbr} allows ${rate(c.d)} catches here${c.rank ? ` (rank ${c.rank} of ${c.n}; 1 allows the lowest)` : ''}; league ${rate(c.lg)}.${view.mine ? depth : ''}`;
    })() : null;

    return (
        <section className="px-card nv-card">
            <div className="nv-head">
                <div>
                    <h3>Target Zones <Info text="Share of targets by where the ball was thrown: left, middle or right of the field, or behind the line of scrimmage. The chip is the opponent's rank in that zone by catch rate allowed (1 allows the lowest). Receiver alignment (wide, slot, inline) isn't in any free feed for this season." /></h3>
                    <SeasonPick value={season} onChange={setSeason} label="Target zones season" />
                </div>
                <div className="nv-seg" role="group" aria-label="Show">
                    <button className={mode === 'off' ? 'on' : ''} aria-pressed={mode === 'off'} onClick={() => setMode('off')}>{nick(p.teamName)} Offense</button>
                    <button className={mode === 'vs' ? 'on' : ''} aria-pressed={mode === 'vs'} onClick={() => setMode('vs')}>vs</button>
                    <button className={mode === 'def' ? 'on' : ''} aria-pressed={mode === 'def'} onClick={() => setMode('def')}>Opp Defense</button>
                </div>
            </div>
            {!view ? <p className="pro-muted" role="status">{err ? `Target zones didn't load (${err}).` : 'Reading play-by-play…'}</p>
                : !view.sTot && mode !== 'def' ? <p className="pro-muted">No targets for {view.who} in the {seasonLabel(season).toLowerCase()} yet.</p> : (
                    <>
                        <div className="tz-field">
                            <div className="tz-cols">{CELLS.map((c) => <Box key={c.k} k={c.k} label={c.label} />)}</div>
                            <div className="tz-under"><span className="tz-hatch" aria-hidden="true" /><Box k="b" label="Behind line" cls="tz-back" /><span className="tz-hatch" aria-hidden="true" /></div>
                        </div>
                        <p className="nv-detail" aria-live="polite">{detail ?? 'Tap a zone for the numbers behind it.'}</p>
                        <p className="nv-src">{mode === 'def' ? `Share of all passes ${p.opp.abbr} faced` : `Share of ${view.who}'s targets`}, nflverse play-by-play (CC BY 4.0), through {view.through}. {mode !== 'off' && 'Color: orange tough, yellow middle, green soft for the offense.'}</p>
                    </>
                )}
        </section>
    );
}

/* ---------------------------------------------------------------- Matchup Radar */
type Val = (s: FullLine, g: number, proe: number | null) => number | null;
interface Ax { label: string; val: Val; fmt: (v: number) => string }
const per = (k: keyof FullLine): Val => (s, g) => (g && s[k] != null ? (s[k] as number) / g : null);
const ratio = (a: keyof FullLine, b: keyof FullLine, x = 1): Val => (s) => (s[b] ? ((s[a] as number) / (s[b] as number)) * x : null);
const f1 = (v: number) => v.toFixed(1), pc = (v: number) => `${v.toFixed(1)}%`;
const AXES: Record<Grp, Ax[]> = {
    QB: [
        { label: 'Pass Yds', val: per('pyd'), fmt: f1 }, { label: 'Yds/Att', val: ratio('pyd', 'att'), fmt: f1 }, { label: 'ADOT', val: ratio('ay', 'ayn'), fmt: f1 },
        { label: 'Dropbacks', val: per('db'), fmt: f1 }, { label: 'PROE', val: (_s, _g, p) => p, fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%` },
        { label: 'Comp %', val: ratio('cmp', 'att', 100), fmt: pc }, { label: 'Deep Rate', val: ratio('dp', 'ayn', 100), fmt: pc },
    ],
    WR: [
        { label: 'Targets', val: per('tg'), fmt: f1 }, { label: 'Rec', val: per('rec'), fmt: f1 }, { label: 'Rec Yds', val: per('recyd'), fmt: f1 },
        { label: 'Yds/Tgt', val: ratio('recyd', 'tg'), fmt: f1 }, { label: 'ADOT', val: ratio('ay', 'ayn'), fmt: f1 },
        { label: 'Catch %', val: ratio('rec', 'tg', 100), fmt: pc }, { label: 'Deep Rate', val: ratio('dp', 'ayn', 100), fmt: pc },
    ],
    TE: [],
    RB: [
        { label: 'Carries', val: per('ra'), fmt: f1 }, { label: 'Rush Yds', val: per('ry'), fmt: f1 }, { label: 'Yds/Carry', val: ratio('ry', 'ra'), fmt: f1 },
        { label: 'Targets', val: per('tg'), fmt: f1 }, { label: 'Rec Yds', val: per('recyd'), fmt: f1 }, { label: 'Catch %', val: ratio('rec', 'tg', 100), fmt: pc },
        { label: 'Rush TDs', val: per('rtd'), fmt: (v) => v.toFixed(2) },
    ],
};
AXES.TE = AXES.WR;
const TITLE: Record<Grp, string> = { QB: 'QB Pass Yds', WR: 'WR Rec Yds', TE: 'TE Rec Yds', RB: 'RB Rush Yds' };

/** Share of values below v (ties count half): 0..1. */
export function percentile(v: number, all: number[]) {
    if (!all.length) return 0.5;
    let below = 0, same = 0; for (const x of all) { if (x < v) below++; else if (x === v) same++; }
    return (below + same / 2) / all.length;
}

export function MatchupRadar({ p, grp }: { p: VizPlayer; grp: Grp | null }) {
    const [season, setSeason] = useState(nflSeason());
    const [m, setM] = useState<Matchup | null | undefined>(undefined);
    const [err, setErr] = useState('');
    useEffect(() => { let live = true; setM(undefined); loadMatchup(p.team, p.opp.abbr, season).then((x) => live && setM(x)).catch((e) => { if (live) { setM(null); setErr((e as Error).message); } }); return () => { live = false; }; }, [p.team, p.opp.abbr, season]);
    const uid = useId().replace(/:/g, '');

    const rows = useMemo(() => {
        if (!m || !grp || !m.league) return null;
        const me = m.usage?.players.find((x) => x.id === p.id);
        if (!me?.s) return { missing: true as const };
        const regs = m.league.players[grp] ?? [];
        const teams = Object.entries(m.defense);
        return {
            missing: false as const, regs: regs.length,
            axes: AXES[grp].map((a) => {
                const mine = a.val(me.s!, me.g, m.usage?.proe ?? null);
                const lv = regs.map((r) => a.val(r.s, r.g, m.league!.proe[r.tm] ?? null)).filter((v): v is number => v != null && Number.isFinite(v));
                const dv = teams.map(([t, d]) => ({ t, v: a.val(d.by[grp], 1, d.proe ?? null) })).filter((x): x is { t: string; v: number } => x.v != null && Number.isFinite(x.v)).sort((x, y) => x.v - y.v);
                const i = dv.findIndex((x) => x.t === p.opp.abbr);
                return { ...a, mine, pPct: mine == null ? null : percentile(mine, lv), rank: i >= 0 ? i + 1 : null, n: dv.length, dPct: i >= 0 && dv.length > 1 ? i / (dv.length - 1) : null, dv: i >= 0 ? dv[i].v : null };
            }),
        };
    }, [m, grp, p.id, p.opp.abbr]);

    const W = 560, H = 470, cx = W / 2, cy = 245, R = 150;
    const pt = (i: number, n: number, r: number) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const; };
    const rad = (v: number | null) => R * (0.12 + 0.88 * (v ?? 0));

    return (
        <section className="px-card nv-card">
            <div className="nv-head">
                <div>
                    <h3>Matchup Radar {grp ? `${TITLE[grp]} vs ${nick(p.opp.name)}` : ''} <Info text="Each point is a league standing. Solid line: the player against every regular at his position. Dashed line: the defense against all 32 defenses (farther out allows more). Green where the player is ahead, red where the defense is. The chip is the defense's rank, 1 allows the least." /></h3>
                    <SeasonPick value={season} onChange={setSeason} label="Matchup radar season" />
                </div>
            </div>
            {!grp ? <p className="pro-muted">The radar covers quarterbacks, running backs, receivers and tight ends.</p>
                : m === undefined ? <p className="pro-muted" role="status">Reading play-by-play…</p>
                : m === null ? <p className="pro-muted">Football matchups didn't load ({err}).</p>
                : !rows ? <p className="pro-muted">The data service hasn't been updated with league standings yet.</p>
                : rows.missing ? <p className="pro-muted">{p.short} has no games for {p.team} in the {seasonLabel(season).toLowerCase()}.</p>
                : (() => {
                    const n = rows.axes.length;
                    const P = rows.axes.map((a, i) => pt(i, n, rad(a.pPct)));
                    const D = rows.axes.map((a, i) => pt(i, n, rad(a.dPct)));
                    const poly = (xs: readonly (readonly [number, number])[]) => xs.map((x) => x.join(',')).join(' ');
                    return (
                        <>
                            <svg className="nv-radar" viewBox={`0 0 ${W} ${H}`} role="img"
                                aria-label={rows.axes.map((a) => `${a.label}: ${p.short} ${a.mine == null ? 'no value' : a.fmt(a.mine)}${a.pPct != null ? ` (better than ${Math.round(a.pPct * 100)}% of ${grp}s)` : ''}; ${p.opp.abbr} rank ${a.rank ?? '—'} of ${a.n}`).join('. ')}>
                                <defs>
                                    <mask id={`${uid}p`}><rect width={W} height={H} fill="#fff" /><polygon points={poly(D)} fill="#000" /></mask>
                                    <mask id={`${uid}d`}><rect width={W} height={H} fill="#fff" /><polygon points={poly(P)} fill="#000" /></mask>
                                </defs>
                                {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} className="g" points={poly(rows.axes.map((_, i) => pt(i, n, R * f)))} />)}
                                {rows.axes.map((_, i) => { const [x, y] = pt(i, n, R); return <line key={i} className="g" x1={cx} y1={cy} x2={x} y2={y} />; })}
                                <polygon className="both" points={poly(P)} />
                                <polygon className="ahead-p" points={poly(P)} mask={`url(#${uid}p)`} />
                                <polygon className="ahead-d" points={poly(D)} mask={`url(#${uid}d)`} />
                                <polygon className="ln-d" points={poly(D)} />
                                <polygon className="ln-p" points={poly(P)} />
                                {D.map(([x, y], i) => <path key={`d${i}`} className="mk-d" d={`M${x},${y - 6} L${x + 5.5},${y + 4} L${x - 5.5},${y + 4} Z`} />)}
                                {P.map(([x, y], i) => <circle key={`p${i}`} className="mk-p" cx={x} cy={y} r={5} />)}
                                {rows.axes.map((a, i) => {
                                    const [x, y] = pt(i, n, R + 62), t = tone(a.rank, a.n || 32);
                                    return (
                                        <g key={a.label} transform={`translate(${x},${y - 18})`}>
                                            <text className="lb" textAnchor="middle">{a.label.toUpperCase()}</text>
                                            <text className="vl" textAnchor="middle" y={19}>{a.mine == null ? '—' : a.fmt(a.mine)}</text>
                                            {a.rank != null && <g transform="translate(0,27)"><rect className="chip" x={-21} width={42} height={22} rx={5} /><text className={`rk ${t}`} textAnchor="middle" y={15.5}>#{a.rank}</text></g>}
                                        </g>
                                    );
                                })}
                            </svg>
                            <div className="nv-legend" aria-hidden="true">
                                <span><i className="lg-p" />Player</span><span><i className="lg-pa" />Player ahead</span>
                                <span><i className="lg-d" />Defense</span><span><i className="lg-da" />Defense ahead</span><span><i className="lg-r">#</i>Def. rank</span>
                            </div>
                            <p className="nv-src">Player line: {p.short} against {rows.regs} regular {grp}s. Defense line: what {p.opp.abbr} allows to {grp}s against all {rows.axes[0]?.n ?? 32} defenses. nflverse play-by-play (CC BY 4.0), {m.season} season through {m.through}.</p>
                        </>
                    );
                })()}
        </section>
    );
}
