/*
 * Player prop estimate with an honest check of how well it worked before.
 *
 * Estimate: recent games count more (weight halves every 8 games, last 20 games). The over probability is the
 * weighted share of games over the line, with one imaginary over and one imaginary under so a short streak can't
 * reach 0% or 100%. Pushes are left out.
 *
 * Check (walk-forward): for every past game that had at least MIN_PRIOR games before it, the estimate is rebuilt
 * from those earlier games only and compared with what happened. It is compared with two simple baselines:
 * the plain hit rate of all earlier games, and a coin flip (50%). Nothing from a game is used to predict that game.
 */
export interface Pt { date: string; value: number }
export const MIN_PRIOR = 10;
export const MIN_TESTS = 20;
const HALF = 8, WINDOW = 20;

export function weighted(prior: Pt[], line: number) {
    const recent = [...prior].sort((a, b) => b.date.localeCompare(a.date)).slice(0, WINDOW);
    let tot = 0, wsum = 0, over = 0, under = 0;
    recent.forEach((x, i) => { const w = 2 ** (-i / HALF); tot += w * x.value; wsum += w; if (x.value > line) over += w; else if (x.value < line) under += w; });
    return { mean: wsum ? tot / wsum : NaN, prob: over + under > 0 ? (over + 1) / (over + under + 2) : null };
}
export function seasonRate(prior: Pt[], line: number) {
    const o = prior.filter((x) => x.value > line).length, u = prior.filter((x) => x.value < line).length;
    return o + u ? (o + 1) / (o + u + 2) : null;
}
const clamp = (p: number) => Math.min(1 - 1e-6, Math.max(1e-6, p));
/** Brier score and log loss for probability forecasts of yes/no results. Lower is better. */
export function scoreProbabilities(xs: { p: number; y: 0 | 1 }[]) {
    if (!xs.length) return { n: 0, brier: null as number | null, logLoss: null as number | null };
    const brier = xs.reduce((t, x) => t + (x.p - x.y) ** 2, 0) / xs.length;
    const logLoss = -xs.reduce((t, x) => t + (x.y ? Math.log(clamp(x.p)) : Math.log(1 - clamp(x.p))), 0) / xs.length;
    return { n: xs.length, brier, logLoss };
}
/** Forecasts grouped by probability, to see whether "60%" happened about 60% of the time. */
export function calibration(xs: { p: number; y: 0 | 1 }[], edges = [0, 0.4, 0.5, 0.6, 0.7, 1.0001]) {
    return edges.slice(0, -1).map((lo, i) => {
        const hi = edges[i + 1]; const b = xs.filter((x) => x.p >= lo && x.p < hi);
        return { lo, hi: Math.min(1, hi), n: b.length, predicted: b.length ? b.reduce((t, x) => t + x.p, 0) / b.length : null, actual: b.length ? b.reduce((t, x) => t + x.y, 0) / b.length : null };
    });
}
const pctile = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; };

export function predictProp(history: Pt[], line: number) {
    const all = history.filter((x) => Number.isFinite(x.value)).sort((a, b) => a.date.localeCompare(b.date));
    if (all.length < 5) return null;
    const now = weighted(all, line);
    const model: { p: number; y: 0 | 1 }[] = [], base: { p: number; y: 0 | 1 }[] = [], coin: { p: number; y: 0 | 1 }[] = [];
    const resid: number[] = [], errModel: number[] = [], errLast5: number[] = [];
    for (let i = MIN_PRIOR; i < all.length; i++) {
        const prior = all.slice(0, i), g = all[i]; const w = weighted(prior, line);
        resid.push(g.value - w.mean); errModel.push(Math.abs(g.value - w.mean));
        const l5 = prior.slice(-5); errLast5.push(Math.abs(g.value - l5.reduce((t, x) => t + x.value, 0) / l5.length));
        if (g.value === line) continue;
        const y = g.value > line ? 1 : 0; const s = seasonRate(prior, line);
        if (w.prob != null && s != null) { model.push({ p: w.prob, y }); base.push({ p: s, y }); coin.push({ p: 0.5, y }); }
    }
    const m = scoreProbabilities(model), b = scoreProbabilities(base), c = scoreProbabilities(coin);
    const tests = m.n;
    const verdict: 'insufficient' | 'better' | 'no-better' = tests < MIN_TESTS ? 'insufficient' : m.brier! < b.brier! - 0.005 && m.brier! < c.brier! ? 'better' : 'no-better';
    const avg = (xs: number[]) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null);
    return {
        projection: now.mean,
        prob: now.prob,
        range: resid.length >= MIN_TESTS ? [now.mean + pctile(resid, 0.1), now.mean + pctile(resid, 0.9)] as [number, number] : null,
        games: Math.min(WINDOW, all.length),
        tests, verdict,
        model: m, seasonRate: b, coinFlip: c,
        mae: avg(errModel), maeLast5: avg(errLast5), maeTests: errModel.length,
        calibration: calibration(model),
    };
}
