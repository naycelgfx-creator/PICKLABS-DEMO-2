/*
 * Props Explorer: a dense props table for the whole slate, and Explore mode (games rail, big game-by-game chart,
 * filters that recompute the hit rate, teammate on/off splits, opponent defense, injuries and the game log).
 * NBA, NFL and NHL, from each player's real game log. Lines come from prices the visitor imported (or loaded with
 * their own odds key in the Market Scanner); without them the table shows a reference line (the player's season
 * average, rounded to a half point) and says so.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { normName, type League, type Game, type MyPick } from './data';
import type { LogGame, StatDef } from './research';
import { scoped } from '../../lib/profile';
import { Avatar } from './PlayerView';
import { fmt as fmtOdds } from './engine/math';
import {
    loadSlate, loadTeam, loadInjuries, loadDefense, thisSeason, bothSeasons, importedLines, statDefs, series, hits, avg, streakOf, refLine, implied,
    loadDefPos, defVsPos, teamRank, grade, restDays,
    type RosterPlayer, type Defense, type Injury, type BookLine, type Slate, type DefPos, type Ranked,
} from './explorer';
import { ShotPanels } from './ShotPanels';
import { NflPanels, NflStrip, NflVsPanels } from './NflPanels';
import { Lineups } from './Lineups';
import { ParlayCalc, Glossary } from './ExplorerExtras';
import { CheatSheetPage } from './CheatSheetPage';
import './explorer.css';

type Open = (id: string, game?: Game, stat?: string, line?: number) => void;
interface Props { lg: League; has: (id: string) => boolean; toggle: (p: MyPick) => void; openPlayer: Open }
interface SlatePlayer extends RosterPlayer { game: Game; opp: Game['home']; home: boolean }
type Win = 'l5' | 'l10' | 'l20' | 'szn';
const WIN: { id: Win; label: string; n?: number }[] = [{ id: 'l5', label: 'L5', n: 5 }, { id: 'l10', label: 'L10', n: 10 }, { id: 'l20', label: 'L20', n: 20 }, { id: 'szn', label: 'Season' }];
type SortKey = 'player' | 'line' | 'avg' | 'l5' | 'l10' | 'l20' | 'szn' | 'h2h' | 'oppd' | 'streak' | 'grade' | 'dvp' | 'rtg' | 'pace' | 'min';
type ColId = 'line' | 'spark' | 'avg' | 'l5' | 'l10' | 'l20' | 'szn' | 'h2h' | 'grade' | 'dvp' | 'rtg' | 'pace' | 'oppd' | 'min' | 'streak';
interface Filters { minHit: number; oppD: 'any' | 'soft' | 'tough'; bookOnly: boolean; favOnly: boolean; hideOut: boolean; minGames: number }
const FILTERS0: Filters = { minHit: 0, oppD: 'any', bookOnly: false, favOnly: false, hideOut: true, minGames: 5 };
const PAGE = 20;
const OUT = /^(out|injured reserve|doubtful)/i;
/** Football: each player's main stat (quarterbacks pass, running backs rush, receivers and tight ends catch). */
const primary = (lg: League, pos: string) => (lg.id !== 'nfl' ? null : pos === 'QB' ? 'passyds' : pos === 'RB' || pos === 'FB' ? 'rushyds' : 'recyds');
const time = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fmt = (v: number | null | undefined, d = 1) => (v == null ? '—' : Number.isInteger(v) ? String(v) : v.toFixed(d));
const odds = (d?: number) => (d ? fmtOdds(d, 'american') : '');

const store = {
    read<T>(k: string, f: T): T { try { const v = localStorage.getItem(scoped(k)); return v ? (JSON.parse(v) as T) : f; } catch { return f; } },
    write(k: string, v: unknown) { try { localStorage.setItem(scoped(k), JSON.stringify(v)); } catch { /* storage blocked */ } },
};

/* ---------- Shared data for both views ---------- */
function useExplorerData(lg: League, when: 0 | 1) {
    const [slate, setSlate] = useState<Slate | null>(null);
    const [players, setPlayers] = useState<SlatePlayer[] | null>(null);
    const [logs, setLogs] = useState<Record<string, LogGame[] | null>>({});
    const [inj, setInj] = useState<Map<string, Injury>>(new Map());
    const [def, setDef] = useState<Map<string, Defense>>(new Map());
    const [book, setBook] = useState<{ at: number; lines: Map<string, BookLine> } | null>(null);
    const [dp, setDp] = useState<DefPos | null | undefined>(undefined);
    const [err, setErr] = useState('');
    const [at, setAt] = useState(0);
    useEffect(() => {
        let live = true; setSlate(null); setPlayers(null); setLogs({}); setErr('');
        const d = new Date(); d.setDate(d.getDate() + when);
        void loadInjuries(lg).then((m) => live && setInj(m));
        void loadDefense(lg).then((m) => live && setDef(m));
        void importedLines(lg).then((b) => live && setBook(b));
        setDp(undefined); void loadDefPos(lg).then((x) => live && setDp(x));
        (async () => {
            try {
                const s = await loadSlate(lg, d); if (!live) return; setSlate(s);
                const teams = await Promise.all(s.teams.map(async (t) => (await loadTeam(lg, t.side).catch(() => [])).map((p): SlatePlayer => ({ ...p, game: t.game, opp: t.opp, home: t.home }))));
                if (!live) return; const all = teams.flat(); setPlayers(all); setAt(Date.now());
                // Game logs, six at a time so the relay isn't flooded. The table fills in as they arrive.
                let i = 0;
                const next = async (): Promise<void> => {
                    while (live && i < all.length) {
                        const p = all[i++];
                        const g = await thisSeason(lg, p.id).catch(() => null);
                        if (live) setLogs((o) => ({ ...o, [p.id]: g }));
                    }
                };
                await Promise.all(Array.from({ length: 6 }, next));
            } catch (e) { if (live) setErr((e as Error).message); }
        })();
        return () => { live = false; };
    }, [lg, when]);
    return { slate, players, logs, inj, def, book, dp, err, at };
}

/* ---------- One row's numbers ---------- */
interface Row {
    p: SlatePlayer; loaded: boolean; xs: { g: LogGame; v: number }[]; line: number | null; src: 'book' | 'ref' | null; bl?: BookLine;
    avg: number | null; l5: number | null; l10: number | null; l20: number | null; szn: number | null; h2h: { pct: number | null; over: number; n: number } | null;
    oppd: Defense | null; streak: { over: boolean; n: number } | null; injury?: Injury;
    dvp?: Ranked; pace?: Ranked; rtg?: Ranked; grade: string | null; min5: number | null; minS: number | null;
}
function makeRow(p: SlatePlayer, log: LogGame[] | null | undefined, d: StatDef, book: Map<string, BookLine> | undefined, def: Map<string, Defense>, inj: Map<string, Injury>, win: Win, stat: string, dp: DefPos | null = null): Row {
    const injury = inj.get(p.id) ?? p.injury;
    const oppd = def.get(p.opp.abbr) ?? null;
    const dvp = defVsPos(dp, d, p.opp.abbr, p.pos); const pace = teamRank(dp, p.opp.abbr, 'pace'); const rtg = teamRank(dp, p.opp.abbr, 'defRtg');
    const extra = { dvp, pace, rtg, grade: grade(dvp) };
    if (!log) return { p, loaded: log !== undefined, xs: [], line: null, src: null, avg: null, l5: null, l10: null, l20: null, szn: null, h2h: null, oppd, streak: null, injury, ...extra, min5: null, minS: null };
    const xs = series(log.filter((g) => g.season === 'this'), d); const vals = xs.map((x) => x.v);
    const bl = book?.get(`${normName(p.name)}|${stat}`);
    const line = bl ? bl.line : vals.length ? refLine(vals) : null;
    const n = WIN.find((w) => w.id === win)?.n;
    const pct = (k?: number) => (line == null ? null : hits(k ? vals.slice(-k) : vals, line).pct);
    const vs = xs.filter((x) => x.g.opp === p.opp.abbr).map((x) => x.v);
    const h = line == null || !vs.length ? null : hits(vs, line);
    return {
        p, loaded: true, xs, line, src: bl ? 'book' : line == null ? null : 'ref', bl,
        avg: avg(n ? vals.slice(-n) : vals), l5: pct(5), l10: pct(10), l20: pct(20), szn: pct(), h2h: h ? { pct: h.pct, over: h.over, n: h.n } : null,
        oppd, streak: line == null ? null : streakOf(vals, line), injury, ...extra,
        min5: avg(log.filter((g) => g.season === 'this').slice(-5).map((g) => g.s.minutes).filter((v): v is number => v !== undefined)),
        minS: avg(log.filter((g) => g.season === 'this').map((g) => g.s.minutes).filter((v): v is number => v !== undefined)),
    };
}

/* ---------- Small pieces ---------- */
const Hit = ({ v, sub }: { v: number | null; sub?: string }) => v == null ? <span className="px-hit na">—</span> : (
    <span className={`px-hit ${v >= 70 ? 'g2' : v >= 55 ? 'g1' : v <= 30 ? 'r2' : v <= 45 ? 'r1' : 'n'}`}>{v}%{sub && <small>{sub}</small>}</span>
);
const Spark = ({ xs, line }: { xs: number[]; line: number | null }) => {
    const last = xs.slice(-10); const max = Math.max(1, ...last, line ?? 0);
    return (
        <span className="px-spark" aria-label={line == null ? 'No games yet' : `Last ${last.length} games: ${last.filter((v) => v > line).length} over the line`}>
            {Array.from({ length: 10 }, (_, i) => { const v = last[i - (10 - last.length)]; return v === undefined ? <i key={i} className="empty" /> : <i key={i} className={line == null ? '' : v > line ? 'y' : v < line ? 'n' : 'p'} style={{ height: `${Math.max(12, (v / max) * 100)}%` }} />; })}
        </span>
    );
};
const Rank = ({ d, n }: { d: Defense | null; n: number }) => {
    if (!d) return <span className="px-rank na">—</span>;
    const soft = d.rank > n * 2 / 3, tough = d.rank <= n / 3;
    return <span className={`px-rank ${soft ? 'soft' : tough ? 'tough' : ''}`} title={`Allows ${d.allowed.toFixed(1)} a game; 1 = allows the fewest`}>#{d.rank}</span>;
};
const RankCell = ({ r, fmtv }: { r?: Ranked; soft: 'high'; fmtv: (v: number) => string }) => {
    if (!r) return <span className="px-rank na">—</span>;
    const p = (r.rank - 1) / Math.max(1, r.n - 1);
    return <span className={`px-rank ${p >= 2 / 3 ? 'soft' : p <= 1 / 3 ? 'tough' : ''}`} title={`${fmtv(r.value)} · rank ${r.rank} of ${r.n}`}>#{r.rank}<small>{fmtv(r.value)}</small></span>;
};
const InjTag = ({ i }: { i?: Injury }) => i ? <span className={`px-inj ${OUT.test(i.status) ? 'out' : 'q'}`} title={i.note || i.status}>{i.status.replace(/injured reserve/i, 'IR')}</span> : null;
const Star = ({ on, onClick, name }: { on: boolean; onClick: () => void; name: string }) => (
    <button className={`px-star ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Remove ${name} from favorites` : `Add ${name} to favorites`} onClick={onClick}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z" /></svg>
    </button>
);

