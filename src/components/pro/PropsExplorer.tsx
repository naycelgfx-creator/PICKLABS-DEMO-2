/*
 * Props Explorer: a dense props table for the whole slate, and Explore mode (games rail, big game-by-game chart,
 * filters that recompute the hit rate, teammate on/off splits, opponent defense, injuries and the game log).
 * NBA, NFL and NHL, from each player's real game log. Lines come from prices the visitor imported (or loaded with
 * their own odds key in the Market Scanner); without them the table shows a reference line (the player's season
 * average, rounded to a half point) and says so.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { normName, type League, type Game, type MyPick } from './data';
import type { LogGame, StatDef } from './research';
import { scoped } from '../../lib/profile';
import { Avatar } from './PlayerView';
import { fmt as fmtOdds } from './engine/math';
import {
    loadSlate, loadTeam, loadInjuries, loadDefense, thisSeason, bothSeasons, importedLines, statDefs, series, hits, avg, streakOf, refLine, implied,
    type RosterPlayer, type Defense, type Injury, type BookLine, type Slate,
} from './explorer';
import { ShotPanels } from './ShotPanels';
import './explorer.css';

type Open = (id: string, game?: Game, stat?: string, line?: number) => void;
interface Props { lg: League; has: (id: string) => boolean; toggle: (p: MyPick) => void; openPlayer: Open }
interface SlatePlayer extends RosterPlayer { game: Game; opp: Game['home']; home: boolean }
type Win = 'l5' | 'l10' | 'l20' | 'szn';
const WIN: { id: Win; label: string; n?: number }[] = [{ id: 'l5', label: 'L5', n: 5 }, { id: 'l10', label: 'L10', n: 10 }, { id: 'l20', label: 'L20', n: 20 }, { id: 'szn', label: 'Season' }];
type SortKey = 'player' | 'line' | 'avg' | 'l5' | 'l10' | 'l20' | 'szn' | 'h2h' | 'oppd' | 'streak';
interface Filters { minHit: number; oppD: 'any' | 'soft' | 'tough'; bookOnly: boolean; favOnly: boolean; hideOut: boolean; minGames: number }
const FILTERS0: Filters = { minHit: 0, oppD: 'any', bookOnly: false, favOnly: false, hideOut: true, minGames: 5 };
const PAGE = 20;
const OUT = /^(out|injured reserve|doubtful)/i;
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
    const [err, setErr] = useState('');
    const [at, setAt] = useState(0);
    useEffect(() => {
        let live = true; setSlate(null); setPlayers(null); setLogs({}); setErr('');
        const d = new Date(); d.setDate(d.getDate() + when);
        void loadInjuries(lg).then((m) => live && setInj(m));
        void loadDefense(lg).then((m) => live && setDef(m));
        void importedLines(lg).then((b) => live && setBook(b));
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
    return { slate, players, logs, inj, def, book, err, at };
}

/* ---------- One row's numbers ---------- */
interface Row {
    p: SlatePlayer; loaded: boolean; xs: { g: LogGame; v: number }[]; line: number | null; src: 'book' | 'ref' | null; bl?: BookLine;
    avg: number | null; l5: number | null; l10: number | null; l20: number | null; szn: number | null; h2h: { pct: number | null; over: number; n: number } | null;
    oppd: Defense | null; streak: { over: boolean; n: number } | null; injury?: Injury;
}
function makeRow(p: SlatePlayer, log: LogGame[] | null | undefined, d: StatDef, book: Map<string, BookLine> | undefined, def: Map<string, Defense>, inj: Map<string, Injury>, win: Win, stat: string): Row {
    const injury = inj.get(p.id) ?? p.injury;
    const oppd = def.get(p.opp.abbr) ?? null;
    if (!log) return { p, loaded: log !== undefined, xs: [], line: null, src: null, avg: null, l5: null, l10: null, l20: null, szn: null, h2h: null, oppd, streak: null, injury };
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
        oppd, streak: line == null ? null : streakOf(vals, line), injury,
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
const InjTag = ({ i }: { i?: Injury }) => i ? <span className={`px-inj ${OUT.test(i.status) ? 'out' : 'q'}`} title={i.note || i.status}>{i.status.replace(/injured reserve/i, 'IR')}</span> : null;
const Star = ({ on, onClick, name }: { on: boolean; onClick: () => void; name: string }) => (
    <button className={`px-star ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Remove ${name} from favorites` : `Add ${name} to favorites`} onClick={onClick}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z" /></svg>
    </button>
);

/* ---------- Main ---------- */
export function PropsExplorer({ lg, has, toggle, openPlayer }: Props) {
    const defs = statDefs(lg);
    const [mode, setModeRaw] = useState<'board' | 'explore'>(() => (sessionStorage.getItem('pl_px_mode') === 'explore' ? 'explore' : 'board'));
    const setMode = (m: 'board' | 'explore') => { setModeRaw(m); try { sessionStorage.setItem('pl_px_mode', m); } catch { /* storage blocked */ } };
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
                </div>
                <div className="px-seg" role="group" aria-label="Day">
                    <button aria-pressed={when === 0} className={when === 0 ? 'on' : ''} onClick={() => setWhen(0)}>Today</button>
                    <button aria-pressed={when === 1} className={when === 1 ? 'on' : ''} onClick={() => setWhen(1)}>Tomorrow</button>
                </div>
                <LineSource book={data.book} />
            </div>
            {data.err && <div className="pro-empty">The schedule didn't load ({data.err}). Try again in a minute.</div>}
            {!data.err && data.slate && !data.slate.games.length && <div className="pro-empty">No {lg.label} games left {when === 0 ? 'today' : 'tomorrow'}. {when === 0 && <button className="pro-link" onClick={() => setWhen(1)}>See tomorrow</button>}</div>}
            {mode === 'board'
                ? <Board lg={lg} d={d} defs={defs} stat={stat} setStat={setStat} data={data} favs={favs} fav={fav} has={has} toggle={toggle} explore={explore} />
                : <Explore lg={lg} d={d} defs={defs} stat={stat} setStat={setStat} data={data} focus={focus} setFocus={setFocus} favs={favs} fav={fav} has={has} toggle={toggle} openPlayer={openPlayer} />}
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
    const rows = useMemo(() => (data.players ?? []).map((p) => makeRow(p, data.logs[p.id], d, data.book?.lines, data.def, data.inj, win, stat)), [data.players, data.logs, d, data.book, data.def, data.inj, win, stat]);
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
            {data.players && (
                <div className="px-table" role="region" aria-label={`${d.long} props`} tabIndex={0}>
                    <table>
                        <thead><tr>
                            <th scope="col" className="c-n">#</th>
                            {head('player', 'Player')}
                            {head('line', 'Line', 'Sportsbook line from your imported prices, or the reference line (season average)')}
                            <th scope="col">Last 10</th>
                            {head('avg', `Avg ${WIN.find((w) => w.id === win)!.label}`)}
                            {head('l5', 'L5')}{head('l10', 'L10')}{head('l20', 'L20')}{head('szn', 'Season')}
                            {head('h2h', 'H2H', 'Hit rate against this opponent this season')}
                            {head('oppd', 'Opp D', 'Opponent rank by points allowed a game: 1 allows the fewest, the highest number allows the most')}
                            {head('streak', 'Streak')}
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
                                        <td className="c-line">{r.line == null ? '—' : (
                                            <span className={`px-line ${r.src}`}>
                                                <b>{r.line}</b>
                                                {r.src === 'book' && r.bl ? <small>O {odds(r.bl.over) || '—'} · U {odds(r.bl.under) || '—'}</small> : <small>ref</small>}
                                            </span>
                                        )}</td>
                                        <td>{r.loaded ? <Spark xs={r.xs.map((x) => x.v)} line={r.line} /> : <span className="px-load" />}</td>
                                        <td className="num">{fmt(r.avg)}</td>
                                        <td><Hit v={r.l5} /></td><td><Hit v={r.l10} /></td><td><Hit v={r.l20} /></td><td><Hit v={r.szn} /></td>
                                        <td>{r.h2h ? <Hit v={r.h2h.pct} sub={`${r.h2h.over}/${r.h2h.n}`} /> : <span className="px-hit na">—</span>}</td>
                                        <td><Rank d={r.oppd} n={nTeams} /></td>
                                        <td className="num">{r.streak ? <span className={r.streak.over ? 'px-up' : 'px-down'}>{r.streak.n} {r.streak.over ? 'over' : 'under'}</span> : '—'}</td>
                                        <td><div className="c-act">
                                            <Star on={favs.includes(r.p.id)} onClick={() => fav(r.p.id)} name={r.p.name} />
                                            {r.line != null && <button className={`px-add ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Remove ${r.p.short} ${d.long} from Pick Builder` : `Add ${r.p.short} over ${r.line} ${d.long} to Pick Builder`}
                                                onClick={() => toggle({ id: pid, label: `${r.p.short} over ${r.line} ${d.long}`, sub: `${r.p.team} ${r.p.home ? 'vs' : '@'} ${r.p.opp.abbr} · L10 ${r.l10 ?? '—'}% · ${r.src === 'book' ? 'sportsbook line' : 'reference line'}` })}>{on ? '✓' : '+'}</button>}
                                        </div></td>
                                    </tr>
                                );
                            })}
                            {!view.length && <tr><td colSpan={13} className="px-none">{loaded ? 'No players match these filters.' : 'Reading game logs…'}</td></tr>}
                        </tbody>
                    </table>
                </div>
            )}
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
                        const r = makeRow(x, data.logs[x.id], d, data.book?.lines, data.def, data.inj, 'l10', stat);
                        return (
                            <li key={x.id}><button className={x.id === p?.id ? 'on' : ''} aria-current={x.id === p?.id ? 'true' : undefined} onClick={() => { setFocus(x.id); window.scrollTo(0, 0); }}>
                                <Avatar src={x.headshot} jersey={x.jersey} color={x.color} size={34} />
                                <span><b>{x.short}</b><small>{x.team} · {x.pos}{r.injury ? ` · ${r.injury.status}` : ''}</small></span>
                                <span className="px-plist__r">{r.line != null ? <><b>{r.line}</b><Hit v={r.l10} /></> : r.loaded ? '—' : <span className="px-load" />}</span>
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
    const [n, setN] = useState<number | 0>(20);
    const [venue, setVenue] = useState<Venue>('all');
    const [h2h, setH2h] = useState(false);
    const [minMin, setMinMin] = useState(0);
    const [mates, setMates] = useState<Record<string, 'with' | 'without'>>({});
    const [showFilters, setShowFilters] = useState(true);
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
        for (const [id, want] of Object.entries(mates)) { const s = playedIn.get(id); if (s) gs = gs.filter((g) => s.has(g.id) === (want === 'with')); }
        const xs = series(gs, d);
        return n ? xs.slice(-n) : xs;
    }, [all, season, anyMate, venue, h2h, minMin, mates, playedIn, d, n, p.opp.abbr, lg.id]);
    const vals = filtered.map((x) => x.v);
    const h = L == null ? null : hits(vals, L);
    const oppd = data.def.get(p.opp.abbr);
    const injury = data.inj.get(p.id) ?? p.injury;
    const pid = `px-${lg.id}-${p.id}-${stat}`; const on = has(pid);
    const avail = defs.filter((x) => series((all ?? []).filter((g) => g.season === 'this'), x).some((y) => y.v > 0));
    const avgRow = (lg.id === 'nba' ? [...avail.slice(0, 4), { id: 'min', label: 'MIN', long: 'Minutes', calc: (s: Record<string, number>) => s.minutes }, { id: 'fga', label: 'FGA', long: 'Shots', calc: (s: Record<string, number>) => s.fieldGoalsAttempted }] as StatDef[] : avail.slice(0, 6));
    const gamesIn = filtered.map((x) => x.g);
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
                    <button className="pro-btn ghost" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>Filters</button>
                </div>
            </header>
            <div className={`px-chartwrap ${showFilters ? 'with-f' : ''}`}>
                <div className="px-chartcard">
                    {err && <div className="pro-empty">This player's game log didn't load ({err}).</div>}
                    {!all && !err && <div className="pro-empty" role="status"><span className="pro-spin" />Reading the game log…</div>}
                    {all && <Chart lg={lg.id} xs={filtered} line={L} next={`${p.home ? 'vs' : '@'} ${p.opp.abbr}`} nextAbbr={p.opp.abbr} label={d.long} />}
                    {all && !filtered.length && <p className="pro-note">No games match these filters.</p>}
                </div>
                {showFilters && (
                    <aside className="px-filters" aria-label="Filters">
                        <h3>Filters</h3>
                        <fieldset><legend>Season</legend><div className="px-seg sm">{(['this', 'last', 'both'] as Season[]).map((s) => <button key={s} aria-pressed={season === s} className={season === s ? 'on' : ''} onClick={() => setSeason(s)}>{s === 'this' ? 'This' : s === 'last' ? 'Last' : 'Both'}</button>)}</div></fieldset>
                        <fieldset><legend>Games</legend><div className="px-seg sm">{[5, 10, 20, 0].map((k) => <button key={k} aria-pressed={n === k} className={n === k ? 'on' : ''} onClick={() => setN(k)}>{k ? `L${k}` : 'All'}</button>)}</div></fieldset>
                        <fieldset><legend>Venue</legend><div className="px-seg sm">{(['all', 'home', 'away'] as Venue[]).map((v) => <button key={v} aria-pressed={venue === v} className={venue === v ? 'on' : ''} onClick={() => setVenue(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div></fieldset>
                        <label className="px-check"><input type="checkbox" checked={h2h} onChange={(e) => setH2h(e.target.checked)} /> Only vs {p.opp.abbr}</label>
                        {lg.id === 'nba' && <label className="px-sel"><span>Minutes at least</span><select value={minMin} onChange={(e) => setMinMin(Number(e.target.value))}>{[0, 15, 20, 25, 30, 35].map((m) => <option key={m} value={m}>{m ? `${m} min` : 'Any'}</option>)}</select></label>}
                        <fieldset className="px-mates"><legend>Teammates</legend>
                            {mateList.length ? mateList.slice(0, 14).map((m) => {
                                const v = mates[m.id]; const set = (w?: 'with' | 'without') => setMates((o) => { const c = { ...o }; if (w) c[m.id] = w; else delete c[m.id]; return c; });
                                const missed = (all ?? []).filter((g) => g.season === 'this' && !playedIn.get(m.id)?.has(g.id)).length;
                                return (
                                    <div key={m.id} className="px-mate">
                                        <span><b>{m.short}</b><small>missed {missed} of his games{data.inj.get(m.id) ? ` · ${data.inj.get(m.id)!.status}` : ''}</small></span>
                                        <div className="px-seg xs" role="group" aria-label={`${m.short}`}>
                                            <button aria-pressed={!v} className={!v ? 'on' : ''} onClick={() => set()}>Any</button>
                                            <button aria-pressed={v === 'with'} className={v === 'with' ? 'on' : ''} onClick={() => set('with')}>With</button>
                                            <button aria-pressed={v === 'without'} className={v === 'without' ? 'on' : ''} onClick={() => set('without')}>Without</button>
                                        </div>
                                    </div>
                                );
                            }) : <p className="pro-muted">Teammates' game logs are still loading.</p>}
                            {anyMate && <p className="pro-note">Teammate filters use this season's games only.</p>}
                        </fieldset>
                    </aside>
                )}
            </div>
            <div className="px-panels">
                <Impact p={p} d={d} all={all} mates={mateList} playedIn={playedIn} line={L} />
                {lg.id === 'nba' && <ShotPanels lg={lg} d={d} log={all} p={{ id: p.id, short: p.short, pos: p.pos, teamAbbr: p.team, oppId: p.opp.id, oppAbbr: p.opp.abbr, oppName: p.opp.name }} />}
                <section className="px-card">
                    <h3>Opponent defense</h3>
                    {oppd ? <dl className="px-kv">
                        <div><dt>{p.opp.name} allow</dt><dd>{oppd.allowed.toFixed(1)} {lg.id === 'nhl' ? 'goals' : 'points'} a game</dd></div>
                        <div><dt>Rank</dt><dd><Rank d={oppd} n={data.def.size} /> of {data.def.size} (1 allows the fewest)</dd></div>
                        <div><dt>Record</dt><dd>{oppd.record || '—'}{oppd.last10 ? ` · last 10: ${oppd.last10}` : ''}</dd></div>
                        <div><dt>{p.short} vs {p.opp.abbr}</dt><dd>{(() => { const v = series((all ?? []).filter((g) => g.opp === p.opp.abbr), d).map((x) => x.v); const hh = L == null ? null : hits(v, L); return v.length ? `${fmt(avg(v))} avg in ${v.length} games (both seasons)${hh?.pct != null ? `, ${hh.over}/${hh.n} over` : ''}` : 'No games against them in two seasons'; })()}</dd></div>
                    </dl> : <p className="pro-muted">The standings didn't load.</p>}
                </section>
                <InjuryPanel game={p.game} players={data.players ?? []} inj={data.inj} />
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
function Chart({ lg, xs, line, next, nextAbbr, label }: { lg: string; xs: { g: LogGame; v: number }[]; line: number | null; next: string; nextAbbr: string; label: string }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => { ref.current?.scrollTo({ left: ref.current.scrollWidth }); }, [xs.length]);
    const max = Math.max(1, ...xs.map((x) => x.v), line ?? 0) * 1.12;
    const bw = 34, gap = 8, h = 260, w = (xs.length + 1) * (bw + gap) + 46;
    const y = (v: number) => h - 28 - (v / max) * (h - 56);
    return (
        <div className="px-chart" ref={ref} role="img" aria-label={`${label}, ${xs.length} games${line != null ? `, ${xs.filter((x) => x.v > line).length} over ${line}` : ''}`}>
            <svg width={w} height={h + 50} viewBox={`0 0 ${w} ${h + 50}`}>
                {[0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1={40} x2={w} y1={y(max * t / 1.12)} y2={y(max * t / 1.12)} className="grid" />)}
                {[0.5, 1].map((t) => <text key={t} x={34} y={y(max * t / 1.12) + 4} textAnchor="end" className="ax">{Math.round(max * t / 1.12)}</text>)}
                {xs.map((x, i) => {
                    const cx = 46 + i * (bw + gap); const top = y(x.v); const cls = line == null ? '' : x.v > line ? 'y' : x.v < line ? 'n' : 'p';
                    return (
                        <g key={x.g.id + i}>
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
                    <rect x={46 + xs.length * (bw + gap)} y={y(line ?? 0) - 1} width={bw} height={Math.max(2, h - 28 - y(line ?? 0))} rx={5} className="bar next" />
                    <text x={46 + xs.length * (bw + gap) + bw / 2} y={h - 34} textAnchor="middle" className="val">?</text>
                    <Logo lg={lg} abbr={nextAbbr} x={46 + xs.length * (bw + gap) + (bw - 24) / 2} y={h - 24} size={24} />
                    <text x={46 + xs.length * (bw + gap) + bw / 2} y={h + 14} textAnchor="middle" className="opp">{next}</text>
                </g>
                {line != null && <><line x1={40} x2={w} y1={y(line)} y2={y(line)} className="ln" /><text x={4} y={y(line) + 4} className="lnl">{line}</text></>}
            </svg>
        </div>
    );
}

function Impact({ p, d, all, mates, playedIn, line }: { p: SlatePlayer; d: StatDef; all: LogGame[] | null; mates: SlatePlayer[]; playedIn: Map<string, Set<string>>; line: number | null }) {
    const rows = useMemo(() => {
        const mine = series((all ?? []).filter((g) => g.season === 'this'), d);
        return mates.flatMap((m) => {
            const s = playedIn.get(m.id); if (!s) return [];
            const w = mine.filter((x) => s.has(x.g.id)).map((x) => x.v), wo = mine.filter((x) => !s.has(x.g.id)).map((x) => x.v);
            if (wo.length < 2 || w.length < 2) return [];
            const a = avg(w)!, b = avg(wo)!;
            return [{ m, w: w.length, wo: wo.length, a, b, diff: b - a, hw: line == null ? null : hits(wo, line).pct }];
        }).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, 8);
    }, [all, d, mates, playedIn, line]);
    return (
        <section className="px-card">
            <h3>Lineups &amp; impact <small>{d.long}, this season</small></h3>
            {!all ? <p className="pro-muted">Loading…</p> : rows.length ? (
                <table className="px-mini"><thead><tr><th scope="col">When this teammate sat</th><th scope="col">Games</th><th scope="col">{p.short} avg</th><th scope="col">With him</th><th scope="col">Change</th></tr></thead>
                    <tbody>{rows.map((r) => <tr key={r.m.id}><td>{r.m.short}</td><td className="num">{r.wo}</td><td className="num">{fmt(r.b)}{r.hw != null ? <small> · {r.hw}% over</small> : null}</td><td className="num">{fmt(r.a)} <small>({r.w})</small></td><td className={`num ${r.diff > 0 ? 'px-up' : 'px-down'}`}>{r.diff > 0 ? '+' : ''}{fmt(r.diff)}</td></tr>)}</tbody>
                </table>
            ) : <p className="pro-muted">No teammate has missed at least two of {p.short}'s games this season, or their logs are still loading.</p>}
        </section>
    );
}

function InjuryPanel({ game, players, inj }: { game: Game; players: SlatePlayer[]; inj: Map<string, Injury> }) {
    const list = players.filter((x) => x.game.id === game.id && (inj.get(x.id) ?? x.injury)).map((x) => ({ x, i: inj.get(x.id) ?? x.injury! }));
    return (
        <section className="px-card">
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
