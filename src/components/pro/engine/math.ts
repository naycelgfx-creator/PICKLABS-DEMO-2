/*
 * PickLabs odds engine: pure math, decimal odds inside, no network and no DOM, so the website, the iPhone app
 * and the tests all run the same code.
 *
 * Methods and credits (see THIRD_PARTY_NOTICES.md):
 *  - Power and Shin cut removal follow sports-skills by Machina Sports (MIT), after Štrumbelj (2014) and Shin (1993).
 *  - Exchange commission on winnings and the middle gap and outcome breakdown follow edge-scanner (MIT).
 *  - Rounding stakes and then recalculating the result follows arbflo (MIT).
 */

export type OddsFormat = 'american' | 'decimal' | 'fractional';

/* ---------- Odds formats ---------- */
export function toDecimal(v: number | string, fmt: OddsFormat): number {
    if (fmt === 'fractional') {
        const [a, b] = String(v).split('/').map(Number);
        if (!(a >= 0) || !(b > 0)) return NaN;
        return 1 + a / b;
    }
    const x = Number(v);
    if (!Number.isFinite(x)) return NaN;
    if (fmt === 'decimal') return x > 1 ? x : NaN;
    if (x >= 100) return 1 + x / 100;
    if (x <= -100) return 1 + 100 / -x;
    return NaN; // American odds between -100 and +100 don't exist
}
export function toAmerican(d: number): number { const x = Math.round(d * 1e9) / 1e9; return x >= 2 ? Math.round((x - 1) * 100) : Math.round(-100 / (x - 1)); }
export function toFractional(d: number): string {
    const x = d - 1; let best = [Math.round(x), 1], err = Math.abs(x - best[0]);
    for (let den = 2; den <= 100; den++) { const num = Math.round(x * den); const e = Math.abs(x - num / den); if (e < err - 1e-9) { best = [num, den]; err = e; } if (e < 1e-6) break; }
    const g = (a: number, b: number): number => (b ? g(b, a % b) : a); const k = g(best[0], best[1]) || 1;
    return `${best[0] / k}/${best[1] / k}`;
}
export function fmt(d: number, f: OddsFormat | 'percent'): string {
    if (!Number.isFinite(d) || d <= 1) return '—';
    if (f === 'decimal') return d.toFixed(2);
    if (f === 'fractional') return toFractional(d);
    if (f === 'percent') return `${(100 / d).toFixed(1)}%`;
    const a = toAmerican(d); return a > 0 ? `+${a}` : `${a}`;
}
export const implied = (d: number) => 1 / d;

/* ---------- Removing the bookmaker's cut ---------- */
export type DevigMethod = 'multiplicative' | 'additive' | 'power' | 'shin' | 'probit' | 'average' | 'worst';
export const DEVIG_METHODS: { id: DevigMethod; label: string; help: string }[] = [
    { id: 'multiplicative', label: 'Multiplicative', help: 'Scales every side by the same factor so they add up to 100%.' },
    { id: 'additive', label: 'Additive', help: 'Takes the same amount off every side.' },
    { id: 'power', label: 'Power', help: 'Raises every side to the same power; takes more off long shots.' },
    { id: 'shin', label: 'Shin', help: 'Assumes part of the money is from bettors with inside information; takes more off long shots.' },
    { id: 'probit', label: 'Probit', help: 'Shifts every side by the same amount on the normal-curve scale.' },
    { id: 'average', label: 'Average', help: 'The average of the five methods above (multiplicative, additive, power, Shin, probit) that give a valid result.' },
    { id: 'worst', label: 'Worst case', help: 'For each side, the lowest fair probability any of the five methods gives, so the edge shown is the smallest one. These no longer add up to 100%.' },
];
export interface Devigged { probs: number[]; overround: number; param: number }

