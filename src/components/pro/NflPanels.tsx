/*
 * Football panels for Explore mode: weather, injury report, target zones, matchup radar, opportunity share and
 * same-position players against tonight's defense. Play-by-play numbers come from nflverse (CC BY 4.0) through
 * /api/receiving; weather from Open-Meteo for the stadium ESPN lists; injuries from ESPN rosters and injury reports.
 */
import { useEffect, useMemo, useState } from 'react';
import { getJson, type League, type Game } from './data';
import { loadAthlete, type Athlete, type LogGame, type StatDef } from './research';
import { loadMatchup, nflSeason, nflGroup, NflSimilar, NflDefense, type Matchup } from './NflTools';
import { gameWeather, WMO, type Venue } from './WeatherTool';
import { ReceivingChart } from './ReceivingChart';
import type { RosterPlayer, Injury } from './explorer';
import './playertools.css';

interface SP extends RosterPlayer { game: Game; opp: Game['home']; home: boolean }
const OUT = /^(out|injured reserve|doubtful)/i;

/** Game conditions (weather, injury counts) shown as one row right under the player header. */
export function NflStrip({ game, players, inj }: { game: Game; players: SP[]; inj: Map<string, Injury> }) {
    return <div className="px-strip"><WeatherBar game={game} /><InjuryBar game={game} players={players} inj={inj} /></div>;
}

export function NflPanels({ lg, p, d, all }: { lg: League; p: SP; d: StatDef; all: LogGame[] | null }) {
    const [ath, setAth] = useState<Athlete | null>(null);
    useEffect(() => { let live = true; loadAthlete(lg, p.id).then((a) => live && setAth(a)).catch(() => undefined); return () => { live = false; }; }, [lg, p.id]);
    const [m, setM] = useState<Matchup | null | undefined>(undefined);
    const [mErr, setMErr] = useState('');
    useEffect(() => { let live = true; setM(undefined); loadMatchup(p.team, p.opp.abbr, nflSeason()).then((x) => live && setM(x)).catch((e) => { if (live) { setM(null); setMErr((e as Error).message); } }); return () => { live = false; }; }, [p.team, p.opp.abbr]);
    const grp = nflGroup(p.pos);
    const tools = { league: { id: lg.id, path: lg.path }, player: { id: p.id, name: p.name, pos: p.pos }, stat: { id: d.id, label: d.label }, mine: { id: p.teamId, abbr: p.team, name: p.teamName, logo: p.teamLogo }, opp: { id: p.opp.id, abbr: p.opp.abbr, name: p.opp.name, logo: p.opp.logo }, gameId: p.game.id };
    return (
        <>
            {ath && (grp === 'WR' || grp === 'TE' || grp === 'RB') && <section className="px-card px-wide2"><ReceivingChart a={ath} opp={p.opp} /></section>}
            <Radar p={p} grp={grp} m={m} err={mErr} all={all} />
            <Opportunity p={p} m={m} err={mErr} />
            <section className="px-card"><h3>Same position vs {p.opp.abbr}</h3><div className="ptl"><NflSimilar {...tools} /></div></section>
            <section className="px-card"><h3>{p.opp.abbr} defense vs {grp ?? p.pos}</h3><div className="ptl"><NflDefense {...tools} /></div></section>
        </>
    );
}

