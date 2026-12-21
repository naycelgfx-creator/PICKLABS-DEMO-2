import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DataTable, type Col } from './DataTable';
import { fmt, DEVIG_METHODS, toDecimal, devig, evPct, kelly, arbitrage, middle, balancedStakes, type DevigMethod, type OddsFormat } from './engine/math';
import { dedupeEvents, evScan, arbScan, middleScan, compare, bookList, countPrices, addSnapshot, pruneSnapshot, moves, evByMethod, linesFor, explainLine, type RefStatus, DEFAULT_SETTINGS, MARKET_LABEL, type OddsEvent, type ScanSettings, type EvRow, type ArbRow, type MiddleRow, type Snapshot } from './engine/scan';
import { getKey, setKey, getBudget, setBudget, getSpent, loadSports, loadGames, loadProps, gameCost, propCost, REGIONS, PROP_MARKETS, health, onHealth, type Sport } from './engine/feed';
import { get, put, type Saved, type LogItem } from './engine/store';
import { scoped } from '../../lib/profile';
import { DeviceSaves, SAVES_CHANGED } from './DeviceSaves';
import { ImportPrices, type Snapshot as PriceSnapshot } from './ImportPrices';
import { toCsv } from './engine/csv';
import { Learn, useMode } from './Learn';
import { filterEv, SHARP_GAMELINES, SHARP_BOOKS, type EvFilter } from './engine/presets';
import { loadResults, hasResults, frequency, type Results } from './engine/results';
import { usePropStats } from './usePropStats';
import { Avatar } from './PlayerView';

