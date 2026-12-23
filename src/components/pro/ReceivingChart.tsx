import { useEffect, useMemo, useState } from 'react';
import type { Athlete } from './research';
import type { Side } from './data';
import { Avatar } from './PlayerView';
import './receiving.css';

/*
 * Receiving chart: where a pass catcher gets his targets and how this week's defense handles each part of the field.
 * Data: nflverse play-by-play (CC BY 4.0), summed by /api/receiving. Depth is air yards (how far the ball travelled
 * past the line of scrimmage) in four bands; direction is left, middle or right. Nothing here is estimated: a zone
 * with no targets says N/A, and small samples are flagged.
 */
export type Pair = [number, number]; // [targets, catches]
export interface ZoneData { season: number; through: string; zones: string[]; league: Record<string, Pair>; defenses: Record<string, Record<string, Pair>>; players: Record<string, { n: string; tm: string; g: number; z: Record<string, Pair> }> }

const DEPTH: Record<string, [string, string]> = { '20': ['Deep', '20+ yards'], '10': ['Intermediate', '10–19 yards'], '0': ['Short', '0–9 yards'], b: ['Behind', 'Behind LOS'] };
const SIDE: Record<string, string> = { l: 'Left', m: 'Middle', r: 'Right' };
const ROWS = ['20', '10', '0', 'b'], COLS = ['l', 'm', 'r'];
const zoneName = (z: string) => { const [d, s] = z.split('-'); return `${DEPTH[d][0]} ${SIDE[s]}`; };
const LOW = 5;          // fewer targets than this in a zone: low sample size
const MIN_FACED = 8;    // a defense needs this many passes faced in a zone before it gets a color
const EDGE = 0.05;      // 5 percentage points above or below the league's catch rate in that zone

const latestSeason = () => { const d = new Date(); return d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; };
const cache = new Map<number, Promise<ZoneData>>();
export function loadZones(season: number) {
    let p = cache.get(season);
    if (!p) {
        p = fetch(`/api/receiving?season=${season}`).then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? `The data service answered ${r.status}`); return r.json() as Promise<ZoneData>; });
        p.catch(() => cache.delete(season)); cache.set(season, p);
    }
    return p;
}
const rate = ([t, c]: Pair) => (t ? c / t : null);
// Green when above the league's catch rate in that zone, red when below, gray when there's nothing to compare.
const vsLeague = (v: number | null, l: number | null) => (v == null || l == null ? 'none' : v >= l ? 'weak' : 'tough');
const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);