function bisect(residual: (x: number) => number, lo: number, hi: number) {
    for (let i = 0; i < 2200; i++) { const mid = (lo + hi) / 2; if (!(lo < mid && mid < hi)) break; if (residual(mid) > 0) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
}
/* Normal distribution for the probit method: Graeme West's double-precision cumulative normal (Hart, 1968), accurate to about 1e-15. */
export function normCdf(z: number) {
    const x = Math.abs(z); let c: number;
    if (x > 37) c = 0;
    else {
        const e = Math.exp(-x * x / 2);
        if (x < 7.07106781186547) {
            let n = 3.52624965998911e-2 * x + 0.700383064443688; n = n * x + 6.37396220353165; n = n * x + 33.912866078383; n = n * x + 112.079291497871; n = n * x + 221.213596169931; n = n * x + 220.206867912376;
            let d = 8.83883476483184e-2 * x + 1.75566716318264; d = d * x + 16.064177579207; d = d * x + 86.7807322029461; d = d * x + 296.564248779674; d = d * x + 637.333633378831; d = d * x + 793.826512519948; d = d * x + 440.413735824752;
            c = e * n / d;
        } else { const t = x + 1 / (x + 2 / (x + 3 / (x + 4 / (x + 0.65)))); c = e / t / 2.506628274631; }
    }
    return z > 0 ? 1 - c : c;
}
export function invNorm(p: number) { // Acklam's rational approximation, then two Newton steps
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const pl = 0.02425; let q: number, x: number;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else if (p <= 1 - pl) { q = p - 0.5; const rr = q * q; x = (((((a[0] * rr + a[1]) * rr + a[2]) * rr + a[3]) * rr + a[4]) * rr + a[5]) * q / (((((b[0] * rr + b[1]) * rr + b[2]) * rr + b[3]) * rr + b[4]) * rr + 1); }
    else { q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    for (let i = 0; i < 2; i++) { const e = normCdf(x) - p; x -= e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2); }
    return x;
}
const fsum = (xs: number[]) => { let s = 0, c = 0; for (const x of xs) { const y = x - c; const t = s + y; c = t - s - y; s = t; } return s; };

/**
 * Fair probabilities from one book's prices for every outcome of one market.
 * Returns null when the method can't apply: a price of 1 or less, an additive result below 0,
 * or (for power and Shin) a market priced under 100%.
 */
export function devig(prices: number[], method: DevigMethod = 'multiplicative'): Devigged | null {
    if (prices.length < 2 || prices.some((d) => !(d > 1))) return null;
    const r = prices.map((d) => 1 / d); const S = fsum(r); const e = S - 1;
    if (method === 'multiplicative') return { probs: r.map((x) => x / S), overround: S, param: S };
    if (method === 'additive') { const cut = e / r.length; const p = r.map((x) => x - cut); return p.some((x) => x < 0) ? null : { probs: p, overround: S, param: cut }; }
    if (method === 'worst') {
        const each = (['multiplicative', 'additive', 'power', 'shin', 'probit'] as DevigMethod[]).map((m) => devig(prices, m)).filter((x): x is Devigged => !!x);
        if (!each.length) return null;
        return { probs: r.map((_, i) => Math.min(...each.map((x) => x.probs[i]))), overround: S, param: each.length };
    }
    if (method === 'average') {
        const each = (['multiplicative', 'additive', 'power', 'shin', 'probit'] as DevigMethod[]).map((m) => devig(prices, m)).filter((x): x is Devigged => !!x);
        if (!each.length) return null;
        return { probs: r.map((_, i) => fsum(each.map((x) => x.probs[i])) / each.length), overround: S, param: each.length };
    }
    if (method === 'probit') {
        // Find c so that Σ Φ(Φ⁻¹(rᵢ) − c) = 1, then pᵢ = Φ(Φ⁻¹(rᵢ) − c).
        if (r.some((x) => x >= 1)) return null;
        const zs = r.map(invNorm); const res = (c: number) => fsum(zs.map((z) => normCdf(z - c))) - 1;
        let lo = -5, hi = 5; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (res(mid) > 0) lo = mid; else hi = mid; }
        const c = (lo + hi) / 2; return { probs: zs.map((z) => normCdf(z - c)), overround: S, param: c };
    }
    if (e < 0) return null;
    if (e === 0) return { probs: r, overround: S, param: method === 'power' ? 1 : 0 };
    if (method === 'power') {
        const logs = r.map((p) => (p >= 0.5 ? Math.log1p(p - 1) : Math.log(p)));
        let top = 0; logs.forEach((v, i) => { if (v > logs[top]) top = i; });
        const residual = (k: number) => fsum([Math.expm1(k * logs[top]), ...logs.filter((_, i) => i !== top).map((v) => Math.exp(k * v))]);
        let hi = 2; while (residual(hi) > 0 && hi < 2 ** 60) hi *= 2;
        const k = bisect(residual, 1, hi);
        return { probs: logs.map((v) => Math.exp(k * v)), overround: S, param: k };
    }
    // Shin (1993): solve for z, the share of insider money, so the adjusted probabilities add to 1.
    const shares = r.map((p) => p / S);
    const root = (p: number, z: number) => Math.hypot(z, 2 * p * Math.sqrt((1 - z) / S));
    const residual = (z: number) => fsum(r.map((p, i) => { const d = root(p, z); const gap = (p * e - z * ((1 - p) + e)) / S; return shares[i] * (4 * p / (2 * p + Math.max(d - z, 0))) / (d + z) * gap; }));
    const z = bisect(residual, 0, 1);
    return { probs: r.map((p, i) => shares[i] * (2 * p / (root(p, z) + z))), overround: S, param: z };
}