export type ScanTab = 'ev' | 'arb' | 'mid' | 'moves' | 'compare' | 'saved' | 'calc' | 'history' | 'alerts';
export const SCAN_TABS: { id: ScanTab; label: string }[] = [
    { id: 'ev', label: 'Positive EV' }, { id: 'arb', label: 'Arbitrage' }, { id: 'mid', label: 'Middles' }, { id: 'moves', label: 'Line Movement' },
    { id: 'compare', label: 'Odds Comparison' }, { id: 'saved', label: 'Saved' }, { id: 'calc', label: 'Calculator' }, { id: 'history', label: 'History' }, { id: 'alerts', label: 'Alerts' },
];
const time = (iso: string | number) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const ago = (ms: number) => { if (!ms) return '—'; const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m` : `${Math.round(m / 60)}h`; };
const money = (x: number) => `${x < 0 ? '−' : ''}$${Math.abs(x).toFixed(2)}`;
const pct = (x: number, d = 2) => `${x.toFixed(d)}%`;
const usePhone = () => { const q = '(max-width: 560px)'; const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches); useEffect(() => { const mq = window.matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []); return m; };
/** Filters: always open on larger screens, folded behind one button on phones. */
function Filters({ count, children }: { count: number; children: React.ReactNode }) {
    const phone = usePhone(); const [open, setOpen] = useState(false);
    if (!phone) return <div className="pro-filters">{children}</div>;
    return <div className="sc-fbox"><button className="pro-btn ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Filters{count ? ` · ${count} on` : ''}</button>{open && <div className="pro-filters">{children}</div>}</div>;
}
// Invalidate every pending operation, including refreshes started after mount.
function invalidate(version: { current: number }) { version.current++; }
function useSaved<T>(k: string, d: T): [T, (v: T) => void] {
    const [v, setV] = useState<T>(() => { try { const x = localStorage.getItem(scoped('pl_scan_' + k)); return x ? (JSON.parse(x) as T) : d; } catch { return d; } });
    return [v, (x: T) => { try { localStorage.setItem(scoped('pl_scan_' + k), JSON.stringify(x)); } catch { /* blocked */ } setV(x); }];
}

const SIMPLE_TABS = new Set<ScanTab>(['ev', 'compare', 'saved', 'calc']);
export function Scanner({ tab, setTab, Empty, Loading }: { tab: ScanTab; setTab: (t: ScanTab) => void; Empty: (p: { children: React.ReactNode }) => React.ReactElement; Loading: (p: { text: string }) => React.ReactElement }) {
    const [key, setK] = useState(getKey);
    const mode = useMode();
    const [draft, setDraft] = useState('');
    const [sports, setSports] = useState<Sport[] | null>(null);
    const [sportList, setSportList] = useSaved<string[]>('sports', ['basketball_nba']);
    const sport = sportList[0] ?? 'basketball_nba';
    const [pickSports, setPickSports] = useState(false);
    const [regions, setRegions] = useSaved<string[]>('regions', ['us', 'eu']);
    const [withProps, setWithProps] = useSaved('props', false);
    const [maxGames, setMaxGames] = useSaved('maxgames', 6);
    const [games, setGames] = useState<OddsEvent[]>([]);
    const [props, setProps] = useState<OddsEvent[]>([]);
    const [at, setAt] = useState(0);
    const [busy, setBusy] = useState('');
    const [err, setErr] = useState('');
    const [auto, setAuto] = useSaved('auto', 0);
    const [fmtOdds, setFmtOdds] = useSaved<OddsFormat | 'percent'>('fmt', 'american');
    const [density, setDensity] = useSaved<'compact' | 'comfortable'>('density', 'comfortable');
    const [cfg, setCfgRaw] = useSaved<Omit<ScanSettings, 'myBooks'> & { myBooks: string[] | null }>('cfg', { ...DEFAULT_SETTINGS, myBooks: null });
    const settings: ScanSettings = useMemo(() => ({ ...cfg, myBooks: cfg.myBooks ? new Set(cfg.myBooks) : null }), [cfg]);
    const setCfg = (p: Partial<typeof cfg>) => setCfgRaw({ ...cfg, ...p });
    const [showSettings, setShowSettings] = useState(false);
    const [hist, setHist] = useState<Snapshot>({});
    const [changes, setChanges] = useState(0);
    const [saved, setSavedRaw] = useState<Saved[]>([]);
    const [log, setLog] = useState<LogItem[]>([]);
    // Prices: live feed (own key), an imported snapshot, or none. Imported prices are never treated as live.
    const [snap, setSnapRaw] = useState<PriceSnapshot | null>(null);
    const [source, setSource] = useSaved<'feed' | 'import'>('source', 'feed');
    const [showImport, setShowImport] = useState(false);
    useEffect(() => { void get<PriceSnapshot | null>('import', null).then(setSnapRaw); }, []);
    const setSnap = (v: PriceSnapshot | null) => { setSnapRaw(v); void put('import', v); setShowImport(false); if (v) setSource('import'); };
    const usingImport = !!snap && (!key || source === 'import');
    const [, tick] = useState(0);
    useEffect(() => onHealth(() => tick((x) => x + 1)), []);
    useEffect(() => {
        const load = () => { void get<Saved[]>('saved', []).then(setSavedRaw); void get<LogItem[]>('evlog', []).then(setLog); };
        load(); window.addEventListener(SAVES_CHANGED, load); return () => window.removeEventListener(SAVES_CHANGED, load);
    }, []);
    const histKey = `hist:${sportList.join(',')}`;
    const historyVersion = useRef(0);
    useEffect(() => {
        const version = ++historyVersion.current;
        setHist({});
        void get<Snapshot>(histKey, {}).then(h => { if (version === historyVersion.current) setHist(h); });
        return () => invalidate(historyVersion);
    }, [histKey]);
    const setSaved = (s: Saved[]) => { setSavedRaw(s); void put('saved', s); };

    useEffect(() => {
        let active = true;
        setSports([]);
        if (key) loadSports(key).then(list => { if (active) setSports(list); })
            .catch(e => { if (active) setErr(e.message); });
        return () => { active = false; };
    }, [key]);
    const events = useMemo(() => dedupeEvents(usingImport && snap ? snap.events : [...games, ...props]), [games, props, usingImport, snap]);

    const request = useRef(0);
    const refresh = useCallback(async (force: boolean) => {
        const version = ++request.current;
        const current = () => request.current === version;
        if (!key || !regions.length || usingImport) return;
        setErr(''); setBusy('Loading prices…');
        try {
            const loaded = [] as OddsEvent[]; let fromCache = true;
            for (const sp of sportList) { setBusy(`Loading prices… ${sp.replace(/_/g, ' ')}`); const g1 = await loadGames(sp, key, regions, force); if (!current()) return; loaded.push(...g1.events); fromCache = fromCache && g1.fromCache; }
            const g = { events: loaded, fromCache };
            const p: OddsEvent[] = [];
            if (withProps) {
                for (const sp of sportList.filter(x => PROP_MARKETS[x])) {
                    const result = await loadProps(sp, key, regions, maxGames, (i, n) =>
                        setBusy(`Loading player props (${sp.replace(/_/g, ' ')})… game ${i} of ${n}`), current);
                    if (!current()) return;
                    p.push(...result.events);
                }
            }
            setGames(g.events); setProps(withProps ? p : []); const now = Date.now(); setAt(now);
            if (!g.fromCache) {
                const h = { ...(await get<Snapshot>(histKey, {})) }; if (!current()) return;
                historyVersion.current++;
                const all = dedupeEvents([...g.events, ...(withProps ? p : [])]);
                const n = addSnapshot(h, all, now); pruneSnapshot(h, new Set(all.map((e) => e.id))); setHist(h); setChanges(n); void put(histKey, h);
            }
        } catch (e) { if (current()) setErr((e as Error).message); }
        finally { if (current()) setBusy(''); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, sportList.join(','), regions, withProps, maxGames, usingImport]);
    useEffect(() => {
        setGames([]); setProps([]); setAt(0); setChanges(0); setBusy(''); setErr('');
        void refresh(false);
        return () => invalidate(request);
    }, [refresh]);
    useEffect(() => { if (!auto || !key) return; const t = setInterval(() => { if (document.visibilityState === 'visible') void refresh(true); }, auto * 60000); return () => clearInterval(t); }, [auto, key, refresh]);

    // Imported prices are judged as of the newest price in the snapshot, so its own quotes aren't all called stale.
    const [clock, setClock] = useState(Date.now);
    useEffect(() => {
        if (usingImport || !at || !settings.staleMin) return;
        const tick = () => { if (!document.hidden) setClock(Date.now()); };
        tick();
        const timer = setInterval(tick, 30000);
        document.addEventListener('visibilitychange', tick);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
    }, [usingImport, at, settings.staleMin]);
    const asOf = usingImport && snap ? snap.observedTo : Math.max(at || 0, clock);
    const ev = useMemo(() => evScan(events, settings, asOf), [events, settings, asOf]);
    const books = useMemo(() => bookList(events), [events]);
    const title = (k: string) => books.find((b) => b.key === k)?.title ?? k;

    // EV log and alerts after each refresh.
    const alertCfg = useAlertCfg();
    const prevIds = useRef<Set<string>>(new Set());
    useEffect(() => {
        if (!at || usingImport) return; const now = Date.now(); const ids = new Set(ev.map((r) => r.id));
        setLog((cur) => {
            const m = new Map(cur.map((x) => [x.id, x]));
            for (const r of ev) { const x = m.get(r.id); if (x) { x.last = now; x.lastEv = r.ev; x.bestEv = Math.max(x.bestEv, r.ev); x.price = r.price; delete x.gone; } else m.set(r.id, { id: r.id, label: r.selection, event: r.event, book: r.book, start: r.start, first: now, last: now, bestEv: r.ev, lastEv: r.ev, price: r.price }); }
            for (const x of m.values()) if (!ids.has(x.id) && !x.gone && x.last < now) x.gone = now;
            const next = [...m.values()].filter((x) => now - x.last < 3 * 86400e3).slice(-1500); void put('evlog', next); return next;
        });
        // Saved bets: keep the latest price and fair probability seen before the game starts (for closing-line value).
        setSavedRaw((cur) => { const next = cur.map((s) => { if (s.kind !== 'ev' || s.closed) return s; const r = ev.find((x) => x.id === s.id) ?? null; const started = Date.parse(s.start) <= now;
            if (started) return { ...s, closed: true }; if (!r) { const fair = fairNow(events, s, settings, now); return fair ? { ...s, ...fair, lastSeen: now } : s; } return { ...s, lastPrice: r.price, lastFairProb: r.fairProb, lastSeen: now }; });
            void put('saved', next); return next; });
        void notify(alertCfg, ev, arbScan(events, settings, 100, 0, now), middleScan(events, settings, 200, now), prevIds.current);
        prevIds.current = new Set([...ids]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [at]);

    const visibleTabs = mode === 'pro' ? SCAN_TABS : SCAN_TABS.filter((t) => SIMPLE_TABS.has(t.id) || t.id === tab);
    const tabs = (<nav className="sc-tabs" role="tablist" aria-label="Scanner">
                {visibleTabs.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}{t.id === 'saved' && saved.length ? <b>{saved.length}</b> : null}</button>)}
            </nav>);
    const localTool = tab === 'calc' || tab === 'saved' || tab === 'history';
    if (!key && !snap) return (
        <div className={`sc${mode === 'simple' ? ' sc--simple' : ''}`}>
        {tabs}
        {tab === 'calc' ? <CalcTab /> :
         tab === 'saved' ? <SavedTab saved={saved} setSaved={setSaved} f={fmtOdds} density={density} /> :
         tab === 'history' ? <HistoryTab log={log} f={fmtOdds} density={density} /> : (
        <div className="pro-connect">
            <h2>{SCAN_TABS.find(t => t.id === tab)?.label}</h2>
            <p>Add the prices you see in your sportsbook apps and PickLabs finds plus-EV bets, arbitrage and middles for you, free and with no key. The calculator, saved items and history work right away. <button type="button" className="pro-link" onClick={() => setTab('calc')}>Open the calculator</button></p>
            <ImportPrices onSave={setSnap} />
            <details className="sc-ownkey"><summary>Optional: use your own live odds key</summary>
                <p className="pro-muted">PickLabs doesn't need this. If you already have a key from The Odds API, PickLabs can load live prices with it. Your key stays in this tab until you close it, PickLabs stops at your request limit ({getBudget()} per session to start; change it in Settings) and never switches to a paid service.</p>
                <form onSubmit={(e) => { e.preventDefault(); const k = draft.trim(); if (k) { setErr(""); setKey(k); setK(k); setDraft(''); } }}>
                    <label className="field"><span>API key</span><input type="password" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
                    <button className="pro-btn ghost" type="submit" disabled={!draft.trim()}>Connect</button>
                </form>
            </details>
        </div>)}
        </div>
    );

    const cost = gameCost(regions) * sportList.length + (withProps ? sportList.reduce((t, sp) => t + propCost(sp, maxGames, regions), 0) : 0);
    const freshness = at ? `Updated ${ago(at)} ago` : '';
    return (
        <div className={`sc${mode === 'simple' ? ' sc--simple' : ''}`}>
            {usingImport && snap ? (
                <div className="sc-snap" role="status">
                    <p><b>Imported snapshot, not live.</b> {snap.rows} prices{snap.sources?.length ? ` (${snap.sources.join(', ')})` : ''} from {snap.name}, seen {new Date(snap.observedFrom).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{snap.observedTo !== snap.observedFrom ? ` to ${new Date(snap.observedTo).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}. Prices can have changed since. Alerts are off for imported prices.</p>
                    <div className="sc-snap__act">
                        {key && <button className="pro-btn ghost" onClick={() => setSource('feed')}>Use live feed instead</button>}
                        <button className="pro-btn" onClick={() => setShowImport((v) => !v)} aria-expanded={showImport}>Add or replace prices</button>
                        <button className="pro-btn ghost" onClick={() => setSnap(null)}>Remove imported prices</button>
                    </div>
                </div>
            ) : snap ? <p className="pro-note">You also have imported prices saved. <button className="pro-link" onClick={() => setSource('import')}>Use imported prices</button></p> : null}
            {showImport && <ImportPrices onSave={setSnap} current={snap} onCancel={() => setShowImport(false)} />}
            <div className="sc-head">
                {!usingImport && <div className="sc-sports">
                    <button className="pro-btn ghost" aria-expanded={pickSports} onClick={() => setPickSports((v) => !v)}>Sports: {sportList.length === 1 ? (sports?.find((x) => x.key === sport)?.title ?? sport) : `${sportList.length} selected`}</button>
                    {pickSports && (
                        <div className="sc-sports__menu" role="group" aria-label="Sports">
                            {!sports ? <p className="pro-muted">Loading the list…</p> : [...new Set(sports.map((x) => x.group))].map((g) => (
                                <fieldset key={g}><legend>{g}</legend>{sports.filter((x) => x.group === g).map((x) => <label key={x.key}><input type="checkbox" checked={sportList.includes(x.key)} onChange={(e) => setSportList(e.target.checked ? [...sportList, x.key] : sportList.filter((k) => k !== x.key).length ? sportList.filter((k) => k !== x.key) : sportList)} />{x.title}</label>)}</fieldset>
                            ))}
                            <small>Only sports with prices right now are listed. Each extra sport costs {gameCost(regions)} more requests per refresh.</small>
                        </div>
                    )}
                </div>}
                {!usingImport && <button className="pro-btn" onClick={() => void refresh(true)} disabled={!!busy}>{busy ? 'Loading…' : 'Refresh'}</button>}
                {!usingImport && !snap && key && <button className="pro-btn ghost" onClick={() => setShowImport((v) => !v)} aria-expanded={showImport}>Import prices</button>}
                {!usingImport && <label className="sc-sel">Auto <select value={auto} onChange={(e) => setAuto(Number(e.target.value))}><option value={0}>Off</option><option value={5}>Every 5 min</option><option value={10}>Every 10 min</option><option value={30}>Every 30 min</option></select></label>}
                <button className="pro-btn ghost" aria-expanded={showSettings} onClick={() => setShowSettings((v) => !v)}>Settings</button>
                <div className="pro-seg" role="group" aria-label="Row size"><button className={density === 'comfortable' ? 'on' : ''} onClick={() => setDensity('comfortable')}>Comfortable</button><button className={density === 'compact' ? 'on' : ''} onClick={() => setDensity('compact')}>Compact</button></div>
            </div>
            {!usingImport && <p className="pro-note sc-status" role="status">
                <span className={`sc-dot ${health.ok ? 'ok' : 'bad'}`} aria-hidden="true" />
                {busy || (err ? err : `${freshness}${at ? ` · ${countPrices(events).toLocaleString()} prices from ${books.length} books` : ''}${health.left ? ` · ${health.left} requests left on your key` : ''}${` · ${getSpent()} of ${getBudget()} used this session`}${changes ? ` · ${changes} price changes since last refresh` : ''}`)}
                {' '}· Next refresh costs about {cost} request{cost === 1 ? '' : 's'}{auto ? ` (every ${auto} min while this page is open)` : ''}.
            </p>}
            {showSettings && <SettingsPanel cfg={cfg} setCfg={setCfg} books={books} regions={regions} setRegions={setRegions} withProps={withProps} setWithProps={setWithProps} maxGames={maxGames} setMaxGames={setMaxGames} sport={sport} fmtOdds={fmtOdds} setFmtOdds={setFmtOdds} onRemoveKey={() => { setKey(''); setK(''); }} />}
            {tabs}
            {err && !events.length && !localTool ? <Empty>{err}</Empty> : !at && busy && !localTool ? <Loading text={busy} /> : (
                <>
                    {tab === 'ev' && <EvTab asOf={asOf} snapshot={usingImport} books={books} setSportList={setSportList} rows={ev} events={events} settings={settings} f={fmtOdds} density={density} saved={saved} setSaved={setSaved} hist={hist} setCfg={setCfg} cfg={cfg} title={title} />}
                    {tab === 'arb' && <ArbTab asOf={asOf} events={events} settings={settings} f={fmtOdds} density={density} saved={saved} setSaved={setSaved} />}
                    {tab === 'mid' && <MidTab asOf={asOf} events={events} settings={settings} f={fmtOdds} density={density} sport={sport} saved={saved} setSaved={setSaved} />}
                    {tab === 'moves' && <MovesTab hist={hist} events={events} f={fmtOdds} density={density} />}
                    {tab === 'compare' && <CompareTab asOf={asOf} staleMin={settings.staleMin} events={events} f={fmtOdds} density={density} books={books} />}
                    {tab === 'saved' && <SavedTab saved={saved} setSaved={setSaved} f={fmtOdds} density={density} />}
                    {tab === 'calc' && <CalcTab />}
                    {tab === 'history' && <HistoryTab log={log} f={fmtOdds} density={density} />}
                    {tab === 'alerts' && <AlertsTab />}
                </>
            )}
            <p className="pro-note">{usingImport ? "Prices you imported (a snapshot, not live)." : "Prices from your own odds key."} Fair prices and edges are estimates from those prices, not guarantees. Books can limit or refuse bets, change prices, and settle overtime, voids and player props differently. 21+.</p>
        </div>
    );
}
function fairNow(events: OddsEvent[], s: Saved, st: ScanSettings, now: number) {
    // The saved bet no longer shows as +EV: still record the current fair probability for closing-line value.
    const [eid, mk, desc, name, point, book] = s.id.split('|'); const e = events.find((x) => x.id === eid); if (!e) return null;
    const l = linesFor(e, { marketKey: mk, player: desc || undefined, point: point === '' ? undefined : Number(point), side: name }, now, st.staleMin); if (!l) return null;
    const idx = l.outcomes.findIndex((o) => o.name === name && (o.description ?? '') === desc);
    const chosen = l.lines.filter((x) => (st.fair === 'consensus' ? (st.weights[x.book] ?? 0) > 0 : x.book === st.fair) && x.book !== book);
    const c = chosen.length ? devig(chosen[0].prices, st.method) : null; const mine = l.lines.find((x) => x.book === book);
    return c && idx >= 0 ? { lastFairProb: c.probs[idx], lastPrice: mine?.prices[idx] ?? s.lastPrice } : null;
}

