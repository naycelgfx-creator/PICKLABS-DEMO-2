import { useEffect, useMemo, useState } from 'react';
import type { ToolsProps } from './PlayerTools';

/*
 * Football parts of the player matchup panel, all from nflverse play-by-play (CC BY 4.0) summed on picklabs.bet:
 *   Usage   — the team's pass/run split and who gets the carries and targets.
 *   Defense — what this opponent allows per game to the player's position, ranked against all 32 teams.
 *   Similar — every player at his position who faced this defense in its last 10 games, against his own season average.
 * Stats that play-by-play doesn't carry (longest rush, longest catch) say so instead of guessing.
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- the matchup JSON is our own, but kept loose like the ESPN reads */
type Line = Record<'pyd' | 'cmp' | 'att' | 'ptd' | 'int' | 'ra' | 'ry' | 'rtd' | 'tg' | 'rec' | 'recyd' | 'rectd', number>;
/** A line with the extra passing detail the feed now carries (air yards, deep throws, dropbacks). */
export type FullLine = Line & Partial<Record<'ay' | 'ayn' | 'dp' | 'db', number>>;
type K = keyof Line;
export interface Matchup {
    season: number; through: string; off: string; def: string; vsGames: number;
    usage: null | { team: string; g: number; pass: number; run: number; proe?: number | null; players: { id: string | null; n: string; pos: string; g: number; ra: number; ry: number; tg: number; rec: number; recyd: number; s?: FullLine }[] };
    defense: Record<string, { g: number; all: Line; sacks: number; by: Record<'QB' | 'RB' | 'WR' | 'TE', FullLine>; proe?: number | null }>;
    league?: { players: Record<'QB' | 'RB' | 'WR' | 'TE', { tm: string; g: number; s: FullLine }[]>; proe: Record<string, number> };
    vs: { id: string | null; n: string; pos: string; tm: string; gid: string; date: string; s: Line; avg: Line; gp: number }[];
}

