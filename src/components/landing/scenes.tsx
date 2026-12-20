import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/*
 * Animated product scenes for the homepage, drawn entirely in code in the PickLabs look.
 * They are illustrations: every team pairing and number is an example, and each scene says so.
 * Motion runs only while a scene is on screen and stops when the visitor asks for reduced motion.
 */

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const logo = (abbr: string) => `https://a.espncdn.com/i/teamlogos/nba/500/${abbr}.png`;

export function useInView<T extends Element>(threshold = 0.2) {
    const ref = useRef<T>(null);
    const [on, setOn] = useState(false);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        const el = ref.current; if (!el) return;
        const io = new IntersectionObserver(([e]) => { setOn(e.isIntersecting); if (e.isIntersecting) setSeen(true); }, { threshold });
        io.observe(el);
        return () => io.disconnect();
    }, [threshold]);
    // `on`: on screen now (drives loops). `seen`: has been on screen (bars and counters stay filled after that).
    return [ref, on, seen] as const;
}

/** Steps 0..n-1 every `ms` while `on`. Stays on step 0 with reduced motion. */
function useStep(n: number, ms: number, on: boolean) {
    const [s, setS] = useState(0);
    useEffect(() => {
        if (!on || reduced()) return;
        const id = window.setInterval(() => setS((x) => (x + 1) % n), ms);
        return () => window.clearInterval(id);
    }, [n, ms, on]);
    return s;
}

