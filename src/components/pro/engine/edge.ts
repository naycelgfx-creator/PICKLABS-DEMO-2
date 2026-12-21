/*
 * "Is this line fair?" — price analysis for one selection, built on the existing math (no second engine).
 *
 * Three probabilities are kept apart and never mixed up:
 *   implied   — straight from the sportsbook price (includes the book's margin);
 *   market    — the no-vig probability from the book prices (only when the other side or other books are known);
 *   model     — PickLabs' own estimate (only when the model has one; otherwise "insufficient data").
 * Probability edge (percentage points) and expected value (percent of stake) are different numbers and are named so.
 * Pushes and commission are handled: a push returns the stake, commission comes off winnings.
 */
import { toDecimal, toAmerican, afterCommission } from './math';

export interface PriceInput { american: number; commission?: number; pushProb?: number }
export interface EdgeResult {
    decimal: number; american: number;
    implied: number;          // 1 / decimal (raw, with the book's margin)
    breakEven: number;        // win chance needed to break even, after commission and pushes
    fairDecimal: number | null; fairAmerican: number | null; // from the model (or market) probability
    edgePts: number | null;   // (probability − break-even) × 100, percentage points
    ev: number | null;        // expected profit per 1 staked, in percent
}
export const americanToDecimal = (a: number) => toDecimal(a, 'american');
export function decimalToAmerican(d: number) { return toAmerican(d); }

/** Win chance needed to break even. With a push chance q, wins and losses share the rest: p·(d−1) = (1−p−q). */
export function breakEven(decimal: number, pushProb = 0) { return (1 - pushProb) / decimal; }

/** Expected value in percent of stake for win chance p, push chance q (stake back), after commission on winnings. */
export function expectedValue(p: number, decimal: number, pushProb = 0) { const lose = 1 - p - pushProb; return (p * (decimal - 1) - lose) * 100; }

/** Fair odds for a win chance, with pushes taken out of the denominator (the price at which EV is zero). */
export function fairDecimal(p: number, pushProb = 0) { return p > 0 ? (1 - pushProb) / p : null; }

export function analyze({ american, commission = 0, pushProb = 0 }: PriceInput, prob: number | null): EdgeResult {
    const raw = americanToDecimal(american), d = afterCommission(raw, commission);
    const be = breakEven(d, pushProb);
    const fd = prob != null && prob > 0 && prob < 1 ? fairDecimal(prob, pushProb) : null;
    return {
        decimal: raw, american, implied: 1 / raw, breakEven: be,
        fairDecimal: fd, fairAmerican: fd != null ? Math.round(toAmerican(fd)) : null,
        edgePts: prob != null ? (prob - be) * 100 : null,
        ev: prob != null ? expectedValue(prob, d, pushProb) : null,
    };
}

/** Plain-language summary from verified numbers only. */
export function explain(r: EdgeResult, prob: number | null, label = 'PickLabs', fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`)) {
    const p2 = (x: number) => `${(x * 100).toFixed(2)}%`;
    const head = `At ${fmt(r.american)}, the sportsbook price needs a ${p2(r.breakEven)} win chance to break even.`;
    if (prob == null || r.edgePts == null || r.ev == null) return `${head} ${label} doesn't have a reliable estimate for this one, so there's no edge to show.`;
    const dir = r.edgePts >= 0 ? 'above' : 'below';
    return `${head} ${label} estimates ${p2(prob)}, ${Math.abs(r.edgePts).toFixed(2)} percentage points ${dir} that, for an estimated expected value of ${r.ev >= 0 ? '+' : ''}${r.ev.toFixed(2)}% per bet. Fair odds by this estimate: ${r.fairAmerican != null ? fmt(r.fairAmerican) : '—'}.`;
}

/** Share of past games over each nearby line (pushes left out), newest games weighted more — for alternative lines. */
export function altLines(values: { date: string; value: number }[], center: number, step = 1, n = 3, weight = (i: number) => 2 ** (-i / 8)) {
    const recent = [...values].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
    const out: { line: number; over: number | null; games: number }[] = [];
    for (let k = -n; k <= n; k++) {
        const line = Math.round((center + k * step) * 2) / 2;
        let o = 0, u = 0; recent.forEach((x, i) => { const w = weight(i); if (x.value > line) o += w; else if (x.value < line) u += w; });
        out.push({ line, over: o + u > 0 ? (o + 1) / (o + u + 2) : null, games: recent.length });
    }
    return out;
}
