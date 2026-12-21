import { useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, Cell } from 'recharts';
import './charts.css';

/*
 * Stacked bars with a glow on the series you pick. Choose one series and the others fade, so you can read it alone.
 * Values are passed in; nothing is filled in for missing days.
 */
export interface GlowSeries { key: string; label: string; color: string }
export function GlowBars<T extends Record<string, string | number>>({ data, xKey, series, title, onSelect, selected }: {
    data: T[]; xKey: keyof T & string; series: GlowSeries[]; title: string; onSelect?: (row: T) => void; selected?: string | null;
}) {
    const [only, setOnly] = useState<string | 'all'>('all');
    const id = `glow-${title.replace(/\W+/g, '')}`;
    return (
        <figure className="ch">
            <div className="ch-head">
                <figcaption>{title}</figcaption>
                <div className="ch-seg" role="group" aria-label="Show">
                    <button aria-pressed={only === 'all'} className={only === 'all' ? 'on' : ''} onClick={() => setOnly('all')}>All</button>
                    {series.map((s) => <button key={s.key} aria-pressed={only === s.key} className={only === s.key ? 'on' : ''} onClick={() => setOnly(s.key)}><i style={{ background: s.color }} aria-hidden="true" />{s.label}</button>)}
                </div>
            </div>
            <div className="ch-box" style={{ height: 190 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="28%"
                        onClick={(e) => { const i = (e as { activeTooltipIndex?: number | string } | null)?.activeTooltipIndex; if (onSelect && i != null && data[Number(i)]) onSelect(data[Number(i)]); }}>
                        <defs>
                            <filter id={id} x="-60%" y="-20%" width="220%" height="140%"><feGaussianBlur stdDeviation="5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                        </defs>
                        <XAxis dataKey={xKey as string} tickLine={false} axisLine={false} tick={{ fill: 'var(--tx-2)', fontSize: 11 }} interval="preserveStartEnd" minTickGap={8} />
                        <Tooltip cursor={false} contentStyle={{ background: 'var(--surf-2)', border: '1px solid var(--ui-border)', borderRadius: 10, color: 'var(--tx-1)' }} labelStyle={{ color: 'var(--tx-1)', fontWeight: 700 }} itemStyle={{ color: 'var(--tx-1)' }} />
                        {series.map((s, si) => (
                            <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.color} isAnimationActive={false}
                                radius={si === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={14}
                                fillOpacity={only === 'all' || only === s.key ? 1 : 0.1} filter={only === s.key ? `url(#${id})` : undefined}>
                                {data.map((d, i) => <Cell key={i} stroke={selected && String(d[xKey]) === selected ? 'var(--vio-tx)' : 'none'} strokeWidth={2} />)}
                            </Bar>
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </figure>
    );
}
