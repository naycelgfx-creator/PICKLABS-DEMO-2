import { useEffect, useMemo, useState } from 'react';
import type { Athlete } from './research';
import type { Side } from './data';
import { Avatar } from './PlayerView';

/*
 * Receiving chart from public play-by-play. Each pass is described as "pass short|deep left|middle|right to <player>",
 * where short means under 15 yards past the line of scrimmage and deep means 15 or more. That gives six zones.
 * Defense colors compare this defense's catch rate allowed in a zone with its own catch rate allowed on all passes.
 */
const relay = (u: string) => `/api/espn?u=${encodeURIComponent(u)}`;
const getJson = async (u: string) => { const r = await fetch(relay(u)); if (!r.ok) throw new Error(`The sports feed answered ${r.status}`); return r.json(); };
type Zone = `${'deep' | 'short'}-${'left' | 'middle' | 'right'}`;
const ZONES: Zone[] = ['deep-left', 'deep-middle', 'deep-right', 'short-left', 'short-middle', 'short-right'];
const NAME: Record<Zone, string> = { 'deep-left': 'Deep left', 'deep-middle': 'Deep middle', 'deep-right': 'Deep right', 'short-left': 'Short left', 'short-middle': 'Short middle', 'short-right': 'Short right' };
interface Pass { team: string; zone: Zone; target: string; caught: boolean }