export const nflSeason = (d = new Date()) => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1);
const memo = new Map<string, Promise<Matchup>>();
export function loadMatchup(off: string, def: string, season: number): Promise<Matchup> {
    const u = `/api/receiving?view=matchup&off=${encodeURIComponent(off)}&def=${encodeURIComponent(def)}&season=${season}&v=2`; // v: bump when the feed gains fields, so old cached copies aren't reused
    let p = memo.get(u);
    if (!p) {
        p = fetch(u).then(async (r) => {
            if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `picklabs.bet answered ${r.status}`);
            const j = await r.json();
            if (!j || typeof j.defense !== 'object' || !Array.isArray(j.vs)) throw new Error('picklabs.bet hasn\'t been updated with football matchups yet');
            return j as Matchup;
        });
        p.catch(() => memo.delete(u)); memo.set(u, p);
    }
    return p;
}
function useAsync<T>(f: () => Promise<T>, deps: unknown[]) {
    const [s, set] = useState<{ data?: T; err?: string }>({});
    useEffect(() => { let live = true; set({}); f().then((data) => live && set({ data })).catch((e) => live && set({ err: (e as Error).message })); return () => { live = false; }; },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        deps);
    return s;
}
const Wait = ({ text }: { text: string }) => <div className="pro-empty" role="status"><span className="pro-spin" />{text}</div>;
const Fail = ({ text }: { text: string }) => <div className="pro-empty">{text}</div>;
const f1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : (Math.round(v * 10) / 10).toString());
const pct = (v: number) => `${Math.round(v * 100)}%`;
const logo = (abbr: string) => `https://a.espncdn.com/i/teamlogos/nfl/500/${abbr.toLowerCase()}.png`;
const face = (id: string | null) => (id ? `https://a.espncdn.com/i/headshots/nfl/players/full/${id}.png` : '');
const hide = (e: React.SyntheticEvent<HTMLImageElement>) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; };
const daysAgo = (iso: string) => { const d = Math.round((Date.now() - Date.parse(iso)) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };

/** ESPN stat keys (app) or website stat ids → the play-by-play line fields they add up to. */
const ESPN_KEY: Record<string, K> = { passingYards: 'pyd', passingTouchdowns: 'ptd', completions: 'cmp', passingAttempts: 'att', interceptions: 'int', rushingAttempts: 'ra', rushingYards: 'ry',
    rushingTouchdowns: 'rtd', receivingTargets: 'tg', receptions: 'rec', receivingYards: 'recyd', receivingTouchdowns: 'rectd' };
const SITE_ID: Record<string, K[]> = { passyds: ['pyd'], passtd: ['ptd'], comp: ['cmp'], patt: ['att'], int: ['int'], rec: ['rec'], recyds: ['recyd'], tar: ['tg'], rushyds: ['ry'], rushatt: ['ra'],
    rryds: ['ry', 'recyd'], pryds: ['pyd', 'ry'], tds: ['rtd', 'rectd'] };
const APP_ID: Record<string, K[]> = { PASS: ['pyd'], RUSH: ['ry'], REC: ['recyd'], CATCH: ['rec'], CMP: ['cmp'], ATT: ['att'], INT: ['int'], CAR: ['ra'], TGTS: ['tg'] };
export function statFields(stat: { id: string; keys?: string[] }, grp: string): K[] | null {
    if (stat.keys?.length) { const ks = stat.keys.map((k) => ESPN_KEY[k]); return ks.every(Boolean) ? ks : null; }
    if (SITE_ID[stat.id]) return SITE_ID[stat.id];
    if (APP_ID[stat.id]) return APP_ID[stat.id];
    if (stat.id === 'TD') return grp === 'QB' ? ['ptd'] : ['rtd', 'rectd'];
    return null;
}
export const nflGroup = (pos?: string) => { const p = (pos ?? '').toUpperCase(); return p === 'QB' || p === 'WR' || p === 'TE' ? p : p === 'RB' || p === 'FB' || p === 'HB' ? 'RB' : null; };
const NAME: Record<K, string> = { pyd: 'pass yds', cmp: 'completions', att: 'pass att', ptd: 'pass TDs', int: 'INTs', ra: 'carries', ry: 'rush yds', rtd: 'rush TDs', tg: 'targets', rec: 'catches', recyd: 'rec yds', rectd: 'rec TDs' };
export const statName = (ks: K[]) => (ks.length === 2 && ks.includes('rtd') && ks.includes('rectd') ? 'TDs' : ks.map((k) => NAME[k]).join(' + ').replace(/ yds \+ (\w+) yds/, ' + $1 yds'));
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const val = (l: Line, ks: K[]) => ks.reduce((t, k) => t + (l[k] ?? 0), 0);
/** 1 = allows the fewest (hardest matchup). */
function rank(def: Matchup['defense'], team: string, get: (d: Matchup['defense'][string]) => number) {
    const all = Object.entries(def).map(([t, d]) => [t, get(d)] as const).sort((a, b) => a[1] - b[1]);
    const i = all.findIndex(([t]) => t === team);
    return i < 0 ? null : { r: i + 1, n: all.length };
}
function RankTag({ r, n }: { r: number; n: number }) {
    const q = r / n, cls = q <= 0.2 ? 'r1' : q <= 0.34 ? 'r2' : q <= 0.5 ? 'r3' : q <= 0.7 ? 'r4' : 'r5';
    return <span className={`ptl-rank ${cls}`}>#{r}</span>;
}
const Credit = ({ m }: { m: Matchup }) => <>From nflverse play-by-play (CC BY 4.0), {m.season} season through {new Date(`${m.through}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })}.</>;

/* ── Usage: Pass & Rush share ── */
const PAL = ['#e0614f', '#5fc46c', '#8b5cf6', '#e8b84a', '#38bdf8', '#ec4899', '#a3fe00', '#f97316', '#2dd4bf'];
export function Usage(p: ToolsProps) {
    const now = nflSeason();
    const [season, setSeason] = useState(now);
    const [kind, setKind] = useState<'ra' | 'tg'>(() => (nflGroup(p.player.pos) === 'WR' || nflGroup(p.player.pos) === 'TE' ? 'tg' : 'ra'));
    const m = useAsync(() => loadMatchup(p.mine.abbr, p.opp.abbr, season), [p.mine.abbr, p.opp.abbr, season]);
    const u = m.data?.usage;
    const rows = useMemo(() => (u ? u.players.filter((x) => x[kind] > 0).sort((a, b) => b[kind] - a[kind]) : []), [u, kind]);
    const total = rows.reduce((t, x) => t + x[kind], 0);
    const head = (
        <div className="ptl__head ptl__head--wrap">
            <h3><img src={p.mine.logo ?? logo(p.mine.abbr)} alt="" width={26} height={26} onError={hide} />{p.mine.abbr} pass &amp; rush share</h3>
            <div className="ptl-seg" role="group" aria-label="Season">{[now, now - 1].map((y) => <button key={y} aria-pressed={season === y} onClick={() => setSeason(y)}>{y}</button>)}</div>
        </div>
    );
    if (m.err) return <>{head}<Fail text={`Couldn't load the play-by-play: ${m.err}`} /></>;
    if (!m.data) return <>{head}<Wait text="Reading every play this season…" /></>;
    if (!u || !(u.pass + u.run)) return <>{head}<Fail text={`No ${p.mine.abbr} plays in the ${season} play-by-play yet.`} /></>;
    const plays = u.pass + u.run, passShare = u.pass / plays;
    const top = rows.slice(0, 8), rest = total - top.reduce((t, x) => t + x[kind], 0);
    const slices = [...top.map((x, i) => ({ label: x.n, v: x[kind], c: PAL[i % PAL.length] })), ...(rest > 0 ? [{ label: 'Others', v: rest, c: '#3a424c' }] : [])];
    const word = kind === 'ra' ? 'Rush att' : 'Targets';
    return (
        <div className="ptl-use">
            {head}
            <div className="ptl-use__split" aria-label={`${pct(passShare)} pass, ${pct(1 - passShare)} run`}>
                <div className="ptl-use__lbl"><span><b>{pct(passShare)}</b> pass ({u.pass})</span><span><b>{pct(1 - passShare)}</b> run ({u.run})</span></div>
                <div className="ptl-use__bar"><i style={{ width: `${passShare * 100}%` }} /><u style={{ width: `${(1 - passShare) * 100}%` }} /></div>
            </div>
            <div className="ptl-seg ptl-seg--wide" role="group" aria-label="Show">
                <button aria-pressed={kind === 'ra'} onClick={() => setKind('ra')}>Rush att</button>
                <button aria-pressed={kind === 'tg'} onClick={() => setKind('tg')}>Targets</button>
            </div>
            {!total ? <Fail text={`No ${word.toLowerCase()} recorded.`} /> : <>
                <PieRing slices={slices} label={word} total={total} />
                <div className="ptl-table ptl-use__tbl" role="table" aria-label={`${p.mine.abbr} ${word.toLowerCase()} by player`}>
                    <div className="ptl-tr ptl-th" role="row"><span role="columnheader">Player</span><span role="columnheader">{word}</span><span role="columnheader">Share</span><span role="columnheader">{kind === 'ra' ? 'Yards' : 'Rec yds'}</span></div>
                    {rows.map((x, i) => (
                        <div key={(x.id ?? x.n) + i} className={`ptl-tr${x.id === p.player.id ? ' me' : ''}`} role="row">
                            <span role="cell" className="ptl-who"><i className="ptl-dot" style={{ background: i < 8 ? PAL[i % PAL.length] : '#3a424c' }} aria-hidden="true" />
                                <span className="ptl-face sm">{x.id && <img src={face(x.id)} alt="" width={36} height={36} onError={hide} />}</span>
                                <span><b>{x.n}</b> <small>{x.pos}</small></span></span>
                            <span role="cell"><b>{x[kind]}</b></span>
                            <span role="cell">{pct(x[kind] / total)}</span>
                            <span role="cell">{kind === 'ra' ? x.ry : x.recyd}</span>
                        </div>
                    ))}
                </div>
            </>}
            <p className="pro-note">{u.g} games. A pass play is a dropback (pass or sack); QB scrambles count as runs; kneel-downs and spikes are left out. <Credit m={m.data} /></p>
        </div>
    );
}
function PieRing({ slices, label, total }: { slices: { label: string; v: number; c: string }[]; label: string; total: number }) {
    const r = 54, c = 2 * Math.PI * r; let at = 0;
    return (
        <svg className="ptl-donut ptl-donut--big" viewBox="0 0 140 140" role="img" aria-label={`${label}: ${slices.map((s) => `${s.label} ${Math.round((s.v / total) * 100)}%`).join(', ')}`}>
            <circle cx="70" cy="70" r={r} fill="none" stroke="#1d232b" strokeWidth="22" />
            {slices.map((s) => { const len = (s.v / total) * c, el = <circle key={s.label} cx="70" cy="70" r={r} fill="none" stroke={s.c} strokeWidth="22" strokeDasharray={`${Math.max(0, len - 1.2)} ${c}`} transform={`rotate(${-90 + (at / c) * 360} 70 70)`} />; at += len; return el; })}
            <text x="70" y="67" textAnchor="middle" fontSize="13" fontWeight="800" fill="currentColor">{total}</text>
            <text x="70" y="83" textAnchor="middle" fontSize="9.5" fill="#9aa3ab">{label.toLowerCase()}</text>
        </svg>
    );
}

/* ── Defense vs his position ── */
export function NflDefense(p: ToolsProps) {
    const grp = nflGroup(p.player.pos);
    const ks = statFields(p.stat, grp ?? '');
    const m = useAsync(() => loadMatchup(p.mine.abbr, p.opp.abbr, nflSeason()), [p.mine.abbr, p.opp.abbr]);
    if (m.err) return <Fail text={`Couldn't load the play-by-play: ${m.err}`} />;
    if (!m.data) return <Wait text="Reading every play this season…" />;
    const D = m.data.defense, me = D[p.opp.abbr];
    if (!me) return <Fail text={`No ${p.opp.abbr} games in the ${m.data.season} play-by-play yet.`} />;
    const kpi = (label: string, v: number, rk: { r: number; n: number } | null, sub: string) => (
        <div><small>{label}</small><b>{f1(v)}</b><em>{sub}{rk ? <> · <RankTag r={rk.r} n={rk.n} /> of {rk.n}</> : ''}</em></div>
    );
    const posName = grp ? { QB: 'QBs', RB: 'RBs', WR: 'WRs', TE: 'TEs' }[grp] : '';
    return (
        <div>
            <div className="ptl__head"><h3>Defense rank<img src={p.opp.logo ?? logo(p.opp.abbr)} alt="" width={26} height={26} onError={hide} />{p.opp.abbr}</h3><small>{me.g} games</small></div>
            <div className="ptl-kpis">
                {grp && ks ? kpi(`${cap(statName(ks))} allowed to ${posName}`, val(me.by[grp], ks), rank(D, p.opp.abbr, (d) => val(d.by[grp], ks)), 'per game') : null}
                {kpi('Pass yards allowed', me.all.pyd, rank(D, p.opp.abbr, (d) => d.all.pyd), 'per game')}
                {kpi('Rush yards allowed', me.all.ry, rank(D, p.opp.abbr, (d) => d.all.ry), 'per game')}
                {kpi('Sacks made', me.sacks, (() => { const x = rank(D, p.opp.abbr, (d) => -d.sacks); return x; })(), 'per game')}
            </div>
            {grp && grp !== 'QB' && (
                <table className="ptl-rk ptl-rk--pos">
                    <thead><tr><th scope="col">Allowed</th><th scope="col">Rec</th><th scope="col">Rec yds</th><th scope="col">Rush yds</th></tr></thead>
                    <tbody>{(['WR', 'TE', 'RB'] as const).map((g) => (
                        <tr key={g} className={g === grp ? 'me' : ''}><th scope="row">{g}s</th>
                            {(['rec', 'recyd', 'ry'] as K[]).map((k) => { const rk = rank(D, p.opp.abbr, (d) => d.by[g][k]); return <td key={k}>{f1(me.by[g][k])} {rk && <RankTag r={rk.r} n={rk.n} />}</td>; })}
                        </tr>))}</tbody>
                </table>
            )}
            {!ks && <p className="pro-muted">{p.stat.label} isn't in the play-by-play summary, so only yards are shown.</p>}
            <p className="ptl-legend">Rank 1 allows the fewest. <RankTag r={1} n={32} /> hardest · <RankTag r={16} n={32} /> middle · <RankTag r={32} n={32} /> easiest. Sacks: #1 gets the most.</p>
            <p className="pro-note">Per-game averages of what each defense allowed, by the position of the player who gained it. <Credit m={m.data} /></p>
        </div>
    );
}

/* ── Similar: same-position players against this defense ── */
export function NflSimilar(p: ToolsProps) {
    const [pick, setGrp] = useState<string | null>(null);
    const grp = pick ?? nflGroup(p.player.pos) ?? 'WR';
    const ks = statFields(p.stat, grp);
    const m = useAsync(() => loadMatchup(p.mine.abbr, p.opp.abbr, nflSeason()), [p.mine.abbr, p.opp.abbr]);
    if (!ks) return <Fail text={`Similar players works for yards, catches, targets, carries, completions, attempts, touchdowns and interceptions.`} />;
    if (m.err) return <Fail text={`Couldn't load the play-by-play: ${m.err}`} />;
    if (!m.data) return <Wait text={`Reading ${p.opp.abbr}'s last 10 games…`} />;
    const rows = m.data.vs.filter((r) => r.pos === grp && r.id !== p.player.id).map((r) => ({ ...r, v: val(r.s, ks), a: val(r.avg, ks) }))
        .filter((r) => r.v > 0 || r.a >= 1).sort((a, b) => b.date.localeCompare(a.date) || b.v - a.v);
    const above = rows.filter((r) => r.v > r.a).length;
    const diff = rows.length ? rows.reduce((t, r) => t + (r.v - r.a), 0) / rows.length : null;
    const base = rows.length ? rows.reduce((t, r) => t + r.a, 0) / rows.length : null;
    const usage = (s: Line) => [s.att ? `${s.cmp}/${s.att}` : '', s.ra ? `${s.ra} car` : '', s.tg ? `${s.tg} tgt` : ''].filter(Boolean).join(' · ');
    return (
        <div>
            <div className="ptl__head">
                <h3>Other {grp}s vs {p.opp.abbr}<img src={p.opp.logo ?? logo(p.opp.abbr)} alt="" width={26} height={26} onError={hide} /></h3>
                <label className="ptl-select"><span className="sr-only">Position</span><select value={grp} onChange={(e) => setGrp(e.target.value)}>{['QB', 'RB', 'WR', 'TE'].map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
            </div>
            {rows.length > 0 && <div className="ptl-chips">
                <span className={`ptl-pill ${above * 2 >= rows.length ? 'g' : 'r'}`}>{above}/{rows.length} beat their average</span>
                <span className={`ptl-pill ${(diff ?? 0) >= 0 ? 'g' : 'r'}`}>Avg diff: {diff! >= 0 ? '+' : ''}{f1(diff)} ({base ? `${diff! >= 0 ? '+' : ''}${f1((diff! / base) * 100)}%` : '—'})</span>
            </div>}
            {!rows.length ? <Fail text={`No ${grp}s with ${statName(ks)} against ${p.opp.abbr} in their last ${m.data.vsGames} games.`} /> : (
                <div className="ptl-table" role="table" aria-label={`${grp}s against ${p.opp.abbr}: ${p.stat.label}`}>
                    <div className="ptl-tr ptl-th" role="row"><span role="columnheader">Player</span><span role="columnheader">Usage</span><span role="columnheader">Result</span></div>
                    {rows.map((r, i) => {
                        const hit = r.v > r.a;
                        return (
                            <div key={(r.id ?? r.n) + r.gid + i} className="ptl-tr" role="row">
                                <span role="cell" className="ptl-who">
                                    <span className="ptl-face">{r.id && <img src={face(r.id)} alt="" width={44} height={44} onError={hide} />}</span>
                                    <span><b>{r.n}</b> <img src={logo(r.tm)} alt="" width={18} height={18} onError={hide} /> <small>{r.tm}</small><small className="ptl-when">{daysAgo(`${r.date}T12:00:00`)} vs {p.opp.abbr}</small></span>
                                </span>
                                <span role="cell" className="ptl-min">{usage(r.s) || '—'}</span>
                                <span role="cell" className="ptl-res">
                                    <b className={hit ? 'g' : 'r'}>{f1(r.v)}</b> <small>{statName(ks)}</small>
                                    <i className="ptl-bar" aria-hidden="true"><u className={hit ? 'g' : 'r'} style={{ width: `${Math.min(100, (r.v / Math.max(r.a * 1.6, r.v, 1)) * 100)}%` }} /><s style={{ left: `${Math.min(100, (r.a / Math.max(r.a * 1.6, r.v, 1)) * 100)}%` }} /></i>
                                    <small>Season avg: {f1(r.a)} ({r.gp} g)</small>
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
            <p className="pro-note">Every {grp} who had a carry, target or pass against {p.opp.abbr} in their last {m.data.vsGames} games, compared with that player's own season average per game. Past sportsbook lines aren't in a free feed, so the season average stands in for the line. <Credit m={m.data} /></p>
        </div>
    );
}