/* ---------- Main ---------- */
export function PropsExplorer({ lg, has, toggle, openPlayer }: Props) {
    const defs = statDefs(lg);
    type Mode = 'board' | 'explore' | 'sheet' | 'tools';
    const [mode, setModeRaw] = useState<Mode>(() => { if (window.location.hash === '#props/cheat-sheet') return 'sheet'; const m = sessionStorage.getItem('pl_px_mode'); return m === 'explore' || m === 'sheet' || m === 'tools' ? m : 'board'; });
    const setMode = (m: Mode) => { setModeRaw(m); try { sessionStorage.setItem('pl_px_mode', m); } catch { /* storage blocked */ } };
    const [when, setWhen] = useState<0 | 1>(0);
    const [stat, setStat] = useState(defs[0]?.id ?? '');
    const [focus, setFocus] = useState<string | null>(null);
    useEffect(() => { setStat(statDefs(lg)[0]?.id ?? ''); setFocus(null); }, [lg]);
    const data = useExplorerData(lg, when);
    const d = defs.find((x) => x.id === stat) ?? defs[0];
    const [favs, setFavs] = useState<string[]>(() => store.read('pl_px_favs', []));
    const fav = (id: string) => setFavs((f) => { const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id]; store.write('pl_px_favs', n); return n; });
    if (!d) return <div className="pro-empty">Player research for {lg.label} is coming next.</div>;
    const explore = (id: string) => { setFocus(id); setMode('explore'); window.scrollTo(0, 0); };
    return (
        <div className="px">
            <div className="px-crumb">
                <span>{lg.label}</span><i aria-hidden="true">›</i><span>Player props</span><i aria-hidden="true">›</i><b>{d.long}</b>
                <span className="px-crumb__meta" role="status">
                    {data.players ? `Updated ${new Date(data.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · ${data.slate?.games.length ?? 0} games · ${data.players.length} players` : 'Loading the slate…'}
                </span>
            </div>
            <div className="px-modebar">
                <div className="px-seg" role="tablist" aria-label="View">
                    <button role="tab" aria-selected={mode === 'board'} className={mode === 'board' ? 'on' : ''} onClick={() => setMode('board')}>Props table</button>
                    <button role="tab" aria-selected={mode === 'explore'} className={mode === 'explore' ? 'on' : ''} onClick={() => setMode('explore')}>Explore mode</button>
                    <button role="tab" aria-selected={mode === 'sheet'} className={mode === 'sheet' ? 'on' : ''} onClick={() => setMode('sheet')}>Cheat sheet</button>
                    <button role="tab" aria-selected={mode === 'tools'} className={mode === 'tools' ? 'on' : ''} onClick={() => setMode('tools')}>Tools</button>
                </div>
                {lg.id === 'nfl' ? <span className="px-week">Next 7 days of games</span> : <div className="px-seg" role="group" aria-label="Day">
                    <button aria-pressed={when === 0} className={when === 0 ? 'on' : ''} onClick={() => setWhen(0)}>Today</button>
                    <button aria-pressed={when === 1} className={when === 1 ? 'on' : ''} onClick={() => setWhen(1)}>Tomorrow</button>
                </div>}
                <LineSource book={data.book} />
            </div>
            {data.err && <div className="pro-empty">The schedule didn't load ({data.err}). Try again in a minute.</div>}
            {!data.err && data.slate && !data.slate.games.length && <div className="pro-empty">No {lg.label} games left {lg.id === 'nfl' ? 'in the next 7 days' : when === 0 ? 'today' : 'tomorrow'}. {when === 0 && lg.id !== 'nfl' && <button className="pro-link" onClick={() => setWhen(1)}>See tomorrow</button>}</div>}
            {mode === 'sheet' && <CheatSheetPage lg={lg} defs={defs} games={data.slate?.games ?? []} players={data.players ?? []} logs={data.logs} dp={data.dp} book={data.book?.lines} inj={data.inj} def={data.def} explore={explore} has={has} toggle={toggle} />}
            {mode === 'tools' && <div className="px-panels"><ParlayCalc /><Glossary /></div>}
            {mode === 'board'
                ? <Board lg={lg} d={d} defs={defs} stat={stat} setStat={setStat} data={data} favs={favs} fav={fav} has={has} toggle={toggle} explore={explore} />
                : mode === 'explore' && <Explore lg={lg} d={d} defs={defs} stat={stat} setStat={setStat} data={data} focus={focus} setFocus={setFocus} favs={favs} fav={fav} has={has} toggle={toggle} openPlayer={openPlayer} />}
        </div>
    );
}