export function ReceivingChart({ a, opp }: { a: Athlete; opp: Side }) {
    const seasons = [latestSeason(), latestSeason() - 1];
    const [season, setSeason] = useState(seasons[0]);
    const [data, setData] = useState<ZoneData | null>(null);
    const [err, setErr] = useState('');
    const [zone, setZone] = useState<string | null>(null);
    const [tip, setTip] = useState(() => { try { return localStorage.getItem('pl.rcTip') !== '0'; } catch { return true; } });

    useEffect(() => {
        let live = true; setData(null); setErr('');
        loadZones(season).then((d) => live && setData(d)).catch((e) => live && setErr((e as Error).message));
        return () => { live = false; };
    }, [season]);

    const me = data?.players[a.id];
    const def = data?.defenses[opp.abbr];
    const total = me ? Object.values(me.z).reduce((s, [t]) => s + t, 0) : 0;
    const tone = (z: string) => {
        const d = def?.[z], l = data?.league[z];
        if (!d || !l || d[0] < MIN_FACED) return 'none';
        const diff = d[1] / d[0] - l[1] / l[0];
        return diff >= EDGE ? 'weak' : diff <= -EDGE ? 'tough' : 'neutral';
    };
    const rankIn = (z: string) => {
        if (!data || !def) return null;
        const mine = rate(def[z]); if (mine == null) return null;
        const all = Object.values(data.defenses).map((d) => rate(d[z])).filter((x): x is number => x != null);
        return { rank: all.filter((x) => x < mine).length + 1, of: all.length };
    };
    const favShare = me && total ? Math.round((data!.zones.filter((z) => tone(z) === 'weak').reduce((s, z) => s + me.z[z][0], 0) / total) * 100) : 0;
    // Start on his busiest zone.
    const busiest = useMemo(() => (me ? Object.entries(me.z).sort((x, y) => y[1][0] - x[1][0])[0]?.[0] ?? '0-m' : '0-m'), [me]);
    const sel = zone ?? busiest;
    const maxShare = me && total ? Math.max(...Object.values(me.z).map(([t]) => t / total)) : 1;
    const closeTip = () => { setTip(false); try { localStorage.setItem('pl.rcTip', '0'); } catch { /* storage blocked */ } };

    const head = (
        <div className="rcz__head">
            <h3>Receiving Chart</h3>
            <div className="rcz__seasons" role="group" aria-label="Season">{seasons.map((s) => <button key={s} aria-pressed={season === s} onClick={() => { setSeason(s); setZone(null); }}>{s}</button>)}</div>
        </div>
    );
    if (err) return <section className="pro-pv__panel rcz">{head}<div className="pro-empty">{err} Try again in a moment.</div></section>;
    if (!data) return <section className="pro-pv__panel rcz">{head}<div className="pro-empty" role="status"><span className="pro-spin" />Loading the {season} play-by-play…</div></section>;
    if (!me || !total) return <section className="pro-pv__panel rcz">{head}<div className="pro-empty">No targets to {a.name} in the {season} play-by-play.</div></section>;

    const mz = me.z[sel], dz = def?.[sel], r = rankIn(sel), [dep] = sel.split('-');
    return (
        <section className="pro-pv__panel rcz" aria-label={`Receiving chart, ${season}`}>
            {head}
            {tip && <p className="rcz__tip"><span aria-hidden="true">💡</span>Tap a zone to see his numbers and {opp.abbr}'s defense there.<button onClick={closeTip} aria-label="Hide this tip">×</button></p>}
            <div className="rcz__body">
                <div className="rcz__left">
                    <p className="rcz__lead"><b>{favShare}%</b><span>of his targets come in zones where this defense is favorable</span></p>
                    <div className="rcz__field" role="group" aria-label="Target zones, deepest at the top">
                        {ROWS.map((d, ri) => (
                            <div key={d} className="rcz__row">
                                {COLS.map((s) => {
                                    const z = `${d}-${s}`, [t] = me.z[z], share = t / total, tn = tone(z);
                                    const size = 30 + (share / (maxShare || 1)) * 64;
                                    return (
                                        <button key={z} className={`rcz__zone ${tn}${sel === z ? ' on' : ''}`} aria-pressed={sel === z} onClick={() => setZone(z)} onMouseEnter={() => setZone(z)}
                                            aria-label={`${zoneName(z)}, ${DEPTH[d][1]}: ${t ? `${Math.round(share * 100)}% of his targets` : 'no targets'}. ${opp.abbr} defense here: ${tn === 'none' ? 'not enough passes faced' : tn}.`}>
                                            {t ? <span className={`rcz__bubble${t < LOW ? ' low' : ''}`} style={{ width: size, height: size }}>{Math.round(share * 100)}%</span> : <span className="rcz__bubble na">N/A</span>}
                                        </button>
                                    );
                                })}
                                {ri < 3 && <span className={`rcz__mark${ri === 2 ? ' los' : ''}`} aria-hidden="true"><em>{['20+', '10', '0'][ri]}</em>{ri === 2 && <strong>LINE OF SCRIMMAGE</strong>}<em>{['20+', '10', '0'][ri]}</em></span>}
                            </div>
                        ))}
                    </div>
                    <div className="rcz__legend">
                        <div><b>Targets · Size</b><span>low <i className="s1" /><i className="s2" /><i className="s3" /> high</span></div>
                        <div><b>Defense · Color</b><span className="rcz__tones"><i className="weak" /><i className="neutral" /><i className="tough" /></span><span className="rcz__tonew"><small>weak</small><small>neutral</small><small>tough</small></span></div>
                    </div>
                </div>
                <div className="rcz__side" aria-live="polite">
                    <h4>{zoneName(sel)}<small>{DEPTH[dep][1]}</small></h4>
                    <div className="rcz__cols">
                        <div className="rcz__col">
                            <div className="rcz__who"><Avatar src={a.headshot} jersey={a.jersey} color={a.teamColor} size={48} /><span><b>{a.name}</b>{mz[0] < LOW && <em className="rcz__warn">Low sample size</em>}</span></div>
                            <dl className="rcz__kv"><div><dt>% of Targets</dt><dd>{Math.round((mz[0] / total) * 100)}%</dd></div><div><dt>Targets per game</dt><dd>{(mz[0] / Math.max(1, me.g)).toFixed(1)}</dd></div></dl>
                        </div>
                        <div className="rcz__col">
                            <div className="rcz__who">{opp.logo ? <img src={opp.logo} alt="" width={48} height={48} /> : null}<span><b>{opp.abbr}</b></span></div>
                            <dl className="rcz__kv"><div><dt>Rank<small>by catch rate allowed</small></dt><dd>{r ? <><i className={`rcz__dot ${tone(sel)}`} aria-hidden="true" />#{r.rank} <span>of {r.of}</span></> : '—'}</dd></div></dl>
                        </div>
                    </div>
                    <div className="rcz__cols rcz__rates">
                        <Meter label="Catch rate" pair={mz} unit="targets" cls={vsLeague(rate(mz), rate(data.league[sel]))} />
                        <Meter label="Catch rate allowed" pair={dz ?? [0, 0]} unit="faced" cls={tone(sel)} />
                    </div>
                    <p className="rcz__league">League catch rate in this zone: <b>{pct(rate(data.league[sel]))}</b></p>
                </div>
            </div>
            <p className="pro-note">Data: nflverse play-by-play (CC BY 4.0), {season} season through {data.through}. Depth is how far the pass travelled past the line of scrimmage. Colors compare what {opp.abbr} allow in each zone with the league: weak is {EDGE * 100}+ points more catches, tough is {EDGE * 100}+ fewer, gray is fewer than {MIN_FACED} passes faced. Rank 1 allows the lowest catch rate. Per game counts the {me.g} games he was targeted.</p>
        </section>
    );
}

function Meter({ label, pair: [t, c], unit, cls }: { label: string; pair: Pair; unit: string; cls: string }) {
    const v = t ? c / t : null;
    return (
        <div className="rcz__meter"><div><span>{label}</span><b><i className={`rcz__dot ${cls}`} aria-hidden="true" />{pct(v)}</b></div><i className="rcz__bar"><u style={{ width: `${v == null ? 0 : Math.round(v * 100)}%` }} /></i><small>{c} catches / {t} {unit}</small></div>
    );
}
