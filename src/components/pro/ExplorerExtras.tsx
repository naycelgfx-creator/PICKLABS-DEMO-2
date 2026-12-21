/*
 * Props Explorer extras: the matchup cheat sheet, a parlay calculator and a glossary.
 */
import { useMemo, useState } from 'react';
import type { League, Game } from './data';
import type { LogGame, StatDef } from './research';
import type { RosterPlayer, DefPos, Defense, Injury } from './explorer';
import { defVsPos, series, hits, refLine, posFamily } from './explorer';

interface SlatePlayer extends RosterPlayer { game: Game; opp: Game['home']; home: boolean }
const POS: Record<string, string> = { G: 'guards', F: 'forwards', C: 'centers' };

/* ---------- Cheat sheet ---------- */
export function CheatSheet({ lg, defs, games, players, logs, dp, def, inj, explore }: {
    lg: League; defs: StatDef[]; games: Game[]; players: SlatePlayer[]; logs: Record<string, LogGame[] | null>; dp: DefPos | null | undefined; def: Map<string, Defense>; inj: Map<string, Injury>; explore: (id: string) => void;
}) {
    const want = defs.filter((d) => ['points', 'reb', 'ast', '3pm', 'pra'].includes(d.id));
    const rows = useMemo(() => {
        if (!dp) return [];
        return games.flatMap((g) => want.flatMap((d) => {
            // For each side: the position this opponent is softest against in this stat.
            return [{ side: g.away, opp: g.home }, { side: g.home, opp: g.away }].flatMap(({ side, opp }) => {
                const fams = (['G', 'F', 'C'] as const).map((f) => ({ f, r: defVsPos(dp, d, opp.abbr, f) })).filter((x) => x.r);
                if (!fams.length) return [];
                const best = fams.sort((a, b) => b.r!.rank - a.r!.rank)[0];
                if (best.r!.rank <= best.r!.n * 2 / 3) return []; // only the softest third of the league
                const cands = players.filter((p) => p.teamId === side.id && posFamily(p.pos) === best.f && !/^(out|injured reserve|doubtful)/i.test((inj.get(p.id) ?? p.injury)?.status ?? '')).flatMap((p) => {
                    const vals = series((logs[p.id] ?? []).filter((x) => x.season === 'this'), d).map((x) => x.v);
                    if (vals.length < 5) return [];
                    const line = refLine(vals); const h = hits(vals.slice(-10), line);
                    const mins = (logs[p.id] ?? []).filter((x) => x.season === 'this').slice(-5).map((x) => x.s.minutes ?? 0);
                    const mAvg = mins.reduce((a, b) => a + b, 0) / Math.max(1, mins.length);
                    return lg.id === 'nba' && mAvg < 20 ? [] : [{ p, line, h }];
                }).sort((a, b) => (b.h.pct ?? 0) - (a.h.pct ?? 0)).slice(0, 2);
                return [{ g, d, side, opp, f: best.f, r: best.r!, cands }];
            });
        }));
    }, [games, want, players, logs, dp, lg.id, inj]);
    if (lg.id !== 'nba') {
        const soft = games.flatMap((g) => [{ side: g.away, opp: g.home }, { side: g.home, opp: g.away }]).map((x) => ({ ...x, d: def.get(x.opp.abbr) })).filter((x) => x.d).sort((a, b) => b.d!.rank - a.d!.rank);
        return (
            <section className="px-card">
                <h3>Matchup cheat sheet <small>{lg.label}: by {lg.id === 'nhl' ? 'goals' : 'points'} allowed a game (standings)</small></h3>
                {soft.length ? <table className="px-mini"><thead><tr><th scope="col">Offense</th><th scope="col">Faces</th><th scope="col">Allows a game</th><th scope="col">Rank (1 allows fewest)</th></tr></thead>
                    <tbody>{soft.map((x) => <tr key={x.side.id}><td>{x.side.name}</td><td>{x.opp.name}</td><td className="num">{x.d!.allowed.toFixed(1)}</td><td className="num">#{x.d!.rank} of {def.size}</td></tr>)}</tbody></table> : <p className="pro-muted">Standings are loading.</p>}
                <p className="px-legend">Defense by position needs every game's box score; that is built for the NBA so far.</p>
            </section>
        );
    }
    return (
        <section className="px-card">
            <h3>Matchup cheat sheet <small>the softest defense per stat in every game, and who benefits</small></h3>
            {dp === undefined ? <p className="pro-muted" role="status">Counting the last two weeks of box scores…</p> : dp === null ? <p className="pro-muted">Defense by position isn't available right now. Try again in a few minutes.</p> : !rows.length ? <p className="pro-muted">No soft position matchups on this slate (every defense here is in the league's tougher two thirds for these stats).</p> : (
                <table className="px-mini px-sheettable">
                    <thead><tr><th scope="col">Game</th><th scope="col">Stat</th><th scope="col">Soft spot</th><th scope="col">Allowed a game</th><th scope="col">Who benefits (L10 hit rate at his reference line)</th></tr></thead>
                    <tbody>{rows.map((x) => (
                        <tr key={`${x.g.id}-${x.d.id}-${x.side.id}`}>
                            <td>{x.g.away.abbr} @ {x.g.home.abbr}</td>
                            <td>{x.d.long}</td>
                            <td><b>{x.opp.abbr}</b> vs {POS[x.f]} <span className="px-rank soft">#{x.r.rank}/{x.r.n}</span></td>
                            <td className="num">{x.r.value.toFixed(1)}</td>
                            <td>{x.cands.length ? x.cands.map((c) => <button key={c.p.id} className="px-benefit" onClick={() => explore(c.p.id)}>{c.p.short} <small>{c.line} · {c.h.pct ?? '—'}% ({c.h.over}/{c.h.n})</small></button>) : <span className="pro-muted">No healthy regular at that position (5+ games, 20+ minutes)</span>}</td>
                        </tr>
                    ))}</tbody>
                </table>
            )}
            <p className="px-legend">From the last 14 days of NBA box scores: what each team allowed to guards, forwards and centers a game. Rank 1 allows the fewest. Only the softest third of the league is listed.{dp ? ` ${dp.games} games counted.` : ''}</p>
        </section>
    );
}

/* ---------- Parlay calculator ---------- */
const toDec = (a: number) => (a >= 100 ? 1 + a / 100 : a <= -100 ? 1 + 100 / -a : NaN);
const toAm = (d: number) => (d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${Math.round(-100 / (d - 1))}`);
export function ParlayCalc() {
    const [legs, setLegs] = useState<{ odds: string; p: string }[]>([{ odds: '-110', p: '' }, { odds: '-110', p: '' }]);
    const [stake, setStake] = useState('10');
    const decs = legs.map((l) => toDec(Number(l.odds)));
    const ok = decs.every((d) => Number.isFinite(d) && d > 1);
    const total = ok ? decs.reduce((a, b) => a * b, 1) : NaN;
    const st = Number(stake);
    const implied = ok ? 100 / total : NaN;
    const mine = legs.every((l) => l.p !== '' && Number(l.p) > 0 && Number(l.p) < 100) ? legs.reduce((a, l) => a * (Number(l.p) / 100), 1) : null;
    const ev = mine != null && ok && st > 0 ? mine * st * (total - 1) - (1 - mine) * st : null;
    const set = (i: number, k: 'odds' | 'p', v: string) => setLegs((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
    return (
        <section className="px-card">
            <h3>Parlay calculator</h3>
            <div className="px-legs">
                {legs.map((l, i) => (
                    <div key={i} className="px-leg">
                        <b>Leg {i + 1}</b>
                        <label className="px-sel"><span>American odds</span><input className="px-num" inputMode="numeric" value={l.odds} onChange={(e) => set(i, 'odds', e.target.value)} aria-invalid={!Number.isFinite(decs[i])} /></label>
                        <label className="px-sel"><span>Your chance % (optional)</span><input className="px-num" inputMode="decimal" value={l.p} placeholder="e.g. 55" onChange={(e) => set(i, 'p', e.target.value)} /></label>
                        {legs.length > 2 && <button className="pro-link" onClick={() => setLegs((ls) => ls.filter((_, j) => j !== i))}>Remove</button>}
                    </div>
                ))}
            </div>
            <div className="px-tools">
                {legs.length < 12 && <button className="px-chip" onClick={() => setLegs((ls) => [...ls, { odds: '-110', p: '' }])}>+ Add leg</button>}
                <label className="px-sel"><span>Stake</span><input className="px-num" inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} /></label>
            </div>
            {ok ? (
                <dl className="px-trio">
                    <div><dt>Parlay odds</dt><dd>{toAm(total)}</dd></div>
                    <div><dt>Payout on {st > 0 ? st : 0}</dt><dd>{st > 0 ? (st * total).toFixed(2) : '—'}</dd></div>
                    <div><dt>Chance the prices imply</dt><dd>{implied.toFixed(1)}%</dd></div>
                </dl>
            ) : <p className="pro-note">Enter American odds for every leg, like -110 or +150.</p>}
            {ok && mine != null && <p className="px-usage">With your chances, the parlay hits {(mine * 100).toFixed(1)}% of the time; expected profit {ev! >= 0 ? '+' : ''}{ev!.toFixed(2)} on {st}. This assumes the legs don't affect each other.</p>}
            <p className="px-legend">The implied chance includes the sportsbooks' margin on every leg, so it is higher than the fair chance.</p>
        </section>
    );
}

/* ---------- Glossary ---------- */
const TERMS: [string, string][] = [
    ['Line', 'The number a prop is set at. "Over 24.5 points" wins at 25 or more.'],
    ['Reference line', 'When no sportsbook line is loaded, PickLabs uses the player\'s season average rounded to a half point, and labels it "ref".'],
    ['Hit rate', 'How often the stat went over the line in the games counted. Games exactly on the line (pushes) are left out.'],
    ['L5, L10, L20', 'The last 5, 10 or 20 games he played.'],
    ['H2H', 'Head to head: games against tonight\'s opponent.'],
    ['Streak', 'How many games in a row he has gone over (or under) the line, newest first.'],
    ['Opp D', 'The opponent\'s rank by points (goals in hockey) allowed a game in the standings. Rank 1 allows the fewest.'],
    ['Def vs pos', 'What the opponent allowed a game in this stat to guards, forwards or centers over the last two weeks of box scores. Rank 1 allows the fewest.'],
    ['Matchup grade', 'A letter from the defense-vs-position rank: A+ is one of the softest defenses for his position in this stat, F one of the toughest.'],
    ['Defensive rating', 'Points allowed per 100 possessions, estimated from the team\'s season averages.'],
    ['Pace', 'Possessions a game, estimated as shots − offensive rebounds + turnovers + 0.44 × free-throw attempts. More possessions mean more chances to score.'],
    ['Usage rate', 'The share of his team\'s possessions he used (shots, free throws, turnovers) while on the floor.'],
    ['Back-to-back', 'A game on the day after another game.'],
    ['Implied chance', 'The chance a price stands for: 100 ÷ decimal odds. -110 implies 52.4%.'],
    ['No-vig price', 'A price with the sportsbook\'s margin taken out, so both sides add up to 100%.'],
    ['Expected value (EV)', 'What a bet would return on average if your chance is right. Positive EV means the price pays more than the chance deserves.'],
    ['Push', 'The stat lands exactly on the line; the bet is refunded.'],
    ['Fantasy score', 'PrizePicks\' NBA scoring: point 1, rebound 1.2, assist 1.5, block 3, steal 3, turnover −1.'],
];
export function Glossary() {
    const [q, setQ] = useState('');
    const list = TERMS.filter(([t, d]) => !q || `${t} ${d}`.toLowerCase().includes(q.toLowerCase()));
    return (
        <section className="px-card">
            <h3>Glossary</h3>
            <label className="px-search"><span className="sr-only">Search the glossary</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search terms" /></label>
            <dl className="px-gloss">{list.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        </section>
    );
}
