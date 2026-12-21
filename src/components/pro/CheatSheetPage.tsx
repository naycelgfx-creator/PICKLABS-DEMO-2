/*
 * NBA player prop cheat sheet: for points, assists, rebounds and threes, the five best matchups (lean over) and the
 * five worst (lean under) on tonight's slate, graded from what each defense allowed to the player's position.
 * Every number is real: game logs, the last 14 days of box scores (/api/defense), standings and team stats.
 * Lines are imported sportsbook lines when the visitor has them, otherwise the labeled reference line.
 */
import { useMemo, useState } from 'react';
import { normName, type League, type Game } from './data';
import type { LogGame, StatDef } from './research';
import { fmt as fmtOdds } from './engine/math';
import { Avatar } from './PlayerView';
import {
    defVsPos, teamRank, teamAllowed, grade, series, refLine, avg, posFamily,
    type RosterPlayer, type DefPos, type Injury, type BookLine, type Ranked, type Defense,
} from './explorer';

interface SlatePlayer extends RosterPlayer { game: Game; opp: Game['home']; home: boolean }
type Key = 'points' | 'ast' | 'reb' | '3pm';
const SECTIONS: { id: Key; title: string; word: string; ranks: { label: string; title: string; get: (c: Ctx) => Ranked | undefined }[] }[] = [
    { id: 'points', title: 'Points', word: 'points', ranks: [
        { label: 'Def rtg', title: 'Points allowed per 100 possessions', get: (c) => c.rtg },
        { label: 'Def pos', title: 'Points allowed to his position a game', get: (c) => c.dvp },
        { label: 'Pts alwd', title: 'Points allowed a game, all positions', get: (c) => c.allowed },
    ] },
    { id: 'ast', title: 'Assists', word: 'assists', ranks: [
        { label: 'Ast alwd', title: 'Assists allowed a game, all positions', get: (c) => c.allowed },
        { label: 'Def rtg', title: 'Points allowed per 100 possessions', get: (c) => c.rtg },
        { label: 'Def pos', title: 'Assists allowed to his position a game', get: (c) => c.dvp },
    ] },
    { id: 'reb', title: 'Rebounds', word: 'rebounds', ranks: [
        { label: 'Reb alwd', title: 'Rebounds allowed a game, all positions', get: (c) => c.allowed },
        { label: 'Opp pace', title: 'Possessions a game', get: (c) => c.pace },
        { label: 'Def pos', title: 'Rebounds allowed to his position a game', get: (c) => c.dvp },
    ] },
    { id: '3pm', title: 'Threes', word: 'threes', ranks: [
        { label: '3PM alwd', title: 'Threes allowed a game, all positions', get: (c) => c.allowed },
        { label: 'Opp pace', title: 'Possessions a game', get: (c) => c.pace },
        { label: 'Def pos', title: 'Threes allowed to his position a game', get: (c) => c.dvp },
    ] },
];
interface Ctx { p: SlatePlayer; d: StatDef; line: number; src: 'book' | 'ref'; bl?: BookLine; last5: number[]; over5: number; avg5: number | null; dvp: Ranked; rtg?: Ranked; pace?: Ranked; allowed?: Ranked; grade: string }
const OUT = /^(out|injured reserve|doubtful)/i;
const odds = (d?: number) => (d ? fmtOdds(d, 'american') : '—');

