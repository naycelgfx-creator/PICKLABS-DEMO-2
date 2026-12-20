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

/** Dynamic Island with a live score, floating in the hero. */
export function IslandScore() {
    return (
        <div className="lpx-island" aria-hidden="true">
            <span className="lpx-island__dot" /><b>NYK</b><span className="lpx-island__score">88 – 84</span><b>BOS</b><small>Q3 4:12</small>
        </div>
    );
}

/** A tilted desktop window with the props board, like a real dashboard. */
export function Dashboard() {
    const rows: [string, string, string, number[], string][] = [
        ['Example Guard', 'PTS', '24.5', [80, 70, 65, 72, 67], 'hit'],
        ['Example Forward', 'REB', '9.5', [60, 70, 60, 58, 50], ''],
        ['Example Center', 'PTS+REB', '31.5', [40, 50, 55, 52, 33], 'miss'],
        ['Example Wing', '3PM', '2.5', [80, 80, 75, 64, 100], 'hit'],
        ['Example Point', 'AST', '7.5', [60, 60, 60, 57, 67], ''],
        ['Example Big', 'BLK', '1.5', [40, 40, 45, 48, 50], 'miss'],
    ];
    const cls = (v: number) => (v >= 60 ? 'g' : v < 50 ? 'r' : '');
    return (
        <div className="lpx-dash" aria-label="Example of the props board">
            <div className="lpx-dash__bar"><i /><i /><i /><span>picklabs.bet / props</span></div>
            <div className="lpx-dash__body">
                <aside className="lpx-dash__side">
                    {['Picks', 'Props', 'Games', 'Live', 'Results', 'Matchups'].map((t, i) => <span key={t} className={i === 1 ? 'on' : ''}>{t}</span>)}
                </aside>
                <div className="lpx-dash__main">
                    <div className="lpx-dash__head"><b>Today's props board</b><span className="lpx-dash__chips">{['NBA', 'NFL', 'NHL', 'MLB', 'EPL'].map((t, i) => <i key={t} className={i === 0 ? 'on' : ''}>{t}</i>)}</span></div>
                    <table>
                        <thead><tr><th>Player</th><th>Stat</th><th>Line</th><th>L5</th><th>L10</th><th>L20</th><th>SZN</th><th>H2H</th></tr></thead>
                        <tbody>{rows.map(([n, st, l, v, f]) => <tr key={n}><td><span className={`lpx-av ${f}`} />{n}</td><td>{st}</td><td><b>{l}</b></td>{v.map((x, i) => <td key={i} className={cls(x)}>{x}%</td>)}</tr>)}</tbody>
                    </table>
                </div>
            </div>
        </div>
    );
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

/** Discord server preview using the real channel names. */
export function DiscordMock() {
    const free = ['free-picks', 'game-day-chat'], vip = ['vip-picks', 'vip-nba', 'vip-nfl', 'vip-nhl', 'vip-mlb', 'vip-soccer'];
    return (
        <div className="lpx-disc" aria-label="PickLabs Discord channels">
            <div className="lpx-disc__head"><DiscordIcon /><b>PickLabs</b></div>
            <div className="lpx-disc__group">Free</div>
            {free.map(c => <div key={c} className="lpx-disc__ch"># {c}</div>)}
            <div className="lpx-disc__group">VIP · Pro members</div>
            {vip.map(c => <div key={c} className="lpx-disc__ch vip"># {c}</div>)}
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
        const loop = () => { t += 0.012; draw(); raf = requestAnimationFrame(loop); };
        size(); draw(); if (!still) raf = requestAnimationFrame(loop);
        const ro = new ResizeObserver(() => { size(); draw(); }); ro.observe(cv);
        const vis = () => { cancelAnimationFrame(raf); if (!document.hidden && !still) raf = requestAnimationFrame(loop); };
        document.addEventListener('visibilitychange', vis);
        return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); };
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
