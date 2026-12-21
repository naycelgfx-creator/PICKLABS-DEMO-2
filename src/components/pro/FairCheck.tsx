import { useMemo, useState } from 'react';
import { analyze, explain, altLines, americanToDecimal, fairDecimal } from './engine/edge';
import { devig, toAmerican } from './engine/math';
import type { predictProp } from './engine/predict';

/*
 * "Is this line fair?" for one player prop: the sportsbook price you type, the market's no-vig chance (when you also
 * type the other side), and PickLabs' own estimate — kept apart, with the probability edge and the expected value.
 * The estimate only counts as reliable when its walk-forward check had enough games; otherwise it says
 * "Insufficient data" and shows the price side only. Nothing here is fetched or guessed.
 */
type Est = NonNullable<ReturnType<typeof predictProp>>;
const pct = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? '—' : `${(x * 100).toFixed(d)}%`);
const am = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '—' : n > 0 ? `+${Math.round(n)}` : `${Math.round(n)}`);
const readAm = (s: string) => { const t = s.trim().replace(/[−–]/g, '-'); if (!/^[+-]?\d{3,5}$/.test(t)) return null; const n = Number(t); return Math.abs(n) >= 100 ? n : null; };

export function FairCheck({ est, line, side, values, stat, player, setLine }: {
    est: Est | null; line: number; side: 'over' | 'under'; values: { date: string; value: number }[]; stat: string; player: string; setLine: (n: number) => void;
}) {
    const [mine, setMine] = useState(''), [other, setOther] = useState('');
    const [lineDraft, setLineDraft] = useState('');
    const price = readAm(mine), otherPrice = readAm(other);
    const reliable = !!est && est.prob != null && est.verdict !== 'insufficient';
    const modelP = est?.prob != null ? (side === 'over' ? est.prob : 1 - est.prob) : null;
    const market = useMemo(() => {
        if (price == null || otherPrice == null) return null;
        const d = devig([americanToDecimal(price), americanToDecimal(otherPrice)], 'multiplicative');
        return d ? { p: d.probs[0], margin: (d.overround - 1) * 100 } : null; // overround is the sum of implied chances
    }, [price, otherPrice]);
    const r = price != null ? analyze({ american: price }, reliable ? modelP : null) : null;
    const alts = useMemo(() => altLines(values, line, 1, 3), [values, line]);
    const words = `${player} ${side} ${line} ${stat.toLowerCase()}`;

    return (
        <section className="pro-pv__panel fair" aria-label={`Is this line fair: ${words}`}>
            <h3>Is this line fair?</h3>
            <p className="pro-muted">Type the sportsbook price for {words}. Add the other side's price to see the market's own fair chance.</p>
            <div className="fair__in">
                <label className="field"><span>Price for {side}</span><input inputMode="numeric" placeholder="-110" value={mine} onChange={(e) => setMine(e.target.value)} aria-invalid={!!mine && price == null} /></label>
                <label className="field"><span>Price for {side === 'over' ? 'under' : 'over'} (optional)</span><input inputMode="numeric" placeholder="-110" value={other} onChange={(e) => setOther(e.target.value)} aria-invalid={!!other && otherPrice == null} /></label>
                <form className="field" onSubmit={(e) => { e.preventDefault(); const n = Number(lineDraft); if (Number.isFinite(n) && n >= 0) { setLine(Math.round(n * 2) / 2); setLineDraft(''); } }}>
                    <span>Try another line</span>
                    <span className="fair__line"><input inputMode="decimal" placeholder={String(line)} value={lineDraft} onChange={(e) => setLineDraft(e.target.value)} /><button className="pro-btn ghost" type="submit" disabled={!lineDraft.trim()}>Set</button></span>
                </form>
            </div>
            {mine && price == null && <p className="sc-warn" role="alert">Type American odds such as -110 or +145.</p>}

            <div className="fair__card">
                <div className="fair__big"><small>PickLabs estimate</small><b className="fair__model">{reliable ? pct(modelP) : 'Insufficient data'}</b>
                    <em>{reliable ? `Fair odds ${am(modelP ? toAmerican(fairDecimal(modelP)!) : null)}` : est ? `Its check had ${est.tests} earlier games; 20 are needed` : 'Fewer than 5 games in the log'}</em></div>
                <div><small>Break-even at this price</small><b>{r ? pct(r.breakEven, 2) : '—'}</b><em>{r ? `${am(price)} · ${r.decimal.toFixed(3)} decimal` : 'Type a price'}</em></div>
                <div><small>Market's fair chance</small><b>{market ? pct(market.p) : '—'}</b><em>{market ? `Book margin ${market.margin.toFixed(2)}%` : 'Needs both sides'}</em></div>
                <div><small>Probability edge</small><b className={r?.edgePts == null ? '' : r.edgePts >= 0 ? 'g' : 'r'}>{r?.edgePts == null ? '—' : `${r.edgePts >= 0 ? '+' : ''}${r.edgePts.toFixed(2)} pts`}</b><em>estimate minus break-even</em></div>
                <div><small>Expected value</small><b className={r?.ev == null ? '' : r.ev >= 0 ? 'g' : 'r'}>{r?.ev == null ? '—' : `${r.ev >= 0 ? '+' : ''}${r.ev.toFixed(2)}%`}</b><em>per bet, before limits</em></div>
            </div>

            {r && (
                <div className="fair__bars" role="img" aria-label={`Break-even ${pct(r.breakEven)}, market ${pct(market?.p)}, PickLabs ${reliable ? pct(modelP) : 'insufficient data'}`}>
                    {[['Break-even', r.breakEven, 'be'], ['Market (no-vig)', market?.p ?? null, 'mk'], ['PickLabs', reliable ? modelP : null, 'md']].map(([l, v, c]) => (
                        <div key={l as string} className="fair__bar"><span>{l as string}</span><i><u className={c as string} style={{ width: v == null ? 0 : `${(v as number) * 100}%` }} /></i><b>{pct(v as number | null)}</b></div>
                    ))}
                </div>
            )}
            {r && <p className="fair__say">{explain(r, reliable ? modelP : null)}{est?.range ? ` His projection is ${est.projection.toFixed(1)}, usually between ${est.range[0].toFixed(1)} and ${est.range[1].toFixed(1)}.` : ''}</p>}

            <div className="fair__alt">
                <h4>Other lines</h4>
                <table className="pro-rec"><caption className="sr-only">Chance {side} at nearby lines</caption>
                    <thead><tr><th scope="col">Line</th><th scope="col">Chance {side}</th><th scope="col">Fair odds</th><th scope="col"><span className="sr-only">Use</span></th></tr></thead>
                    <tbody>{alts.map((a) => { const p = a.over == null ? null : side === 'over' ? a.over : 1 - a.over; return (
                        <tr key={a.line} className={a.line === line ? 'me' : ''}><th scope="row">{a.line}</th><td className="num">{pct(p)}</td><td className="num">{p ? am(toAmerican(1 / p)) : '—'}</td>
                            <td>{a.line !== line && <button className="pro-btn ghost sm" onClick={() => setLine(a.line)}>Use</button>}</td></tr>); })}</tbody>
                </table>
                <p className="pro-muted">Same method as the estimate (last {alts[0]?.games ?? 0} games, newer ones count more). Rough guide: these lines weren't checked one by one.</p>
            </div>

            <details className="fair__why"><summary>What goes into the estimate</summary>
                <ul>
                    <li><b>Used:</b> his last {est?.games ?? 0} games of {stat.toLowerCase()}, each game counting half as much as one eight games newer. Pushes are left out.</li>
                    <li><b>Checked against:</b> his plain hit rate of earlier games and a coin flip, game by game, using only games before each one ({est?.tests ?? 0} checks).</li>
                    <li><b>Not in this estimate:</b> opponent strength, defense rankings, home or away, injuries, teammates out, minutes limits, usage, rest, pace and weather. The model doesn't measure them, so it shows no share for them.</li>
                </ul>
                {est && est.calibration.some((b) => b.n > 0) && (
                    <table className="pro-rec"><caption>How its past chances turned out</caption>
                        <thead><tr><th scope="col">Estimated</th><th scope="col">Games</th><th scope="col">Said</th><th scope="col">Happened</th></tr></thead>
                        <tbody>{est.calibration.filter((b) => b.n > 0).map((b) => <tr key={b.lo}><th scope="row">{Math.round(b.lo * 100)}–{Math.round(b.hi * 100)}%</th><td className="num">{b.n}</td><td className="num">{pct(b.predicted, 0)}</td><td className="num">{pct(b.actual, 0)}</td></tr>)}</tbody>
                    </table>
                )}
                <p className="pro-muted">Model: recent-weighted hit rate, version 1. Rebuilt from the game log each time the page opens. Not betting advice; books can limit bets and prices move.</p>
            </details>
        </section>
    );
}