function build(players: SlatePlayer[], logs: Record<string, LogGame[] | null>, d: StatDef, dp: DefPos, book: Map<string, BookLine> | undefined, inj: Map<string, Injury>): Ctx[] {
    return players.flatMap((p) => {
        if (OUT.test((inj.get(p.id) ?? p.injury)?.status ?? '')) return [];
        const games = (logs[p.id] ?? []).filter((g) => g.season === 'this');
        const vals = series(games, d).map((x) => x.v);
        if (vals.length < 5) return [];
        const min5 = avg(games.slice(-5).map((g) => g.s.minutes ?? 0)) ?? 0;
        if (min5 < 20) return [];
        const dvp = defVsPos(dp, d, p.opp.abbr, p.pos); if (!dvp || !posFamily(p.pos)) return [];
        const bl = book?.get(`${normName(p.name)}|${d.id}`);
        const line = bl ? bl.line : refLine(vals);
        if (!bl && line < 1) return []; // reference lines under 1 say little (e.g. a center's threes)
        const last5 = vals.slice(-5);
        return [{ p, d, line, src: bl ? 'book' : 'ref', bl, last5, over5: last5.filter((v) => v > line).length, avg5: avg(last5), dvp, rtg: teamRank(dp, p.opp.abbr, 'defRtg'), pace: teamRank(dp, p.opp.abbr, 'pace'), allowed: teamAllowed(dp, d, p.opp.abbr), grade: grade(dvp) ?? '—' }];
    });
}