/* ---------- Fair price from several books ---------- */
export interface BookLine { book: string; prices: number[]; updated?: number }
/**
 * Weighted average of each book's fair probabilities. The target book is left out, so a book is never
 * compared with itself. Books without a weight count as 1; a weight of 0 leaves a book out.
 */
export interface Consensus { probs: number[]; books: string[]; weights: Record<string, number>; perBook: Record<string, number[]>; missingRequired: string[] }
/**
 * Weighted average of each book's own fair probabilities (each book is de-vigged first). The target book is left out,
 * so a book is never compared with itself. Only books with a weight above 0 count; weights are normalized over the books
 * that are actually present, so three books at 50 each count one third each. If a required book is missing, there is no fair price.
 */
export function consensus(lines: BookLine[], method: DevigMethod, weights: Record<string, number> = {}, exclude?: string, required: string[] = []): Consensus | null {
    const present = new Set(lines.map((l) => l.book));
    const missingRequired = required.filter((b) => b !== exclude && !present.has(b));
    if (missingRequired.length) return null;
    let tot = 0; let acc: number[] | null = null; const used: string[] = []; const perBook: Record<string, number[]> = {}; const raw: Record<string, number> = {};
    for (const l of lines) {
        if (l.book === exclude) continue;
        const w = weights[l.book] ?? 0; if (!(w > 0)) continue;
        const f = devig(l.prices, method); if (!f) continue;
        acc = acc ? acc.map((x, i) => x + w * f.probs[i]) : f.probs.map((x) => w * x); tot += w; used.push(l.book); perBook[l.book] = f.probs; raw[l.book] = w;
    }
    if (!acc || !tot) return null;
    return { probs: acc.map((x) => x / tot), books: used, weights: Object.fromEntries(Object.entries(raw).map(([k, w]) => [k, w / tot])), perBook, missingRequired };
}
/** PickLabs variation: how far apart the reference books' fair probabilities are for one side (max − min, in percentage points). */
export function variation(perBook: Record<string, number[]>, i: number) { const v = Object.values(perBook).map((p) => p[i]); return v.length < 2 ? 0 : (Math.max(...v) - Math.min(...v)) * 100; }
/** Weighted standard deviation of the reference books' fair probabilities for one side, in percentage points. */
export function weightedSd(perBook: Record<string, number[]>, weights: Record<string, number>, i: number) {
    const ks = Object.keys(perBook); if (ks.length < 2) return 0; const m = ks.reduce((s, k) => s + weights[k] * perBook[k][i], 0);
    return Math.sqrt(ks.reduce((s, k) => s + weights[k] * (perBook[k][i] - m) ** 2, 0)) * 100;
}

