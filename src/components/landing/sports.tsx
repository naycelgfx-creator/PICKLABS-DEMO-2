import { useEffect, useState } from 'react';
import { HOME_PLAYERS, loadPlayer, seasonLine } from './realData';
import type { Player } from './realData';

/*
 * "Support for your favorite sports": a tab per sport with that sport's field drawn behind,
 * the league logos in the middle and real player cards (this season's numbers from the public feed).
 */

interface Summary { name: string; headshot?: string; team: string; teamLogo?: string; title: string; stats: [string, string][] }
const W = 'https://site.web.api.espn.com/apis/common/v3/sports/';
const sumCache = new Map<string, Promise<Summary>>();
function loadSummary(path: string, id: string): Promise<Summary> {
    const k = `${path}/${id}`;
    let p = sumCache.get(k);
    if (!p) {
        p = fetch(`/api/espn?u=${encodeURIComponent(`${W}${path}/athletes/${id}`)}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((j) => {
            const a = j?.athlete ?? {}, s = a.statsSummary ?? {};
            const stats: [string, string][] = (s.statistics ?? []).slice(0, 4).map((x: { shortDisplayName?: string; abbreviation?: string; name?: string; displayValue?: string }) => [String(x.shortDisplayName ?? x.abbreviation ?? x.name ?? ''), String(x.displayValue ?? '—')]);
            if (!stats.length) throw new Error('no stats');
            return { name: a.displayName ?? '', headshot: a.headshot?.href, team: a.team?.abbreviation ?? '', teamLogo: a.team?.logos?.[0]?.href, title: s.displayName ?? 'Season stats', stats };
        });
        p.catch(() => sumCache.delete(k));
        sumCache.set(k, p);
    }
    return p;
}

type Field = 'court' | 'gridiron' | 'diamond' | 'rink' | 'pitch';
interface Sport { key: string; label: string; icon: string; field: Field; logos: [string, string][]; a: [string, string]; b: [string, string] }
const L = (p: string) => `https://a.espncdn.com/i/teamlogos/leagues/500/${p}.png`;
const SPORTS: Sport[] = [
    { key: 'bb', label: 'Basketball', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18M3 12h18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8', field: 'court', logos: [['NBA', L('nba')], ['WNBA', L('wnba')]], a: ['basketball/nba', HOME_PLAYERS[0]], b: ['basketball/nba', '3112335'] },
    { key: 'fb', label: 'Football', icon: 'M4 20c-1-6 3-15 16-16 1 6-3 15-16 16ZM9 15l6-6M10 11l3 3M12 9l3 3', field: 'gridiron', logos: [['NFL', L('nfl')], ['College', '/ncaa-logo.webp']], a: ['football/nfl', '3139477'], b: ['football/nfl', '3918298'] },
    { key: 'bsb', label: 'Baseball', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM6 5c2 4 2 10 0 14M18 5c-2 4-2 10 0 14', field: 'diamond', logos: [['MLB', L('mlb')]], a: ['baseball/mlb', '39832'], b: ['baseball/mlb', '33192'] },
    { key: 'hk', label: 'Hockey', icon: 'M4 4l7 12h7M14 18a3 1.5 0 1 0 6 0 3 1.5 0 1 0-6 0', field: 'rink', logos: [['NHL', L('nhl')]], a: ['hockey/nhl', '3895074'], b: ['hockey/nhl', '4024123'] },
    { key: 'sc', label: 'Soccer', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5 3.5 2.5-1.3 4h-4.4l-1.3-4Z', field: 'pitch', logos: [['Premier League', 'https://a.espncdn.com/i/leaguelogos/soccer/500/23.png'], ['LaLiga', 'https://a.espncdn.com/i/leaguelogos/soccer/500/15.png']], a: ['soccer', '253989'], b: ['soccer', '231388'] },
];

function FieldArt({ kind }: { kind: Field }) {
    const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2 } as const;
    return (
        <svg className="sp-field" viewBox="0 0 640 260" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            {kind === 'court' && <g {...s}><rect x="20" y="10" width="600" height="250" /><line x1="320" y1="10" x2="320" y2="260" /><circle cx="320" cy="135" r="42" /><rect x="20" y="85" width="120" height="100" /><rect x="500" y="85" width="120" height="100" /><path d="M20 40 A 130 130 0 0 1 20 230" transform="translate(40 0)" /><path d="M620 40 A 130 130 0 0 0 620 230" transform="translate(-40 0)" /></g>}
            {kind === 'gridiron' && <g {...s}><rect x="20" y="10" width="600" height="250" /><line x1="80" y1="10" x2="80" y2="260" /><line x1="560" y1="10" x2="560" y2="260" />{[140, 200, 260, 320, 380, 440, 500].map((x) => <line key={x} x1={x} y1="10" x2={x} y2="260" opacity=".5" />)}</g>}
            {kind === 'diamond' && <g {...s}><path d="M320 250 L 200 130 L 320 10 L 440 130 Z" /><path d="M120 60 Q 320 -60 520 60" /><circle cx="320" cy="140" r="16" /><line x1="320" y1="250" x2="60" y2="0" opacity=".6" /><line x1="320" y1="250" x2="580" y2="0" opacity=".6" /></g>}
            {kind === 'rink' && <g {...s}><rect x="20" y="10" width="600" height="250" rx="90" /><line x1="320" y1="10" x2="320" y2="260" /><line x1="220" y1="10" x2="220" y2="260" opacity=".6" /><line x1="420" y1="10" x2="420" y2="260" opacity=".6" /><circle cx="320" cy="135" r="34" /><circle cx="120" cy="80" r="26" opacity=".6" /><circle cx="520" cy="80" r="26" opacity=".6" /></g>}
            {kind === 'pitch' && <g {...s}><rect x="20" y="10" width="600" height="250" /><line x1="320" y1="10" x2="320" y2="260" /><circle cx="320" cy="135" r="44" /><rect x="20" y="65" width="90" height="140" /><rect x="530" y="65" width="90" height="140" /><rect x="20" y="105" width="34" height="60" /><rect x="586" y="105" width="34" height="60" /></g>}
        </svg>
    );
}

function Pic({ src, logo, size = 40 }: { src?: string; logo?: string; size?: number }) {
    const [bad, setBad] = useState(!src);
    return (
        <span className="sp-pic" style={{ width: size, height: size }}>
            {!bad ? <img src={src} alt="" loading="lazy" onError={() => setBad(true)} /> : logo ? <img className="logo" src={logo} alt="" loading="lazy" /> : null}
        </span>
    );
}

function SummaryCard({ s }: { s: Summary | null | undefined }) {
    if (s === undefined) return <div className="sp-card sp-sum"><div className="sc-skel"><span /><span /></div></div>;
    if (s === null) return <div className="sp-card sp-sum"><p className="sp-na">Season stats didn't load. —</p></div>;
    return (
        <div className="sp-card sp-sum">
            <div className="sp-sum__h"><Pic src={s.headshot} logo={s.teamLogo} size={30} /><b>{s.name}</b>{s.team && <i>{s.team}</i>}</div>
            <small className="sp-sum__t">{s.title}</small>
            <div className="sp-sum__g">{s.stats.map(([k, v], i) => <span key={k} className={i === 2 ? 'on' : ''}><small>{k}</small><b>{v}</b></span>)}</div>
        </div>
    );
}

function PropCard({ p, s }: { p: Player | null | undefined; s: Summary | null | undefined }) {
    const [side, setSide] = useState<'Over' | 'Under' | null>(null);
    if (p) {
        const line = seasonLine(p.games), l10 = p.games.slice(-10), up = l10.reduce((a, g) => a + g.pts, 0) / l10.length > line;
        const cur = side ?? (up ? 'Over' : 'Under');
        return (
            <div className="sp-card sp-prop">
                <div className="sp-sum__h"><Pic src={p.headshot} logo={p.teamLogo} size={38} /><span><span><b>{p.name}</b> <i>{p.team}</i></span><small>Points: <em className={up ? 'up' : 'down'}>{line} {up ? '↑' : '↓'}</em></small></span></div>
                <div className="pk-btns">{(['Under', 'Over'] as const).map((x) => <button key={x} type="button" aria-pressed={cur === x} className={cur === x ? `on ${x.toLowerCase()}` : ''} onClick={() => setSide(x)}>{x}</button>)}</div>
            </div>
        );
    }
    return <SummaryCard s={s} />;
}

export function SportsSection() {
    const [i, setI] = useState(0);
    const sp = SPORTS[i];
    const [a, setA] = useState<Summary | null | undefined>(undefined);
    const [b, setB] = useState<Summary | null | undefined>(undefined);
    const [pp, setPp] = useState<Player | null | undefined>(undefined);
    useEffect(() => {
        let live = true;
        setA(undefined); setB(undefined); setPp(undefined);
        if (sp.key === 'bb') loadPlayer(sp.a[1]).then((x) => live && setPp(x), () => live && setPp(null)); else setPp(null);
        loadSummary(...sp.a).then((x) => live && setA(x), () => live && setA(null));
        loadSummary(...sp.b).then((x) => live && setB(x), () => live && setB(null));
        return () => { live = false; };
    }, [sp]);
    const chips = [a, b].filter(Boolean).flatMap((s) => (s as Summary).stats.map(([k, v]) => `${(s as Summary).name} · ${v} ${k}`));
    return (
        <div className="sp">
            <div className="sp-tabs" role="tablist" aria-label="Sports">
                {SPORTS.map((s2, j) => (
                    <button key={s2.key} role="tab" aria-selected={j === i} className={j === i ? 'on' : ''} onClick={() => setI(j)}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={s2.icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>{s2.label}
                    </button>
                ))}
            </div>
            <div className="sp-stage" role="tabpanel" key={sp.key}>
                <FieldArt kind={sp.field} />
                <div className="sp-glow" aria-hidden="true" />
                <div className="sp-left"><PropCard p={sp.key === 'bb' ? pp : null} s={a} /></div>
                <div className="sp-right"><SummaryCard s={b} /></div>
                <div className="sp-center">
                    <div className={`sp-logos n${sp.logos.length}`}>{sp.logos.map(([n, src]) => <span key={n} title={n}><img src={src} alt={n} loading="lazy" /></span>)}</div>
                    <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6m-5 3h4M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.200 1 2.100h5c0-.9.4-1.600 1-2.100A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>More leagues are added based on your feedback.</p>
                </div>
                <div className="sp-chips" aria-hidden="true">
                    {[0, 1, 2].map((r) => <div key={r} className={`sp-chiprow r${r}`}><div>{[...chips, ...chips, ...chips].map((c, k) => <span key={k}>{c}</span>)}</div></div>)}
                </div>
            </div>
        </div>
    );
}
