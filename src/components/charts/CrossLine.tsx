import { useState } from 'react';
import { Area, ComposedChart, CartesianGrid, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import './charts.css';

/*
 * Line chart with a crosshair that snaps to each point, a halftone (dot) fill under the line, and a legend that
 * turns each line on or off.
 */
export interface LineSeries { key: string; label: string; color: string }
export function CrossLine<T extends Record<string, string | number | null>>({ data, xKey, series, title, zero = false, format = (v: number) => String(v) }: {
    data: T[]; xKey: keyof T & string; series: LineSeries[]; title: string; zero?: boolean; format?: (v: number) => string;
}) {
    const [off, setOff] = useState<Set<string>>(new Set());
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return (
        <figure className="ch">
            <div className="ch-head">
                <figcaption>{title}</figcaption>
                <div className="ch-seg" role="group" aria-label="Lines">
                    {series.map((s) => <button key={s.key} aria-pressed={!off.has(s.key)} className={off.has(s.key) ? '' : 'on'} onClick={() => setOff((cur) => { const n = new Set(cur); if (n.has(s.key)) n.delete(s.key); else n.add(s.key); return n; })}><i style={{ background: s.color }} aria-hidden="true" />{s.label}</button>)}
                </div>
            </div>
            <div className="ch-box" style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                            {series.map((s) => (
                                <pattern key={s.key} id={`ht-${s.key.replace(/\W+/g, '')}`} width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill={s.color} fillOpacity=".55" /></pattern>
                            ))}
                        </defs>
                        <CartesianGrid stroke="rgb(var(--ink) / .08)" vertical={false} />
                        <XAxis dataKey={xKey as string} tickLine={false} axisLine={false} tick={{ fill: 'var(--tx-2)', fontSize: 11 }} minTickGap={16} />
                        <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--tx-2)', fontSize: 11 }} width={36} allowDecimals={false} tickFormatter={(v: number) => format(v)} />
                        {zero && <ReferenceLine y={0} stroke="rgb(var(--ink) / .3)" strokeDasharray="4 4" />}
                        <Tooltip cursor={{ stroke: 'var(--vio-tx)', strokeWidth: 1, strokeDasharray: '3 3' }} formatter={(v) => (typeof v === 'number' ? format(v) : String(v))}
                            contentStyle={{ background: 'var(--surf-2)', border: '1px solid var(--ui-border)', borderRadius: 10, color: 'var(--tx-1)' }} labelStyle={{ color: 'var(--tx-1)', fontWeight: 700 }} />
                        {series.filter((s) => !off.has(s.key)).map((s) => <Area key={`a-${s.key}`} dataKey={s.key} type="monotone" stroke="none" fill={`url(#ht-${s.key.replace(/\W+/g, '')})`} isAnimationActive={!reduce} tooltipType="none" legendType="none" />)}
                        {series.filter((s) => !off.has(s.key)).map((s) => <Line key={s.key} dataKey={s.key} name={s.label} type="monotone" stroke={s.color} strokeWidth={2.5} dot={false} activeDot={{ r: 5, stroke: 'var(--surf-1)', strokeWidth: 2 }} isAnimationActive={!reduce} animationDuration={900} connectNulls={false} />)}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
        </figure>
    );
}