/* ---------- Expected value and bet size ---------- */
/** EV% = (probability × decimal odds − 1) × 100 */
export const evPct = (p: number, d: number) => (p * d - 1) * 100;
/** Kelly: f = (b·p − q) / b with b = d − 1, times the fraction you choose. Never below 0. */
export function kelly(p: number, d: number, fraction = 1) { const b = d - 1; if (!(b > 0)) return 0; return Math.max(0, ((b * p - (1 - p)) / b) * fraction); }

/* ---------- Commission ---------- */
/** Exchanges take a commission from winnings only: the price you actually get is 1 + (d − 1)(1 − c). */
export const afterCommission = (d: number, c = 0) => (c > 0 && d > 1 ? 1 + (d - 1) * (1 - c) : d);

/* ---------- Arbitrage ---------- */
export interface ArbLeg { price: number; commission?: number; max?: number }
export interface ArbResult { sum: number; theoreticalPct: number; stakes: number[]; idealStakes: number[]; total: number; returns: number[]; minProfit: number; maxProfit: number; profitPct: number; capped: boolean }
/**
 * Stakes for outcomes that together cover every result. S = Σ 1/odds; there is a candidate when S < 1.
 * Theoretical profit% = (1/S − 1) × 100; stake_i = total × (1/odds_i) / S.
 * Stakes are then rounded (and capped at any book limit) and the result is recalculated from the rounded stakes.
 */
export function arbitrage(legs: ArbLeg[], total: number, round = 0): ArbResult | null {
    if (legs.length < 2 || !(total > 0)) return null;
    const eff = legs.map((l) => afterCommission(l.price, l.commission));
    if (eff.some((d) => !(d > 1))) return null;
    const sum = fsum(eff.map((d) => 1 / d));
    const idealStakes = eff.map((d) => (total * (1 / d)) / sum);
    let capped = false;
    let stakes = idealStakes.map((s, i) => { const m = legs[i].max; if (m != null && s > m) { capped = true; return m; } return s; });
    if (capped) { // keep every result equal under the cap: scale all stakes down to the tightest limit
        const k = Math.min(...idealStakes.map((s, i) => (legs[i].max != null ? legs[i].max! / s : Infinity)));
        stakes = idealStakes.map((s) => s * k);
    }
    if (round > 0) stakes = stakes.map((s) => Math.round(s / round) * round);
    const t = fsum(stakes); const returns = stakes.map((s, i) => s * eff[i]);
    const minProfit = Math.min(...returns) - t, maxProfit = Math.max(...returns) - t;
    return { sum, theoreticalPct: (1 / sum - 1) * 100, stakes, idealStakes, total: t, returns, minProfit, maxProfit, profitPct: t ? (minProfit / t) * 100 : 0, capped };
}

/* ---------- Middles ---------- */
/**
 * A leg wins when the result is above (gt) or below (lt) its number and pushes (stake back) when it lands on it.
 * Totals: Over 221.5 = { dir: 'gt', at: 221.5 }; Under 223.5 = { dir: 'lt', at: 223.5 }.
 * Spreads use the second team's winning margin: first team +7.5 = { dir: 'lt', at: 7.5 }, second team −6.5 = { dir: 'gt', at: 6.5 }.
 */