/* ---------- Settings ---------- */
function SettingsPanel({ cfg, setCfg, books, regions, setRegions, withProps, setWithProps, maxGames, setMaxGames, sport, fmtOdds, setFmtOdds, onRemoveKey }: {
    cfg: Omit<ScanSettings, 'myBooks'> & { myBooks: string[] | null }; setCfg: (p: Partial<Omit<ScanSettings, 'myBooks'> & { myBooks: string[] | null }>) => void; books: { key: string; title: string }[];
    regions: string[]; setRegions: (r: string[]) => void; withProps: boolean; setWithProps: (v: boolean) => void; maxGames: number; setMaxGames: (n: number) => void; sport: string; fmtOdds: string; setFmtOdds: (f: OddsFormat | 'percent') => void; onRemoveKey: () => void;
}) {
    const mine = cfg.myBooks ? new Set(cfg.myBooks) : null;
    void sport;
    return (
        <section className="sc-set" aria-label="Scanner settings">
            <div className="sc-set__grid">
                <fieldset><legend>Regions (which books load)</legend>{REGIONS.map((r) => <label key={r.id} title={r.books}><input type="checkbox" checked={regions.includes(r.id)} onChange={(e) => setRegions(e.target.checked ? [...regions, r.id] : regions.filter((x) => x !== r.id))} />{r.label} <small>{r.books}</small></label>)}</fieldset>
                <fieldset><legend>Player props</legend>
                    {PROP_MARKETS[sport] ? <><label><input type="checkbox" checked={withProps} onChange={(e) => setWithProps(e.target.checked)} />Load player props</label><label>Games to load <input type="number" min={1} max={15} value={maxGames} onChange={(e) => setMaxGames(Math.max(1, Math.min(15, Number(e.target.value) || 1)))} /></label><small>About {propCost(sport, maxGames, regions)} requests per refresh.</small></> : <small>No player props for this sport from the odds service.</small>}
                </fieldset>
                <fieldset><legend>Fair price</legend>
                    <label><input type="radio" checked={cfg.fair === 'consensus'} onChange={() => setCfg({ fair: 'consensus' })} />Weighted average of chosen books</label>
                    <label><input type="radio" checked={cfg.fair !== 'consensus'} onChange={() => setCfg({ fair: books[0]?.key ?? 'pinnacle' })} />One book <select disabled={cfg.fair === 'consensus'} value={cfg.fair === 'consensus' ? '' : cfg.fair} onChange={(e) => setCfg({ fair: e.target.value })}>{books.map((b) => <option key={b.key} value={b.key}>{b.title}</option>)}</select></label>
                    <label>Remove the cut by <select value={cfg.method} onChange={(e) => setCfg({ method: e.target.value as DevigMethod })}>{DEVIG_METHODS.map((m) => <option key={m.id} value={m.id} title={m.help}>{m.label}</option>)}</select></label>
                    <small>{DEVIG_METHODS.find((m) => m.id === cfg.method)?.help}</small>
                    <label>Books needed for a fair price <input type="number" min={1} max={8} value={cfg.minFairBooks} onChange={(e) => setCfg({ minFairBooks: Math.max(1, Number(e.target.value) || 1) })} /></label>
                    <label>Ignore prices older than <select value={cfg.staleMin} onChange={(e) => setCfg({ staleMin: Number(e.target.value) })}><option value={5}>5 min</option><option value={15}>15 min</option><option value={30}>30 min</option><option value={60}>1 hour</option><option value={0}>Keep all</option></select></label>
                    <label>Show odds as <select value={fmtOdds} onChange={(e) => setFmtOdds(e.target.value as OddsFormat | 'percent')}><option value="american">American</option><option value="decimal">Decimal</option><option value="fractional">Fractional</option><option value="percent">Probability</option></select></label>
                </fieldset>
            </div>
            {books.length > 0 && (
                <div className="sc-books">
                    <div className="sc-books__head"><b>Book</b><b>Weight</b><b>Share</b><b>Required</b><b>I can bet here</b><b>Commission</b></div>
                    {books.map((b) => (
                        <div className="sc-books__row" key={b.key}>
                            <span>{b.title}</span>
                            <input aria-label={`${b.title} weight`} type="number" min={0} max={100} step={5} value={cfg.weights[b.key] ?? 0} onChange={(e) => setCfg({ weights: { ...cfg.weights, [b.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } })} />
                            <span className="num">{(() => { const tot = books.reduce((t, x) => t + (cfg.weights[x.key] ?? 0), 0); const w = cfg.weights[b.key] ?? 0; return w && tot ? `${((w / tot) * 100).toFixed(0)}%` : '—'; })()}</span>
                            <input aria-label={`Require ${b.title} for a fair price`} type="checkbox" checked={(cfg.required ?? []).includes(b.key)} onChange={(e) => setCfg({ required: e.target.checked ? [...(cfg.required ?? []), b.key] : (cfg.required ?? []).filter((x) => x !== b.key) })} />
                            <input aria-label={`I can bet at ${b.title}`} type="checkbox" checked={!mine || mine.has(b.key)} onChange={(e) => { const cur = new Set(mine ?? books.map((x) => x.key)); if (e.target.checked) cur.add(b.key); else cur.delete(b.key); setCfg({ myBooks: cur.size === books.length ? null : [...cur] }); }} />
                            <label className="sc-pct"><input aria-label={`${b.title} commission percent`} type="number" min={0} max={20} step={0.5} value={((cfg.commission[b.key] ?? 0) * 100).toString()} onChange={(e) => setCfg({ commission: { ...cfg.commission, [b.key]: Math.max(0, Math.min(20, Number(e.target.value) || 0)) / 100 } })} />%</label>
                        </div>
                    ))}
                    <small>Weights (0–100) count only for "Weighted average"; Share is each book's part after leaving out books with no price, and a weight of 0 leaves a book out. Required: no fair price unless that book has the line. Commission is for exchanges that charge on winnings; regular sportsbooks are 0.</small>
                    {Object.keys(cfg.weights).filter((k) => (cfg.weights[k] ?? 0) > 0 && !books.some((b) => b.key === k)).length > 0 && <p className="lo">Weighted but not in your odds feed: {Object.keys(cfg.weights).filter((k) => (cfg.weights[k] ?? 0) > 0 && !books.some((b) => b.key === k)).join(', ')}. They are skipped, not replaced.</p>}
                </div>
            )}
            <label className="field sc-budget"><span>Request limit for this session</span><input type="number" min={1} max={10000} defaultValue={getBudget()} onChange={(e) => { const n = Number(e.target.value); if (n >= 1) setBudget(n); }} /><small>PickLabs stops before any refresh that would go past this. Used so far: {getSpent()}.</small></label>
            <button className="pro-btn ghost" onClick={onRemoveKey}>Remove odds key</button>
        </section>
    );
}

/* ---------- Positive EV ---------- */
type Cfg = Omit<ScanSettings, 'myBooks'> & { myBooks: string[] | null };
function EvTab({ asOf, snapshot, books, setSportList, rows, events, settings, f, density, saved, setSaved, hist, cfg, setCfg, title }: { asOf: number; snapshot: boolean; books: { key: string; title: string }[]; setSportList: (s: string[]) => void; rows: EvRow[]; events: OddsEvent[]; settings: ScanSettings; f: OddsFormat | 'percent'; density: 'compact' | 'comfortable'; saved: Saved[]; setSaved: (s: Saved[]) => void; hist: Snapshot; cfg: Cfg; setCfg: (p: Partial<Cfg>) => void; title: (k: string) => string }) {
    const [q, setQ] = useSaved('ev_q', '');
    const [market, setMarket] = useSaved('ev_mkt', 'all');
    const [minEv, setMinEv] = useSaved('ev_min', 1);
    const [oddsLo, setOddsLo] = useSaved('ev_lo', -1000);
    const [oddsHi, setOddsHi] = useSaved('ev_hi', 1000);
    const [when, setWhen] = useSaved('ev_when', 'all');
    const [maxAge, setMaxAge] = useSaved('ev_age', 0);
    const [qual, setQual] = useSaved('ev_qual', 'all');
    const [kx, setKx] = useSaved('ev_kx', 0.5);
    const [bank, setBank] = useSaved('bank', 1000);
    const [favs, setFavs] = useSaved('ev_favs', false);
    const [maxVig, setMaxVig] = useSaved('ev_maxvig', 0);
    const [maxVar, setMaxVar] = useSaved('ev_maxvar', 0);
    const [fairLo, setFairLo] = useSaved('ev_flo', -10000);
    const [fairHi, setFairHi] = useSaved('ev_fhi', 10000);
    const [betType, setBetType] = useSaved('ev_type', 'all');
    const [presets, setPresets] = useSaved<{ name: string; v: Record<string, unknown> }[]>('ev_presets', []);
    const [selected, setSel] = useState<EvRow | null>(null);
    const sel = selected && rows.find(row => row.id === selected.id);
    useEffect(() => { if (selected && !sel) setSel(null); }, [selected, sel]);
    const now = Date.now(); const savedIds = new Set(saved.map((s) => s.id));
    const markets = [...new Set(rows.map((r) => r.marketKey))];
    const shown = filterEv(rows, { q, market, minEv, oddsLo, oddsHi, when: when as EvFilter['when'], maxAge, qual: qual as EvFilter['qual'], kx, maxVig, maxVar, fairLo, fairHi, betType: betType as EvFilter['betType'] }, now, favs ? savedIds : undefined);
    const stats = usePropStats(shown);
    const P = (v: number | null | undefined) => (v == null ? <span className="pro-muted">—</span> : <span className={v >= 0.6 ? 'hi' : v <= 0.4 ? 'lo' : ''}>{Math.round(v * 100)}%</span>);
    const cur = { q, market, minEv, oddsLo, oddsHi, when, maxAge, qual, kx, maxVig, maxVar, fairLo, fairHi, betType };
    const apply = (v: Record<string, unknown>) => { setQ(String(v.q ?? '')); setMarket(String(v.market ?? 'all')); setMinEv(Number(v.minEv ?? 1)); setOddsLo(Number(v.oddsLo ?? -1000)); setOddsHi(Number(v.oddsHi ?? 1000)); setWhen(String(v.when ?? 'all')); setMaxAge(Number(v.maxAge ?? 0)); setQual(String(v.qual ?? 'all')); setKx(Number(v.kx ?? 0.5)); setMaxVig(Number(v.maxVig ?? 0)); setMaxVar(Number(v.maxVar ?? 0)); setFairLo(Number(v.fairLo ?? -10000)); setFairHi(Number(v.fairHi ?? 10000)); setBetType(String(v.betType ?? 'all')); };
    const sharp = () => { apply({ ...SHARP_GAMELINES.filter }); setCfg({ ...SHARP_GAMELINES.settings }); setSportList([...(SHARP_GAMELINES.sports ?? [])]); };
    const presetBooks = SHARP_BOOKS.map((b) => ({ k: b.key, name: b.name, here: books.some((x) => x.key === b.key) }));
    const isSharp = cfg.weights.ps3838 === 50 && cfg.weights.circa === 50 && cfg.weights.bookmaker === 50;
    const toggleSave = (r: EvRow) => setSaved(savedIds.has(r.id) ? saved.filter((s) => s.id !== r.id) : [...saved, { id: r.id, kind: 'ev', label: r.selection, sub: `${r.event} · ${r.book}`, savedAt: Date.now(), start: r.start, price: r.price, fairProb: r.fairProb, ev: r.ev, bookKey: r.bookKey }]);
    const cols: Col<EvRow>[] = [
        { id: 'save', label: 'Save', render: (r) => <button className={`sc-star${savedIds.has(r.id) ? ' on' : ''}`} aria-pressed={savedIds.has(r.id)} aria-label={`Save ${r.selection}`} onClick={(e) => { e.stopPropagation(); toggleSave(r); }}>★</button> },
        { id: 'ev', label: 'EV', num: true, sort: (r) => r.ev, render: (r) => <span className="pro-ev">{pct(r.ev)}</span> },
        { id: 'sel', label: 'Selection', width: 240, sort: (r) => r.selection, render: (r) => <div className="sc-who">{r.player ? <Avatar src={stats[r.id]?.headshot} jersey={stats[r.id]?.jersey} color={stats[r.id]?.color} size={34} /> : null}<div className="sc-cell"><b>{r.selection}</b><small>{r.event}</small></div></div> },
        { id: 'sport', label: 'League', hide: true, sort: (r) => r.sport, render: (r) => r.sport },
        { id: 'market', label: 'Market', sort: (r) => r.market, render: (r) => r.market },
        { id: 'start', label: 'Starts', sort: (r) => r.start, render: (r) => (Date.parse(r.start) <= now ? (snapshot ? <span className="pro-muted">Started</span> : <span className="pro-live">Live</span>) : time(r.start)) },
        { id: 'book', label: 'Sportsbook', sort: (r) => r.book, render: (r) => r.book },
        { id: 'odds', label: 'Odds', num: true, sort: (r) => r.price, render: (r) => <b className="sc-odds">{fmt(r.price, f)}</b> },
        { id: 'fair', label: 'Fair odds', num: true, sort: (r) => r.fairOdds, render: (r) => fmt(r.fairOdds, f) },
        { id: 'prob', label: 'Est. probability', num: true, sort: (r) => r.fairProb, render: (r) => pct(r.fairProb * 100, 1) },
        { id: 'fairfrom', label: 'Fair from', hide: true, render: (r) => r.fairBooks.map(title).join(', ') },
        { id: 'stake', label: 'Suggested stake', num: true, sort: (r) => r.kelly, render: (r) => money(bank * r.kelly * kx) },
        { id: 'implied', label: 'Implied probability', num: true, hide: true, sort: (r) => r.implied, render: (r) => pct(r.implied * 100, 1) },
        { id: 'kellyp', label: 'Kelly %', num: true, sort: (r) => r.kelly, render: (r) => pct(r.kelly * kx * 100) },
        { id: 'var', label: 'Variation', num: true, sort: (r) => r.variation, render: (r) => (r.fairBooks.length > 1 ? `${r.variation.toFixed(1)} pts` : '—') },
        { id: 'refs', label: 'Reference books', num: true, hide: true, sort: (r) => r.fairBooks.length, render: (r) => r.fairBooks.length },
        { id: 'vig', label: 'Cut', num: true, hide: true, sort: (r) => r.vig, render: (r) => pct(r.vig, 1) },
        { id: 'width', label: 'Width', num: true, hide: true, sort: (r) => r.width ?? 999, render: (r) => r.width ?? '—' },
        { id: 'l5', label: 'L5', num: true, sort: (r) => stats[r.id]?.l5 ?? -1, render: (r) => (r.player ? P(stats[r.id]?.l5) : '—') },
        { id: 'l10', label: 'L10', num: true, sort: (r) => stats[r.id]?.l10 ?? -1, render: (r) => (r.player ? <span title={stats[r.id]?.pushes10 ? `${stats[r.id]!.pushes10} push(es) left out` : undefined}>{P(stats[r.id]?.l10)}</span> : '—') },
        { id: 'szn', label: 'Season', num: true, sort: (r) => stats[r.id]?.szn ?? -1, render: (r) => (r.player ? P(stats[r.id]?.szn) : '—') },
        { id: 'h2h', label: 'H2H', num: true, hide: true, sort: (r) => stats[r.id]?.h2h ?? -1, render: (r) => (r.player ? P(stats[r.id]?.h2h) : '—') },
        { id: 'avg10', label: 'Avg L10', num: true, hide: true, sort: (r) => stats[r.id]?.avg10 ?? -1, render: (r) => (stats[r.id]?.avg10 != null ? stats[r.id]!.avg10!.toFixed(1) : '—') },
        { id: 'fresh', label: 'Updated', sort: (r) => -r.ageMin, render: (r) => <span className={`sc-q ${r.quality}`} title={`Data quality: ${r.quality}`}>{ago(r.updated)}</span> },
    ];
    const simpleHide = new Set(['kellyp', 'var', 'stake', 'prob']);
    const colsShown = useMode() === 'simple' ? cols.filter((c) => !simpleHide.has(c.id)) : cols;
    const active = [q, market !== 'all', minEv !== 1, oddsLo !== -1000 || oddsHi !== 1000, when !== 'all', maxAge, qual !== 'all', favs, maxVig, maxVar, fairLo !== -10000 || fairHi !== 10000, betType !== 'all'].filter(Boolean).length;
    const phone = usePhone();
    return (
        <>
            <Filters count={active}>
                <label className="pro-find"><span className="sr-only">Search player, team or book</span><input placeholder="Search player, team or book" value={q} onChange={(e) => setQ(e.target.value)} /></label>
                <label>Market <select value={market} onChange={(e) => setMarket(e.target.value)}><option value="all">All</option>{markets.map((m) => <option key={m} value={m}>{MARKET_LABEL[m] ?? m}</option>)}</select></label>
                <label>Min EV <select value={minEv} onChange={(e) => setMinEv(Number(e.target.value))}>{[0, 0.5, 1, 2, 3, 5, 8].map((v) => <option key={v} value={v}>{v}%</option>)}</select></label>
                <label className="sc-adv">Odds <input className="sc-num" type="number" step={10} value={oddsLo} onChange={(e) => setOddsLo(Number(e.target.value))} aria-label="Lowest American odds" /> to <input className="sc-num" type="number" step={10} value={oddsHi} onChange={(e) => setOddsHi(Number(e.target.value))} aria-label="Highest American odds" /></label>
                <label>When <select value={when} onChange={(e) => setWhen(e.target.value)}><option value="all">All</option><option value="pre">Pregame</option><option value="soon">Next 3 hours</option><option value="next24">Next 24 hours</option><option value="live">Live</option></select></label>
                <label className="sc-adv">Max age <select value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))}><option value={0}>Any</option><option value={2}>2 min</option><option value={5}>5 min</option><option value={15}>15 min</option></select></label>
                <label className="sc-adv">Data <select value={qual} onChange={(e) => setQual(e.target.value)}><option value="all">All</option><option value="fair">Fair or good</option><option value="good">Good only</option></select></label>
                <label className="sc-adv">Kelly <select value={kx} onChange={(e) => setKx(Number(e.target.value))}><option value={1}>Full</option><option value={0.5}>Half</option><option value={0.25}>Quarter</option><option value={0.1}>Tenth</option></select></label>
                <label className="pro-bank sc-adv">Bankroll <span>$</span><input inputMode="decimal" value={bank} onChange={(e) => setBank(Number(e.target.value.replace(/[^0-9.]/g, '')) || 0)} /></label>
                <label>Bet type <select value={betType} onChange={(e) => setBetType(e.target.value)}><option value="all">All</option><option value="games">Game lines</option><option value="props">Player props</option></select></label>
                <label className="sc-adv">Max cut <select value={maxVig} onChange={(e) => setMaxVig(Number(e.target.value))}><option value={0}>Any</option>{[3, 5, 8, 10].map((v) => <option key={v} value={v}>{v}%</option>)}</select></label>
                <label className="sc-adv">Max variation <select value={maxVar} onChange={(e) => setMaxVar(Number(e.target.value))}><option value={0}>Any</option>{[1, 2, 3, 5].map((v) => <option key={v} value={v}>{v} pts</option>)}</select></label>
                <label className="sc-adv">Fair odds <input className="sc-num" type="number" step={10} value={fairLo} onChange={(e) => setFairLo(Number(e.target.value))} aria-label="Lowest fair American odds" /> to <input className="sc-num" type="number" step={10} value={fairHi} onChange={(e) => setFairHi(Number(e.target.value))} aria-label="Highest fair American odds" /></label>
                <label><input type="checkbox" checked={favs} onChange={(e) => setFavs(e.target.checked)} /> Saved only</label>
            </Filters>
            <div className="sc-presets">
                <button className={`pro-btn${isSharp ? '' : ' ghost'}`} onClick={sharp} title="Average cut removal; PS3838, Circa and BookMaker at 50 each; EV 1%+; cut under 8%; variation under 3 pts; fair odds −300 to +200; game lines; next 24 hours; MLB, NFL, NBA, NHL; half Kelly">Sharp Gamelines</button>
                {presets.map((p) => <span key={p.name} className="sc-chip"><button onClick={() => apply(p.v)}>{p.name}</button><button aria-label={`Delete preset ${p.name}`} onClick={() => setPresets(presets.filter((x) => x.name !== p.name))}>×</button></span>)}
                <button className="pro-btn ghost" onClick={() => setPresets([...presets.filter((p) => p.name !== `Preset ${presets.length + 1}`), { name: `EV ${minEv}%+${market !== 'all' ? ` · ${MARKET_LABEL[market] ?? market}` : ''}${q ? ` · ${q}` : ''}`, v: cur }])}>Save these filters</button>
                <button className="pro-btn ghost" disabled={!shown.length} onClick={() => {
                    const csv = toCsv(['event', 'start_utc', 'market', 'selection', 'book', 'decimal_odds', 'fair_decimal', 'fair_probability', 'ev_percent', 'kelly_fraction', 'reference_books', 'price_seen_utc', 'source'],
                        shown.map((r) => [r.event, r.start, r.market, r.selection, r.book, r.price.toFixed(3), r.fairOdds.toFixed(3), r.fairProb.toFixed(4), r.ev.toFixed(2), (r.kelly * kx).toFixed(4), r.fairBooks.map(title).join(' + '), r.updated ? new Date(r.updated).toISOString() : '', snapshot ? 'imported snapshot' : 'live feed']));
                    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = `picklabs-positive-ev-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}>Export CSV</button>
                <span className="pro-muted">Fair price: {cfg.fair === 'consensus' ? `weighted average of ${Object.entries(cfg.weights).filter(([, w]) => w > 0).map(([k]) => title(k)).join(', ') || 'no books (set weights in Settings)'}` : title(cfg.fair)} · {DEVIG_METHODS.find((m) => m.id === cfg.method)?.label}</span>
            </div>
            {isSharp && cfg.fair === 'consensus' && (
                <p className="sc-avail" role="status">Sharp Gamelines reference books: {presetBooks.map((b) => <span key={b.k} className={b.here ? 'hi' : 'lo'}>{b.name} {b.here ? 'connected' : 'not in your odds feed'}</span>)}
                    {!presetBooks.some((b) => b.here) && <> — no fair price can be made. {books.some((b) => b.key === 'pinnacle') ? <button className="pro-btn ghost" onClick={() => setCfg({ weights: { ...cfg.weights, pinnacle: 50 } })}>Add Pinnacle as a reference book</button> : 'Turn on the EU region in Settings to load Pinnacle.'}</>}</p>
            )}
            <div className={`sc-split${sel ? ' has-detail' : ''}`}>
                <p className="sc-learnrow">What these mean: <Learn k="ev" label="EV" /> <Learn k="novig" label="Fair odds" /> <Learn k="implied" label="Implied probability" /> <Learn k="variance" label="Variation" /> <Learn k="kelly" label="Kelly" /> <Learn k="hitrate" label="L5 / L10" /></p>
                {phone ? <EvCards rows={shown} stats={stats} f={f} onOpen={setSel} savedIds={savedIds} toggleSave={toggleSave} kx={kx} bank={bank} /> : <DataTable id="ev" rows={shown} cols={colsShown} rowKey={(r) => r.id} onRow={setSel} density={density} initialSort={['ev', 'desc']} selected={sel?.id}
                    empty={rows.length ? 'Nothing matches these filters. Try a lower minimum EV.' : cfg.fair === 'consensus' && !Object.values(cfg.weights).some((w) => w > 0) ? 'Pick at least one book for the fair price in Settings.' : 'No +EV prices right now with these settings.'} />}
                {sel && <EvDetail asOf={asOf} r={sel} events={events} settings={settings} f={f} hist={hist} onClose={() => setSel(null)} cfg={cfg} setCfg={setCfg} title={title} kx={kx} bank={bank} />}
            </div>
        </>
    );
}
function EvCards({ rows, stats, f, onOpen, savedIds, toggleSave, kx, bank }: { rows: EvRow[]; stats: ReturnType<typeof usePropStats>; f: OddsFormat | 'percent'; onOpen: (r: EvRow) => void; savedIds: Set<string>; toggleSave: (r: EvRow) => void; kx: number; bank: number }) {
    const [n, setN] = useState(40);
    const list = [...rows].sort((a, b) => b.ev - a.ev);
    if (!list.length) return <div className="pro-empty">No +EV prices match right now. Try a lower minimum EV.</div>;
    return (
        <div className="sc-cards">
            {list.slice(0, n).map((r) => (
                <article key={r.id} className="sc-card" onClick={() => onOpen(r)}>
                    <header><small>{r.sport} · {Date.parse(r.start) <= Date.now() ? 'Live' : time(r.start)}</small><button className={`sc-star${savedIds.has(r.id) ? ' on' : ''}`} aria-pressed={savedIds.has(r.id)} aria-label={`Save ${r.selection}`} onClick={(e) => { e.stopPropagation(); toggleSave(r); }}>★</button></header>
                    <div className="sc-card__mid">{r.player ? <Avatar src={stats[r.id]?.headshot} jersey={stats[r.id]?.jersey} color={stats[r.id]?.color} size={40} /> : null}<div className="sc-cell"><b>{r.selection}</b><small>{r.market} · {r.event}</small></div></div>
                    <footer>
                        <span className="pro-ev">{pct(r.ev)}</span>
                        <span><small>{r.book}</small><b>{fmt(r.price, f)}</b></span>
                        <span><small>Fair</small><b>{fmt(r.fairOdds, f)}</b></span>
                        <span><small>Stake</small><b>{money(bank * r.kelly * kx)}</b></span>
                        <span className={`sc-q ${r.quality}`}>{ago(r.updated)}</span>
                    </footer>
                </article>
            ))}
            {list.length > n && <button className="pro-btn ghost" onClick={() => setN(n + 40)}>Show more ({list.length - n} left)</button>}
        </div>
    );
}
const REF_LABEL: Record<RefStatus, string> = { used: '✓ Used', target: 'Your book', stale: '⏱ Too old', incomplete: '◐ One side only', zero: '○ Not chosen', 'not-source': '○ Not the source', failed: '⚠ Could not use' };
function EvDetail({ asOf, r, events, settings, f, hist, onClose, cfg, setCfg, title, kx, bank }: { asOf: number; r: EvRow; events: OddsEvent[]; settings: ScanSettings; f: OddsFormat | 'percent'; hist: Snapshot; onClose: () => void; cfg: Cfg; setCfg: (p: Partial<Cfg>) => void; title: (k: string) => string; kx: number; bank: number }) {
    const e = events.find((x) => x.id === r.eventId); const l = e ? linesFor(e, r, asOf, settings.staleMin) : null;
    const idx = l ? l.outcomes.findIndex((o) => o.name === r.side && (o.description ?? '') === (r.player ?? '')) : -1;
    const weights = settings.fair === 'consensus' ? settings.weights : { [settings.fair]: 1 };
    const methods = l && idx >= 0 ? evByMethod(l.lines.filter((x) => (weights[x.book] ?? 0) > 0), idx, r.price, weights, r.bookKey) : [];
    const pts = Object.entries(hist).find(([k]) => k === `${r.eventId}|${r.marketKey}|${r.player ?? ''}|${r.side}|${r.point ?? ''}|${r.bookKey}`)?.[1] ?? [];
    const x = e ? explainLine(e, r, settings, asOf) : null;
    return (
        <aside className="sc-detail" aria-label="Opportunity detail">
            <header><div><b>{r.selection}</b><small>{r.event} · {time(r.start)}</small></div><button className="pro-sheet__x" onClick={onClose} aria-label="Close detail">×</button></header>
            <div className="sc-kpis"><div><small>Bet at {r.book}</small><b>{fmt(r.price, f)}</b></div><div><small>Fair</small><b>{fmt(r.fairOdds, f)}</b></div><div><small>EV</small><b className="hi">{pct(r.ev)}</b></div><div><small>Stake ({kx}× Kelly)</small><b>{money(bank * r.kelly * kx)}</b></div></div>
            <h4>Edge by method</h4>
            <table className="sc-mini"><thead><tr><th>Method</th><th className="num">EV</th><th className="num">Fair</th><th className="num">Kelly {kx}×</th></tr></thead>
                <tbody>{methods.map((m) => <tr key={m.method} className={m.method === settings.method ? 'on' : ''}><td>{DEVIG_METHODS.find((x) => x.id === m.method)?.label}</td><td className="num">{m.ev == null ? '—' : pct(m.ev)}</td><td className="num">{m.fair == null ? '—' : fmt(m.fair, f)}</td><td className="num">{m.kelly == null ? '—' : pct(m.kelly * kx * 100)}</td></tr>)}</tbody></table>
            <h4>How the fair price was made</h4>
            {!x ? <p className="pro-muted">This line is no longer listed.</p> : (<>
                <p className="pro-muted">{settings.fair === 'consensus' ? `Weighted average of the reference books below, cut removed with ${DEVIG_METHODS.find((m) => m.id === settings.method)?.label ?? settings.method}. ` : `Fair price from ${title(settings.fair)} only, cut removed with ${DEVIG_METHODS.find((m) => m.id === settings.method)?.label ?? settings.method}. `}
                    {x.eligible} reference book{x.eligible === 1 ? '' : 's'} used. {x.eligible < 2 ? 'Disagreement between books: unavailable with one reference.' : `Disagreement (largest minus smallest fair probability for this side): ${r.variation.toFixed(1)} points.`}</p>
                {x.problem && <p className="sc-warn" role="alert">{x.problem} {cfg.fair === 'consensus' ? 'Tick a book below to use it as a reference.' : ''}</p>}
                <div className="sc-mini-wrap"><table className="sc-mini sc-refs"><caption className="sr-only">Every book that lists this line, and whether it was used</caption>
                    <thead><tr>{cfg.fair === 'consensus' && <th scope="col">Use</th>}<th scope="col">Book</th>{x.labels.map((lb) => <th key={lb} scope="col" className="num">{lb}</th>)}<th scope="col" className="num">Share</th><th scope="col" className="num">Fair {x.labels[Math.max(0, x.sides.findIndex((k) => k.endsWith(`|${r.side}|${r.point ?? ''}`)))]}</th><th scope="col">Seen</th><th scope="col">Status</th></tr></thead>
                    <tbody>{x.entries.map((b) => {
                        const i = Math.max(0, x.sides.findIndex((k) => k.endsWith(`|${r.side}|${r.point ?? ''}`)));
                        return (
                        <tr key={b.book} className={b.book === r.bookKey ? 'on' : ''}>
                            {cfg.fair === 'consensus' && <td>{b.book !== r.bookKey ? <input type="checkbox" aria-label={`Use ${b.title} as a reference book`} checked={(cfg.weights[b.book] ?? 0) > 0} onChange={(ev) => setCfg({ weights: { ...cfg.weights, [b.book]: ev.target.checked ? 50 : 0 } })} /> : null}</td>}
                            <td>{b.title}{b.commission ? <small> · {pct(b.commission * 100, 1)} fee</small> : null}</td>
                            {b.prices.map((p, j) => <td key={j} className="num">{p == null ? '—' : fmt(p, f)}</td>)}
                            <td className="num">{b.status === 'used' ? pct(b.effective * 100, 1) : '—'}</td>
                            <td className="num">{b.probs ? pct(b.probs[i] * 100, 1) : '—'}</td>
                            <td>{b.updated ? <time dateTime={new Date(b.updated).toISOString()}>{ago(b.updated)} ago</time> : '—'}</td>
                            <td><span className={`sc-ref sc-ref--${b.status}`}>{REF_LABEL[b.status]}</span><small className="sc-ref__why">{b.reason}</small></td>
                        </tr>); })}</tbody></table></div>
            </>)}
            <h4>Price at {r.book}</h4>
            {pts.length > 1 ? <Spark pts={pts} f={f} /> : <p className="pro-muted">No change since PickLabs started watching this price.</p>}
            <p className="pro-muted">Data quality: <b className={`sc-q ${r.quality}`}>{r.quality}</b> — {r.fairBooks.length} book{r.fairBooks.length === 1 ? '' : 's'} in the fair price, price {Math.round(r.ageMin)} min old, average cut {pct(r.vig, 1)}.</p>
        </aside>
    );
}
function Spark({ pts, f }: { pts: [number, number][]; f: OddsFormat | 'percent' }) {
    const W = 300, H = 70; const xs = pts.map((p) => p[0]), ys = pts.map((p) => 1 / p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1, y0 = Math.min(...ys), y1 = Math.max(...ys);
    const X = (t: number) => ((t - x0) / Math.max(1, x1 - x0)) * (W - 10) + 5, Y = (p: number) => H - 8 - ((p - y0) / Math.max(1e-9, y1 - y0)) * (H - 16);
    return (
        <figure className="sc-spark"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Price went from ${fmt(pts[0][1], f)} to ${fmt(pts[pts.length - 1][1], f)}`}>
            <polyline fill="none" stroke="#b6ff3b" strokeWidth="2" points={pts.map((p) => `${X(p[0])},${Y(1 / p[1])}`).join(' ')} />
            {pts.map((p, i) => <circle key={i} cx={X(p[0])} cy={Y(1 / p[1])} r="2.5" fill="#b6ff3b" />)}
        </svg><figcaption>{fmt(pts[0][1], f)} → {fmt(pts[pts.length - 1][1], f)} · {pts.length} prices</figcaption></figure>
    );
}