function LineSource({ book }: { book: { at: number; lines: Map<string, BookLine> } | null }) {
    return book && book.lines.size
        ? <p className="px-src"><b>Lines:</b> your imported prices ({book.lines.size} props, seen {new Date(book.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}). Not live. Players without one use a reference line.</p>
        : <p className="px-src"><b>Lines:</b> reference lines (each player's season average, rounded to a half point), not sportsbook lines. <a href="#scan/ev">Import prices in the Market Scanner</a> to use real lines.</p>;
}

type Data = ReturnType<typeof useExplorerData>;
interface ViewProps { lg: League; d: StatDef; defs: StatDef[]; stat: string; setStat: (s: string) => void; data: Data; favs: string[]; fav: (id: string) => void; has: (id: string) => boolean; toggle: (p: MyPick) => void }

/* ---------- Props table ---------- */
function Board({ lg, d, defs, stat, setStat, data, favs, fav, has, toggle, explore }: ViewProps & { explore: (id: string) => void }) {
    const [q, setQ] = useState('');
    const [gid, setGid] = useState('all');
    const [win, setWin] = useState<Win>('l10');
    const [f, setF] = useState<Filters>(() => ({ ...FILTERS0, ...store.read<Partial<Filters>>('pl_px_filters', {}) }));
    const setFilter = (p: Partial<Filters>) => setF((o) => { const n = { ...o, ...p }; store.write('pl_px_filters', n); return n; });
    const [presets, setPresets] = useState<{ name: string; f: Filters; win: Win; stat: string }[]>(() => store.read('pl_px_presets', []));
    const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'l10', dir: -1 });
    const [page, setPage] = useState(0);
    useEffect(() => setPage(0), [q, gid, f, stat, sort, lg]);
    const nTeams = data.def.size || 30;
    const rows = useMemo(() => (data.players ?? []).map((p) => makeRow(p, data.logs[p.id], d, data.book?.lines, data.def, data.inj, win, stat, data.dp ?? null)), [data.players, data.logs, d, data.book, data.def, data.inj, win, stat, data.dp]);
    const [hidden, setHidden] = useState<ColId[]>(() => store.read('pl_px_cols', []));
    const [colsOpen, setColsOpen] = useState(false);
    const nba = lg.id === 'nba';
    const shown = useMemo(() => {
        const ql = q.trim().toLowerCase();
        const winKey: SortKey = win;
        const out = rows.filter((r) => {
            if (r.loaded && !r.xs.length) return false; // no games this season
            if (r.loaded && r.xs.length < f.minGames) return false;
            if (gid !== 'all' && r.p.game.id !== gid) return false;
            if (ql && !`${r.p.name} ${r.p.teamName} ${r.p.team}`.toLowerCase().includes(ql)) return false;
            if (f.hideOut && r.injury && OUT.test(r.injury.status)) return false;
            if (f.favOnly && !favs.includes(r.p.id)) return false;
            if (f.bookOnly && r.src !== 'book') return false;
            if (f.minHit && ((r[winKey as 'l10'] as number | null) ?? -1) < f.minHit) return false;
            if (f.oppD !== 'any' && r.oppd) { const soft = r.oppd.rank > nTeams * 2 / 3, tough = r.oppd.rank <= nTeams / 3; if (f.oppD === 'soft' ? !soft : !tough) return false; }
            if (f.oppD !== 'any' && !r.oppd) return false;
            return true;
        });
        const key = (r: Row): number | string | null => {
            switch (sort.k) {
                case 'player': return r.p.name; case 'line': return r.line; case 'avg': return r.avg;
                case 'h2h': return r.h2h?.pct ?? null; case 'oppd': return r.oppd?.rank ?? null; case 'streak': return r.streak ? (r.streak.over ? r.streak.n : -r.streak.n) : null;
                case 'grade': case 'dvp': return r.dvp?.rank ?? null; case 'rtg': return r.rtg?.rank ?? null; case 'pace': return r.pace?.rank ?? null; case 'min': return r.min5;
                default: return r[sort.k];
            }
        };
        return out.sort((a, b) => {
            if (a.loaded !== b.loaded) return a.loaded ? -1 : 1;
            const x = key(a), y = key(b);
            if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
            return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * sort.dir;
        });
    }, [rows, q, gid, f, favs, sort, win, nTeams]);
    const loaded = rows.filter((r) => r.loaded).length;
    const pages = Math.max(1, Math.ceil(shown.length / PAGE)); const pg = Math.min(page, pages - 1);
    const view = shown.slice(pg * PAGE, pg * PAGE + PAGE);
    const head = (k: SortKey, label: string, title?: string) => (
        <th scope="col" aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} title={title}>
            <button onClick={() => setSort((s) => ({ k, dir: s.k === k ? (-s.dir as 1 | -1) : k === 'player' || k === 'oppd' ? 1 : -1 }))}>{label}{sort.k === k && <span aria-hidden="true">{sort.dir === 1 ? ' ▲' : ' ▼'}</span>}</button>
        </th>
    );
    const savePreset = () => { const name = window.prompt('Name this preset'); if (!name) return; const n = [...presets.filter((p) => p.name !== name), { name, f, win, stat }]; setPresets(n); store.write('pl_px_presets', n); };
    const softest = useMemo(() => {
        if (!data.slate || !data.def.size) return [];
        return data.slate.teams.map((t) => ({ t, d: data.def.get(t.opp.abbr) })).filter((x) => x.d).sort((a, b) => b.d!.rank - a.d!.rank).slice(0, 3);
    }, [data.slate, data.def]);
    return (
        <>
            {softest.length > 0 && (
                <div className="px-sheet">
                    <b>Matchup cheat sheet</b>
                    <span>Softest defenses on this slate ({lg.id === 'nhl' ? 'goals' : 'points'} allowed a game):</span>
                    {softest.map(({ t, d: x }) => <button key={t.side.id} onClick={() => { setGid(t.game.id); setFilter({ oppD: 'any' }); }}>{t.side.abbr} players vs {t.opp.abbr} <em>{t.opp.abbr} allows {x!.allowed.toFixed(1)} (#{x!.rank})</em></button>)}
                </div>
            )}
            <div className="px-tools">
                <label className="px-search"><span className="sr-only">Search players or teams</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z" /></svg><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players or teams" /></label>
                <label className="px-sel"><span className="sr-only">Game</span><select value={gid} onChange={(e) => setGid(e.target.value)}><option value="all">All games</option>{(data.slate?.games ?? []).map((g) => <option key={g.id} value={g.id}>{g.away.abbr} @ {g.home.abbr} · {time(g.date)}</option>)}</select></label>
                <label className="px-sel"><span className="sr-only">Stat</span><select value={stat} onChange={(e) => setStat(e.target.value)}>{defs.map((x) => <option key={x.id} value={x.id}>{x.long}</option>)}</select></label>
                <label className="px-sel"><span className="sr-only">Average over</span><select value={win} onChange={(e) => setWin(e.target.value as Win)}>{WIN.map((w) => <option key={w.id} value={w.id}>Stats {w.label}</option>)}</select></label>
                <span className="px-tools__gap" />
                <button className={`px-chip ${f.favOnly ? 'on' : ''}`} aria-pressed={f.favOnly} onClick={() => setFilter({ favOnly: !f.favOnly })}>★ Favorites {favs.length}</button>
            </div>
            <div className="px-tools">
                <label className="px-sel"><span className="sr-only">Presets</span><select value="" onChange={(e) => { const p = presets.find((x) => x.name === e.target.value); if (p) { setF(p.f); store.write('pl_px_filters', p.f); setWin(p.win); setStat(p.stat); } }}><option value="">Presets{presets.length ? ` (${presets.length})` : ''}</option>{presets.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}</select></label>
                <button className="px-chip" onClick={savePreset}>Save</button>
                <label className="px-sel"><span className="sr-only">Minimum hit rate</span><select value={f.minHit} onChange={(e) => setFilter({ minHit: Number(e.target.value) })}><option value={0}>Hit rate: any</option>{[50, 60, 70, 80].map((n) => <option key={n} value={n}>{WIN.find((w) => w.id === win)!.label} hit rate ≥ {n}%</option>)}</select></label>
                <label className="px-sel"><span className="sr-only">Opponent defense</span><select value={f.oppD} onChange={(e) => setFilter({ oppD: e.target.value as Filters['oppD'] })}><option value="any">Opp defense: any</option><option value="soft">Soft (bottom third)</option><option value="tough">Tough (top third)</option></select></label>
                <label className="px-sel"><span className="sr-only">Minimum games played</span><select value={f.minGames} onChange={(e) => setFilter({ minGames: Number(e.target.value) })}>{[1, 5, 10, 20].map((n) => <option key={n} value={n}>{n === 1 ? 'Any games played' : `${n}+ games played`}</option>)}</select></label>
                <button className={`px-chip ${f.bookOnly ? 'on' : ''}`} aria-pressed={f.bookOnly} onClick={() => setFilter({ bookOnly: !f.bookOnly })}>Sportsbook lines only</button>
                <button className={`px-chip ${f.hideOut ? 'on' : ''}`} aria-pressed={f.hideOut} onClick={() => setFilter({ hideOut: !f.hideOut })}>Hide players ruled out</button>
                {JSON.stringify(f) !== JSON.stringify(FILTERS0) && <button className="pro-link" onClick={() => { setF(FILTERS0); store.write('pl_px_filters', FILTERS0); }}>Clear filters</button>}
            </div>
            {data.players && loaded < data.players.length && (
                <div className="px-progress" role="status"><span style={{ width: `${(loaded / data.players.length) * 100}%` }} />Reading game logs: {loaded} of {data.players.length} players</div>
            )}
            {!data.players && !data.err && <div className="pro-empty" role="status"><span className="pro-spin" />Loading the slate…</div>}
            {data.players && (() => {
                const wl = WIN.find((w) => w.id === win)!.label;
                const COLS: { id: ColId; label: string; title?: string; sort?: SortKey; nba?: boolean; cell: (r: Row) => React.ReactNode }[] = [
                    { id: 'line', label: 'Line', sort: 'line', title: 'Sportsbook line from your imported prices, or the reference line (season average)', cell: (r) => r.line == null ? '—' : <span className={`px-line ${r.src}`}><b>{r.line}</b>{r.src === 'book' && r.bl ? <small>O {odds(r.bl.over) || '—'} · U {odds(r.bl.under) || '—'}</small> : <small>ref</small>}</span> },
                    { id: 'spark', label: 'Last 10', cell: (r) => r.loaded ? <Spark xs={r.xs.map((x) => x.v)} line={r.line} /> : <span className="px-load" /> },
                    { id: 'avg', label: `Avg ${wl}`, sort: 'avg', cell: (r) => <span className="num">{fmt(r.avg)}</span> },
                    { id: 'l5', label: 'L5', sort: 'l5', cell: (r) => <Hit v={r.l5} /> },
                    { id: 'l10', label: 'L10', sort: 'l10', cell: (r) => <Hit v={r.l10} /> },
                    { id: 'l20', label: 'L20', sort: 'l20', cell: (r) => <Hit v={r.l20} /> },
                    { id: 'szn', label: 'Season', sort: 'szn', cell: (r) => <Hit v={r.szn} /> },
                    { id: 'h2h', label: 'H2H', sort: 'h2h', title: 'Hit rate against this opponent this season', cell: (r) => r.h2h ? <Hit v={r.h2h.pct} sub={`${r.h2h.over}/${r.h2h.n}`} /> : <span className="px-hit na">—</span> },
                    { id: 'grade', label: 'Matchup', sort: 'grade', nba: true, title: 'Grade from what this defense allowed to his position in this stat over the last 2 weeks: A+ softest, F toughest', cell: (r) => r.grade ? <span className={`px-grade g-${r.grade[0]}`}>{r.grade}</span> : <span className="px-hit na">—</span> },
                    { id: 'dvp', label: 'Def vs pos', sort: 'dvp', nba: true, title: 'Opponent rank in this stat allowed to his position a game, last 2 weeks of box scores: 1 allows the fewest', cell: (r) => <RankCell r={r.dvp} soft="high" fmtv={(v) => v.toFixed(1)} /> },
                    { id: 'rtg', label: 'Opp def rtg', sort: 'rtg', nba: true, title: 'Opponent points allowed per 100 possessions (estimated from season averages): 1 is the best defense', cell: (r) => <RankCell r={r.rtg} soft="high" fmtv={(v) => v.toFixed(1)} /> },
                    { id: 'pace', label: 'Opp pace', sort: 'pace', nba: true, title: 'Opponent possessions a game (estimated from season averages): 1 is the slowest', cell: (r) => <RankCell r={r.pace} soft="high" fmtv={(v) => v.toFixed(1)} /> },
                    { id: 'oppd', label: 'Opp D', sort: 'oppd', title: 'Opponent rank by points allowed a game (standings): 1 allows the fewest', cell: (r) => <Rank d={r.oppd} n={nTeams} /> },
                    { id: 'min', label: 'Min L5', sort: 'min', nba: true, title: 'Average minutes, last 5 games (season average below): his expected role', cell: (r) => r.min5 == null ? '—' : <span className="px-min"><b>{r.min5.toFixed(1)}</b><small>{r.minS == null ? '' : `szn ${r.minS.toFixed(1)}`}</small></span> },
                    { id: 'streak', label: 'Streak', sort: 'streak', cell: (r) => r.streak ? <span className={r.streak.over ? 'px-up' : 'px-down'}>{r.streak.n} {r.streak.over ? 'over' : 'under'}</span> : '—' },
                ];
                const cols = COLS.filter((c) => (!c.nba || nba) && !hidden.includes(c.id));
                return (
                    <>
                        <div className="px-colbar">
                            <button className="px-chip" aria-expanded={colsOpen} onClick={() => setColsOpen((v) => !v)}>Columns ({cols.length})</button>
                            {colsOpen && <div className="px-cols" role="group" aria-label="Show columns">{COLS.filter((c) => !c.nba || nba).map((c) => (
                                <label key={c.id} className="px-check"><input type="checkbox" checked={!hidden.includes(c.id)} onChange={(e) => { const n = e.target.checked ? hidden.filter((x) => x !== c.id) : [...hidden, c.id]; setHidden(n); store.write('pl_px_cols', n); }} /> {c.label}</label>
                            ))}</div>}
                        </div>
                        <div className="px-table" role="region" aria-label={`${d.long} props`} tabIndex={0}>
                            <table>
                                <thead><tr>
                                    <th scope="col" className="c-n">#</th>
                                    {head('player', 'Player')}
                                    {cols.map((c) => c.sort ? <Fragment key={c.id}>{head(c.sort, c.label, c.title)}</Fragment> : <th key={c.id} scope="col" title={c.title}>{c.label}</th>)}
                                    <th scope="col"><span className="sr-only">Actions</span></th>
                                </tr></thead>
                                <tbody>
                                    {view.map((r, i) => {
                                        const pid = `px-${lg.id}-${r.p.id}-${stat}`; const on = has(pid);
                                        return (
                                            <tr key={r.p.id} className={favs.includes(r.p.id) ? 'fav' : ''}>
                                                <td className="c-n">{pg * PAGE + i + 1}</td>
                                                <td className="c-p"><div className="px-pcell">
                                                    <button className="px-pl" onClick={() => explore(r.p.id)} aria-label={`Explore ${r.p.name}`}>
                                                        <Avatar src={r.p.headshot} jersey={r.p.jersey} color={r.p.color} logo={r.p.teamLogo} size={38} />
                                                        <span><b>{r.p.short}</b><small>{r.p.team} {r.p.home ? 'vs' : '@'} {r.p.opp.abbr} · {r.p.pos}</small></span>
                                                    </button>
                                                    <InjTag i={r.injury} />
                                                </div></td>
                                                {cols.map((c) => <td key={c.id} className={c.id === 'line' ? 'c-line' : undefined}>{c.cell(r)}</td>)}
                                                <td><div className="c-act">
                                                    <Star on={favs.includes(r.p.id)} onClick={() => fav(r.p.id)} name={r.p.name} />
                                                    {r.line != null && <button className={`px-add ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Remove ${r.p.short} ${d.long} from Pick Builder` : `Add ${r.p.short} over ${r.line} ${d.long} to Pick Builder`}
                                                        onClick={() => toggle({ id: pid, label: `${r.p.short} over ${r.line} ${d.long}`, sub: `${r.p.team} ${r.p.home ? 'vs' : '@'} ${r.p.opp.abbr} · L10 ${r.l10 ?? '—'}% · ${r.src === 'book' ? 'sportsbook line' : 'reference line'}` })}>{on ? '✓' : '+'}</button>}
                                                </div></td>
                                            </tr>
                                        );
                                    })}
                                    {!view.length && <tr><td colSpan={cols.length + 3} className="px-none">{loaded ? 'No players match these filters.' : 'Reading game logs…'}</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </>
                );
            })()}
            {data.players && shown.length > PAGE && (
                <nav className="px-pager" aria-label="Pages">
                    <button disabled={pg === 0} onClick={() => setPage(pg - 1)}>‹ Previous page</button>
                    <span>Page {pg + 1} of {pages} · {shown.length} players</span>
                    <button disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>Next page ›</button>
                </nav>
            )}
            <p className="px-legend">Hit rates count games over the line; games exactly on the line are left out. Bars are the last 10 games: lime over, red under, grey on the line. Opp D ranks teams by {lg.id === 'nhl' ? 'goals' : 'points'} allowed a game this season (standings). H2H is this season only.</p>
        </>
    );
}

/* ---------- Explore mode ---------- */
type Season = 'this' | 'last' | 'both';
type Venue = 'all' | 'home' | 'away';
function Explore({ lg, d, defs, stat, setStat, data, focus, setFocus, favs, fav, has, toggle, openPlayer }: ViewProps & { focus: string | null; setFocus: (id: string) => void; openPlayer: Open }) {
    const [gid, setGid] = useState<string>('all');
    const [q, setQ] = useState('');
    const order = useMemo(() => new Map((data.slate?.games ?? []).map((g, i) => [g.id, i])), [data.slate]);
    const players = useMemo(() => {
        const used = (id: string) => { const g = (data.logs[id] ?? []).filter((x) => x.season === 'this'); return g.length * 100 + (avg(g.map((x) => x.s.minutes ?? 0)) ?? 0); };
        return (data.players ?? []).filter((p) => !(data.logs[p.id] !== undefined && !(data.logs[p.id] ?? []).some((g) => g.season === 'this')))
            .map((p, i) => ({ p, i, gi: order.get(p.game.id) ?? 0, u: data.logs[p.id] === undefined ? -1 : used(p.id) }))
            .sort((a, b) => a.gi - b.gi || b.u - a.u || a.i - b.i).map((x) => x.p);
    }, [data.players, data.logs, order]);
    const p = players.find((x) => x.id === focus) ?? null;
    // Start on the busiest player of the first game once that game's logs are in.
    useEffect(() => {
        if (focus || !players.length) return;
        const g0 = players[0].game.id; const same = players.filter((x) => x.game.id === g0);
        if (same.some((x) => data.logs[x.id] === undefined)) return;
        const best = same.find((x) => (data.logs[x.id] ?? []).filter((g) => g.season === 'this').length >= 5) ?? same[0]; setFocus(best.id);
    }, [focus, players, data.logs, setFocus]);
    useEffect(() => { if (p) setGid(p.game.id); }, [p?.game.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const list = players.filter((x) => (gid === 'all' || x.game.id === gid) && (!q || `${x.name} ${x.team}`.toLowerCase().includes(q.toLowerCase())));
    return (
        <div className="px-ex">
            <aside className="px-rail" aria-label="Games and players">
                <label className="px-search"><span className="sr-only">Search players or teams</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z" /></svg><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players or teams" /></label>
                <label className="px-sel"><span className="sr-only">Stat</span><select value={stat} onChange={(e) => setStat(e.target.value)}>{defs.map((x) => <option key={x.id} value={x.id}>{x.long}</option>)}</select></label>
                <div className="px-games">
                    <button className={`px-gm all ${gid === 'all' ? 'on' : ''}`} onClick={() => setGid('all')}>All games</button>
                    {(data.slate?.games ?? []).map((g) => (
                        <button key={g.id} className={`px-gm ${gid === g.id ? 'on' : ''}`} aria-pressed={gid === g.id} onClick={() => setGid(g.id)} aria-label={`${g.away.name} at ${g.home.name}, ${time(g.date)}`}>
                            <span><img src={g.away.logo} alt="" loading="lazy" />{g.away.abbr}</span>
                            <small>{g.state === 'in' ? g.detail : new Date(g.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</small>
                            <span><img src={g.home.logo} alt="" loading="lazy" />{g.home.abbr}</span>
                        </button>
                    ))}
                </div>
                <ul className="px-plist">
                    {list.slice(0, 120).map((x) => {
                        const ps = primary(lg, x.pos); const dx = ps ? defs.find((y) => y.id === ps) ?? d : d;
                        const r = makeRow(x, data.logs[x.id], dx, data.book?.lines, data.def, data.inj, 'l10', ps ?? stat);
                        return (
                            <li key={x.id}><button className={x.id === p?.id ? 'on' : ''} aria-current={x.id === p?.id ? 'true' : undefined} onClick={() => { setFocus(x.id); window.scrollTo(0, 0); }}>
                                <Avatar src={x.headshot} jersey={x.jersey} color={x.color} size={34} />
                                <span><b>{x.short}</b><small>{x.team} · {x.pos}{r.injury ? ` · ${r.injury.status}` : ''}</small></span>
                                <span className="px-plist__r">{ps && <small className="px-stattag">{dx.label}</small>}{r.line != null ? <><b>{r.line}</b><Hit v={r.l10} /></> : r.loaded ? '—' : <span className="px-load" />}</span>
                            </button></li>
                        );
                    })}
                    {!list.length && <li className="px-none">{data.players ? 'No players match.' : 'Loading…'}</li>}
                </ul>
            </aside>
            <section className="px-main" aria-label="Player research">
                {p ? <Focus key={p.id + lg.id} lg={lg} p={p} d={d} defs={defs} stat={stat} setStat={setStat} data={data} favs={favs} fav={fav} has={has} toggle={toggle} openPlayer={openPlayer} />
                    : <div className="pro-empty" role="status"><span className="pro-spin" />{data.players ? 'Pick a player on the left.' : 'Loading the slate…'}</div>}
            </section>
        </div>
    );
}

function Focus({ lg, p, d, defs, stat, setStat, data, favs, fav, has, toggle, openPlayer }: ViewProps & { p: SlatePlayer; openPlayer: Open }) {
    const [all, setAll] = useState<LogGame[] | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { let live = true; setAll(null); setErr(''); bothSeasons(lg, p.id).then((g) => live && setAll(g)).catch((e) => live && setErr((e as Error).message)); return () => { live = false; }; }, [lg, p.id]);
    const [season, setSeason] = useState<Season>('this');
    const [ftab, setFtab] = useState<'sug' | 'opp' | 'splits' | 'stats'>('sug');
    const [fq, setFq] = useState('');
    const [nearDvp, setNearDvp] = useState(false);
    const [nearOppD, setNearOppD] = useState(false);
    const [result, setResult] = useState<'any' | 'W' | 'L'>('any');
    const [rest, setRest] = useState<'any' | 'b2b' | '1' | '2'>('any');
    const [oppTier, setOppTier] = useState<'any' | 'top' | 'bottom'>('any');
    const [maxMin, setMaxMin] = useState(0);
    const [minFga, setMinFga] = useState(0);
    const [n, setN] = useState<number | 0>(20);
    const [venue, setVenue] = useState<Venue>('all');
    const [h2h, setH2h] = useState(false);
    const [minMin, setMinMin] = useState(0);
    const [mates, setMates] = useState<Record<string, 'with' | 'without'>>({});
    // Opponent def-vs-position rank range (1 = allows the fewest); null = any.
    const [dvpRange, setDvpRange] = useState<[number, number] | null>(null);
    const [overlayId, setOverlayId] = useState<string>('none');
    const [showFilters, setShowFilters] = useState(() => window.innerWidth > 1180);
    const mateList = useMemo(() => (data.players ?? []).filter((x) => x.teamId === p.teamId && x.id !== p.id && (data.logs[x.id] ?? []).some((g) => g.season === 'this')), [data.players, data.logs, p]);
    const playedIn = useMemo(() => new Map(mateList.map((m) => [m.id, new Set((data.logs[m.id] ?? []).filter((g) => (g.s.minutes ?? 1) > 0).map((g) => g.id))])), [mateList, data.logs]);
    const bl = data.book?.lines.get(`${normName(p.name)}|${stat}`);
    const seasonVals = useMemo(() => series((all ?? []).filter((g) => g.season === 'this'), d).map((x) => x.v), [all, d]);
    const baseLine = bl ? bl.line : seasonVals.length ? refLine(seasonVals) : null;
    const [line, setLine] = useState<number | null>(null);
    useEffect(() => setLine(null), [stat]);
    const L = line ?? baseLine;
    const anyMate = Object.keys(mates).length > 0;
    const filtered = useMemo(() => {
        let gs = (all ?? []).filter((g) => season === 'both' || g.season === season);
        if (anyMate) gs = gs.filter((g) => g.season === 'this'); // teammate splits use this season's rosters only
        if (venue !== 'all') gs = gs.filter((g) => (venue === 'home') === (g.atVs !== '@'));
        if (h2h) gs = gs.filter((g) => g.opp === p.opp.abbr);
        if (minMin && lg.id === 'nba') gs = gs.filter((g) => (g.s.minutes ?? 0) >= minMin);
        if (maxMin && lg.id === 'nba') gs = gs.filter((g) => (g.s.minutes ?? 0) <= maxMin);
        if (minFga && lg.id === 'nba') gs = gs.filter((g) => (g.s.fieldGoalsAttempted ?? 0) >= minFga);
        if (result !== 'any') gs = gs.filter((g) => g.res === result);
        if (rest !== 'any') { const rd = restDays(all ?? []); gs = gs.filter((g) => { const r = rd.get(g.id); return r !== undefined && (rest === 'b2b' ? r === 0 : rest === '1' ? r === 1 : r >= 2); }); }
        if (oppTier !== 'any' && data.def.size) {
            // Today's standings ranks (points allowed a game); "top" = the third that allows the fewest.
            const third = data.def.size / 3;
            gs = gs.filter((g) => { const r = data.def.get(g.opp)?.rank; return r !== undefined && (oppTier === 'top' ? r <= third : r > data.def.size - third); });
        }
        if (nearOppD && data.def.size) {
            // Opponents ranked within 5 places of tonight's opponent by points allowed a game.
            const r0 = data.def.get(p.opp.abbr)?.rank;
            if (r0 !== undefined) gs = gs.filter((g) => { const r = data.def.get(g.opp)?.rank; return r !== undefined && Math.abs(r - r0) <= 5; });
        }
        if (nearDvp && data.dp) {
            const r0 = defVsPos(data.dp, d, p.opp.abbr, p.pos)?.rank;
            if (r0 !== undefined) gs = gs.filter((g) => { const r = defVsPos(data.dp ?? null, d, g.opp, p.pos)?.rank; return r !== undefined && Math.abs(r - r0) <= 5; });
        }
        if (dvpRange && data.dp) gs = gs.filter((g) => { const r = defVsPos(data.dp ?? null, d, g.opp, p.pos)?.rank; return r !== undefined && r >= dvpRange[0] && r <= dvpRange[1]; });
        for (const [id, want] of Object.entries(mates)) { const s = playedIn.get(id); if (s) gs = gs.filter((g) => s.has(g.id) === (want === 'with')); }
        const xs = series(gs, d);
        return n ? xs.slice(-n) : xs;
    }, [all, season, anyMate, venue, h2h, minMin, maxMin, minFga, result, rest, oppTier, nearOppD, nearDvp, dvpRange, data.def, data.dp, mates, playedIn, d, n, p.opp.abbr, p.pos, lg.id]);
    const vals = filtered.map((x) => x.v);
    const h = L == null ? null : hits(vals, L);
    const oppd = data.def.get(p.opp.abbr);
    const injury = data.inj.get(p.id) ?? p.injury;
    const pid = `px-${lg.id}-${p.id}-${stat}`; const on = has(pid);
    const avail = defs.filter((x) => series((all ?? []).filter((g) => g.season === 'this'), x).some((y) => y.v > 0));
    // A stat this player never records (a receiver's passing yards): switch to his main stat.
    useEffect(() => {
        if (!all || !avail.length || avail.some((x) => x.id === stat)) return;
        const ps = primary(lg, p.pos); setStat(avail.find((x) => x.id === ps)?.id ?? avail[0].id);
    }, [all, avail, stat, lg, p.pos, setStat]);
    const avgRow = (lg.id === 'nba' ? [...avail.slice(0, 4), { id: 'min', label: 'MIN', long: 'Minutes', calc: (s: Record<string, number>) => s.minutes }, { id: 'fga', label: 'FGA', long: 'Shots', calc: (s: Record<string, number>) => s.fieldGoalsAttempted }] as StatDef[] : avail.slice(0, 6));
    const gamesIn = filtered.map((x) => x.g);
    const activeCount = [h2h, venue !== 'all', result !== 'any', rest !== 'any', oppTier !== 'any', nearOppD, nearDvp, minMin > 0, maxMin > 0, minFga > 0, !!dvpRange].filter(Boolean).length + Object.keys(mates).length;
    const clearAll = () => { setResult('any'); setRest('any'); setOppTier('any'); setMinMin(0); setMaxMin(0); setMinFga(0); setH2h(false); setVenue('all'); setMates({}); setNearOppD(false); setNearDvp(false); setDvpRange(null); };
    // Season chips labeled like 25/26 from the dates in his log (a season starts in August or later).
    const seasonLabel = (which: 'this' | 'last') => { const g = (all ?? []).find((x) => x.season === which); if (!g) return null; const dt = new Date(g.date); const y = dt.getUTCMonth() >= 7 ? dt.getUTCFullYear() : dt.getUTCFullYear() - 1; return `${String(y % 100).padStart(2, '0')}/${String((y + 1) % 100).padStart(2, '0')}`; };
    const oppRank = data.def.get(p.opp.abbr)?.rank;
    const dvpNow = defVsPos(data.dp ?? null, d, p.opp.abbr, p.pos);
    const mateImpact = (m: SlatePlayer) => {
        const mine = series((all ?? []).filter((g) => g.season === 'this'), d); const sset = playedIn.get(m.id); if (!sset) return null;
        const w = mine.filter((x) => sset.has(x.g.id)).map((x) => x.v), wo = mine.filter((x) => !sset.has(x.g.id)).map((x) => x.v);
        return wo.length >= 1 && w.length >= 1 ? { diff: avg(wo)! - avg(w)!, wo: wo.length } : null;
    };
    type Chip = { id: string; label: string; tab: 'sug' | 'opp' | 'splits' | 'stats'; on: boolean; set: () => void; badge?: string; hide?: boolean };
    const CHIPS = ([
        { id: 'h2h', label: `H2H vs ${p.opp.abbr}`, tab: 'sug', on: h2h, set: () => setH2h((v) => !v) },
        { id: 'home', label: 'Home games', tab: 'splits', on: venue === 'home', set: () => setVenue((v) => (v === 'home' ? 'all' : 'home')) },
        { id: 'away', label: 'Road games', tab: 'splits', on: venue === 'away', set: () => setVenue((v) => (v === 'away' ? 'all' : 'away')) },
        { id: 'dvp', label: `Def vs position (${d.label})`, badge: dvpNow ? `#${dvpNow.rank}` : undefined, tab: 'sug', on: nearDvp, set: () => setNearDvp((v) => !v), hide: !dvpNow },
        { id: 'oppd', label: `Opp ${lg.id === 'nhl' ? 'goals' : 'points'} allowed`, badge: oppRank ? `#${oppRank}` : undefined, tab: 'sug', on: nearOppD, set: () => setNearOppD((v) => !v), hide: !oppRank },
        { id: 'top', label: 'Vs tough defenses (top third)', tab: 'opp', on: oppTier === 'top', set: () => setOppTier((v) => (v === 'top' ? 'any' : 'top')) },
        { id: 'bottom', label: 'Vs soft defenses (bottom third)', tab: 'opp', on: oppTier === 'bottom', set: () => setOppTier((v) => (v === 'bottom' ? 'any' : 'bottom')) },
        { id: 'w', label: 'Team won', tab: 'splits', on: result === 'W', set: () => setResult((v) => (v === 'W' ? 'any' : 'W')) },
        { id: 'l', label: 'Team lost', tab: 'splits', on: result === 'L', set: () => setResult((v) => (v === 'L' ? 'any' : 'L')) },
        { id: 'b2b', label: 'Back-to-back', tab: lg.id === 'nfl' ? 'splits' : 'sug', on: rest === 'b2b', set: () => setRest((v) => (v === 'b2b' ? 'any' : 'b2b')), hide: lg.id === 'nfl' },
        { id: 'r1', label: '1 day of rest', tab: 'splits', on: rest === '1', set: () => setRest((v) => (v === '1' ? 'any' : '1')), hide: lg.id === 'nfl' },
        { id: 'r2', label: '2+ days of rest', tab: 'splits', on: rest === '2', set: () => setRest((v) => (v === '2' ? 'any' : '2')), hide: lg.id === 'nfl' },
        { id: 'm25', label: 'Played 25+ minutes', tab: 'sug', on: minMin === 25, set: () => setMinMin((v) => (v === 25 ? 0 : 25)), hide: lg.id !== 'nba' },
    ] as Chip[]).filter((c) => !c.hide);
    // Second line on the chart: minutes or another stat from the same box scores, or each opponent's defense rank.
    const overlayOpts = [
        ...(lg.id === 'nba' || lg.id === 'ncaab' ? [{ id: 'min', label: 'Minutes', get: (g: LogGame) => g.s.minutes ?? null }] : []),
        ...avail.filter((x) => x.id !== stat).slice(0, 6).map((x) => ({ id: `s:${x.id}`, label: x.long, get: (g: LogGame) => x.calc(g.s) ?? null })),
        ...(dvpNow ? [{ id: 'dvp', label: `Def vs position (${d.label})`, rank: true, get: (g: LogGame) => defVsPos(data.dp ?? null, d, g.opp, p.pos)?.rank ?? null }] : []),
        ...(oppRank ? [{ id: 'oppd', label: `Opp ${lg.id === 'nhl' ? 'goals' : 'points'} allowed`, rank: true, get: (g: LogGame) => data.def.get(g.opp)?.rank ?? null }] : []),
    ] as { id: string; label: string; rank?: boolean; get: (g: LogGame) => number | null | undefined }[];
    const ovSel = overlayOpts.find((o) => o.id === overlayId) ?? null;
    const overlay = useMemo(() => {
        if (!ovSel) return null;
        const vals = filtered.map((x) => { const v = ovSel.get(x.g); return v == null || !Number.isFinite(v) ? null : v; });
        const got = vals.filter((v): v is number => v != null);
        const next = ovSel.id === 'dvp' ? dvpNow?.rank ?? null : ovSel.id === 'oppd' ? oppRank ?? null : null;
        const seasonAvg = ovSel.rank ? null : avg((all ?? []).filter((g) => g.season === 'this').map((g) => ovSel.get(g)).filter((v): v is number => v != null && Number.isFinite(v)));
        const note = ovSel.rank ? `[tonight: ${next != null ? `#${next}` : '—'} · 1 allows the fewest]` : `[graph avg: ${fmt(avg(got))}${seasonAvg != null ? ` | season avg: ${fmt(seasonAvg)}` : ''}]`;
        return { label: ovSel.label, vals, next, note, rank: !!ovSel.rank };
    }, [ovSel, filtered, all, dvpNow, oppRank]);
    // What the pop-up over a bar shows: the game, the score, the box score and who sat.
    const tipFor = (g: LogGame, v: number) => {
        const margin = g.sc ? Math.abs(g.sc[0] - g.sc[1]) : null;
        const rows = [
            ...(g.s.minutes != null ? [[`Minutes`, `${fmt(g.s.minutes, 0)}'`]] : []),
            [d.long, fmt(v)],
            ...avgRow.filter((x) => x.id !== stat && x.id !== 'min').slice(0, 4).map((x) => [x.long, fmt(x.calc(g.s))]),
        ].filter((r) => r[1] !== '—');
        // Regulars only (5+ games this season), and only games after his first one, so a late signing isn't listed as sitting.
        const sat = g.season === 'this' ? mateList.filter((m) => { const s0 = playedIn.get(m.id); if (!s0 || s0.size < 5 || s0.has(g.id)) return false; const first = (data.logs[m.id] ?? []).filter((x) => x.season === 'this').map((x) => x.date).sort()[0]; return !!first && first <= g.date; })
            .map((m) => ({ m, a: avg(series((data.logs[m.id] ?? []).filter((x) => x.season === 'this' && (x.s.minutes ?? 1) > 0), d).map((x) => x.v)) }))
            .filter((x) => x.a != null).sort((x, y) => (y.a ?? 0) - (x.a ?? 0)).slice(0, 4) : [];
        return (
            <>
                <div className="px-tip__top"><b>{new Date(g.date).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit' })} {g.atVs === '@' ? '@' : 'vs'} {g.opp}</b>
                    {g.res && <span className={`px-tip__res ${g.res === 'W' ? 'w' : 'l'}`}>{g.res === 'W' ? 'Won' : 'Lost'}{margin != null ? ` by ${margin}` : ''}</span>}</div>
                {L != null && <div className="px-tip__line">Line {L}: <b className={v > L ? 'px-up' : v < L ? 'px-down' : ''}>{v > L ? 'Over' : v < L ? 'Under' : 'Push'}</b></div>}
                <dl>{rows.map(([k, val]) => <div key={k}><dt>{k}</dt><dd>{val}</dd></div>)}</dl>
                {sat.length > 0 && <><div className="px-tip__sec">Did not play [avg {d.label}]</div><ul>{sat.map(({ m, a }) => <li key={m.id}><Avatar src={m.headshot} jersey={m.jersey} color={m.color} size={22} /><span>{m.name}</span><b>({fmt(a)})</b></li>)}</ul></>}
            </>
        );
    };
    const activeChips: { key: string; label: string; off: () => void }[] = [
        ...CHIPS.filter((c) => c.on).map((c) => ({ key: c.id, label: c.label.replace(` vs ${p.opp.abbr}`, ''), off: c.set })),
        ...(dvpRange ? [{ key: 'dvpr', label: `Def vs pos #${dvpRange[0]}–#${dvpRange[1]}`, off: () => setDvpRange(null) }] : []),
        ...(maxMin ? [{ key: 'maxmin', label: `Under ${maxMin} min`, off: () => setMaxMin(0) }] : []),
        ...(minFga ? [{ key: 'fga', label: `${minFga}+ shots`, off: () => setMinFga(0) }] : []),
        ...Object.entries(mates).map(([id, w]) => ({ key: `m${id}`, label: `${w === 'with' ? 'With' : 'Without'} ${mateList.find((m) => m.id === id)?.short ?? 'teammate'}`, off: () => setMates((o) => { const c = { ...o }; delete c[id]; return c; }) })),
    ];
    const shownChips = fq.trim() ? CHIPS.filter((c) => c.label.toLowerCase().includes(fq.trim().toLowerCase())) : CHIPS.filter((c) => c.tab === ftab);
    return (
        <>
            <div className="px-stats" role="tablist" aria-label="Stat">
                {avail.map((x) => <button key={x.id} role="tab" aria-selected={x.id === stat} className={x.id === stat ? 'on' : ''} onClick={() => setStat(x.id)}>{x.long}</button>)}
            </div>
            <header className="px-head">
                <Avatar src={p.headshot} jersey={p.jersey} color={p.color} logo={p.teamLogo} size={64} />
                <div className="px-head__who">
                    <h2>{p.name} <small>{p.pos}</small> <InjTag i={injury} /></h2>
                    <p>{p.teamName} {p.home ? 'vs' : '@'} {p.opp.name} · {time(p.game.date)}</p>
                    <div className="px-linebox">
                        <button aria-label="Lower the line by a half point" onClick={() => L != null && setLine(Math.max(0, L - 0.5))}>−</button>
                        <b aria-live="polite">{L ?? '—'}</b><span>{d.label}</span>
                        <button aria-label="Raise the line by a half point" onClick={() => L != null && setLine(L + 0.5)}>+</button>
                        <small>{line != null ? <button className="pro-link" onClick={() => setLine(null)}>Reset to {bl ? 'sportsbook' : 'reference'} line</button> : bl ? `Sportsbook line · O ${odds(bl.over) || '—'} (${bl.overBook ?? ''}) · U ${odds(bl.under) || '—'}` : 'Reference line (season average)'}</small>
                    </div>
                </div>
                <div className="px-head__rate">
                    <small>Hit rate</small>
                    <b className={h?.pct == null ? '' : h.pct >= 55 ? 'up' : h.pct <= 45 ? 'down' : ''}>{h?.pct == null ? '—' : `${h.pct}%`}</b>
                    <span>{h ? `${h.over} of ${h.n} over${h.push ? `, ${h.push} on the line` : ''}` : ''}</span>
                    {bl?.over && line == null && <span>Price implies {implied(bl.over)}% over</span>}
                </div>
                <dl className="px-head__avg">
                    {avgRow.map((x) => { const v = avg(series(gamesIn, x).map((y) => y.v)); return <div key={x.id}><dt>{x.label}</dt><dd>{fmt(v)}</dd></div>; })}
                </dl>
                <div className="px-head__act">
                    <Star on={favs.includes(p.id)} onClick={() => fav(p.id)} name={p.name} />
                    {L != null && <button className={`pro-btn ${on ? '' : 'ghost'}`} aria-pressed={on} onClick={() => toggle({ id: pid, label: `${p.short} over ${L} ${d.long}`, sub: `${p.team} ${p.home ? 'vs' : '@'} ${p.opp.abbr} · ${h?.pct ?? '—'}% over (${h?.n ?? 0} games)` })}>{on ? '✓ In Pick Builder' : '+ Pick Builder'}</button>}
                    <button className="pro-btn ghost" onClick={() => openPlayer(p.id, p.game, stat, L ?? undefined)}>Full player page</button>
                </div>
                <button className={`px-fbtn ${showFilters ? 'on' : ''}`} aria-expanded={showFilters} aria-controls="px-filters" onClick={() => setShowFilters((v) => !v)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>
                    Filters{activeCount ? <b>{activeCount}</b> : null}
                </button>
            </header>
            {lg.id === 'nfl' && <NflStrip game={p.game} players={data.players ?? []} inj={data.inj} />}
            <div className={`px-chartwrap ${showFilters ? 'with-f' : ''}`}>
                <div className="px-chartcard">
                    {err && <div className="pro-empty">This player's game log didn't load ({err}).</div>}
                    {!all && !err && <div className="pro-empty" role="status"><span className="pro-spin" />Reading the game log…</div>}
                    <div className="px-chartbar">
                        {activeChips.length > 0 && <div className="px-active" role="group" aria-label="Filters that are on">
                            <span className="px-active__n" aria-hidden="true">⚲<b>{activeChips.length}</b></span>
                            {activeChips.map((c) => <button key={c.key} className="px-active__chip" onClick={c.off} aria-label={`Remove filter: ${c.label}`}>{c.label}<span aria-hidden="true">×</span></button>)}
                        </div>}
                        {overlayOpts.length > 0 && <label className="px-ovsel"><span>Second line</span><select value={overlayId} onChange={(e) => setOverlayId(e.target.value)}><option value="none">None</option>{overlayOpts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>}
                    </div>
                    {all && filtered.length > 0 && <Chart lg={lg.id} xs={filtered} line={L} next={`${p.home ? 'vs' : '@'} ${p.opp.abbr}`} nextAbbr={p.opp.abbr} label={d.long} tall={showFilters} onLine={(v) => setLine(v)} overlay={overlay} tip={tipFor} />}
                    {all && !filtered.length && <div className="px-nomatch"><p>No games match your filters</p>{activeCount > 0 && <button className="pro-btn ghost" onClick={clearAll}>Clear filters</button>}</div>}
                </div>
                {showFilters && (
                    <aside className="px-filters" id="px-filters" aria-label="Filters">
                        <div className="px-fhead"><h3>Filters</h3>{activeCount > 0 && <button className="pro-link" onClick={clearAll}>Clear {activeCount}</button>}<button className="px-x" aria-label="Close filters" onClick={() => setShowFilters(false)}>×</button></div>
                        <div className="px-frow"><span>Season</span><div className="px-chips">
                            {seasonLabel('last') && <button aria-pressed={season === 'last'} className={season === 'last' ? 'on' : ''} onClick={() => setSeason('last')}>{seasonLabel('last')}</button>}
                            <button aria-pressed={season === 'this'} className={season === 'this' ? 'on' : ''} onClick={() => setSeason('this')}>{seasonLabel('this') ?? 'This'}</button>
                            <button aria-pressed={season === 'both'} className={season === 'both' ? 'on' : ''} onClick={() => setSeason('both')}>All</button>
                        </div></div>
                        <div className="px-frow"><span>Games</span><div className="px-chips">
                            {[10, 20].map((k) => <button key={k} aria-pressed={n === k} className={n === k ? 'on' : ''} onClick={() => setN(k)}>{k}</button>)}
                            <button aria-pressed={n === 0} className={n === 0 ? 'on' : ''} onClick={() => setN(0)}>Max</button>
                            <span className="px-step" role="group" aria-label="Number of games">
                                <button aria-label="One game fewer" onClick={() => setN((v) => Math.max(1, (v || filtered.length) - 1))}>−</button>
                                <b aria-live="polite">{n || filtered.length}</b>
                                <button aria-label="One game more" onClick={() => setN((v) => Math.min(200, (v || filtered.length) + 1))}>+</button>
                            </span>
                        </div></div>
                        <label className="px-search"><span className="sr-only">Search filters</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z" /></svg><input value={fq} onChange={(e) => setFq(e.target.value)} placeholder="Search filters…" /></label>
                        {!fq && <div className="px-ftabs" role="tablist" aria-label="Filter groups">
                            {([['sug', 'Suggested'], ['opp', 'Opp rankings'], ['splits', 'Splits'], ['stats', 'Stats']] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={ftab === id} className={ftab === id ? 'on' : ''} onClick={() => setFtab(id)}>{label}</button>)}
                        </div>}
                        {(fq || ftab !== 'stats') && <div className="px-fchips">
                            {shownChips.map((c) => <button key={c.id} aria-pressed={c.on} className={c.on ? 'on' : ''} onClick={c.set}>{c.label}{c.badge && <em>{c.badge}</em>}</button>)}
                            {!shownChips.length && <p className="pro-muted">No filters match.</p>}
                        </div>}
                        {!fq && ftab === 'opp' && dvpNow && (() => {
                            const N = dvpNow.n, [lo, hi] = dvpRange ?? [1, N];
                            const set = (a: number, b: number) => { const x = Math.max(1, Math.min(a, b)), y = Math.min(N, Math.max(a, b)); setDvpRange(x === 1 && y === N ? null : [x, y]); };
                            return (
                                <fieldset className="px-range">
                                    <legend>Opponent def vs position ({d.label}) rank</legend>
                                    <div className="px-range__vals"><b>#{lo}</b><span>tonight #{dvpNow.rank}</span><b>#{hi}</b></div>
                                    <div className="px-range__track" style={{ ['--a' as string]: `${((lo - 1) / (N - 1)) * 100}%`, ['--b' as string]: `${((hi - 1) / (N - 1)) * 100}%` }}>
                                        <input type="range" min={1} max={N} value={lo} aria-label="Lowest rank" onChange={(e) => set(Number(e.target.value), hi)} />
                                        <input type="range" min={1} max={N} value={hi} aria-label="Highest rank" onChange={(e) => set(lo, Number(e.target.value))} />
                                    </div>
                                    <div className="px-chips">
                                        <button aria-pressed={lo === 1 && hi === Math.round(N / 3)} onClick={() => set(1, Math.round(N / 3))}>Challenging</button>
                                        <button aria-pressed={lo === N - Math.round(N / 3) + 1 && hi === N} onClick={() => set(N - Math.round(N / 3) + 1, N)}>Favorable</button>
                                        {dvpRange && <button onClick={() => setDvpRange(null)}>Any</button>}
                                    </div>
                                </fieldset>
                            );
                        })()}
                        {!fq && ftab === 'opp' && <p className="pro-muted">"Def vs position" and "Opp points allowed" keep only games against defenses ranked within 5 places of tonight's opponent.</p>}
                        {!fq && ftab === 'stats' && (lg.id === 'nba' ? <div className="px-fstats">
                            <label className="px-sel"><span>Minutes at least</span><select value={minMin} onChange={(e) => setMinMin(Number(e.target.value))}>{[0, 15, 20, 25, 30, 35].map((m) => <option key={m} value={m}>{m ? `${m} min` : 'Any'}</option>)}</select></label>
                            <label className="px-sel"><span>Minutes at most</span><select value={maxMin} onChange={(e) => setMaxMin(Number(e.target.value))}>{[0, 20, 25, 30, 35, 40].map((m) => <option key={m} value={m}>{m ? `${m} min` : 'Any'}</option>)}</select></label>
                            <label className="px-sel"><span>Shots at least</span><select value={minFga} onChange={(e) => setMinFga(Number(e.target.value))}>{[0, 5, 10, 15, 20].map((m) => <option key={m} value={m}>{m ? `${m} FGA` : 'Any'}</option>)}</select></label>
                        </div> : <p className="pro-muted">Minute and shot filters are for the NBA.</p>)}
                        <div className="px-mates2">
                            <div className="px-fhead"><h4>Teammates</h4>{anyMate && <button className="pro-link" onClick={() => setMates({})}>All</button>}</div>
                            {mateList.length ? <div className="px-matecards">{mateList.map((m) => ({ m, imp: mateImpact(m) })).sort((a, b) => Math.abs(b.imp?.diff ?? 0) - Math.abs(a.imp?.diff ?? 0)).slice(0, 14).map(({ m, imp }) => {
                                const v = mates[m.id]; const next = !v ? 'without' : v === 'without' ? 'with' : undefined;
                                const inj = data.inj.get(m.id) ?? m.injury;
                                return (
                                    <button key={m.id} className={`px-matecard ${v ?? ''}`} aria-pressed={!!v} onClick={() => setMates((o) => { const c = { ...o }; if (next) c[m.id] = next; else delete c[m.id]; return c; })}
                                        title={imp ? `${p.short} averages ${fmt(Math.abs(imp.diff))} ${imp.diff >= 0 ? 'more' : 'less'} in the ${imp.wo} games ${m.short} sat` : 'He has not missed a game this season'}>
                                        <Avatar src={m.headshot} jersey={m.jersey} color={m.color} size={34} />
                                        {inj && <span className={`px-inj ${OUT.test(inj.status) ? 'out' : 'q'}`}>{inj.status.replace(/injured reserve/i, 'IR').slice(0, 5)}</span>}
                                        <b>{m.short}</b>
                                        <small className={imp ? (imp.diff >= 0 ? 'px-up' : 'px-down') : ''}>{imp ? `${imp.diff >= 0 ? '+' : ''}${fmt(imp.diff)}` : '—'}</small>
                                        <i>{v === 'without' ? 'Without' : v === 'with' ? 'With' : 'Any'}</i>
                                    </button>
                                );
                            })}</div> : <p className="pro-muted">Teammates' game logs are still loading.</p>}
                            <p className="px-legend">The number is how much {p.short}'s {d.long.toLowerCase()} average changes in games that teammate sat. Tap a card for Without, again for With.{anyMate ? ' Teammate filters use this season only.' : ''}</p>
                        </div>
                    </aside>
                )}
            </div>
            <div className="px-panels">
                <Lineups lg={lg} p={p} d={d} all={all} players={data.players ?? []} logs={data.logs} inj={data.inj} line={L} oppDef={oppd ?? null} defCount={data.def.size} />
                {lg.id === 'nfl' && <NflPanels lg={lg} p={p} d={d} all={all} />}
                {lg.id === 'nba' && <ShotPanels lg={lg} d={d} log={all} p={{ id: p.id, short: p.short, pos: p.pos, teamAbbr: p.team, oppId: p.opp.id, oppAbbr: p.opp.abbr, oppName: p.opp.name }} />}
                {lg.id !== 'nfl' && <section className="px-card">
                    <h3>Opponent defense</h3>
                    {oppd ? <dl className="px-kv">
                        <div><dt>{p.opp.name} allow</dt><dd>{oppd.allowed.toFixed(1)} {lg.id === 'nhl' ? 'goals' : 'points'} a game</dd></div>
                        <div><dt>Rank</dt><dd><Rank d={oppd} n={data.def.size} /> of {data.def.size} (1 allows the fewest)</dd></div>
                        <div><dt>Record</dt><dd>{oppd.record || '—'}{oppd.last10 ? ` · last 10: ${oppd.last10}` : ''}</dd></div>
                        <div><dt>{p.short} vs {p.opp.abbr}</dt><dd>{(() => { const v = series((all ?? []).filter((g) => g.opp === p.opp.abbr), d).map((x) => x.v); const hh = L == null ? null : hits(v, L); return v.length ? `${fmt(avg(v))} avg in ${v.length} games (both seasons)${hh?.pct != null ? `, ${hh.over}/${hh.n} over` : ''}` : 'No games against them in two seasons'; })()}</dd></div>
                    </dl> : <p className="pro-muted">The standings didn't load.</p>}
                </section>}
                {lg.id === 'nfl' ? <NflVsPanels lg={lg} p={p} d={d} /> : <InjuryPanel game={p.game} players={data.players ?? []} inj={data.inj} />}
                <GameLog xs={series((all ?? []), d).slice(-25).reverse()} line={L} lg={lg} />
            </div>
        </>
    );
}

/** Team logo from ESPN's public logo images, by the feed's team code (the same code the game log uses). */
const teamLogo = (lg: string, abbr: string) => `https://a.espncdn.com/i/teamlogos/${lg}/500/${abbr.toLowerCase()}.png`;
function Logo({ lg, abbr, x, y, size }: { lg: string; abbr: string; x: number; y: number; size: number }) {
    const [bad, setBad] = useState(false);
    if (bad || !abbr) return null;
    return <image href={teamLogo(lg, abbr)} x={x} y={y} width={size} height={size} preserveAspectRatio="xMidYMid meet" onError={() => setBad(true)}><title>{abbr}</title></image>;
}
export interface Overlay { label: string; vals: (number | null)[]; next?: number | null; note: string; rank?: boolean }
function Chart({ lg, xs, line, next, nextAbbr, label, tall, onLine, overlay, tip }: { tall?: boolean; lg: string; xs: { g: LogGame; v: number }[]; line: number | null; next: string; nextAbbr: string; label: string; onLine?: (v: number) => void; overlay?: Overlay | null; tip?: (g: LogGame, v: number) => React.ReactNode }) {
    const [hover, setHover] = useState<{ i: number; left: number } | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => { ref.current?.scrollTo({ left: ref.current.scrollWidth }); }, [xs.length]);
    // While the line handle is dragged the scale stays put, so the bars don't jump under the pointer.
    const [frozen, setFrozen] = useState<number | null>(null);
    const max = frozen ?? Math.max(1, ...xs.map((x) => x.v), line ?? 0) * 1.12;
    const X0 = 66, bw = 34, gap = 8, h = tall ? 390 : 260, w = (xs.length + 1) * (bw + gap) + X0 + (overlay ? 44 : 0);
    const y = (v: number) => h - 28 - (v / max) * (h - 56);
    // Second line (minutes, a defense rank…) on its own scale, read on the right.
    const ov = (() => {
        if (!overlay) return null;
        const all = [...overlay.vals, overlay.next ?? null].filter((v): v is number => v != null && Number.isFinite(v));
        if (!all.length) return null;
        let lo = Math.min(...all), hi = Math.max(...all); if (hi === lo) { lo -= 1; hi += 1; }
        const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
        const top = 18, bot = h - 40;
        // A rank reads best with #1 (the toughest) at the bottom, like the bars.
        const yv = (v: number) => (overlay.rank ? top + ((v - lo) / (hi - lo)) * (bot - top) : bot - ((v - lo) / (hi - lo)) * (bot - top));
        const pts = overlay.vals.map((v, i) => (v == null ? null : [X0 + i * (bw + gap) + bw / 2, yv(v)] as [number, number]));
        if (overlay.next != null) pts.push([X0 + xs.length * (bw + gap) + bw / 2, yv(overlay.next)]);
        // Smooth curve through the points (Catmull-Rom as Bézier), broken where a game has no value.
        const runs: [number, number][][] = []; let cur: [number, number][] = [];
        for (const q of pts) { if (q) cur.push(q); else if (cur.length) { runs.push(cur); cur = []; } } if (cur.length) runs.push(cur);
        const path = runs.map((r) => r.map((q, i) => {
            if (i === 0) return `M${q[0]},${q[1]}`;
            const p0 = r[i - 2] ?? r[i - 1], p1 = r[i - 1], p3 = r[i + 1] ?? q;
            const c1 = [p1[0] + (q[0] - p0[0]) / 6, p1[1] + (q[1] - p0[1]) / 6], c2 = [q[0] - (p3[0] - p1[0]) / 6, q[1] - (p3[1] - p1[1]) / 6];
            return `C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${q[0]},${q[1]}`;
        }).join(' ')).join(' ');
        const ticks = [lo + pad, (lo + hi) / 2, hi - pad].map((v) => ({ v, y: yv(v) }));
        return { path, pts: pts.filter(Boolean) as [number, number][], ticks };
    })();
    const show = (i: number) => { const sl = ref.current?.scrollLeft ?? 0, cw = ref.current?.clientWidth ?? 600; const x = X0 + i * (bw + gap) - sl; setHover({ i, left: x + bw + 230 > cw ? Math.max(0, x - 228) : x + bw + 8 }); };
    const toValue = (clientY: number) => {
        const top = ref.current?.getBoundingClientRect().top ?? 0;
        const v = ((h - 28 - (clientY - top)) / (h - 56)) * max;
        return Math.max(0, Math.min(Math.floor(max * 2) / 2, Math.round(v * 2) / 2));
    };
    const drag = (e: React.PointerEvent<HTMLButtonElement>) => {
        if (!onLine) return;
        e.preventDefault();
        const el = e.currentTarget; el.setPointerCapture(e.pointerId); setFrozen(max);
        const move = (ev: PointerEvent) => onLine(toValue(ev.clientY));
        const up = () => { setFrozen(null); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
        el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    };
    const key = (e: React.KeyboardEvent) => {
        if (!onLine || line == null) return;
        const step = e.shiftKey ? 5 : 0.5;
        if (e.key === 'ArrowUp') { e.preventDefault(); onLine(line + step); }
        if (e.key === 'ArrowDown') { e.preventDefault(); onLine(Math.max(0, line - step)); }
    };
    return (
        <div className="px-chartbox">
        {line != null && onLine && (
            <button type="button" className="px-linehandle" style={{ top: y(line) }} onPointerDown={drag} onKeyDown={key}
                aria-label={`Line ${line}. Drag up or down, or use the arrow keys, to move it`}>
                <i aria-hidden="true">▲</i><b>{line}</b><i aria-hidden="true">▼</i>
            </button>
        )}
        {hover && tip && xs[hover.i] && <div className="px-tip" style={{ left: hover.left }} role="status">{tip(xs[hover.i].g, xs[hover.i].v)}</div>}
        <div className="px-chart" ref={ref} onMouseLeave={() => setHover(null)} role="group" aria-label={`${label}, ${xs.length} games${line != null ? `, ${xs.filter((x) => x.v > line).length} over ${line}` : ''}`}>
            <svg width={w} height={h + 50} viewBox={`0 0 ${w} ${h + 50}`}>
                {[0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1={40} x2={w} y1={y(max * t / 1.12)} y2={y(max * t / 1.12)} className="grid" />)}
                {[0.5, 1].map((t) => <text key={t} x={34} y={y(max * t / 1.12) + 4} textAnchor="end" className="ax">{Math.round(max * t / 1.12)}</text>)}
                {xs.map((x, i) => {
                    const cx = X0 + i * (bw + gap); const top = y(x.v); const cls = line == null ? '' : x.v > line ? 'y' : x.v < line ? 'n' : 'p';
                    return (
                        <g key={x.g.id + i} className="px-barg" tabIndex={tip ? 0 : undefined} onMouseEnter={() => tip && show(i)} onFocus={() => tip && show(i)} onBlur={() => setHover(null)} onClick={() => tip && (hover?.i === i ? setHover(null) : show(i))}
                            aria-label={`${day(x.g.date)} ${x.g.atVs} ${x.g.opp}: ${fmt(x.v)}`}>
                            <rect x={cx} y={top} width={bw} height={Math.max(2, h - 28 - top)} rx={5} className={`bar ${cls}`}><title>{`${day(x.g.date)} ${x.g.atVs} ${x.g.opp}: ${x.v}`}</title></rect>
                            <text x={cx + bw / 2} y={h - 34} textAnchor="middle" className="val">{fmt(x.v)}</text>
                            <Logo lg={lg} abbr={x.g.opp} x={cx + (bw - 24) / 2} y={h - 24} size={24} />
                            <text x={cx + bw / 2} y={h + 14} textAnchor="middle" className="opp">{x.g.atVs === '@' ? '@' : ''}{x.g.opp}</text>
                            <text x={cx + bw / 2} y={h + 28} textAnchor="middle" className="dt">{day(x.g.date)}</text>
                            {x.g.season === 'last' && <text x={cx + bw / 2} y={h + 42} textAnchor="middle" className="dt">last szn</text>}
                        </g>
                    );
                })}
                <g>
                    <rect x={X0 + xs.length * (bw + gap)} y={y(line ?? 0) - 1} width={bw} height={Math.max(2, h - 28 - y(line ?? 0))} rx={5} className="bar next" />
                    <text x={X0 + xs.length * (bw + gap) + bw / 2} y={h - 34} textAnchor="middle" className="val">?</text>
                    <Logo lg={lg} abbr={nextAbbr} x={X0 + xs.length * (bw + gap) + (bw - 24) / 2} y={h - 24} size={24} />
                    <text x={X0 + xs.length * (bw + gap) + bw / 2} y={h + 14} textAnchor="middle" className="opp">{next}</text>
                </g>
                {ov && <g className="ov" aria-hidden="true">
                    <path d={ov.path} className="ovl" />
                    {ov.pts.map(([cx, cy], k) => <circle key={k} cx={cx} cy={cy} r={3.5} className="ovd" />)}
                    {ov.ticks.map((t, k) => <text key={k} x={w - 4} y={t.y + 4} textAnchor="end" className="ovt">{overlay!.rank ? `#${Math.round(t.v)}` : fmt(t.v, 0)}</text>)}
                </g>}
                {line != null && <><line x1={40} x2={w} y1={y(line)} y2={y(line)} className="ln" />{!onLine && <text x={4} y={y(line) + 4} className="lnl">{line}</text>}</>}
            </svg>
        </div>
        <div className="px-legend2" aria-hidden="true"><span><i className="lk" />Line</span>{overlay && <span><i className="ok" />{overlay.label.toUpperCase()} {overlay.note}</span>}</div>
        </div>
    );
}

function InjuryPanel({ game, players, inj, wide }: { game: Game; players: SlatePlayer[]; inj: Map<string, Injury>; wide?: boolean }) {
    const list = players.filter((x) => x.game.id === game.id && (inj.get(x.id) ?? x.injury)).map((x) => ({ x, i: inj.get(x.id) ?? x.injury! }));
    return (
        <section className={`px-card${wide ? ' px-wide2 px-injwide' : ''}`}>
            <h3>Injury report <small>{game.away.abbr} @ {game.home.abbr}</small></h3>
            {list.length ? <ul className="px-injlist">{list.map(({ x, i }) => <li key={x.id}><span><b>{x.short}</b><small>{x.team} · {x.pos}</small></span><InjTag i={i} />{i.note && <p>{i.note}</p>}</li>)}</ul>
                : <p className="pro-muted">No one listed for this game in the feed's injury report.</p>}
        </section>
    );
}

function GameLog({ xs, line, lg }: { xs: { g: LogGame; v: number }[]; line: number | null; lg: League }) {
    return (
        <section className="px-card px-log">
            <h3>Game log <small>last {xs.length} games</small></h3>
            <table className="px-mini"><thead><tr><th scope="col">Date</th><th scope="col">Opp</th><th scope="col">Result</th>{lg.id === 'nba' && <th scope="col">Min</th>}<th scope="col">vs line</th></tr></thead>
                <tbody>{xs.map((x) => <tr key={x.g.id}><td>{day(x.g.date)}{x.g.season === 'last' ? <small> last szn</small> : null}</td><td>{x.g.atVs} {x.g.opp}</td><td className="num"><b>{fmt(x.v)}</b></td>{lg.id === 'nba' && <td className="num">{fmt(x.g.s.minutes, 0)}</td>}<td>{line == null ? '—' : x.v > line ? <span className="px-up">Over</span> : x.v < line ? <span className="px-down">Under</span> : 'Push'}</td></tr>)}</tbody>
            </table>
        </section>
    );
}
