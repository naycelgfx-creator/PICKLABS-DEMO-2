import { useEffect, useRef, useState } from 'react';
import './effects.css';

/*
 * Homepage motion, drawn by PickLabs (no outside code): neon light trails behind the hero, a typing "ask" box with
 * shortcuts to real pages, a league logo strip, a headline that lights up word by word as you scroll, and a
 * "how it works" timeline with a dot that travels as you scroll. With "reduce motion" on, everything is still.
 */
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------- Light trails ---------- */
const TRAIL_COLORS = ['#b6ff3b', '#9567ff', '#c4b5fd', '#38bdf8', '#f472b6', '#facc15'];
export function LightTrails() {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const c = ref.current; if (!c) return; const ctx = c.getContext('2d'); if (!ctx) return;
        let w = 0, h = 0, raf = 0, visible = true; const t0 = performance.now();
        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        const size = () => { const b = c.getBoundingClientRect(); w = b.width; h = b.height; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
        // Four bundles of strands: two arcs from the top corners, two sweeps from the lower sides.
        const bundles = [
            { from: [-0.05, 0.28], c1: [0.25, 0.25], c2: [0.42, 0.62], to: [0.36, 0.58], n: 9, hue: 0 },
            { from: [1.05, 0.30], c1: [0.75, 0.25], c2: [0.58, 0.62], to: [0.64, 0.58], n: 9, hue: 1 },
            { from: [-0.05, 0.92], c1: [0.2, 0.7], c2: [0.38, 0.72], to: [0.44, 0.74], n: 12, hue: 2 },
            { from: [1.05, 0.88], c1: [0.85, 0.68], c2: [0.66, 0.66], to: [0.6, 0.7], n: 7, hue: 3 },
        ];
        const draw = (t: number) => {
            ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
            const small = w < 640;
            for (const [bi, b] of bundles.entries()) for (let i = 0; i < (small ? Math.ceil(b.n / 2) : b.n); i++) {
                const k = i / b.n; const wob = Math.sin(t / 2600 + i * 0.6 + bi) * 0.018; const spread = (k - 0.5) * 0.09;
                const p = (v: number[], dy: number) => [v[0] * w, (v[1] + dy) * h];
                const [x0, y0] = p(b.from, spread), [x1, y1] = p(b.c1, spread + wob), [x2, y2] = p(b.c2, spread * 0.6 - wob), [x3, y3] = p(b.to, spread * 0.3);
                const col = TRAIL_COLORS[(b.hue + i) % TRAIL_COLORS.length];
                const g = ctx.createLinearGradient(x0, y0, x3, y3); g.addColorStop(0, `${col}00`); g.addColorStop(0.45, `${col}cc`); g.addColorStop(1, `${col}10`);
                ctx.strokeStyle = g; ctx.lineWidth = 1.3 + (i % 3) * 0.6; ctx.globalAlpha = 0.75;
                ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(x1, y1, x2, y2, x3, y3); ctx.stroke();
                // A bright spark that runs along a few strands.
                if (i % 4 === 0) {
                    const s = ((t / 3200 + i * 0.13 + bi * 0.25) % 1); const q = 1 - s;
                    const sx = q ** 3 * x0 + 3 * q * q * s * x1 + 3 * q * s * s * x2 + s ** 3 * x3, sy = q ** 3 * y0 + 3 * q * q * s * y1 + 3 * q * s * s * y2 + s ** 3 * y3;
                    const r = ctx.createRadialGradient(sx, sy, 0, sx, sy, 16); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
                    ctx.globalAlpha = 0.6 * Math.sin(Math.PI * s); ctx.fillStyle = r; ctx.beginPath(); ctx.arc(sx, sy, 16, 0, Math.PI * 2); ctx.fill();
                }
            }
            ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        };
        size();
        const still = reduced();
        // About 30 frames a second is plenty for slow trails and halves the work; start only after the page has loaded
        // and the browser is idle, so the headline and buttons appear first.
        let last = 0;
        const loop = (t: number) => { if (visible && document.visibilityState === 'visible' && t - last > 32) { last = t; draw(t - t0); } raf = requestAnimationFrame(loop); };
        let idle = 0;
        const begin = () => { draw(0); if (!still) raf = requestAnimationFrame(loop); };
        const later = () => { const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback; if (ric) idle = ric(begin, { timeout: 2500 }); else idle = window.setTimeout(begin, 1200); };
        if (still) draw(4000); else if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
        const ro = new ResizeObserver(() => { size(); if (still) draw(4000); }); ro.observe(c);
        const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(c);
        return () => { cancelAnimationFrame(raf); window.removeEventListener('load', later); const cic = (window as Window & { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback; if (cic) cic(idle); clearTimeout(idle); ro.disconnect(); io.disconnect(); };
    }, []);
    return <canvas ref={ref} className="fx-trails" aria-hidden="true" />;
}

/* ---------- Ask box ---------- */
const SHORTCUTS: { label: string; to: string; d: string }[] = [
    { label: 'Player props', to: '/pro#props', d: 'M4 20V10m6 10V4m6 16v-7m6 7H2' },
    { label: "Today's games", to: '/pro#games', d: 'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7' },
    { label: 'Compare prices', to: '/pro#scan/ev', d: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
    { label: 'Odds calculator', to: '/pro#scan/calc', d: 'M6 3h12v18H6zM9 7h6M9 11h1m4 0h1M9 15h1m4 0h1' },
    { label: 'Track record', to: '/record', d: 'M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
];
const EXAMPLES = ["Show tonight's player props", "Check a player's last 10 games", 'Compare prices across sportsbooks', 'Turn +150 into a probability', 'See every pick PickLabs graded'];
/** Where a typed request goes. Plain keyword matching; it never makes up an answer. */
export function routeFor(q: string) {
    const s = q.toLowerCase();
    if (/record|graded|history|win rate/.test(s)) return '/record';
    if (/calc|convert|probab|kelly|parlay|odds to|\+\d|-\d{3}/.test(s)) return '/pro#scan/calc';
    if (/price|book|odds|ev\b|\+ev|arb|middle|line move/.test(s)) return '/pro#scan/ev';
    if (/game|schedule|team|matchup|score/.test(s)) return '/pro#games';
    return '/pro#props';
}
export function AskBox({ onGo }: { onGo: (to: string) => void }) {
    const [text, setText] = useState('');
    const [typed, setTyped] = useState('');
    const [focus, setFocus] = useState(false);
    useEffect(() => {
        if (reduced() || focus || text) { setTyped(EXAMPLES[0]); return; }
        let i = 0, j = 0, back = false, wait = 0; const id = setInterval(() => {
            if (wait) { wait--; return; }
            const full = EXAMPLES[i];
            if (!back) { j++; if (j >= full.length) { back = true; wait = 28; } }
            else { j -= 2; if (j <= 0) { j = 0; back = false; i = (i + 1) % EXAMPLES.length; wait = 4; } }
            setTyped(full.slice(0, j));
        }, 45);
        return () => clearInterval(id);
    }, [focus, text]);
    return (
        <div className="fx-ask">
            <form className="fx-ask__box" role="search" onSubmit={(e) => { e.preventDefault(); onGo(routeFor(text || typed)); }}>
                <span className="fx-ask__tag" aria-hidden="true">Ask</span>
                <label className="fx-ask__field"><span className="sr-only">What do you want to research?</span>
                    <input value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} placeholder="" autoComplete="off" />
                    {!text && <span className="fx-ask__ghost" aria-hidden="true">{typed}<i className="fx-caret" /></span>}
                </label>
                <button type="submit" className="fx-ask__run">Go</button>
            </form>
            <nav className="fx-chips" aria-label="Shortcuts">
                {SHORTCUTS.map((s) => <a key={s.to} href={s.to} onClick={(e) => { e.preventDefault(); onGo(s.to); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={s.d} /></svg>{s.label}</a>)}
            </nav>
        </div>
    );
}

/* ---------- League logo strip ---------- */
const LEAGUES = [['nba', 'NBA'], ['nfl', 'NFL'], ['nhl', 'NHL'], ['mlb', 'MLB'], ['ncaaf', 'College football'], ['ncaab', 'College basketball'], ['epl', 'Premier League']];
export function LeagueMarquee() {
    const row = LEAGUES.map(([k, n]) => <span key={k} className="fx-mq__item"><img src={`/leagues/${k}.png`} alt="" width={28} height={28} loading="lazy" />{n}</span>);
    return (
        <div className="fx-mq" role="region" aria-label="Leagues PickLabs covers">
            <p className="sr-only">{LEAGUES.map(([, n]) => n).join(', ')}</p>
            <div className="fx-mq__track" aria-hidden="true"><div className="fx-mq__row">{row}</div><div className="fx-mq__row">{row}</div></div>
        </div>
    );
}

/* ---------- Scroll progress of an element (0 → 1 while it crosses the screen) ---------- */
function useScrollProgress<T extends HTMLElement>(start = 0.85, end = 0.35) {
    const ref = useRef<T>(null); const [p, setP] = useState(reduced() ? 1 : 0);
    useEffect(() => {
        if (reduced()) return; let raf = 0;
        const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const el = ref.current; if (!el) return; const b = el.getBoundingClientRect(), vh = window.innerHeight;
            const a = vh * start - b.top, len = b.height + vh * (start - end); setP(Math.max(0, Math.min(1, a / len))); }); };
        on(); window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
        return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
    }, [start, end]);
    return [ref, p] as const;
}

/* ---------- Words that light up as you scroll ---------- */
export function ScrollWords({ text, strong = [] }: { text: string; strong?: string[] }) {
    const [ref, p] = useScrollProgress<HTMLParagraphElement>(0.9, 0.45);
    const words = text.split(' ');
    return (
        <p ref={ref} className="fx-words">
            {words.map((wd, i) => { const on = p * words.length > i; const bright = strong.some((s) => wd.toLowerCase().startsWith(s)); return <span key={i} className={`${on ? 'on' : ''}${bright ? ' hi' : ''}`}>{wd} </span>; })}
        </p>
    );
}

/* ---------- Timeline with a traveling dot ---------- */
export function StepsTimeline({ steps }: { steps: { title: string; body: string; note?: string }[] }) {
    const [ref, p] = useScrollProgress<HTMLOListElement>(0.7, 0.5);
    return (
        <ol ref={ref} className="fx-steps" style={{ ['--p' as string]: p }}>
            <span className="fx-steps__rail" aria-hidden="true"><i className="fx-steps__dot" /></span>
            {steps.map((s, i) => { const on = p >= i / steps.length - 0.02; return (
                <li key={s.title} className={`fx-step${on ? ' on' : ''}`}>
                    <span className="fx-step__n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                    <h3>{s.title}</h3><p>{s.body}</p>{s.note && <code>{s.note}</code>}
                </li>
            ); })}
        </ol>
    );
}