/* ---------- Arbitrage ---------- */
function ArbTab({ asOf, events, settings, f, density, saved, setSaved }: { asOf: number; events: OddsEvent[]; settings: ScanSettings; f: OddsFormat | 'percent'; density: 'compact' | 'comfortable'; saved: Saved[]; setSaved: (s: Saved[]) => void }) {
    const [total, setTotal] = useSaved('arb_total', 100);
    const [round, setRound] = useSaved('arb_round', 1);
    const [minP, setMinP] = useSaved('arb_min', 0);
    const [limit, setLimit] = useSaved('arb_limit', 0);
    const [market, setMarket] = useSaved('arb_mkt', 'all');
    const rows = useMemo(() => arbScan(events, settings, total, round, asOf), [events, settings, total, round, asOf]);
    const savedIds = new Set(saved.map((s) => s.id));
    const shown = rows.filter((r) => r.profitPct >= minP && (market === 'all' || r.marketKey === market) && (!limit || r.legs.every((l) => l.stake <= limit)));
    const cols: Col<ArbRow>[] = [
        { id: 'save', label: 'Save', render: (r) => <button className={`sc-star${savedIds.has(r.id) ? ' on' : ''}`} aria-pressed={savedIds.has(r.id)} aria-label="Save" onClick={(e) => { e.stopPropagation(); setSaved(savedIds.has(r.id) ? saved.filter((s) => s.id !== r.id) : [...saved, { id: r.id, kind: 'arb', label: `${r.event} · ${r.market}`, sub: r.legs.map((l) => `${l.selection} ${fmt(l.price, 'american')} ${l.book} $${l.stake.toFixed(2)}`).join(' / '), savedAt: Date.now(), start: r.start }]); }}>★</button> },
        { id: 'pct', label: 'Arb %', num: true, sort: (r) => r.profitPct, render: (r) => <span className="pro-ev">{pct(r.profitPct)}</span> },
        { id: 'event', label: 'Event', width: 200, sort: (r) => r.event, render: (r) => <div className="sc-cell"><b>{r.event}</b><small>{r.market} · {time(r.start)}</small></div> },
        { id: 'legs', label: 'Bets', width: 320, render: (r) => <div className="sc-legs">{r.legs.map((l) => <span key={l.selection + l.book}><b>{l.selection}</b> {fmt(l.price, f)} at {l.book} · stake <b>{money(l.stake)}</b></span>)}</div> },
        { id: 'invest', label: 'Total stake', num: true, sort: (r) => r.total, render: (r) => money(r.total) },
        { id: 'profit', label: 'Profit if all accepted', num: true, sort: (r) => r.minProfit, render: (r) => <b className="hi">{money(r.minProfit)}</b> },
        { id: 'fresh', label: 'Oldest price', sort: (r) => -r.oldestMin, render: (r) => `${Math.round(r.oldestMin)} min` },
        { id: 'rules', label: 'Check before betting', width: 260, render: (r) => <small className="sc-rules">{r.rules.join(' ')}</small> },
    ];
    return (
        <>
            <Filters count={[minP, limit, market !== 'all'].filter(Boolean).length}>
                <label className="pro-bank">Total stake <span>$</span><input inputMode="decimal" value={total} onChange={(e) => setTotal(Number(e.target.value.replace(/[^0-9.]/g, '')) || 0)} /></label>
                <label>Round stakes to <select value={round} onChange={(e) => setRound(Number(e.target.value))}><option value={0}>Cents</option><option value={1}>$1</option><option value={5}>$5</option><option value={10}>$10</option></select></label>
                <label>Min profit <select value={minP} onChange={(e) => setMinP(Number(e.target.value))}>{[0, 0.5, 1, 2, 3].map((v) => <option key={v} value={v}>{v}%</option>)}</select></label>
                <label>Max stake per book <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}><option value={0}>No limit</option>{[50, 100, 250, 500, 1000].map((v) => <option key={v} value={v}>${v}</option>)}</select></label>
                <label>Market <select value={market} onChange={(e) => setMarket(e.target.value)}><option value="all">All</option>{[...new Set(rows.map((r) => r.marketKey))].map((m) => <option key={m} value={m}>{MARKET_LABEL[m] ?? m}</option>)}</select></label>
            </Filters>
            <p className="pro-note">Profit is recalculated after rounding. It is not risk-free: a book can refuse, limit or void a bet, or move the price before you place it, and books can settle overtime and player props differently.</p>
            <DataTable id="arb" rows={shown} cols={cols} rowKey={(r) => r.id} density={density} initialSort={['pct', 'desc']} empty="No arbitrage across your books right now. These are rare and close quickly." />
        </>
    );
}