export function CheatSheetPage({ lg, defs, games, players, logs, dp, book, inj, def, explore, has, toggle }: {
    lg: League; defs: StatDef[]; games: Game[]; players: SlatePlayer[]; logs: Record<string, LogGame[] | null>; dp: DefPos | null | undefined;
    book: Map<string, BookLine> | undefined; inj: Map<string, Injury>; def: Map<string, Defense>; explore: (id: string) => void;
    has: (id: string) => boolean; toggle: (p: { id: string; label: string; sub: string }) => void;
}) {
    const [tab, setTab] = useState<'all' | Key>('all');
    const [q, setQ] = useState('');
    const [copied, setCopied] = useState('');
    const day = games[0] ? new Date(games[0].date) : new Date();
    const dayLong = day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const dayShort = day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const loaded = players.filter((p) => logs[p.id] !== undefined).length;
    const data = useMemo(() => {
        if (!dp) return [];
        return SECTIONS.map((s) => {
            const d = defs.find((x) => x.id === s.id)!;
            const all = build(players, logs, d, dp, book, inj);
            const best = [...all].sort((a, b) => b.dvp.rank - a.dvp.rank || b.over5 - a.over5).slice(0, 5);
            const used = new Set(best.map((x) => x.p.id));
            const worst = [...all].filter((x) => !used.has(x.p.id)).sort((a, b) => a.dvp.rank - b.dvp.rank || a.over5 - b.over5).slice(0, 5);
            return { s, d, best, worst };
        });
    }, [dp, defs, players, logs, book, inj]);
    // Strongest last-5 runs on the sheet: 5 of 5 over or under, best and worst matchups only.
    const hot = useMemo(() => data.flatMap((x) => [...x.best.map((c) => ({ c, over: true })), ...x.worst.map((c) => ({ c, over: false }))])
        .filter(({ c, over }) => (over ? c.over5 : 5 - c.over5) >= 4).sort((a, b) => (b.over ? b.c.over5 : 5 - b.c.over5) - (a.over ? a.c.over5 : 5 - a.c.over5)).slice(0, 3), [data]);
    const match = (c: Ctx) => !q || `${c.p.name} ${c.p.team} ${c.p.teamName} ${c.p.opp.abbr}`.toLowerCase().includes(q.toLowerCase());
    const total = data.reduce((t, x) => t + x.best.filter(match).length + x.worst.filter(match).length, 0);
    const asText = (secs: typeof data) => [`PickLabs NBA cheat sheet, ${dayShort}`, ...secs.flatMap((x) => [
        `\n${x.s.title.toUpperCase()}: best matchups (lean over)`, ...x.best.map((c) => `${c.p.short} (${c.p.team} ${c.p.home ? 'vs' : '@'} ${c.p.opp.abbr}) ${c.grade} · ${c.line} ${x.s.word} · ${c.over5}/5 over`),
        `${x.s.title.toUpperCase()}: worst matchups (lean under)`, ...x.worst.map((c) => `${c.p.short} (${c.p.team} ${c.p.home ? 'vs' : '@'} ${c.p.opp.abbr}) ${c.grade} · ${c.line} ${x.s.word} · ${5 - c.over5}/5 under`),
    ]), '\nResearch, not betting advice. picklabs.bet'].join('\n');
    const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2500); } catch { setCopied('fail'); } };
    const share = async () => { const url = `${location.origin}/pro#props/cheat-sheet`; try { if (navigator.share) await navigator.share({ title: `NBA cheat sheet ${dayShort}`, url }); else await copy('link', url); } catch { /* the person closed the share sheet */ } };

    if (lg.id !== 'nba') return <NonNba lg={lg} games={games} def={def} />;
    return (
        <article className="cs">
            <header className="cs-hero">
                <small>Games on {dayLong}</small>
                <h2>NBA player prop <em>cheat sheet</em> {games[0] && new Date(games[0].date).toDateString() === new Date().toDateString() ? 'today' : dayShort}</h2>
                <p>The best and worst matchups for points, rebounds, assists and threes on {dayShort}. Best matchups lean to the over, worst matchups to the under.</p>
                <div className="cs-hero__act">
                    <span>{dp ? `Updated ${new Date(dp.asOf).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</span>
                    <button className="pro-btn ghost" onClick={() => void copy('sheet', asText(data))}>{copied === 'sheet' ? 'Copied' : 'Copy sheet as text'}</button>
                    <button className="pro-btn ghost" onClick={() => void share()}>{copied === 'link' ? 'Link copied' : 'Share sheet'}</button>
                    <button className="pro-btn ghost" onClick={() => window.print()}>Print or save as PDF</button>
                    {copied === 'fail' && <span role="alert">Copy didn't work in this browser.</span>}
                </div>
            </header>

            {dp === undefined && <div className="pro-empty" role="status"><span className="pro-spin" />Counting the last two weeks of box scores…</div>}
            {dp === null && <div className="pro-empty">Defense by position isn't available right now. Try again in a few minutes.</div>}
            {dp && loaded < players.length && <div className="px-progress" role="status"><span style={{ width: `${(loaded / Math.max(1, players.length)) * 100}%` }} />Reading game logs: {loaded} of {players.length} players. The sheet fills in as they arrive.</div>}

            {hot.length > 0 && (
                <section className="cs-hot" aria-label="Tonight's strongest runs">
                    <h3>Tonight's prop hit rates</h3>
                    <div>{hot.map(({ c, over }) => {
                        const n = over ? c.over5 : 5 - c.over5;
                        return (
                            <button key={c.p.id + c.d.id} className="cs-hotcard" onClick={() => explore(c.p.id)}>
                                <span className="cs-who"><Avatar src={c.p.headshot} jersey={c.p.jersey} color={c.p.color} logo={c.p.teamLogo} size={34} /><span><b>{c.p.name}</b><small>{c.p.team} {c.p.home ? 'vs' : '@'} {c.p.opp.abbr}</small></span></span>
                                <span className="cs-hotprop"><b>{over ? 'Over' : 'Under'} {c.line} {c.d.long}</b><em>{c.src === 'book' ? odds(over ? c.bl?.over : c.bl?.under) : 'ref line'}</em></span>
                                <span className="cs-dots" aria-label={`${n} of last 5`}>{c.last5.map((v, i) => <i key={i} className={(v > c.line) === over ? 'y' : 'n'} />)}<small className={n >= 4 ? 'px-up' : ''}>{n} of last 5</small></span>
                            </button>
                        );
                    })}</div>
                </section>
            )}

            {dp && (
                <>
                    <div className="cs-bar">
                        <div className="px-seg" role="tablist" aria-label="Stat">
                            {([['all', 'All'], ['points', 'Points'], ['ast', 'Assists'], ['reb', 'Rebounds'], ['3pm', 'Threes']] as const).map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}
                        </div>
                        <label className="px-search"><span className="sr-only">Search a team or player</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a team or player" /></label>
                    </div>
                    <div className="cs-meta"><span>{total} matchups</span><span className="cs-scale" aria-label="Rank 1 is the toughest defense, rank 30 the softest">#1 tough <i /><i /><i /><i /><i /> #30 soft</span></div>
                    {data.filter((x) => tab === 'all' || x.s.id === tab).map((x) => (
                        <section key={x.s.id} className="cs-sec" id={`cs-${x.s.id}`}>
                            <h3>{x.s.title}</h3>
                            <Table title="Best matchups" lean="Lean to the over" rows={x.best.filter(match)} sec={x.s} over explore={explore} has={has} toggle={toggle} />
                            <Table title="Worst matchups" lean="Lean to the under" rows={x.worst.filter(match)} sec={x.s} over={false} explore={explore} has={has} toggle={toggle} />
                            <div className="cs-secact">
                                <button className="pro-link" onClick={() => void copy(x.s.id, asText([x]))}>{copied === x.s.id ? 'Copied' : `Copy ${x.s.title.toLowerCase()} as text`}</button>
                                <button className="pro-link" onClick={() => void copy(`l-${x.s.id}`, `${location.origin}/pro#props/cheat-sheet`)}>{copied === `l-${x.s.id}` ? 'Link copied' : 'Copy link'}</button>
                            </div>
                        </section>
                    ))}
                </>
            )}

            <section className="cs-faq">
                <h3>Frequently asked questions</h3>
                <details><summary>How are the matchups ranked?</summary><p>Every regular on tonight's slate gets a matchup grade from A+ (soft spot) to F (tough spot), the same grade the props table shows. It comes from what the opponent allowed a game in that stat to his position (guards, forwards or centers) over the last 14 days of box scores. Best matchups are the softest; worst matchups the toughest. Each row lists three defensive ranks from #1 (toughest) to #30 (softest).</p></details>
                <details><summary>Who is left off the sheet?</summary><p>Players ruled out or doubtful on the injury report, players with fewer than 5 games this season, players averaging under 20 minutes over their last 5 games, and reference lines under 1 (they say little).</p></details>
                <details><summary>Where do the lines come from?</summary><p>If you imported sportsbook prices in the Market Scanner, those lines and prices are used. Otherwise each line is a reference line: the player's season average rounded to a half point, marked "ref". It is not a sportsbook line.</p></details>
                <details><summary>When is it updated?</summary><p>The defense numbers refresh every 6 hours from that day's completed games; game logs, injuries and the slate load when you open the page.</p></details>
                <details><summary>Is it free?</summary><p>Yes. Research, not betting advice; results are never guaranteed.</p></details>
            </section>
        </article>
    );
}