export interface MidLeg { price: number; dir: 'gt' | 'lt'; at: number; stake: number; commission?: number }
export function legResult(l: MidLeg, v: number) {
    const d = afterCommission(l.price, l.commission);
    if (v === l.at) return 0;
    const win = l.dir === 'gt' ? v > l.at : v < l.at;
    return win ? l.stake * (d - 1) : -l.stake;
}
export interface MiddleScenario { from: number; to: number; profit: number; kind: 'both' | 'one' | 'push' }
export interface MiddleResult { window: [number, number] | null; gap: number; both: number; miss: number[]; maxProfit: number; maxLoss: number; breakEven: number | null; scenarios: MiddleScenario[]; total: number }
export function middle(a: MidLeg, b: MidLeg): MiddleResult | null {
    if (a.dir === b.dir) return null;
    const lo = a.dir === 'gt' ? a : b, hi = a.dir === 'gt' ? b : a; // lo wins above its number, hi wins below its number
    const gap = hi.at - lo.at;
    if (gap <= 0) return null;
    const pts = [...new Set([Math.floor(lo.at) - 1, ...range(Math.floor(lo.at), Math.ceil(hi.at)), Math.ceil(hi.at) + 1])];
    const at = (v: number) => legResult(a, v) + legResult(b, v);
    const scenarios: MiddleScenario[] = [];
    for (const v of pts) {
        const p = at(v); const kind = v > lo.at && v < hi.at ? 'both' : v === lo.at || v === hi.at ? 'push' : 'one';
        const last = scenarios[scenarios.length - 1];
        if (last && last.kind === kind && Math.abs(last.profit - p) < 1e-9 && last.to === v - 1) last.to = v; else scenarios.push({ from: v, to: v, profit: p, kind });
    }
    const inside = range(Math.floor(lo.at) + 1, Math.ceil(hi.at) - 1).filter((v) => v > lo.at && v < hi.at);
    const both = inside.length ? at(inside[0]) : Math.max(...scenarios.map((s) => s.profit));
    const miss = [at(Math.floor(lo.at) - 1), at(Math.ceil(hi.at) + 1)];
    const all = scenarios.map((s) => s.profit).concat(miss);
    const maxProfit = Math.max(...all), maxLoss = Math.min(...all);
    const worst = Math.min(...miss);
    // Chance of landing in the middle needed to break even, using the worse of the two miss results.
    const breakEven = worst >= 0 ? 0 : both > worst ? -worst / (both - worst) : null;
    return { window: inside.length ? [inside[0], inside[inside.length - 1]] : null, gap, both, miss, maxProfit, maxLoss, breakEven, scenarios, total: a.stake + b.stake };
}
/** Stakes so both misses give the same result: each side returns the same amount when it wins alone (stakeA × dA = stakeB × dB). */
export function balancedStakes(dA: number, dB: number, total: number): [number, number] {
    if (!(dA > 1 && dB > 1)) return [0, 0];
    const a = (total / dA) / (1 / dA + 1 / dB); return [a, total - a];
}
/** Expected result of a middle from a real distribution of past results (value → count). */
export function middleEV(a: MidLeg, b: MidLeg, dist: Map<number, number>) {
    let n = 0, s = 0, hit = 0;
    for (const [v, c] of dist) { n += c; s += c * (legResult(a, v) + legResult(b, v)); const lo = a.dir === 'gt' ? a.at : b.at, hi = a.dir === 'gt' ? b.at : a.at; if (v > lo && v < hi) hit += c; }
    return n ? { ev: s / n, hitRate: hit / n, games: n } : null;
}
function range(a: number, b: number) { const out: number[] = []; for (let v = a; v <= b; v++) out.push(v); return out; }

/* ---------- Closing line value ---------- */
/** CLV = closing fair probability ÷ the probability your price implied − 1 (sports-skills' definition). */
export const clv = (betPrice: number, closeFairProb: number) => closeFairProb * betPrice - 1;

/* ---------- Names ---------- */
export const normName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z0-9]/g, '');