/* ---------- Middles ---------- */
function MidTab({ asOf, events, settings, f, density, sport, saved, setSaved }: { asOf: number; events: OddsEvent[]; settings: ScanSettings; f: OddsFormat | 'percent'; density: 'compact' | 'comfortable'; sport: string; saved: Saved[]; setSaved: (s: Saved[]) => void }) {
    const [total, setTotal] = useSaved('mid_total', 200);
    const [minGap, setMinGap] = useSaved('mid_gap', 0.5);
    const [maxLoss, setMaxLoss] = useSaved('mid_loss', 0);
    const [res, setRes] = useState<Results | null>(null);
    const [resErr, setResErr] = useState('');
    const [sel, setSel] = useState<MiddleRow | null>(null);
    useEffect(() => { setRes(null); setResErr(''); if (hasResults(sport)) loadResults(sport).then(setRes).catch((e) => setResErr(e.message)); }, [sport]);
    const rows = useMemo(() => middleScan(events, settings, total, asOf), [events, settings, total, asOf]);
    const shown = rows.filter((r) => r.gap >= minGap && (!maxLoss || -r.maxLoss <= maxLoss));
    const savedIds = new Set(saved.map((s) => s.id));
    const freq = (r: MiddleRow) => (res && res.games && r.window && !r.player ? frequency(res, r.variable, r.window[0], r.window[1]) : null);
    const cols: Col<MiddleRow>[] = [
        { id: 'save', label: 'Save', render: (r) => <button className={`sc-star${savedIds.has(r.id) ? ' on' : ''}`} aria-pressed={savedIds.has(r.id)} aria-label="Save" onClick={(e) => { e.stopPropagation(); setSaved(savedIds.has(r.id) ? saved.filter((s) => s.id !== r.id) : [...saved, { id: r.id, kind: 'mid', label: `${r.event} · ${r.market}`, sub: `${r.a.selection} ${fmt(r.a.price, 'american')} ${r.a.book} / ${r.b.selection} ${fmt(r.b.price, 'american')} ${r.b.book}`, savedAt: Date.now(), start: r.start }]); }}>★</button> },
        { id: 'gap', label: 'Gap', num: true, sort: (r) => r.gap, render: (r) => <span className="pro-ev">{r.gap} pt{r.gap === 1 ? '' : 's'}</span> },
        { id: 'event', label: 'Event', width: 200, sort: (r) => r.event, render: (r) => <div className="sc-cell"><b>{r.player ?? r.event}</b><small>{r.player ? `${r.event} · ` : ''}{r.market} · {time(r.start)}</small></div> },
        { id: 'a', label: 'Bet 1', width: 190, render: (r) => <div className="sc-cell"><b>{r.a.selection}</b><small>{fmt(r.a.price, f)} at {r.a.book} · {money(r.a.stake)}</small></div> },
        { id: 'b', label: 'Bet 2', width: 190, render: (r) => <div className="sc-cell"><b>{r.b.selection}</b><small>{fmt(r.b.price, f)} at {r.b.book} · {money(r.b.stake)}</small></div> },
        { id: 'win', label: 'Middle hits', render: (r) => (r.window ? (r.variable === 'total' ? `${r.window[0]}${r.window[1] !== r.window[0] ? `–${r.window[1]}` : ''}` : `${r.marginTeam} by ${r.window[0]}${r.window[1] !== r.window[0] ? `–${r.window[1]}` : ''}`) : '—') },
        { id: 'both', label: 'Max profit', num: true, sort: (r) => r.both, render: (r) => <b className="hi">{money(r.both)}</b> },
        { id: 'loss', label: 'Max loss', num: true, sort: (r) => r.maxLoss, render: (r) => <span className={r.maxLoss >= 0 ? 'hi' : 'lo'}>{money(r.maxLoss)}</span> },
        { id: 'be', label: 'Break-even hit rate', num: true, sort: (r) => r.breakEven ?? 1, render: (r) => (r.breakEven == null ? '—' : pct(r.breakEven * 100, 1)) },
        { id: 'hist', label: 'Past frequency', num: true, sort: (r) => freq(r)?.pct ?? -1, render: (r) => { const x = freq(r); return x ? <span title={`${x.hits} of ${x.games} completed games this season`}>{pct(x.pct * 100, 1)}</span> : '—'; } },
    ];
    return (
        <>
            <Filters count={[minGap !== 0.5, maxLoss].filter(Boolean).length}>
                <label className="pro-bank">Total stake <span>$</span><input inputMode="decimal" value={total} onChange={(e) => setTotal(Number(e.target.value.replace(/[^0-9.]/g, '')) || 0)} /></label>
                <label>Min gap <select value={minGap} onChange={(e) => setMinGap(Number(e.target.value))}>{[0.5, 1, 1.5, 2, 3].map((v) => <option key={v} value={v}>{v} pt</option>)}</select></label>
                <label>Max loss <select value={maxLoss} onChange={(e) => setMaxLoss(Number(e.target.value))}><option value={0}>Any</option>{[5, 10, 20, 50].map((v) => <option key={v} value={v}>${v}</option>)}</select></label>
            </Filters>
            <p className="pro-note">Stakes are split so both misses lose the same. {res && res.games ? `Past frequency: how often this season's ${res.games} completed games landed in the window${rows.some((r) => r.variable === 'margin') ? ' (spreads: games decided by that many points, either team)' : ''}.` : hasResults(sport) ? (resErr || (res ? 'No completed games found yet this season, so no past frequency.' : 'Loading past results…')) : 'Past frequency is available for NBA, NFL, NHL, MLB and WNBA.'} Tap a row to try other results.</p>
            <div className={`sc-split${sel ? ' has-detail' : ''}`}>
                <DataTable id="mid" rows={shown} cols={cols} rowKey={(r) => r.id} onRow={setSel} density={density} initialSort={['gap', 'desc']} selected={sel?.id} empty="No middles across your books right now." />
                {sel && <MiddleSim key={sel.id} r={sel} onClose={() => setSel(null)} f={f} />}
            </div>
        </>
    );
}
function MiddleSim({ r, onClose, f }: { r: MiddleRow; onClose: () => void; f: OddsFormat | 'percent' }) {
    const [sa, setSa] = useState(r.a.stake); const [sb, setSb] = useState(r.b.stake);
    const res = middle({ price: r.a.price, dir: r.a.dir, at: r.a.at, stake: sa }, { price: r.b.price, dir: r.b.dir, at: r.b.at, stake: sb });
    const name = (v: number) => (r.variable === 'total' ? `Total ${v}` : v > 0 ? `${r.marginTeam} by ${v}` : v < 0 ? `${r.marginTeam} loses by ${-v}` : 'Tie');
    return (
        <aside className="sc-detail" aria-label="Middle outcome simulator">
            <header><div><b>{r.player ?? r.event}</b><small>{r.market} · {time(r.start)}</small></div><button className="pro-sheet__x" onClick={onClose} aria-label="Close">×</button></header>
            <div className="sc-kpis"><label><small>{r.a.selection} · {fmt(r.a.price, f)} · {r.a.book}</small><input type="number" min={0} value={sa.toFixed(2)} onChange={(e) => setSa(Number(e.target.value) || 0)} /></label><label><small>{r.b.selection} · {fmt(r.b.price, f)} · {r.b.book}</small><input type="number" min={0} value={sb.toFixed(2)} onChange={(e) => setSb(Number(e.target.value) || 0)} /></label></div>
            {res && <>
                <table className="sc-mini"><thead><tr><th>Result</th><th>What happens</th><th className="num">Profit</th></tr></thead>
                    <tbody>{res.scenarios.map((s) => <tr key={s.from} className={s.kind === 'both' ? 'on' : ''}><td>{s.from === s.to ? name(s.from) : `${name(s.from)} to ${name(s.to)}`}</td><td>{s.kind === 'both' ? 'Both win' : s.kind === 'push' ? 'One pushes, one wins' : 'One wins'}</td><td className={`num ${s.profit >= 0 ? 'hi' : 'lo'}`}>{money(s.profit)}</td></tr>)}
                        <tr><td>Anything further out</td><td>One wins</td><td className="num lo">{money(Math.min(...res.miss))} / {money(Math.max(...res.miss))}</td></tr></tbody></table>
                <p className="pro-muted">Max profit {money(res.maxProfit)} · max loss {money(res.maxLoss)} · needs to land in the middle {res.breakEven == null ? '—' : pct(res.breakEven * 100, 1)} of the time to break even.</p>
            </>}
        </aside>
    );
}

