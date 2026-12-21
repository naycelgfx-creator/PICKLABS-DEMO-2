/*
 * Props Explorer extras: the matchup cheat sheet, a parlay calculator and a glossary.
 */
import { useState } from 'react';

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
