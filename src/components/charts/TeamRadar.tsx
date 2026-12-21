import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import './charts.css';

/*
 * Two teams on one radar, each in its own team color. Every spoke is scaled to the larger of the two teams on that
 * stat (that team reaches the edge), so the shape compares the two teams, not the league. Real values are in the
 * tooltip and in the table below the chart.
 */
export interface RadarTeam { abbr: string; name: string; color: string; values: Record<string, number>; ranks?: Record<string, number> }
export interface RadarAxis { key: string; label: string; lowerIsBetter?: boolean }

function lum(hex: string) { const h = hex.replace('#', ''); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function dist(a: string, b: string) { const p = (h: string) => [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16)); const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
/** A team color that can be seen on the dark page: the main color, else the team's other color, else a lighter mix. */
export function visibleColor(main: string, alt?: string) {
    const ok = (c?: string) => !!c && /^#[0-9a-f]{6}$/i.test(c) && lum(c) > 0.045;
    if (ok(main)) return main; if (ok(alt)) return alt!;
    const base = /^#[0-9a-f]{6}$/i.test(main) ? main : '#9567ff';
    const p = [0, 2, 4].map((i) => parseInt(base.slice(1 + i, 3 + i), 16)); return `#${p.map((v) => Math.round(v + (255 - v) * 0.55).toString(16).padStart(2, '0')).join('')}`;
}
/** If both teams would look alike, the second team uses its other color. */
export function pairColors(a: { color: string; alt?: string }, b: { color: string; alt?: string }) {
    const ca = visibleColor(a.color, a.alt); let cb = visibleColor(b.color, b.alt);
    if (dist(ca, cb) < 90) { const other = visibleColor(b.alt ?? '', b.color); cb = dist(ca, other) >= 90 ? other : '#e5e7eb'; }
    return [ca, cb];
}

/** Where a team ranks on a stat, as 0–100 (league leader = 100). Used only when the ranks agree with the values,
 *  so an unexpected ranking order is never drawn. */
function byRank(x: RadarAxis, a: RadarTeam, b: RadarTeam, teams?: number) {
    const ra = a.ranks?.[x.key], rb = b.ranks?.[x.key], va = a.values[x.key], vb = b.values[x.key];
    if (!teams || teams < 2 || !ra || !rb || ra > teams || rb > teams) return null;
    const better = x.lowerIsBetter ? va < vb : va > vb; const rankBetter = ra < rb;
    if (va !== vb && better !== rankBetter) return null;
    const pctile = (r: number) => Math.round((1 - (r - 1) / (teams - 1)) * 100);
    return { pa: pctile(ra), pb: pctile(rb) };
}
export function TeamRadar({ a, b, axes, title, teams }: { a: RadarTeam; b: RadarTeam; axes: RadarAxis[]; title: string; teams?: number }) {
    const ranked = axes.map((x) => byRank(x, a, b, teams));
    const useRanks = ranked.every(Boolean);
    const data = axes.map((x, i) => {
        const va = a.values[x.key], vb = b.values[x.key]; const top = Math.max(Math.abs(va), Math.abs(vb)) || 1;
        if (useRanks) return { axis: x.label, [a.abbr]: ranked[i]!.pa, [b.abbr]: ranked[i]!.pb, raw: { [a.abbr]: va, [b.abbr]: vb } };
        // For a stat where lower is better (turnovers, goals against), the smaller number reaches the edge.
        const sc = (v: number) => (x.lowerIsBetter ? (Math.min(va, vb) / (v || 1)) * 100 : (v / top) * 100);
        return { axis: x.label, [a.abbr]: Math.round(sc(va)), [b.abbr]: Math.round(sc(vb)), raw: { [a.abbr]: va, [b.abbr]: vb } };
    });
    const fmt = (v: number) => (Math.abs(v) < 1 && v !== 0 ? `${(v * 100).toFixed(1)}%` : Number.isInteger(v) ? String(v) : v.toFixed(1));
    return (
        <figure className="ch ch-radar">
            <div className="ch-head"><figcaption>{title}</figcaption>
                <div className="ch-legend inline">{[a, b].map((t) => <span key={t.abbr}><i style={{ background: t.color }} aria-hidden="true" />{t.name}</span>)}</div></div>
            <div className="ch-box" style={{ height: 280 }} aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={data} outerRadius="72%">
                        <PolarGrid stroke="rgb(var(--ink) / .18)" strokeDasharray="3 3" />
                        <PolarAngleAxis dataKey="axis" tick={{ fill: 'var(--tx-2)', fontSize: 11 }} />
                        <Tooltip formatter={(_v, name, item) => { const raw = (item?.payload as { raw: Record<string, number> } | undefined)?.raw; return [raw ? fmt(raw[String(name)]) : '—', String(name)]; }}
                            contentStyle={{ background: 'var(--surf-2)', border: '1px solid var(--ui-border)', borderRadius: 10, color: 'var(--tx-1)' }} labelStyle={{ color: 'var(--tx-1)', fontWeight: 700 }} />
                        <Radar dataKey={a.abbr} name={a.abbr} stroke={a.color} fill={a.color} fillOpacity={0.16} strokeWidth={2} dot={{ r: 2.5, fill: a.color }} isAnimationActive={false} />
                        <Radar dataKey={b.abbr} name={b.abbr} stroke={b.color} fill={b.color} fillOpacity={0.16} strokeWidth={2} dot={{ r: 2.5, fill: b.color }} isAnimationActive={false} />
                    </RadarChart>
                </ResponsiveContainer>
            </div>
            <table className="ch-table"><caption className="sr-only">{title}: each team's value per stat</caption>
                <thead><tr><th scope="col">Stat</th><th scope="col" className="num">{a.abbr}</th><th scope="col" className="num">{b.abbr}</th></tr></thead>
                <tbody>{axes.map((x) => <tr key={x.key}><th scope="row">{x.label}{x.lowerIsBetter ? <small> (lower is better)</small> : null}</th><td className="num">{fmt(a.values[x.key])}{useRanks && a.ranks?.[x.key] ? <small> · #{a.ranks[x.key]}</small> : null}</td><td className="num">{fmt(b.values[x.key])}{useRanks && b.ranks?.[x.key] ? <small> · #{b.ranks[x.key]}</small> : null}</td></tr>)}</tbody>
            </table>
            <p className="ch-note">{useRanks ? `Each spoke shows the team's league rank on that stat: the edge is 1st of ${teams}, the center is last. # is the rank.` : 'League ranks aren\'t listed for every stat, so each spoke is scaled to the better of these two teams (that team reaches the edge). Small gaps in the shape can be small real differences; check the numbers below.'}</p>
        </figure>
    );
}
