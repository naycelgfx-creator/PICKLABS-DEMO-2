/*
 * Football panels for Explore mode: weather, injury report, target zones, matchup radar, opportunity share and
 * same-position players against tonight's defense. Play-by-play numbers come from nflverse (CC BY 4.0) through
 * /api/receiving; weather from Open-Meteo for the stadium ESPN lists; injuries from ESPN rosters and injury reports.
 */
import { useEffect, useMemo, useState } from 'react';
import { getJson, type League, type Game } from './data';
import type { LogGame, StatDef } from './research';
import { loadMatchup, nflSeason, nflGroup, NflSimilar, NflDefense, type Matchup } from './NflTools';
import { TargetZones, MatchupRadar } from './NflViz';
import { gameWeather, WMO, type Venue } from './WeatherTool';
import type { RosterPlayer, Injury } from './explorer';
import './playertools.css';

interface SP extends RosterPlayer { game: Game; opp: Game['home']; home: boolean }
const OUT = /^(out|injured reserve|doubtful)/i;

/** Game conditions (weather, injury counts) shown as one row right under the player header. */
export function NflStrip({ game, players, inj }: { game: Game; players: SP[]; inj: Map<string, Injury> }) {
    return <div className="px-strip"><WeatherBar game={game} /><InjuryBar game={game} players={players} inj={inj} /></div>;
}

export function NflPanels({ p }: { lg?: League; p: SP; d?: StatDef; all?: LogGame[] | null }) {
    const [m, setM] = useState<Matchup | null | undefined>(undefined);
    const [mErr, setMErr] = useState('');
    useEffect(() => { let live = true; setM(undefined); loadMatchup(p.team, p.opp.abbr, nflSeason()).then((x) => live && setM(x)).catch((e) => { if (live) { setM(null); setMErr((e as Error).message); } }); return () => { live = false; }; }, [p.team, p.opp.abbr]);
    const grp = nflGroup(p.pos) as 'QB' | 'WR' | 'TE' | 'RB' | null;
    const vp = { id: p.id, short: p.short, pos: p.pos, team: p.team, teamName: p.teamName, opp: { abbr: p.opp.abbr, name: p.opp.name } };
    return (
        <>
            <TargetZones p={vp} />
            <MatchupRadar p={vp} grp={grp} />
            <Opportunity p={p} m={m} err={mErr} />
        </>
    );
}

/** Same-position players against tonight's defense, and the defense by position: shown lower on the page. */
export function NflVsPanels({ lg, p, d }: { lg: League; p: SP; d: StatDef }) {
    const grp = nflGroup(p.pos);
    const tools = { league: { id: lg.id, path: lg.path }, player: { id: p.id, name: p.name, pos: p.pos }, stat: { id: d.id, label: d.label }, mine: { id: p.teamId, abbr: p.team, name: p.teamName, logo: p.teamLogo }, opp: { id: p.opp.id, abbr: p.opp.abbr, name: p.opp.name, logo: p.opp.logo }, gameId: p.game.id };
    return (
        <>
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

/* ---------- Injury report: one line with each team's counts, the list on demand ---------- */
function InjuryBar({ game, players, inj }: { game: Game; players: SP[]; inj: Map<string, Injury> }) {
    const [open, setOpen] = useState(false);
    const list = players.filter((x) => x.game.id === game.id).map((x) => ({ x, i: inj.get(x.id) ?? x.injury })).filter((y) => y.i) as { x: SP; i: Injury }[];
    const count = (team: string) => {
        const t = list.filter((y) => y.x.team === team);
        const q = t.filter((y) => /questionable/i.test(y.i.status)).length, o = t.filter((y) => /^(out|doubtful)/i.test(y.i.status)).length, ir = t.filter((y) => /injured reserve/i.test(y.i.status)).length;
        return [q ? `${q} Q` : '', o ? `${o} Out` : '', ir ? `${ir} IR` : ''].filter(Boolean).join(' · ') || 'none listed';
    };
    return (
        <section className="px-bar nv-injbar">
            <b className="nv-bartitle">Injury Report <span className="nv-info" tabIndex={0} role="note" title="Players on each team's injury report from ESPN: Q questionable, Out out or doubtful, IR injured reserve." aria-label="Players on each team's injury report from ESPN: Q questionable, Out out or doubtful, IR injured reserve.">i</span></b>
            <span className="nv-teams">{[game.away, game.home].map((s) => <span key={s.abbr}>{s.logo && <img src={s.logo} alt="" width={22} height={22} />}{s.abbr} {count(s.abbr)}</span>)}</span>
            {list.length > 0 ? <button className="nv-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Hide injuries' : 'Show injuries'} <span aria-hidden="true">{open ? '⌃' : '⌄'}</span></button> : <span />}
            {open && <ul className="px-injlist px-bar__more nv-injgrid">{list.map(({ x, i }) => <li key={x.id}><span><b>{x.short}</b><small>{x.team} · {x.pos}</small></span><span className={`px-inj ${OUT.test(i.status) ? 'out' : 'q'}`}>{i.status.replace(/injured reserve/i, 'IR')}</span>{i.note && <p>{i.note}</p>}</li>)}</ul>}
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