/* ---------- Weather (one line, more on demand) ---------- */
function WeatherBar({ game }: { game: Game }) {
    const [w, setW] = useState<Awaited<ReturnType<typeof gameWeather>> | { kind: 'indoor' } | null>(null);
    const [err, setErr] = useState('');
    const [open, setOpen] = useState(false);
    useEffect(() => {
        let live = true; setW(null); setErr('');
        (async () => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const s: any = await getJson(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${game.id}`);
            const v = s?.gameInfo?.venue; const date = s?.header?.competitions?.[0]?.date ?? game.date;
            if (v?.indoor === true || s?.header?.competitions?.[0]?.venue?.indoor === true) return { kind: 'indoor' as const };
            if (!v?.address?.city) throw new Error('The game feed has no stadium city');
            const venue: Venue = { name: v.fullName ?? '', city: v.address.city, state: v.address.state, country: v.address.country, date };
            return gameWeather(venue);
        })().then((x) => live && setW(x)).catch((e) => live && setErr((e as Error).message));
        return () => { live = false; };
    }, [game.id, game.date]);
    const line = !w ? (err ? `Weather didn't load (${err}).` : 'Loading the forecast…')
        : w.kind === 'indoor' ? 'Indoor stadium: weather doesn\'t matter'
        : w.kind === 'ok' ? [WMO[w.code ?? -1] ?? '', `${Math.round(w.t)}°F`, w.wind != null ? `${Math.round(w.wind)} mph${w.gust != null ? `, gusts ${Math.round(w.gust)}` : ''}` : '', w.rain != null ? `${w.rain}% rain` : ''].filter(Boolean).join(' | ')
        : w.kind === 'far' ? 'Forecast opens about 15 days before kickoff' : 'No forecast for this stadium';
    const windy = w?.kind === 'ok' && (w.wind ?? 0) >= 15;
    return (
        <section className="px-bar">
            <b>Weather</b>
            <span className={windy ? 'px-warn' : ''}>{line}</span>
            {w?.kind === 'ok' && <button className="pro-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Show less' : 'Show more'}</button>}
            {open && w?.kind === 'ok' && <p className="px-bar__more">{w.place} at kickoff: feels like {w.feels != null ? `${Math.round(w.feels)}°F` : '—'}, wind from {w.dir != null ? `${Math.round(w.dir)}°` : '—'}. Wind of 15 mph or more tends to cut passing and kicking. Forecast from Open-Meteo.</p>}
        </section>
    );
}

/* ---------- Injury report (counts, list on demand) ---------- */
function InjuryBar({ game, players, inj }: { game: Game; players: SP[]; inj: Map<string, Injury> }) {
    const [open, setOpen] = useState(false);
    const list = players.filter((x) => x.game.id === game.id).map((x) => ({ x, i: inj.get(x.id) ?? x.injury })).filter((y) => y.i) as { x: SP; i: Injury }[];
    const count = (team: string) => {
        const t = list.filter((y) => y.x.team === team);
        const q = t.filter((y) => /questionable/i.test(y.i.status)).length, o = t.filter((y) => /^(out|doubtful)/i.test(y.i.status)).length, ir = t.filter((y) => /injured reserve/i.test(y.i.status)).length;
        return [q ? `${q} Q` : '', o ? `${o} out` : '', ir ? `${ir} IR` : ''].filter(Boolean).join(' | ') || 'none listed';
    };
    return (
        <section className="px-bar">
            <b>Injury report</b>
            <span>{game.away.abbr} {count(game.away.abbr)} · {game.home.abbr} {count(game.home.abbr)}</span>
            {list.length > 0 && <button className="pro-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Hide injuries' : 'Show injuries'}</button>}
            {open && <ul className="px-injlist px-bar__more">{list.map(({ x, i }) => <li key={x.id}><span><b>{x.short}</b><small>{x.team} · {x.pos}</small></span><span className={`px-inj ${OUT.test(i.status) ? 'out' : 'q'}`}>{i.status.replace(/injured reserve/i, 'IR')}</span>{i.note && <p>{i.note}</p>}</li>)}</ul>}
        </section>
    );
}

/* ---------- Matchup radar: how soft this defense is for his position, stat by stat ---------- */
type K = 'pyd' | 'cmp' | 'att' | 'ptd' | 'int' | 'ra' | 'ry' | 'rtd' | 'tg' | 'rec' | 'recyd' | 'rectd';
const AXES: Record<string, { k: K; label: string; espn: string }[]> = {
    QB: [{ k: 'pyd', label: 'Pass yds', espn: 'passingYards' }, { k: 'att', label: 'Pass att', espn: 'passingAttempts' }, { k: 'cmp', label: 'Completions', espn: 'completions' }, { k: 'ptd', label: 'Pass TDs', espn: 'passingTouchdowns' }, { k: 'ry', label: 'Rush yds', espn: 'rushingYards' }],
    WR: [{ k: 'tg', label: 'Targets', espn: 'receivingTargets' }, { k: 'rec', label: 'Catches', espn: 'receptions' }, { k: 'recyd', label: 'Rec yds', espn: 'receivingYards' }, { k: 'rectd', label: 'Rec TDs', espn: 'receivingTouchdowns' }],
    RB: [{ k: 'ra', label: 'Carries', espn: 'rushingAttempts' }, { k: 'ry', label: 'Rush yds', espn: 'rushingYards' }, { k: 'rtd', label: 'Rush TDs', espn: 'rushingTouchdowns' }, { k: 'tg', label: 'Targets', espn: 'receivingTargets' }, { k: 'recyd', label: 'Rec yds', espn: 'receivingYards' }],
};
AXES.TE = AXES.WR;
function Radar({ p, grp, m, err, all }: { p: SP; grp: string | null; m: Matchup | null | undefined; err: string; all: LogGame[] | null }) {
    const axes = grp ? AXES[grp] : null;
    const rows = useMemo(() => {
        if (!m || !axes || !grp) return [];
        const teams = Object.entries(m.defense);
        const mine = (all ?? []).filter((g) => g.season === 'this');
        return axes.map((a) => {
            const vals = teams.map(([t, v]) => ({ t, v: v.by[grp as 'QB']?.[a.k] ?? 0 })).sort((x, y) => x.v - y.v);
            const i = vals.findIndex((x) => x.t === p.opp.abbr);
            const per = mine.map((g) => g.s[a.espn]).filter((v): v is number => v !== undefined);
            return { ...a, allowed: i >= 0 ? vals[i].v : null, rank: i >= 0 ? i + 1 : null, n: vals.length, his: per.length ? per.reduce((s, v) => s + v, 0) / per.length : null };
        });
    }, [m, axes, grp, all, p.opp.abbr]);
    const R = 110, cx = 160, cy = 140;
    const pt = (i: number, r: number) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / rows.length; return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]; };
    return (
        <section className="px-card">
            <h3>Matchup radar <small>{grp ?? p.pos} vs {p.opp.name}</small></h3>
            {!axes ? <p className="pro-muted">The radar covers quarterbacks, running backs, receivers and tight ends.</p>
                : m === undefined ? <p className="pro-muted" role="status">Reading play-by-play…</p>
                : m === null ? <p className="pro-muted">Football matchups didn't load ({err}).</p>
                : (
                    <>
                        <svg className="px-radar" viewBox="-50 -30 420 350" role="img" aria-label={rows.map((r) => `${r.label}: he averages ${r.his?.toFixed(1) ?? 'no'}; ${p.opp.abbr} allows ${r.allowed?.toFixed(1) ?? '—'} to ${grp}s, rank ${r.rank ?? '—'} of ${r.n}`).join('; ')}>
                            {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} className="grid" points={rows.map((_, i) => pt(i, R * f).join(',')).join(' ')} />)}
                            {rows.map((_, i) => { const [x, y] = pt(i, R); return <line key={i} className="grid" x1={cx} y1={cy} x2={x} y2={y} />; })}
                            <polygon className="def" points={rows.map((r, i) => pt(i, R * ((r.rank ?? 0) / Math.max(1, r.n))).join(',')).join(' ')} />
                            {rows.map((r, i) => { const [x, y] = pt(i, R + 26); return (
                                <g key={r.k} transform={`translate(${x},${y})`}>
                                    <text textAnchor="middle" className="lb" y={-8}>{r.label}</text>
                                    <text textAnchor="middle" className="vl" y={6}>{r.his == null ? '—' : r.his.toFixed(1)}</text>
                                    {r.rank != null && <text textAnchor="middle" className={`rk ${r.rank / r.n > 2 / 3 ? 'soft' : r.rank / r.n <= 1 / 3 ? 'tough' : ''}`} y={20}>#{r.rank}</text>}
                                </g>
                            ); })}
                        </svg>
                        <p className="px-legend">The shape is the defense: the farther out a point, the more {p.opp.abbr} allows to {grp}s in that stat (rank 1 allows the fewest, {rows[0]?.n ?? 32} the most). The number under each label is {p.short}'s own average a game this season. nflverse play-by-play (CC BY 4.0), {m.season} season.</p>
                    </>
                )}
        </section>
    );
}

/* ---------- Opportunity share: who gets the targets and carries ---------- */
function Opportunity({ p, m, err }: { p: SP; m: Matchup | null | undefined; err: string }) {
    const [kind, setKind] = useState<'tg' | 'ra'>('tg');
    const [pos, setPos] = useState<'All' | 'WR' | 'RB' | 'TE'>('All');
    const u = m?.usage;
    const rows = useMemo(() => {
        if (!u) return [];
        const tot = u.players.reduce((s, x) => s + (kind === 'tg' ? x.tg : x.ra), 0);
        return u.players.filter((x) => (kind === 'tg' ? x.tg : x.ra) > 0 && (pos === 'All' || nflGroup(x.pos) === pos))
            .map((x) => { const v = kind === 'tg' ? x.tg : x.ra; return { ...x, v, avg: x.g ? v / x.g : 0, share: tot ? (v / tot) * 100 : 0, yds: kind === 'tg' ? x.recyd : x.ry }; })
            .sort((a, b) => b.v - a.v);
    }, [u, kind, pos]);
    const max = Math.max(1, ...rows.map((r) => r.share));
    return (
        <section className="px-card px-wide2">
            <div className="px-cardhead">
                <h3>Opportunity share <small>{p.teamName}, {m?.season ?? nflSeason()} season</small></h3>
                <div className="px-cardhead">
                    <div className="px-seg xs" role="group" aria-label="Position">{(['All', 'WR', 'RB', 'TE'] as const).map((x) => <button key={x} aria-pressed={pos === x} className={pos === x ? 'on' : ''} onClick={() => setPos(x)}>{x}</button>)}</div>
                    <div className="px-seg xs" role="tablist" aria-label="Kind">{([['tg', 'Targets'], ['ra', 'Rushing']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}</div>
                </div>
            </div>
            {m === undefined ? <p className="pro-muted" role="status">Reading play-by-play…</p> : !u ? <p className="pro-muted">No usage for {p.team}{err ? ` (${err})` : ''}.</p> : (
                <div className="px-tablewrap">
                    <table className="px-mini px-opp">
                        <thead><tr><th scope="col">#</th><th scope="col">Name</th><th scope="col">GP</th><th scope="col">{kind === 'tg' ? 'Targets' : 'Carries'} a game</th><th scope="col">Total</th><th scope="col">Share</th><th scope="col">{kind === 'tg' ? 'Rec yds' : 'Rush yds'}</th></tr></thead>
                        <tbody>{rows.map((r, i) => (
                            <tr key={(r.id ?? r.n) + i} className={r.id === p.id ? 'me' : ''}>
                                <td>{i + 1}</td><td><b>{r.n}</b> <small>{r.pos}</small></td><td className="num">{r.g}</td><td className="num">{r.avg.toFixed(1)}</td><td className="num">{r.v}</td>
                                <td><span className="px-sharebar"><i style={{ width: `${(r.share / max) * 100}%` }} /><b>{r.share.toFixed(1)}%</b></span></td>
                                <td className="num">{r.yds}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            )}
            <p className="px-legend">Share of the team's {kind === 'tg' ? 'targets' : 'carries'} this season, counted from nflverse play-by-play (CC BY 4.0). Routes run and first-read targets need paid charting data, so they aren't shown.</p>
        </section>
    );
}
