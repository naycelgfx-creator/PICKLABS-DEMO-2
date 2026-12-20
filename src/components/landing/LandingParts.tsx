import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

// Building blocks for the homepage's 3D scenes and product mock-ups.
// Every name and number in these mock-ups is an example of the layout, labelled on the page.

export function DiscordIcon() {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.300 5.300A16.600 16.600 0 0 0 15.200 4l-.5 1a15.300 15.300 0 0 0-5.400 0l-.5-1a16.500 16.500 0 0 0-4.100 1.300C2.100 9.200 1.400 13 1.700 16.800a16.700 16.700 0 0 0 5 2.500l1.100-1.700a10.700 10.700 0 0 1-1.700-.8l.4-.3a11.900 11.900 0 0 0 11 0l.4.300a10.700 10.700 0 0 1-1.700.8l1.100 1.700a16.600 16.600 0 0 0 5-2.500c.4-4.400-.7-8.200-3-11.500ZM8.500 14.500c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2Zm7 0c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2Z" /></svg>;
}

/** A scene that tilts a little toward the pointer, for depth. Still when the person prefers less motion. */
export function Tilt({ children, className = '', max = 10 }: { children: ReactNode; className?: string; max?: number }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = ref.current; if (!el) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.matchMedia('(pointer: coarse)').matches) return;
        let raf = 0;
        const move = (e: PointerEvent) => {
            const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => { el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`); el.style.setProperty('--rx', `${(-y * max * 0.7).toFixed(2)}deg`); });
        };
        const leave = () => { el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); };
        window.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave);
        return () => { window.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
    }, [max]);
    return <div ref={ref} className={`lpx-tilt3d ${className}`}>{children}</div>;
}



/** Soccer lineup on a pitch, like the game center. */
export function LineupMock() {
    const away = [[1], [4], [3], [3]], home = [[3], [3], [4], [1]];
    const row = (n: number, k: string, c: string) => <div className="lpx-prow" key={k}>{Array.from({ length: n }, (_, i) => <span key={i} className={`lpx-pl ${c}`}>{c === 'a' ? 10 - i : 2 + i}</span>)}</div>;
    return (
        <div className="lpx-pitch" aria-label="Example lineup on the pitch">
            <div className="lpx-pitch__half">{away.map((r, i) => row(r[0], `a${i}`, 'a'))}</div>
            <div className="lpx-pitch__mid" />
            <div className="lpx-pitch__half">{home.map((r, i) => row(r[0], `h${i}`, 'h'))}</div>
        </div>
    );
}

/** iPhone Lock Screen with a live game card. */
export function LockScreen() {
    return (
        <div className="lpx-lock" aria-label="Example Lock Screen live score">
            <div className="lpx-lock__time">9:41</div>
            <div className="lpx-lock__date">Sunday, December 20</div>
            <div className="lpx-lock__card">
                <div className="lpx-lock__row"><b>NYK</b><span>88</span><em>Q3 · 4:12</em><span>84</span><b>BOS</b></div>
                <div className="lpx-lock__bar"><i style={{ width: '62%' }} /></div>
                <small>Your pick: NYK to win · 62%</small>
            </div>
        </div>
    );
}


/** Dotted surface: a field of dots rolling like a wave, drawn on a canvas behind the hero. */
export function DottedSurface() {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const cv = ref.current; if (!cv) return;
        const ctx = cv.getContext('2d'); if (!ctx) return;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let raf = 0, t = 0, w = 0, h = 0;
        const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
        const draw = () => {
            ctx.clearRect(0, 0, w, h);
            const cols = 64, rows = 26;
            for (let r = 0; r < rows; r++) {
                const z = r / rows, persp = 0.25 + z * 0.75, y0 = h * 0.38 + z * h * 0.62;
                for (let c = 0; c < cols; c++) {
                    const u = c / (cols - 1) - 0.5, x = w / 2 + u * w * 1.6 * persp;
                    const wave = Math.sin(c * 0.32 + t * 1.6) * Math.cos(r * 0.42 + t) * 14 * persp;
                    const a = 0.12 + 0.55 * z, lime = (Math.sin(c * 0.2 + r * 0.3 + t) + 1) / 2;
                    ctx.fillStyle = `rgba(${Math.round(139 + (163 - 139) * lime)},${Math.round(92 + (254 - 92) * lime)},${Math.round(246 - 246 * lime)},${a})`;
                    ctx.beginPath(); ctx.arc(x, y0 + wave, 1.1 + persp * 1.4, 0, Math.PI * 2); ctx.fill();
                }
            }
        };
        const loop = () => { t += 0.006; draw(); raf = requestAnimationFrame(loop); };
        size(); draw(); if (!still) raf = requestAnimationFrame(loop);
        const ro = new ResizeObserver(() => { size(); draw(); }); ro.observe(cv);
        // Only animate while the hero is on screen.
        let onScreen = true;
        const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; cancelAnimationFrame(raf); if (onScreen && !still && !document.hidden) raf = requestAnimationFrame(loop); });
        io.observe(cv);
        const vis = () => { cancelAnimationFrame(raf); if (!document.hidden && !still && onScreen) raf = requestAnimationFrame(loop); };
        document.addEventListener('visibilitychange', vis);
        return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis); };
    }, []);
    return <canvas ref={ref} className="lpx-dots" aria-hidden="true" />;
}

/** Spotlight: any .lpx-spot inside the page glows where the pointer is. One listener for the whole page. */
export function useSpotlight(root: React.RefObject<HTMLElement | null>) {
    useEffect(() => {
        const el = root.current; if (!el) return;
        const move = (e: PointerEvent) => {
            const card = (e.target as HTMLElement).closest?.('.lpx-spot') as HTMLElement | null; if (!card) return;
            const r = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`);
        };
        el.addEventListener('pointermove', move);
        return () => el.removeEventListener('pointermove', move);
    }, [root]);
}

