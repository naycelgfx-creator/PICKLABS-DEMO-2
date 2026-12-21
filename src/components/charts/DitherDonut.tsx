import { useEffect, useRef, useState } from 'react';
import './charts.css';

/*
 * A donut drawn pixel by pixel with an ordered (Bayer) dither: each slice is shaded with a 1-bit dot pattern that
 * gets denser toward the outside edge. Drawn on a canvas; a plain list next to it gives the same numbers in words.
 */
export interface Slice { label: string; value: number; color: string }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export function DitherDonut({ data, title, center, size = 200 }: { data: Slice[]; title: string; center?: { big: string; small: string }; size?: number }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const [hover, setHover] = useState<number | null>(null);
    const total = data.reduce((t, s) => t + Math.max(0, s.value), 0);
    useEffect(() => {
        const c = ref.current; if (!c) return;
        const px = 3; const n = Math.floor(size / px); c.width = n; c.height = n;
        const ctx = c.getContext('2d'); if (!ctx) return;
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const img = ctx.createImageData(n, n); const R = n / 2, r0 = R * 0.56;
        const rgb = data.map((s) => { const h = s.color.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); });
        const ends: number[] = []; let acc = 0; for (const s of data) { acc += total ? Math.max(0, s.value) / total : 0; ends.push(acc); }
        let raf = 0; const t0 = performance.now();
        const draw = (sweep: number) => {
            for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
                const dx = x + 0.5 - R, dy = y + 0.5 - R, d = Math.hypot(dx, dy); const o = (y * n + x) * 4;
                img.data[o + 3] = 0;
                if (d > R || d < r0 || !total) continue;
                const a = ((Math.atan2(dx, -dy) / (2 * Math.PI)) + 1) % 1; if (a > sweep) continue;
                const k = ends.findIndex((e) => a <= e); if (k < 0) continue;
                const dim = hover != null && hover !== k;
                const density = 0.35 + 0.6 * ((d - r0) / (R - r0)); // denser toward the outer edge
                if (density < BAYER[(y % 4) * 4 + (x % 4)]) continue;
                img.data[o] = rgb[k][0]; img.data[o + 1] = rgb[k][1]; img.data[o + 2] = rgb[k][2]; img.data[o + 3] = dim ? 60 : 255;
            }
            ctx.putImageData(img, 0, 0);
        };
        if (reduce) { draw(1); return; }
        const step = (t: number) => { const p = Math.min(1, (t - t0) / 700); draw(1 - (1 - p) ** 3); if (p < 1) raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [data, total, size, hover]);
    const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const b = e.currentTarget.getBoundingClientRect(); const dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2;
        const d = Math.hypot(dx, dy) / (b.width / 2); if (d < 0.56 || d > 1 || !total) { setHover(null); return; }
        const a = ((Math.atan2(dx, -dy) / (2 * Math.PI)) + 1) % 1; let acc = 0;
        setHover(data.findIndex((s) => (acc += Math.max(0, s.value) / total) >= a));
    };
    const h = hover != null ? data[hover] : null;
    return (
        <figure className="ch ch-donut">
            <figcaption>{title}</figcaption>
            <div className="ch-donut__row">
                <div className="ch-donut__art" style={{ width: size, height: size }}>
                    <canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
                    <div className="ch-donut__mid" aria-hidden="true">{h ? <><b>{h.value}</b><small>{h.label}</small></> : center ? <><b>{center.big}</b><small>{center.small}</small></> : null}</div>
                </div>
                <ul className="ch-legend">
                    {data.map((s, i) => (
                        <li key={s.label}><button className={hover === i ? 'on' : ''} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                            <i style={{ background: s.color }} aria-hidden="true" />{s.label} <b>{s.value}</b>{total ? <small>{Math.round((s.value / total) * 100)}%</small> : null}
                        </button></li>
                    ))}
                </ul>
            </div>
        </figure>
    );
}