const plays = new Map<string, Promise<Pass[]>>();
function loadPasses(eventId: string): Promise<Pass[]> {
    let p = plays.get(eventId);
    if (!p) {
        p = getJson(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${eventId}`).then((s) => {
            const out: Pass[] = [];
            for (const d of s.drives?.previous ?? []) for (const pl of d.plays ?? []) {
                const text: string = pl.text ?? ''; const type: string = pl.type?.text ?? '';
                if (!/pass/i.test(type) && !/interception/i.test(type)) continue;
                // A reversed ruling repeats the play; the last description is the one that stands.
                const all = [...text.matchAll(/pass (incomplete )?(short|deep) (left|middle|right)/g)];
                const m = all[all.length - 1]; if (!m) continue;
                const after = text.slice((m.index ?? 0) + m[0].length);
                const target = after.startsWith(' to ') ? after.slice(4) : '';
                out.push({ team: d.team?.abbreviation ?? '', zone: `${m[2]}-${m[3]}` as Zone, target, caught: /reception|passing touchdown/i.test(type) && !m[1] });
            }
            return out;
        });
        p.catch(() => plays.delete(eventId)); plays.set(eventId, p);
    }
    return p;
}
async function inBatches<T>(ids: string[], f: (id: string) => Promise<T>, onStep: (n: number) => void) {
    const out: T[] = [];
    for (let i = 0; i < ids.length; i += 6) { const r = await Promise.allSettled(ids.slice(i, i + 6).map(f)); for (const x of r) if (x.status === 'fulfilled') out.push(x.value); onStep(Math.min(ids.length, i + 6)); }
    return out;
}

interface Cell { t: number; c: number; dAtt: number; dComp: number }
export function ReceivingChart({ a, opp }: { a: Athlete; opp: Side }) {
    const [season, setSeason] = useState<'this' | 'last'>('this');
    const [go, setGo] = useState(false);
    const [data, setData] = useState<{ cells: Record<Zone, Cell>; games: number; dRate: number } | null>(null);
    const [step, setStep] = useState('');
    const [err, setErr] = useState('');
    const [zone, setZone] = useState<Zone>('short-middle');
    const abbr = a.short.replace(/^(\S+)\.\s+/, '$1.'); // "A. St. Brown" → "A.St. Brown", as the play-by-play writes it

    useEffect(() => {
        if (!go) return;
        let live = true; setData(null); setErr('');
        (async () => {
            const mine = a.games.filter((g) => g.season === season).map((g) => g.id);
            const sched = await getJson(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${opp.id}/schedule${season === 'last' ? `?season=${Number(a.seasonLabel.slice(0, 4)) - 1}` : ''}`);
            const theirs: string[] = (sched.events ?? []).filter((e: { competitions?: { status?: { type?: { completed?: boolean } } }[] }) => e.competitions?.[0]?.status?.type?.completed).map((e: { id: string }) => String(e.id));
            const ids = [...new Set([...mine, ...theirs])];
            const got = new Map<string, Pass[]>();
            await inBatches(ids, async (id) => { got.set(id, await loadPasses(id)); return 0; }, (n) => live && setStep(`Reading play-by-play… ${n} of ${ids.length} games`));
            const cells = Object.fromEntries(ZONES.map((z) => [z, { t: 0, c: 0, dAtt: 0, dComp: 0 }])) as Record<Zone, Cell>;
            let games = 0;
            for (const id of mine) { const ps = got.get(id); if (!ps) continue; games++; for (const p of ps) if (p.team === a.team && p.target.startsWith(abbr)) { cells[p.zone].t++; if (p.caught) cells[p.zone].c++; } }
            let att = 0, comp = 0;
            for (const id of theirs) for (const p of got.get(id) ?? []) if (p.team && p.team !== opp.abbr) { cells[p.zone].dAtt++; att++; if (p.caught) { cells[p.zone].dComp++; comp++; } }
            if (live) { setData({ cells, games, dRate: att ? comp / att : 0 }); setStep(''); }
        })().catch((e) => live && setErr(e.message));
        return () => { live = false; };
    }, [go, season, a, opp, abbr]);

    const total = data ? ZONES.reduce((s, z) => s + data.cells[z].t, 0) : 0;
    const tone = (z: Zone) => {
        if (!data) return 'neutral'; const c = data.cells[z]; if (c.dAtt < 8) return 'none';
        const diff = c.dComp / c.dAtt - data.dRate; return diff > 0.05 ? 'weak' : diff < -0.05 ? 'tough' : 'neutral';
    };
    const favShare = useMemo(() => (data && total ? Math.round((ZONES.filter((z) => tone(z) === 'weak').reduce((s, z) => s + data.cells[z].t, 0) / total) * 100) : 0),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [data, total]);
    const cell = data?.cells[zone];

    return (
        <section className="pro-pv__panel pro-rc">
            <div className="pro-rc__head">
                <h3>Receiving chart</h3>
                <div className="pro-seg" role="tablist" aria-label="Season">{(['this', 'last'] as const).map((s) => <button key={s} role="tab" aria-selected={season === s} className={season === s ? 'on' : ''} onClick={() => setSeason(s)}>{s === 'this' ? 'This season' : 'Last season'}</button>)}</div>
            </div>
            {!go ? (
                <div className="pro-empty"><span>Where {a.name} gets his targets, and how {opp.name} defend each part of the field. Reads every play of both teams' games, so it takes a moment.</span><button className="pro-btn" onClick={() => setGo(true)}>Build the chart</button></div>
            ) : err ? <div className="pro-empty">{err}. Try again in a moment.</div> : !data ? <div className="pro-empty" role="status"><span className="pro-spin" />{step || 'Starting…'}</div> : !total ? <div className="pro-empty">No targets to {a.name} found in this season's play-by-play.</div> : (
                <>
                    <p className="pro-rc__lead"><b>{favShare}%</b> of his targets come in zones where {opp.abbr} allow more catches than they usually do.</p>
                    <div className="pro-rc__body">
                        <div>
                            <div className="pro-field" role="grid" aria-label="Target zones">
                                <span className="pro-field__mark" style={{ top: '50%' }}>15</span>
                                <span className="pro-field__los">LINE OF SCRIMMAGE</span>
                                {ZONES.map((z) => {
                                    const c = data.cells[z]; const share = c.t / total;
                                    return (
                                        <button key={z} role="gridcell" className={`pro-zone ${tone(z)}${zone === z ? ' on' : ''}`} onMouseEnter={() => setZone(z)} onFocus={() => setZone(z)} onClick={() => setZone(z)} aria-label={`${NAME[z]}: ${Math.round(share * 100)}% of his targets`}>
                                            {c.t ? <span className={`pro-bubble${c.t < 5 ? ' low' : ''}`} style={{ width: `${34 + share * 120}px`, height: `${34 + share * 120}px` }}>{Math.round(share * 100)}%</span> : <span className="pro-bubble none">N/A</span>}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="pro-rc__legend"><span>Bubble size: share of his targets</span><span><i className="weak" />weaker <i className="neutral" />usual <i className="tough" />tougher</span></div>
                        </div>
                        {cell && (
                            <div className="pro-rc__side">
                                <h4>{NAME[zone]}<small>{zone.startsWith('deep') ? '15+ yards past the line' : 'Under 15 yards past the line'}</small></h4>
                                <div className="pro-rc__cols">
                                    <div>
                                        <div className="pro-rc__who"><Avatar src={a.headshot} jersey={a.jersey} color={a.teamColor} size={40} /><b>{a.short}</b></div>
                                        {cell.t < 5 && <p className="pro-warn">Low sample size</p>}
                                        <dl><div><dt>% of targets</dt><dd>{Math.round((cell.t / total) * 100)}%</dd></div><div><dt>Targets per game</dt><dd>{(cell.t / Math.max(1, data.games)).toFixed(1)}</dd></div></dl>
                                        <Meter label="Catch rate" a={cell.c} b={cell.t} unit="targets" />
                                    </div>
                                    <div>
                                        <div className="pro-rc__who">{opp.logo ? <img src={opp.logo} alt="" width={40} height={40} /> : null}<b>{opp.abbr} defense</b></div>
                                        <dl><div><dt>Their usual catch rate allowed</dt><dd>{Math.round(data.dRate * 100)}%</dd></div></dl>
                                        <Meter label="Catch rate allowed here" a={cell.dComp} b={cell.dAtt} unit="passes faced" />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                    <p className="pro-note">From public play-by-play for {season === 'this' ? 'this' : 'last'} season: {data.games} of his games and every {opp.abbr} game played. Throwaways and spikes without a direction aren't counted.</p>
                </>
            )}
        </section>
    );
}
function Meter({ label, a, b, unit }: { label: string; a: number; b: number; unit: string }) {
    const pct = b ? Math.round((a / b) * 100) : null;
    return (
        <div className="pro-meter"><div><span>{label}</span><b>{pct == null ? '—' : `${pct}%`}</b></div><i><u style={{ width: `${pct ?? 0}%` }} /></i><small>{a} catches / {b} {unit}</small></div>
    );
}