/* ---------- Line movement, comparison, saved, history ---------- */
function MovesTab({ hist, events, f, density }: { hist: Snapshot; events: OddsEvent[]; f: OddsFormat | 'percent'; density: 'compact' | 'comfortable' }) {
    const [min, setMin] = useSaved('mv_min', 1);
    const rows = useMemo(() => moves(hist, events).filter((m) => Math.abs(m.changePct) >= min), [hist, events, min]);
    const cols: Col<(typeof rows)[number]>[] = [
        { id: 'chg', label: 'Move', num: true, sort: (m) => Math.abs(m.changePct), render: (m) => <span className={m.changePct > 0 ? 'lo' : 'hi'}>{m.changePct > 0 ? 'Shorter' : 'Longer'} {pct(Math.abs(m.changePct), 1)}</span> },
        { id: 'sel', label: 'Selection', width: 220, sort: (m) => m.selection, render: (m) => <div className="sc-cell"><b>{m.selection}</b><small>{m.event}</small></div> },
        { id: 'book', label: 'Sportsbook', sort: (m) => m.book, render: (m) => m.book },
        { id: 'open', label: 'First seen', num: true, render: (m) => fmt(m.open, f) },
        { id: 'now', label: 'Now', num: true, render: (m) => <b>{fmt(m.now, f)}</b> },
        { id: 'chart', label: 'Path', render: (m) => <MiniPath pts={m.points} /> },
        { id: 'when', label: 'Last change', sort: (m) => m.points[m.points.length - 1][0], render: (m) => ago(m.points[m.points.length - 1][0]) },
    ];
    return (
        <>
            <div className="pro-filters"><label>Min move <select value={min} onChange={(e) => setMin(Number(e.target.value))}>{[0.5, 1, 2, 3, 5].map((v) => <option key={v} value={v}>{v} pt of probability</option>)}</select></label></div>
            <p className="pro-note">Moves PickLabs has seen in this browser since it started watching each price. Shorter means the book now thinks that side is more likely.</p>
            <DataTable id="moves" rows={rows} cols={cols} rowKey={(m) => m.key} density={density} initialSort={['chg', 'desc']} empty="No moves yet. Movement shows after two or more refreshes where a price changed." />
        </>
    );
}
function MiniPath({ pts }: { pts: [number, number][] }) {
    const ys = pts.map((p) => 1 / p[1]); const lo = Math.min(...ys), hi = Math.max(...ys);
    return <svg className="sc-path" viewBox="0 0 80 22" aria-hidden="true"><polyline fill="none" stroke="#9567ff" strokeWidth="1.6" points={ys.map((y, i) => `${(i / Math.max(1, ys.length - 1)) * 78 + 1},${20 - ((y - lo) / Math.max(1e-9, hi - lo)) * 18}`).join(' ')} /></svg>;
}
function CompareTab({ asOf, staleMin, events, f, density, books }: { asOf: number; staleMin: number; events: OddsEvent[]; f: OddsFormat | 'percent'; density: 'compact' | 'comfortable'; books: { key: string; title: string }[] }) {
    const [mk, setMk] = useSaved('cmp_mkt', 'h2h');
    const mkts = [...new Set(events.flatMap((e) => e.bookmakers.flatMap((b) => b.markets.map((m) => m.key))))];
    const rows = useMemo(() => compare(events, mk, asOf, staleMin), [events, mk, asOf, staleMin]);
    const cols: Col<(typeof rows)[number]>[] = [
        { id: 'sel', label: 'Selection', width: 220, sort: (r) => r.event, render: (r) => <div className="sc-cell"><b>{r.selection}</b><small>{r.event} · {time(r.start)}</small></div> },
        { id: 'best', label: 'Best', num: true, sort: (r) => r.best, render: (r) => <b className="hi">{fmt(r.best, f)}</b> },
        ...books.map((b) => ({ id: b.key, label: b.title, num: true, sort: (r: (typeof rows)[number]) => r.prices[b.key] ?? 0, render: (r: (typeof rows)[number]) => (r.prices[b.key] ? <span className={r.bestBooks.includes(b.key) ? 'sc-best' : ''}>{fmt(r.prices[b.key], f)}</span> : <span className="pro-muted">—</span>) })),
    ];
    return (
        <>
            <div className="pro-filters"><label>Market <select value={mk} onChange={(e) => setMk(e.target.value)}>{mkts.map((m) => <option key={m} value={m}>{MARKET_LABEL[m] ?? m}</option>)}</select></label></div>
            <DataTable id={`cmp-${mk}`} rows={rows} cols={cols} rowKey={(r) => r.id} density={density} empty="No prices for this market." />
        </>
    );
}
function SavedTab({ saved, setSaved, f, density }: { saved: Saved[]; setSaved: (s: Saved[]) => void; f: OddsFormat | 'percent'; density: 'compact' | 'comfortable' }) {
    const cols: Col<Saved>[] = [
        { id: 'kind', label: 'Type', sort: (s) => s.kind, render: (s) => ({ ev: '+EV', arb: 'Arbitrage', mid: 'Middle' })[s.kind] },
        { id: 'label', label: 'Opportunity', width: 260, sort: (s) => s.label, render: (s) => <div className="sc-cell"><b>{s.label}</b><small>{s.sub}</small></div> },
        { id: 'saved', label: 'Saved', sort: (s) => s.savedAt, render: (s) => time(s.savedAt) },
        { id: 'at', label: 'Price saved', num: true, render: (s) => (s.price ? fmt(s.price, f) : '—') },
        { id: 'ev', label: 'EV when saved', num: true, render: (s) => (s.ev != null ? pct(s.ev) : '—') },
        { id: 'last', label: 'Latest fair', num: true, render: (s) => (s.lastFairProb ? fmt(1 / s.lastFairProb, f) : '—') },
        { id: 'clv', label: 'CLV', num: true, sort: (s) => (s.price && s.lastFairProb ? s.lastFairProb * s.price : 0), render: (s) => (s.price && s.lastFairProb ? <span className={s.lastFairProb * s.price >= 1 ? 'hi' : 'lo'} title={s.closed ? 'Last fair price seen before the start' : 'Latest fair price so far'}>{pct((s.lastFairProb * s.price - 1) * 100)}{s.closed ? '' : '*'}</span> : '—') },
        { id: 'del', label: '', render: (s) => <button className="pro-btn ghost" onClick={() => setSaved(saved.filter((x) => x.id !== s.id))}>Remove</button> },
    ];
    return (
        <>
            <DeviceSaves />
            <p className="pro-note">CLV (closing line value) compares your price with the last fair price PickLabs saw before the start; * means the game hasn't started yet. Refresh before the start to capture the close.</p>
            <DataTable id="saved" rows={saved} cols={cols} rowKey={(s) => s.id} density={density} initialSort={['saved', 'desc']} empty="Nothing saved yet. Tap the star on any opportunity." />
        </>
    );
}
function HistoryTab({ log, f, density }: { log: LogItem[]; f: OddsFormat | 'percent'; density: 'compact' | 'comfortable' }) {
    const cols: Col<LogItem>[] = [
        { id: 'best', label: 'Best EV', num: true, sort: (x) => x.bestEv, render: (x) => <span className="pro-ev">{pct(x.bestEv)}</span> },
        { id: 'label', label: 'Selection', width: 240, sort: (x) => x.label, render: (x) => <div className="sc-cell"><b>{x.label}</b><small>{x.event} · {x.book}</small></div> },
        { id: 'first', label: 'First seen', sort: (x) => x.first, render: (x) => time(x.first) },
        { id: 'last', label: 'Last seen', sort: (x) => x.last, render: (x) => time(x.last) },
        { id: 'life', label: 'Lasted', num: true, sort: (x) => (x.gone ?? x.last) - x.first, render: (x) => `${Math.max(1, Math.round(((x.gone ?? x.last) - x.first) / 60000))} min${x.gone ? '' : '+'}` },
        { id: 'price', label: 'Last price', num: true, render: (x) => fmt(x.price, f) },
        { id: 'state', label: 'Status', sort: (x) => (x.gone ? 1 : 0), render: (x) => (x.gone ? <span className="pro-muted">Gone {ago(x.gone)} ago</span> : <span className="hi">Still listed</span>) },
    ];
    return (
        <>
            <p className="pro-note">Every +EV price PickLabs found in this browser over the last 3 days: when it appeared, how long it lasted, and its best edge.</p>
            <DataTable id="history" rows={log} cols={cols} rowKey={(x) => x.id} density={density} initialSort={['last', 'desc']} empty="No history yet. It builds up as you refresh." />
        </>
    );
}