function Table({ title, lean, rows, sec, over, explore, has, toggle }: { title: string; lean: string; rows: Ctx[]; sec: typeof SECTIONS[number]; over: boolean; explore: (id: string) => void; has: (id: string) => boolean; toggle: (p: { id: string; label: string; sub: string }) => void }) {
    return (
        <div className={`cs-table ${over ? 'best' : 'worst'}`}>
            <div className="cs-table__h"><b>{title}</b><span>{lean}</span></div>
            {!rows.length ? <p className="pro-muted">No players here yet{''}.</p> : (
                <table>
                    <thead><tr><th scope="col">Player</th><th scope="col">Grade</th><th scope="col">Line</th><th scope="col">Last 5</th>{sec.ranks.map((r) => <th key={r.label} scope="col" title={r.title}>{r.label}</th>)}<th scope="col"><span className="sr-only">Add</span></th></tr></thead>
                    <tbody>{rows.map((c) => {
                        const n = over ? c.over5 : 5 - c.over5; const pid = `px-nba-${c.p.id}-${c.d.id}-${over ? 'o' : 'u'}`; const on = has(pid);
                        return (
                            <tr key={c.p.id}>
                                <td><button className="px-pl" onClick={() => explore(c.p.id)} aria-label={`Explore ${c.p.name}`}><Avatar src={c.p.headshot} jersey={c.p.jersey} color={c.p.color} logo={c.p.teamLogo} size={34} /><span><b>{c.p.name} <small>{c.p.pos}</small></b><small>{c.p.team} {c.p.home ? 'vs' : '@'} {c.p.opp.abbr}</small></span></button>
                                    <p className="cs-say">{c.p.name} {over ? 'went over' : 'stayed under'} {c.line} {sec.word} in {n} of the last 5 games.</p></td>
                                <td><span className={`px-grade g-${c.grade[0]}`}>{c.grade}</span></td>
                                <td><span className={`px-line ${c.src}`}><b>{c.line}</b>{c.src === 'book' ? <small>O {odds(c.bl?.over)} · U {odds(c.bl?.under)}</small> : <small>ref</small>}</span></td>
                                <td><span className="cs-dots">{c.last5.map((v, i) => <i key={i} className={v > c.line ? 'y' : v < c.line ? 'n' : 'p'} title={String(v)} />)}<small><b>{c.over5}/5</b> avg {c.avg5 == null ? '—' : Number(c.avg5.toFixed(1))}</small></span></td>
                                {sec.ranks.map((r) => { const k = r.get(c); const p = k ? (k.rank - 1) / Math.max(1, k.n - 1) : 0.5; return <td key={r.label}>{k ? <span className={`px-rank ${p >= 2 / 3 ? 'soft' : p <= 1 / 3 ? 'tough' : ''}`} title={`${r.title}: ${k.value.toFixed(1)}`}>#{k.rank}</span> : '—'}</td>; })}
                                <td><button className={`px-add ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${c.p.short} ${over ? 'over' : 'under'} ${c.line} ${sec.word} ${on ? 'from' : 'to'} Pick Builder`}
                                    onClick={() => toggle({ id: pid, label: `${c.p.short} ${over ? 'over' : 'under'} ${c.line} ${c.d.long}`, sub: `${c.p.team} ${c.p.home ? 'vs' : '@'} ${c.p.opp.abbr} · grade ${c.grade} · ${n}/5 · ${c.src === 'book' ? 'sportsbook line' : 'reference line'}` })}>{on ? '✓' : '+'}</button></td>
                            </tr>
                        );
                    })}</tbody>
                </table>
            )}
        </div>
    );
}

function NonNba({ lg, games, def }: { lg: League; games: Game[]; def: Map<string, Defense> }) {
    const soft = games.flatMap((g) => [{ side: g.away, opp: g.home }, { side: g.home, opp: g.away }]).map((x) => ({ ...x, d: def.get(x.opp.abbr) })).filter((x) => x.d).sort((a, b) => b.d!.rank - a.d!.rank);
    return (
        <section className="px-card">
            <h3>Matchup cheat sheet <small>{lg.label}: by {lg.id === 'nhl' ? 'goals' : 'points'} allowed a game (standings)</small></h3>
            {soft.length ? <table className="px-mini"><thead><tr><th scope="col">Offense</th><th scope="col">Faces</th><th scope="col">Allows a game</th><th scope="col">Rank (1 allows fewest)</th></tr></thead>
                <tbody>{soft.map((x) => <tr key={x.side.id}><td>{x.side.name}</td><td>{x.opp.name}</td><td className="num">{x.d!.allowed.toFixed(1)}</td><td className="num">#{x.d!.rank} of {def.size}</td></tr>)}</tbody></table> : <p className="pro-muted">Standings are loading.</p>}
            <p className="px-legend">The full cheat sheet with grades by position is built for the NBA; other leagues need every game's box score first.</p>
        </section>
    );
}
