import { useEffect, useMemo, useState } from 'react';
import { loadPlayer, type Player } from '../landing/realData';
import { getKey, setKey, loadGames, loadRoster, normName, val, type League, type Stat } from './data';
import {
    loadGameOdds, loadPropOdds, evRows, arbRows, middleRows, books, countLines, fmtOdds, DEVIGS, PROP_MARKETS,
    type OddsEvent, type Devig, type OddsFmt, type EvRow,
} from './odds';

export type OddsTab = 'ev' | 'arb' | 'mid';
const time = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const store = { get: (k: string, d: string) => { try { return localStorage.getItem('pl_ev_' + k) ?? d; } catch { return d; } }, set: (k: string, v: string) => { try { localStorage.setItem('pl_ev_' + k, v); } catch { /* blocked */ } } };
function useSaved(k: string, d: string): [string, (v: string) => void] { const [v, setV] = useState(() => store.get(k, d)); return [v, (x: string) => { store.set(k, x); setV(x); }]; }

type Loaded = { events: OddsEvent[]; left: string | null; at: Date };
export function OddsView({ lg, kind, Empty, Loading }: { lg: League; kind: OddsTab; Empty: (p: { children: React.ReactNode }) => React.ReactElement; Loading: (p: { text: string }) => React.ReactElement }) {
    const [key, setK] = useState(getKey);
    const [draft, setDraft] = useState('');
    const [games, setGames] = useState<Loaded | null>(null);
    const [props, setProps] = useState<Loaded | null>(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState('');
    // Settings, remembered in this browser.
    const [bank, setBank] = useSaved('bank', '1000');
    const [sharp, setSharp] = useSaved('sharp', 'pinnacle');
    const [how, setHow] = useSaved('how', 'multiplicative');
    const [minEv, setMinEv] = useSaved('minev', '1');
    const [minKelly, setMinKelly] = useSaved('minkelly', '0');
    const [kx, setKx] = useSaved('kx', '0.25');
    const [maxVig, setMaxVig] = useSaved('maxvig', '');
    const [maxWidth, setMaxWidth] = useSaved('maxwidth', '');
    const [fmt, setFmt] = useSaved('fmt', 'american');
    const [sort, setSort] = useSaved('sort', 'ev');
    const [mineRaw, setMineRaw] = useSaved('mine', '');
    const [show, setShow] = useState<'all' | 'games' | 'props'>('all');
    const mine = useMemo(() => (mineRaw ? new Set(mineRaw.split(',')) : null), [mineRaw]);

    const loadG = () => { if (!key) return; setBusy('Loading prices…'); setErr(''); loadGameOdds(lg, key).then((d) => setGames({ ...d, at: new Date() })).catch((e) => setErr(e.message)).finally(() => setBusy('')); };
    const loadP = () => { if (!key) return; setBusy('Loading player props…'); setErr(''); loadPropOdds(lg, key, (i, n) => setBusy(`Loading player props… game ${i + 1} of ${n}`)).then((d) => setProps({ ...d, at: new Date() })).catch((e) => setErr(e.message)).finally(() => setBusy('')); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { setGames(null); setProps(null); loadG(); }, [key, lg.id]);

    const events = useMemo(() => [...(games?.events ?? []), ...(props?.events ?? [])], [games, props]);
    const allBooks = useMemo(() => books(events), [events]);
    const bankroll = Math.max(0, Number(bank) || 0);
    const ev = useMemo(() => {
        let r = evRows(events, sharp, how as Devig, mine).filter((x) => x.ev >= Number(minEv) && x.kelly * Number(kx) >= Number(minKelly));
        if (maxVig) r = r.filter((x) => x.vig <= Number(maxVig));
        if (maxWidth) r = r.filter((x) => x.width <= Number(maxWidth));
        if (show !== 'all') r = r.filter((x) => (show === 'props') === !!x.player);
        const by: Record<string, (a: EvRow, b: EvRow) => number> = { ev: (a, b) => b.ev - a.ev, kelly: (a, b) => b.kelly - a.kelly, width: (a, b) => a.width - b.width, time: (a, b) => a.start.localeCompare(b.start) };
        return r.sort(by[sort] ?? by.ev);
    }, [events, sharp, how, mine, minEv, minKelly, kx, maxVig, maxWidth, show, sort]);
    const arb = useMemo(() => arbRows(events, bankroll || 100, mine), [events, bankroll, mine]);
    const mid = useMemo(() => middleRows(events, mine), [events, mine]);
    const stats = usePropStats(lg, ev.filter((r) => r.player).slice(0, 40));

    if (!key) return (
        <div className="pro-connect">
            <h2>Connect sportsbook prices</h2>
            <p>{kind === 'ev' ? 'EV+ takes one book you trust, removes its cut to get a fair price, and lists every bet other books price better than fair.' : kind === 'arb' ? 'Arbitrage finds games where the best prices across books cover every side for a guaranteed return.' : 'Middles finds two bets on opposite sides at different numbers, where a result in between wins both.'} It needs live prices from many books, which come from your own key for The Odds API.</p>
            <ol><li>Get a key at the-odds-api.com. A free key is enough to try it.</li><li>Paste it here. It stays in this browser tab only and is removed when you close the tab.</li></ol>
            <form onSubmit={(e) => { e.preventDefault(); const k = draft.trim(); if (k) { setKey(k); setK(k); setDraft(''); } }}>
                <label className="field"><span>Your The Odds API key</span><input type="password" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
                <button className="pro-btn" type="submit">Connect</button>
            </form>
            <p className="pro-muted">Game lines use 6 requests per refresh. NBA player props are optional and use 5 requests per game.</p>
        </div>
    );

    const Sel = ({ label, value, set, opts }: { label: string; value: string; set: (v: string) => void; opts: [string, string][] }) => (
        <label>{label} <select value={value} onChange={(e) => set(e.target.value)}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
    );
    const sharpOpts: [string, string][] = (allBooks.length ? allBooks : [{ key: 'pinnacle', title: 'Pinnacle' }]).map((b) => [b.key, b.title]);
    const at = [games?.at, props?.at].filter(Boolean).sort().pop();
    const left = props?.left ?? games?.left;

    return (
        <>
            <div className="pro-toolbar">
                <label className="pro-bank">Bankroll <span>$</span><input inputMode="decimal" value={bank} onChange={(e) => setBank(e.target.value.replace(/[^0-9.]/g, ''))} aria-label="Bankroll in dollars" /></label>
                <button className="pro-btn ghost" onClick={loadG} disabled={!!busy}>Refresh lines</button>
                {lg.props && <button className="pro-btn ghost" onClick={loadP} disabled={!!busy}>{props ? 'Refresh player props' : 'Add NBA player props'}</button>}
                <button className="pro-btn ghost" onClick={() => { setKey(''); setK(''); setGames(null); setProps(null); }}>Remove key</button>
            </div>
            {kind === 'ev' && (
                <div className="pro-filters">
                    <Sel label="Sort" value={sort} set={setSort} opts={[['ev', 'Edge'], ['kelly', 'Kelly'], ['width', 'Width'], ['time', 'Start time']]} />
                    <Sel label="Show" value={show} set={(v) => setShow(v as typeof show)} opts={[['all', 'All'], ['games', 'Game lines'], ['props', 'Player props']]} />
                    <Sel label="Fair price from" value={sharp} set={setSharp} opts={sharpOpts} />
                    <Sel label="Remove cut by" value={how} set={setHow} opts={DEVIGS.map((d) => [d.id, d.label])} />
                    <Sel label="Min edge" value={minEv} set={setMinEv} opts={['0', '1', '2', '3', '5', '8'].map((v) => [v, `${v}%`])} />
                    <Sel label="Min Kelly" value={minKelly} set={setMinKelly} opts={['0', '0.5', '1', '2'].map((v) => [v, `${v}%`])} />
                    <Sel label="Kelly" value={kx} set={setKx} opts={[['1', 'Full'], ['0.5', '0.5×'], ['0.25', '0.25×'], ['0.1', '0.1×']]} />
                    <Sel label="Max cut" value={maxVig} set={setMaxVig} opts={[['', 'Any'], ['3', '3%'], ['5', '5%'], ['7', '7%']]} />
                    <Sel label="Max width" value={maxWidth} set={setMaxWidth} opts={[['', 'Any'], ['20', '20'], ['30', '30'], ['50', '50']]} />
                    <Sel label="Odds as" value={fmt} set={setFmt} opts={[['american', 'American'], ['decimal', 'Decimal'], ['percent', 'Percent']]} />
                </div>
            )}
            {allBooks.length > 0 && (
                <div className="pro-books" role="group" aria-label="My sportsbooks">
                    <span>My sportsbooks</span>
                    {allBooks.filter((b) => b.key !== sharp || kind !== 'ev').map((b) => {
                        const on = !mine || mine.has(b.key);
                        return <button key={b.key} className={on ? 'on' : ''} aria-pressed={on} onClick={() => {
                            const cur = new Set(mine ?? allBooks.map((x) => x.key)); if (cur.has(b.key)) cur.delete(b.key); else cur.add(b.key);
                            setMineRaw(cur.size === allBooks.length ? '' : [...cur].join(','));
                        }}>{b.title}</button>;
                    })}
                </div>
            )}
            <p className="pro-note">{busy || (at ? `Scanned ${countLines(events).toLocaleString()} prices from ${allBooks.length} books · updated ${at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}${left ? ` · ${left} requests left on your key` : ''}` : '')}</p>

            {err ? <Empty>{err}</Empty> : !games && busy ? <Loading text={busy} /> : !events.length ? <Empty>No upcoming {lg.label} games have prices right now.</Empty> : kind === 'ev' ? (
                !events.some((e) => e.bookmakers.some((b) => b.key === sharp)) ? <Empty>The book you picked for fair prices has no prices here yet. Pick another under "Fair price from".</Empty>
                    : !ev.length ? <Empty>Nothing matches these filters right now. Try a lower minimum edge.</Empty> : (
                        <div className="pro-evgrid">{ev.slice(0, 120).map((r) => <EvCard key={r.id} r={r} fmt={fmt as OddsFmt} sharpTitle={sharpOpts.find(([k]) => k === sharp)?.[1] ?? sharp} kx={Number(kx)} bank={bankroll} st={r.player ? stats[r.id] : undefined} />)}</div>
                    )
            ) : kind === 'arb' ? (!arb.length ? <Empty>No arbitrage across your books right now. These are rare and close quickly.</Empty> : (
                <div className="pro-list">{arb.map((a) => (
                    <article className="pro-card" key={a.id}>
                        <div className="pro-card__top"><span className="pro-ev">{a.profit.toFixed(2)}%</span><div><b>{a.game}</b><small className="pro-muted pro-block">{a.market} · {time(a.start)}</small></div></div>
                        <ul className="pro-legs">{a.legs.map((l) => <li key={l.pick + l.book}><b>{l.pick}</b><span>{l.book}</span><span className="num">{fmtOdds(l.price, fmt as OddsFmt)}</span><span className="num">Stake ${l.stake.toFixed(2)}</span></li>)}</ul>
                        <small className="pro-muted">Stakes split ${(bankroll || 100).toFixed(0)} so every result pays the same. Prices move fast; check every book before placing anything.</small>
                    </article>
                ))}</div>
            )) : (!mid.length ? <Empty>No middles across your books right now.</Empty> : (
                <div className="pro-list">{mid.slice(0, 80).map((m) => (
                    <article className="pro-card" key={m.id}>
                        <div className="pro-card__top"><span className="pro-ev">{m.gap} pt{m.gap === 1 ? '' : 's'}</span><div><b>{m.game}</b><small className="pro-muted pro-block">{m.market} · {time(m.start)} · both win if the result is {m.hits}</small></div></div>
                        <ul className="pro-legs">{[m.a, m.b].map((l) => <li key={l.pick + l.book}><b>{l.pick}</b><span>{l.book}</span><span className="num">{fmtOdds(l.price, fmt as OddsFmt)}</span><span className="num">$100</span></li>)}</ul>
                        <small className="pro-muted">With $100 on each: win ${m.both.toFixed(2)} if it lands in the middle; otherwise {m.miss >= 0 ? `still up $${m.miss.toFixed(2)}` : `down $${(-m.miss).toFixed(2)}`} at best.</small>
                    </article>
                ))}</div>
            ))}
            <p className="pro-note">Prices from your The Odds API key. Fair price = the chosen book's price with its cut removed. Estimates, not guarantees. 21+.</p>
        </>
    );
}

function EvCard({ r, fmt, sharpTitle, kx, bank, st }: { r: EvRow; fmt: OddsFmt; sharpTitle: string; kx: number; bank: number; st?: PropStat | null }) {
    const stake = (bank * r.kelly * kx) / 100;
    const P = ({ v }: { v: number | null }) => <b className={v == null ? '' : v >= 60 ? 'hi' : v <= 40 ? 'lo' : 'mid'}>{v == null ? '—' : `${v}%`}</b>;
    return (
        <article className="pro-evcard">
            <header>
                {st?.p ? <span className="pro-face"><img src={st.p.headshot} alt="" loading="lazy" /></span> : null}
                <div><b>{r.player ?? r.game}</b><small>{r.pick}</small><small className="pro-muted">{r.player ? `${r.away.split(' ').pop()} @ ${r.home.split(' ').pop()} · ` : `${r.market} · `}{time(r.start)}</small></div>
                <span className="pro-evcard__ev">+{r.ev.toFixed(2)}%<small>EV</small></span>
            </header>
            <div className="pro-evcard__px">
                <div><small>Bet at</small><span>{r.book}</span><strong>{fmtOdds(r.price, fmt)}</strong></div>
                <div><small>Fair value · {sharpTitle}</small><span>{fmtOdds(r.sharpPrice, fmt)} → fair</span><strong>{fmtOdds(r.fairOdds, fmt)}</strong></div>
            </div>
            {r.player && (st === undefined ? <p className="pro-muted pro-evcard__wait">Loading his game log…</p> : st === null ? <p className="pro-muted pro-evcard__wait">No game log found for this player.</p> : (
                <div className="pro-evcard__stats">
                    <div><small>L5</small><P v={st.l5} /></div><div><small>L10</small><P v={st.l10} /></div><div><small>L15</small><P v={st.l15} /></div>
                    <div><small>H2H</small><P v={st.h2h} />{st.h2hN ? <em>{st.h2hHits}/{st.h2hN}</em> : null}</div>
                    <div><small>STRK</small><b>{st.streak > 0 ? `+${st.streak}` : st.streak}</b></div><div><small>AVG</small><b>{st.avg.toFixed(1)}</b></div>
                    <div><small>DIFF</small><b className={st.diff >= 0 ? 'hi' : 'lo'}>{st.diff > 0 ? '+' : ''}{st.diff.toFixed(1)}</b></div><div><small>SZN</small><P v={st.szn} /></div>
                </div>
            ))}
            <footer><span>Kelly {kx}× <b>${stake.toFixed(2)}</b></span><span>Width <b>{r.width || '—'}</b></span><span>Cut <b>{r.vig.toFixed(1)}%</b></span></footer>
        </article>
    );
}

/* ---------- Hit rates for a prop at the sportsbook's own number ---------- */
interface PropStat { p: Player; l5: number | null; l10: number | null; l15: number | null; szn: number | null; h2h: number | null; h2hHits: number; h2hN: number; streak: number; avg: number; diff: number }
function usePropStats(lg: League, rows: EvRow[]) {
    const [out, setOut] = useState<Record<string, PropStat | null>>({});
    const sig = rows.map((r) => r.id).join(',');
    useEffect(() => {
        if (!rows.length || !lg.props) return;
        let live = true;
        (async () => {
            const games = await loadGames(lg, new Date()).catch(() => []);
            const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
            const all = [...games, ...(await loadGames(lg, tomorrow).catch(() => []))];
            const abbr = new Map<string, string>(); const teamIds = new Set<string>();
            for (const g of all) for (const s of [g.away, g.home]) { abbr.set(s.name, s.abbr); teamIds.add(s.id); }
            const ids = new Map<string, string>();
            for (const t of teamIds) for (const a of await loadRoster(lg, t).catch(() => [])) ids.set(normName(a.name), a.id);
            const res: Record<string, PropStat | null> = {};
            for (const r of rows) {
                const id = ids.get(normName(r.player ?? ''));
                const stat = PROP_MARKETS[r.marketKey]?.stat as Stat | undefined;
                if (!id || !stat || r.point == null) { res[r.id] = null; continue; }
                try {
                    const p = await loadPlayer(id); const line = r.point; const over = r.side === 'Over';
                    const hit = (g: Player['games'][number]) => (over ? val(g, stat) > line : val(g, stat) < line);
                    const pct = (gs: Player['games']) => (gs.length ? Math.round((gs.filter(hit).length / gs.length) * 100) : null);
                    const opp = abbr.get(r.home) === p.team ? abbr.get(r.away) : abbr.get(r.home);
                    const vs = p.games.filter((g) => g.opp === opp);
                    let streak = 0; const rev = [...p.games].reverse(); const first = rev[0] && hit(rev[0]);
                    for (const g of rev) { if (hit(g) === first) streak++; else break; }
                    const l10 = p.games.slice(-10); const avg = l10.reduce((t, g) => t + val(g, stat), 0) / (l10.length || 1);
                    res[r.id] = { p, l5: pct(p.games.slice(-5)), l10: pct(l10), l15: pct(p.games.slice(-15)), szn: pct(p.games), h2h: pct(vs), h2hHits: vs.filter(hit).length, h2hN: vs.length, streak: first ? streak : -streak, avg, diff: avg - line };
                } catch { res[r.id] = null; }
                if (!live) return;
                setOut((o) => ({ ...o, [r.id]: res[r.id] }));
            }
        })();
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sig, lg.id]);
    return out;
}