/**
 * A real screen recording, played only while it is on screen. The clips in /showcase are captures of the
 * PickLabs iPhone app (Device Hub), picklabs.bet and the PickLabs Discord taken on Dec 20, 2026.
 * With reduced motion turned on, the still first frame is shown instead.
 */
export function DeviceVideo({ name, w, h, label }: { name: string; w: number; h: number; label: string }) {
    const ref = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        const v = ref.current; if (!v) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const io = new IntersectionObserver(([e]) => {
            if (e.isIntersecting) { v.play().catch(() => { /* autoplay refused: the poster stays */ }); } else v.pause();
        }, { threshold: 0.25 });
        io.observe(v);
        return () => io.disconnect();
    }, []);
    return (
        <video ref={ref} className="lpx-vid" width={w} height={h} muted loop playsInline preload="none" poster={`/showcase/${name}.webp`} aria-label={label}>
            <source src={`/showcase/${name}.webm`} type="video/webm" />
            <source src={`/showcase/${name}.mp4`} type="video/mp4" />
        </video>
    );
}

export function IPhoneFrame({ children }: { children: ReactNode }) {
    return <div className="dev dev--iphone"><div className="dev__screen">{children}</div><i className="dev__btn a" /><i className="dev__btn b" /><i className="dev__btn c" /></div>;
}
export function AndroidFrame({ children }: { children: ReactNode }) {
    return <div className="dev dev--android"><div className="dev__screen"><span className="dev__punch" />{children}</div></div>;
}
export function TabletFrame({ children }: { children: ReactNode }) {
    return <div className="dev dev--tablet"><div className="dev__screen">{children}</div></div>;
}
export function BrowserFrame({ children, url }: { children: ReactNode; url: string }) {
    return <div className="dev dev--browser"><div className="dev__bar"><i /><i /><i /><span>{url}</span></div><div className="dev__screen">{children}</div></div>;
}

/** Counts up to a number once it scrolls into view (idea from Magic UI's Number Ticker, MIT). Shows the final number straight away with reduced motion. */
export function CountUp({ to, prefix = '', suffix = '' }: { to: number; prefix?: string; suffix?: string }) {
    const ref = useRef<HTMLElement>(null);
    useEffect(() => {
        const el = ref.current; if (!el) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        el.textContent = `${prefix}0${suffix}`;
        let raf = 0;
        const io = new IntersectionObserver(([e]) => {
            if (!e.isIntersecting) return; io.disconnect();
            const t0 = performance.now(), dur = 900;
            const step = (t: number) => { const k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = `${prefix}${v}${suffix}`; if (k < 1) raf = requestAnimationFrame(step); };
            raf = requestAnimationFrame(step);
        }, { threshold: 0.6 });
        io.observe(el);
        return () => { io.disconnect(); cancelAnimationFrame(raf); };
    }, [to, prefix, suffix]);
    return <b ref={ref}>{prefix}{to}{suffix}</b>;
}