/* ---------- Calculator ---------- */
function CalcTab() {
    const [fmtIn, setFmtIn] = useState<OddsFormat>('american');
    const [sides, setSides] = useState('-110, -110');
    const prices = sides.split(',').map((x) => toDecimal(x.trim(), fmtIn));
    const ok = prices.length >= 2 && prices.every((d) => d > 1);
    const [betOdds, setBetOdds] = useState('+120'); const [prob, setProb] = useState('50'); const [bank, setBank] = useState('1000'); const [kx, setKx] = useState('0.5');
    const d = toDecimal(betOdds, fmtIn); const p = Number(prob) / 100;
    const [legs, setLegs] = useState('+110, +112'); const [comm, setComm] = useState('0'); const [tot, setTot] = useState('100'); const [rnd, setRnd] = useState('1');
    const arbP = legs.split(',').map((x) => toDecimal(x.trim(), fmtIn)); const arb = arbP.every((x) => x > 1) ? arbitrage(arbP.map((x, i) => ({ price: x, commission: i === 0 ? Number(comm) / 100 : 0 })), Number(tot) || 0, Number(rnd)) : null;
    const [ma, setMa] = useState('Over 221.5 -110'); const [mb, setMb] = useState('Under 223.5 -110'); const [mt, setMt] = useState('200');
    const parse = (s: string) => { const m = s.match(/(over|under|o|u)\s*([\d.]+)\s+([+-]?[\d./]+)/i); if (!m) return null; return { dir: /^o/i.test(m[1]) ? 'gt' as const : 'lt' as const, at: Number(m[2]), price: toDecimal(m[3], fmtIn) }; };
    const A = parse(ma), B = parse(mb); const st = A && B ? balancedStakes(A.price, B.price, Number(mt) || 0) : [0, 0];
    const mid = A && B ? middle({ ...A, stake: st[0] }, { ...B, stake: st[1] }) : null;
    return (
        <div className="sc-calc">
            <label className="sc-sel">Odds format <select value={fmtIn} onChange={(e) => setFmtIn(e.target.value as OddsFormat)}><option value="american">American</option><option value="decimal">Decimal</option><option value="fractional">Fractional</option></select></label>
            <section className="pro-pv__panel"><h3>Remove the cut</h3>
                <label className="field"><span>Every side of one market, separated by commas</span><input value={sides} onChange={(e) => setSides(e.target.value)} /></label>
                {ok ? <table className="sc-mini"><thead><tr><th>Method</th>{prices.map((_, i) => <th key={i} className="num">Side {i + 1}</th>)}</tr></thead><tbody>{DEVIG_METHODS.map((m) => { const r = devig(prices, m.id); return <tr key={m.id}><td>{m.label}</td>{prices.map((_, i) => <td key={i} className="num">{r ? `${pct(r.probs[i] * 100, 2)} (${fmt(1 / r.probs[i], 'american')})` : 'n/a'}</td>)}</tr>; })}</tbody></table> : <p className="pro-muted">Enter at least two valid prices.</p>}
                {ok && <p className="pro-muted">Cut (overround): {pct((prices.reduce((s, x) => s + 1 / x, 0) - 1) * 100)}</p>}
            </section>
            <section className="pro-pv__panel"><h3>Expected value and Kelly</h3>
                <div className="sc-calc__row"><label className="field"><span>Price you get</span><input value={betOdds} onChange={(e) => setBetOdds(e.target.value)} /></label><label className="field"><span>Your probability (%)</span><input value={prob} onChange={(e) => setProb(e.target.value)} /></label><label className="field"><span>Bankroll ($)</span><input value={bank} onChange={(e) => setBank(e.target.value)} /></label><label className="field"><span>Kelly fraction</span><input value={kx} onChange={(e) => setKx(e.target.value)} /></label></div>
                {d > 1 && p > 0 && p < 1 ? <p>EV <b className={evPct(p, d) >= 0 ? 'hi' : 'lo'}>{pct(evPct(p, d))}</b> · implied by the price {pct(100 / d)} · fair price {fmt(1 / p, 'american')} · Kelly stake <b>{money((Number(bank) || 0) * kelly(p, d, Number(kx) || 0))}</b> ({pct(kelly(p, d, Number(kx) || 0) * 100)} of bankroll)</p> : <p className="pro-muted">Enter a valid price and a probability between 0 and 100.</p>}
            </section>
            <section className="pro-pv__panel"><h3>Arbitrage</h3>
                <div className="sc-calc__row"><label className="field"><span>Best price for every side</span><input value={legs} onChange={(e) => setLegs(e.target.value)} /></label><label className="field"><span>Commission on side 1 (%)</span><input value={comm} onChange={(e) => setComm(e.target.value)} /></label><label className="field"><span>Total stake ($)</span><input value={tot} onChange={(e) => setTot(e.target.value)} /></label><label className="field"><span>Round to ($)</span><input value={rnd} onChange={(e) => setRnd(e.target.value)} /></label></div>
                {arb ? <p>Sum of 1/odds {arb.sum.toFixed(4)} — {arb.sum < 1 ? <>theoretical profit <b className="hi">{pct(arb.theoreticalPct)}</b></> : <b className="lo">no arbitrage (sum is 1 or more)</b>}. Stakes {arb.stakes.map((s) => money(s)).join(' / ')} · total {money(arb.total)} · worst result after rounding <b className={arb.minProfit >= 0 ? 'hi' : 'lo'}>{money(arb.minProfit)}</b>.</p> : <p className="pro-muted">Enter two or three valid prices.</p>}
            </section>
            <section className="pro-pv__panel"><h3>Middle</h3>
                <div className="sc-calc__row"><label className="field"><span>Bet 1 (e.g. Over 221.5 -110)</span><input value={ma} onChange={(e) => setMa(e.target.value)} /></label><label className="field"><span>Bet 2 (e.g. Under 223.5 -110)</span><input value={mb} onChange={(e) => setMb(e.target.value)} /></label><label className="field"><span>Total stake ($)</span><input value={mt} onChange={(e) => setMt(e.target.value)} /></label></div>
                {mid ? <><p>Stakes {money(st[0])} / {money(st[1])} · middle {mid.window ? `${mid.window[0]}${mid.window[1] !== mid.window[0] ? `–${mid.window[1]}` : ''}` : 'none (pushes only)'} · max profit <b className="hi">{money(mid.maxProfit)}</b> · max loss <b className="lo">{money(mid.maxLoss)}</b> · break-even hit rate {mid.breakEven == null ? '—' : pct(mid.breakEven * 100, 1)}</p>
                    <table className="sc-mini"><tbody>{mid.scenarios.map((s) => <tr key={s.from}><td>{s.from === s.to ? s.from : `${s.from}–${s.to}`}</td><td>{s.kind === 'both' ? 'Both win' : s.kind === 'push' ? 'Push + win' : 'One wins'}</td><td className={`num ${s.profit >= 0 ? 'hi' : 'lo'}`}>{money(s.profit)}</td></tr>)}</tbody></table></> : <p className="pro-muted">Write each bet as Over or Under, the number, then the price — one Over and one Under, the Over number lower.</p>}
            </section>
        </div>
    );
}