/** Counts from 0 to `to` when `on` turns true. */
function Num({ to, on, dp = 0, suffix = '' }: { to: number; on: boolean; dp?: number; suffix?: string }) {
    const [v, setV] = useState(reduced() ? to : 0);
    useEffect(() => {
        if (!on || reduced()) { if (reduced()) setV(to); return; }
        let raf = 0; const t0 = performance.now();
        const step = (t: number) => { const k = Math.min(1, (t - t0) / 900); setV(to * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [to, on]);
    return <>{v.toFixed(dp)}{suffix}</>;
}

function Ring({ pct, on, tone = 'lime', size = 46 }: { pct: number; on: boolean; tone?: 'lime' | 'vio'; size?: number }) {
    const r = 18, c = 2 * Math.PI * r;
    return (
        <span className={`sc-ring ${tone}`} style={{ width: size, height: size }}>
            <svg viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r={r} className="trk" />
                <circle cx="22" cy="22" r={r} className="val" style={{ strokeDasharray: c, strokeDashoffset: on ? c * (1 - pct / 100) : c }} />
            </svg>
            <b><Num to={pct} on={on} suffix="%" /></b>
        </span>
    );
}

function Team({ abbr, name }: { abbr: string; name: string }) {
    return <span className="sc-team"><img src={logo(abbr)} alt="" loading="lazy" width={30} height={30} /><b>{name}</b></span>;
}

/** Small label so nobody mistakes a drawing for live data. */
export function Illustration() { return <span className="sc-illus">Illustration · example numbers</span>; }

/* ───────────── iPhone: Top Picks → Live game → Player prop ───────────── */

function PicksScreen({ on }: { on: boolean }) {
    const games: [string, string, string, string, number, string][] = [
        ['nyk', 'Knicks', 'bos', 'Celtics', 64, '-178'],
        ['den', 'Nuggets', 'lal', 'Lakers', 58, '-138'],
    ];
    return (
        <div className="sc-scr">
            <div className="sc-ttl"><span>Daily top picks</span><i className="sc-live">2 live</i></div>
            <div className="sc-date">Picks locked · results as games end</div>
            {games.map(([a, an, b, bn, p, ml], i) => (
                <div className="sc-pick" key={a} style={{ animationDelay: `${i * 120}ms` }}>
                    <div className="sc-pick__top"><em>#{i + 1} Top pick</em><small>NBA · {7 + i}:30 PM</small></div>
                    <div className="sc-pick__mid"><Team abbr={a} name={an} /><Ring pct={p} on={on} /><Team abbr={b} name={bn} /></div>
                    <div className="sc-pick__row"><span><small>Fair ML</small><b>{ml}</b></span><span><small>Spread</small><b>-{3 + i * 2}.5</b></span><span><small>Total</small><b>{224 - i * 6}.5</b></span></div>
                </div>
            ))}
        </div>
    );
}

function LiveScreen({ on }: { on: boolean }) {
    const [pts, setPts] = useState([88, 84]);
    useEffect(() => {
        if (!on || reduced()) return;
        const id = window.setInterval(() => setPts(([a, b]) => (Math.random() < 0.55 ? [a + (Math.random() < 0.3 ? 3 : 2), b] : [a, b + 2])), 1100);
        return () => window.clearInterval(id);
    }, [on]);
    return (
        <div className="sc-scr">
            <div className="sc-ttl"><span>Live game</span><i className="sc-live">Q3 4:12</i></div>
            <div className="sc-score">
                <Team abbr="nyk" name="Knicks" /><b key={`a${pts[0]}`} className="sc-pop">{pts[0]}</b>
                <span>–</span>
                <b key={`b${pts[1]}`} className="sc-pop">{pts[1]}</b><Team abbr="bos" name="Celtics" />
            </div>
            <div className="sc-card">
                <div className="sc-cap">Win chance <em>NYK 64%</em></div>
                <svg className="sc-line" viewBox="0 0 220 70" preserveAspectRatio="none" aria-hidden="true">
                    <line x1="0" y1="35" x2="220" y2="35" className="mid" />
                    <path d="M0 35 C 20 30, 30 44, 50 38 S 85 20, 105 28 S 140 40, 160 22 S 200 14, 220 18" className="draw" />
                </svg>
            </div>
            <div className="sc-card">
                {[['PTS', 88, 84], ['REB', 31, 35], ['AST', 21, 17], ['3PM', 11, 9]].map(([k, a, b]) => (
                    <div className="sc-cmp" key={k as string}>
                        <b>{a}</b><span><i style={{ width: `${((a as number) / ((a as number) + (b as number))) * 100}%` }} /></span><small>{k}</small><span className="r"><i style={{ width: `${((b as number) / ((a as number) + (b as number))) * 100}%` }} /></span><b>{b}</b>
                    </div>
                ))}
            </div>
        </div>
    );
}

const LAST10 = [27, 19, 31, 24, 29, 22, 33, 26, 18, 30];
function PropScreen({ on }: { on: boolean }) {
    const line = 24.5, max = 36;
    return (
        <div className="sc-scr">
            <div className="sc-ttl"><span>Player prop</span></div>
            <div className="sc-player">
                <span className="sc-mono">G</span>
                <div><b>Knicks guard</b><small>NYK vs BOS · Points</small></div>
                <span className="sc-proj"><b><Num to={27.4} on={on} dp={1} /></b><small>Proj</small></span>
            </div>
            <div className="sc-card">
                <div className="sc-cap">Last 10 vs <em>Over {line}</em></div>
                <div className="sc-bars">
                    <i className="ln" style={{ bottom: `${(line / max) * 100}%` }} />
                    {LAST10.map((v, i) => <span key={i} className={v > line ? 'hit' : 'miss'} style={{ height: on ? `${(v / max) * 100}%` : '4%', transitionDelay: `${i * 60}ms` }} />)}
                </div>
            </div>
            <div className="sc-tiles">
                {[['L5', 80], ['L10', 70], ['L20', 65], ['SZN', 61]].map(([k, v]) => <span key={k as string}><small>{k}</small><b><Num to={v as number} on={on} suffix="%" /></b></span>)}
            </div>
        </div>
    );
}

function TabBar({ step }: { step: number }) {
    const tabs = ['Picks', 'Games', 'Props', 'Results'];
    const active = [0, 1, 2][step];
    return <div className="sc-tabs">{tabs.map((t, i) => <span key={t} className={i === active ? 'on' : ''}><i />{t}</span>)}</div>;
}

export function PhoneScene() {
    const [ref, live, on] = useInView<HTMLDivElement>(0.3);
    const step = useStep(3, 4200, live);
    const Screen = [PicksScreen, LiveScreen, PropScreen][step];
    return (
        <div ref={ref} className={`sc-app${live ? ' is-on' : ''}`}>
            <div className="sc-status"><b>9:41</b><span /></div>
            <div className="sc-head"><img src="/picklabs-full-logo.svg" alt="" /><span className="sc-dot" /></div>
            <div className="sc-stage" key={step}><Screen on={on} /></div>
            <TabBar step={step} />
        </div>
    );
}

/* ───────────── Android: props board, rows ranked by hit rate ───────────── */

export function AndroidScene() {
    const [ref, live, on] = useInView<HTMLDivElement>(0.3);
    const step = useStep(2, 3800, live);
    const rows: [string, string, string, number][] = [
        ['Celtics forward', 'REB 8.5', 'bos', 80], ['Nuggets center', 'PTS+REB 38.5', 'den', 74],
        ['Lakers guard', 'AST 7.5', 'lal', 70], ['Heat wing', '3PM 2.5', 'mia', 62], ['Warriors guard', 'PTS 26.5', 'gs', 58],
    ];
    const order = step === 0 ? rows : [...rows].reverse();
    return (
        <div ref={ref} className={`sc-app sc-app--and${live ? ' is-on' : ''}`}>
            <div className="sc-status and"><b>9:41</b><span /></div>
            <div className="sc-head"><img src="/picklabs-full-logo.svg" alt="" /></div>
            <div className="sc-scr">
                <div className="sc-ttl"><span>Props board</span></div>
                <div className="sc-seg"><span className={step === 0 ? 'on' : ''}>Hit rate L10</span><span className={step === 1 ? 'on' : ''}>Over line</span></div>
                {order.map(([who, stat, abbr, hit], i) => (
                    <div className="sc-row" key={who} style={{ transform: `translateY(0)`, animationDelay: `${i * 70}ms` }}>
                        <img src={logo(abbr)} alt="" loading="lazy" width={22} height={22} />
                        <div><b>{who}</b><small>{stat}</small></div>
                        <span className="sc-meter"><i style={{ width: on ? `${hit}%` : '0%', transitionDelay: `${i * 80}ms` }} /></span>
                        <em>{hit}%</em>
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ───────────── Tablet: the live board ───────────── */

export function TabletScene() {
    const [ref, live, on] = useInView<HTMLDivElement>(0.25);
    const tick = useStep(1000, 1300, live);
    const games: [string, string, string, string, number, number, string][] = [
        ['nyk', 'NYK', 'bos', 'BOS', 88, 84, 'Q3 4:12'], ['den', 'DEN', 'lal', 'LAL', 61, 57, 'Q2 1:40'],
        ['mia', 'MIA', 'gs', 'GSW', 102, 99, 'Q4 6:05'], ['phi', 'PHI', 'mil', 'MIL', 0, 0, '8:00 PM'],
    ];
    const bars = [62, 48, 71, 55, 66, 40, 58, 74];
    return (
        <div ref={ref} className={`sc-board${live ? ' is-on' : ''}`}>
            <aside className="sc-side">
                <img src="/picklabs-full-logo.svg" alt="" />
                {['Live board', 'Top picks', 'Player props', 'Teams', 'Results'].map((t, i) => <span key={t} className={i === 0 ? 'on' : ''}>{t}</span>)}
            </aside>
            <div className="sc-main">
                <div className="sc-ticker"><div>{[...games, ...games].map(([a, A, b, B, x, y, s], i) => <span key={i}><img src={logo(a)} alt="" />{A} {x || ''} <img src={logo(b)} alt="" />{B} {y || ''} <em>{s}</em></span>)}</div></div>
                <div className="sc-bh"><b>NBA live board</b><span className="sc-live">3 live</span></div>
                <div className="sc-grid">
                    {games.map(([a, A, b, B, x, y, s], i) => {
                        const live = x > 0, bump = live ? (tick + i) % 4 === 0 ? 2 : 0 : 0;
                        return (
                            <div className="sc-g" key={A}>
                                <div className="sc-g__top"><small>NBA</small>{live ? <i className="sc-live">{s}</i> : <em>{s}</em>}</div>
                                <div className="sc-g__row"><img src={logo(a)} alt="" /><b>{A}</b><strong key={x + bump + tick}>{live ? x + Math.floor(tick / 3) * 2 + bump : '—'}</strong></div>
                                <div className="sc-g__row"><img src={logo(b)} alt="" /><b>{B}</b><strong>{live ? y + Math.floor(tick / 4) * 2 : '—'}</strong></div>
                                <span className="sc-g__bar"><i style={{ width: on ? `${[64, 58, 55, 52][i]}%` : '50%' }} /></span>
                            </div>
                        );
                    })}
                </div>
            </div>
            <div className="sc-chart">
                <b>Win chance by game</b>
                <div className="sc-cbars">{bars.map((h, i) => <span key={i} style={{ height: on ? `${((h + ((tick + i) % 3) * 4) % 90) + 10}%` : '8%' }} className={i % 2 ? 'v' : ''} />)}</div>
                <small>Example numbers</small>
            </div>
        </div>
    );
}

/* ───────────── Community: PickLabs posts arriving in the free channel ───────────── */

export function ChatScene() {
    const [done, setDone] = useState(false);
    const [ref, live, on] = useInView<HTMLDivElement>(0.3);
    const n = useStep(5, 1700, live && !done);
    const posts: ReactNode[] = [
        <><b>Daily Top Picks</b> are up. The three teams most likely to win tonight, with fair lines. Model estimates, not guarantees. 21+.</>,
        <div className="sc-post"><Team abbr="nyk" name="Knicks" /><Ring pct={64} on={on} size={38} /><Team abbr="bos" name="Celtics" /></div>,
        <><b>Lineup alert:</b> a starter is listed as questionable for tonight. Check the injury report before you lock in.</>,
        <><b>Result:</b> yesterday's top pick graded <span className="sc-win">WIN</span> against the final box score.</>,
    ];
    const shown = reduced() || done ? posts.length : Math.max(1, n);
    useEffect(() => { if (n >= posts.length - 1) setDone(true); }, [n, posts.length]);
    return (
        <div ref={ref} className="sc-chat">
            <aside className="sc-chan">
                <b>PickLabs</b>
                {['free-picks', 'game-day-chat', 'results', 'lineup-alerts'].map((c, i) => <span key={c} className={i === 0 ? 'on' : ''}># {c}</span>)}
                <small>Pro</small>
                {['vip-picks', 'vip-nba', 'vip-nfl'].map((c) => <span key={c}># {c}</span>)}
            </aside>
            <div className="sc-msgs">
                <div className="sc-ch"># free-picks</div>
                {posts.slice(0, shown).map((p, i) => (
                    <div className="sc-msg" key={i}>
                        <span className="sc-av"><img src="/picklabs-logo.svg" alt="" /></span>
                        <div><div className="sc-who">PickLabs <em>BOT</em></div><div className="sc-txt">{p}</div></div>
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ───────────── Feature cards ───────────── */

export function PropChartCard() {
    const [ref, , on] = useInView<HTMLDivElement>(0.35);
    const line = 24.5, max = 36;
    return (
        <div ref={ref} className="sc-fcard">
            <div className="sc-fcard__h"><span className="sc-mono">G</span><div><b>Knicks guard · Points</b><small>Over {line} · last 10 games</small></div><span className="sc-proj"><b><Num to={27.4} on={on} dp={1} /></b><small>Proj</small></span></div>
            <div className="sc-bars big">
                <i className="ln" style={{ bottom: `${(line / max) * 100}%` }}><em>{line}</em></i>
                {LAST10.map((v, i) => <span key={i} className={v > line ? 'hit' : 'miss'} style={{ height: on ? `${(v / max) * 100}%` : '4%', transitionDelay: `${i * 70}ms` }}><small>{v}</small></span>)}
            </div>
            <div className="sc-tiles">{[['L5', 80], ['L10', 70], ['L20', 65], ['SZN', 61], ['H2H', 67]].map(([k, v]) => <span key={k as string}><small>{k}</small><b><Num to={v as number} on={on} suffix="%" /></b></span>)}</div>
            <Illustration />
        </div>
    );
}

export function TicketCard() {
    const [ref, , on] = useInView<HTMLDivElement>(0.35);
    const legs: [string, number, number][] = [['Knicks guard over 24.5 PTS', 21, 24.5], ['Celtics forward over 8.5 REB', 9, 8.5], ['Nuggets center over 11.5 REB', 7, 11.5]];
    return (
        <div ref={ref} className="sc-fcard sc-ticket">
            <div className="sc-ticket__h"><b>My ticket</b><i className="sc-live">Live</i></div>
            {legs.map(([t, n, l], i) => {
                const pct = Math.min(100, (n / l) * 100), done = n > l;
                return (
                    <div className="sc-leg" key={t}>
                        <div className="sc-leg__t"><b>{t}</b><em className={done ? 'ok' : ''}>{done ? 'Hit' : `${(l - n).toFixed(1)} to go`}</em></div>
                        <span className="sc-leg__rail"><i style={{ width: on ? `${pct}%` : '0%', transitionDelay: `${i * 160}ms` }} className={done ? 'ok' : ''} /></span>
                        <small><Num to={n} on={on} /> / {l}</small>
                    </div>
                );
            })}
            <Illustration />
        </div>
    );
}

export function WinChanceCard() {
    const [ref, , on] = useInView<HTMLDivElement>(0.35);
    return (
        <div ref={ref} className={`sc-fcard sc-wc${on ? ' is-on' : ''}`}>
            <div className="sc-score sm"><Team abbr="den" name="Nuggets" /><b>61</b><span>–</span><b>57</b><Team abbr="lal" name="Lakers" /></div>
            <svg className="sc-line big" viewBox="0 0 320 110" preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id="scg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#a3fe00" stopOpacity=".28" /><stop offset="1" stopColor="#a3fe00" stopOpacity="0" /></linearGradient></defs>
                <line x1="0" y1="55" x2="320" y2="55" className="mid" />
                <path d="M0 55 C 30 50, 45 70, 75 62 S 120 30, 150 40 S 200 64, 230 42 S 290 24, 320 30 L 320 110 L 0 110 Z" fill="url(#scg)" className="area" />
                <path d="M0 55 C 30 50, 45 70, 75 62 S 120 30, 150 40 S 200 64, 230 42 S 290 24, 320 30" className="draw" />
            </svg>
            <div className="sc-tiles">{[['Win chance', 58], ['Fair ML', -138], ['Proj total', 226]].map(([k, v]) => <span key={k as string}><small>{k}</small><b>{k === 'Win chance' ? <Num to={v as number} on={on} suffix="%" /> : v}</b></span>)}</div>
            <Illustration />
        </div>
    );
}