/* ---------- Alerts ---------- */
interface AlertCfg { on: boolean; ev: number; arb: number; gap: number; cooldownMin: number; webhook: boolean }
function useAlertCfg(): AlertCfg { const [v] = useSaved<AlertCfg>('alerts', { on: false, ev: 4, arb: 1, gap: 2, cooldownMin: 30, webhook: false }); return v; }
const sentKey = 'pl_scan_alert_sent';
async function notify(cfg: AlertCfg, ev: EvRow[], arb: ArbRow[], mid: MiddleRow[], prev: Set<string>) {
    if (!cfg.on) return;
    let sent: Record<string, number> = {}; try { sent = JSON.parse(localStorage.getItem(scoped(sentKey)) ?? '{}'); } catch { /* none */ }
    const now = Date.now(); const msgs: string[] = [];
    const fire = (id: string, text: string) => { if (prev.has(id) && sent[id]) return; if (sent[id] && now - sent[id] < cfg.cooldownMin * 60000) return; sent[id] = now; msgs.push(text); };
    for (const r of ev) if (r.ev >= cfg.ev) fire(r.id, `+EV ${r.ev.toFixed(1)}%: ${r.selection} ${fmt(r.price, 'american')} at ${r.book}`);
    for (const r of arb) if (r.profitPct >= cfg.arb) fire(r.id, `Arbitrage ${r.profitPct.toFixed(2)}%: ${r.event} ${r.market}`);
    for (const r of mid) if (r.gap >= cfg.gap) fire(r.id, `Middle ${r.gap} pts: ${r.event} ${r.market}`);
    for (const k of Object.keys(sent)) if (now - sent[k] > 86400e3) delete sent[k];
    try { localStorage.setItem(scoped(sentKey), JSON.stringify(sent)); } catch { /* blocked */ }
    if (!msgs.length) return;
    const body = msgs.slice(0, 5).join('\n') + (msgs.length > 5 ? `\n…and ${msgs.length - 5} more` : '');
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') { try { new Notification(`PickLabs: ${msgs.length} new opportunit${msgs.length === 1 ? 'y' : 'ies'}`, { body, tag: 'picklabs-scanner' }); } catch { /* not supported */ } }
    const hook = (() => { try { return sessionStorage.getItem('pl_discord_hook') ?? ''; } catch { return ''; } })();
    if (cfg.webhook && /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(hook)) {
        const fd = new FormData(); fd.append('payload_json', JSON.stringify({ content: `PickLabs scanner\n${body}\nEstimates from live prices, not guarantees. 21+.` }));
        try { await fetch(hook, { method: 'POST', body: fd, mode: 'no-cors' }); } catch { /* Discord unreachable */ }
    }
}
function AlertsTab() {
    const [cfg, setCfg] = useSaved<AlertCfg>('alerts', { on: false, ev: 4, arb: 1, gap: 2, cooldownMin: 30, webhook: false });
    const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
    const [hook, setHook] = useState(() => { try { return sessionStorage.getItem('pl_discord_hook') ?? ''; } catch { return ''; } });
    return (
        <div className="sc-calc">
            <section className="pro-pv__panel"><h3>Alerts</h3>
                <p className="pro-muted">Checked after every refresh while this page is open (turn on Auto refresh to keep checking). Each opportunity alerts once, then not again until the cooldown passes.</p>
                <label><input type="checkbox" checked={cfg.on} onChange={(e) => setCfg({ ...cfg, on: e.target.checked })} /> Alerts on</label>
                <div className="sc-calc__row">
                    <label className="field"><span>New +EV at least (%)</span><input type="number" value={cfg.ev} onChange={(e) => setCfg({ ...cfg, ev: Number(e.target.value) })} /></label>
                    <label className="field"><span>New arbitrage at least (%)</span><input type="number" value={cfg.arb} onChange={(e) => setCfg({ ...cfg, arb: Number(e.target.value) })} /></label>
                    <label className="field"><span>New middle gap at least (points)</span><input type="number" value={cfg.gap} onChange={(e) => setCfg({ ...cfg, gap: Number(e.target.value) })} /></label>
                    <label className="field"><span>Cooldown (minutes)</span><input type="number" value={cfg.cooldownMin} onChange={(e) => setCfg({ ...cfg, cooldownMin: Number(e.target.value) })} /></label>
                </div>
                {perm === 'unsupported' ? <p className="pro-muted">This browser doesn't support notifications.</p> : perm === 'granted' ? <p className="hi">Browser notifications are on.</p> : <button className="pro-btn" onClick={() => void Notification.requestPermission().then(setPerm)}>Turn on browser notifications</button>}
            </section>
            <section className="pro-pv__panel"><h3>Discord (optional)</h3>
                <p className="pro-muted">Paste a Discord webhook link for a channel you own. It stays in this browser tab only and is removed when you close the tab. Alerts post as short text.</p>
                <label className="field"><span>Discord webhook link</span><input type="password" autoComplete="off" value={hook} onChange={(e) => { setHook(e.target.value); try { sessionStorage.setItem('pl_discord_hook', e.target.value); } catch { /* blocked */ } }} /></label>
                <label><input type="checkbox" checked={cfg.webhook} onChange={(e) => setCfg({ ...cfg, webhook: e.target.checked })} /> Post alerts to Discord</label>
            </section>
        </div>
    );
}
