import { useRef, useState } from 'react';
import { validate, templateCsv, CSV_COLUMNS, CSV_OPTIONAL, MAX_FILE_BYTES, type ImportResult } from './engine/csv';
import { readXlsx, rowsToCsv, jsonToCsv, quickToCsv, readFindings, draftFromFindings, mergeEvents, LEAGUES, PROP_STATS, SURE, type Quick, type QuickMarket, type Findings, type OcrLine } from './engine/importers';
import type { OddsEvent } from './engine/scan';

/*
 * The import center: prices without a live feed. Files (CSV, Excel, JSON), quick entry in American odds, pasted rows,
 * or a sportsbook screenshot read on this device. Every row is checked first and the visitor sees what was accepted and
 * what was rejected (and why) before saving. Imported prices are a snapshot from the time they were seen; never live.
 */
export interface Snapshot { name: string; savedAt: number; observedFrom: number; observedTo: number; rows: number; events: OddsEvent[]; sources?: string[] }

const when = (t: number) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function download(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
type Mode = 'file' | 'quick' | 'type' | 'shot';
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const blankQuick = (): Quick => ({ league: 'NBA', away: '', home: '', start: localInput(new Date(Date.now() + 3 * 36e5)), market: 'h2h', line: '', player: '', stat: 'player_points', rule: '', books: [{ book: '', a: '', b: '', draw: '' }, { book: '', a: '', b: '', draw: '' }] });

export function ImportPrices({ onSave, onCancel, current }: { onSave: (s: Snapshot) => void; onCancel?: () => void; current?: Snapshot | null }) {
    const [mode, setMode] = useState<Mode>('quick');
    const [text, setText] = useState(`${[...CSV_COLUMNS, ...CSV_OPTIONAL].join(',')}\n`);
    const [res, setRes] = useState<(ImportResult & { name: string; source: string }) | null>(null);
    const [err, setErr] = useState('');
    const [q, setQ] = useState<Quick>(blankQuick);
    const [shot, setShot] = useState<{ busy: string; found: Findings | null }>({ busy: '', found: null });
    const [merge, setMerge] = useState(!!current);
    const file = useRef<HTMLInputElement>(null), img = useRef<HTMLInputElement>(null);

    const check = (body: string, name: string, source: string) => {
        setErr(''); setRes(null);
        try { setRes({ ...validate(body), name, source }); } catch (e) { setErr((e as Error).message); }
    };
    const pick = async (f: File) => {
        if (f.size > MAX_FILE_BYTES) { setErr(`This file is ${(f.size / 1e6).toFixed(1)} MB; the limit is ${MAX_FILE_BYTES / 1e6} MB.`); return; }
        try {
            if (/\.csv$/i.test(f.name) || f.type === 'text/csv') check(await f.text(), f.name, 'CSV file');
            else if (/\.xlsx$/i.test(f.name)) check(rowsToCsv(await readXlsx(await f.arrayBuffer())), f.name, 'Excel file');
            else if (/\.json$/i.test(f.name) || f.type === 'application/json') check(jsonToCsv(await f.text()), f.name, 'JSON file');
            else setErr('Choose a .csv, .xlsx or .json file. Older .xls files: save them as .xlsx or CSV first.');
        } catch (e) { setErr((e as Error).message); }
    };
    const readShot = async (f: File) => {
        if (!/^image\/(png|jpe?g|webp|heic|heif)$/i.test(f.type)) { setErr('Choose a PNG, JPEG or WebP screenshot.'); return; }
        if (f.size > 12e6) { setErr('That picture is over 12 MB. Crop it to the betting lines and try again.'); return; }
        setErr(''); setRes(null); setShot({ busy: 'Getting the text reader ready…', found: null });
        try {
            const { createWorker } = await import('tesseract.js');
            const w = await createWorker('eng', 1, { logger: (m: { status: string; progress: number }) => setShot((s) => ({ ...s, busy: m.status === 'recognizing text' ? `Reading the picture… ${Math.round(m.progress * 100)}%` : 'Getting the text reader ready…' })) });
            try {
                const { data } = await w.recognize(f, {}, { blocks: true });
                const lines: OcrLine[] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text, confidence: l.confidence, words: l.words.map((x) => ({ text: x.text, confidence: x.confidence })) }))));
                const found = readFindings(lines);
                setShot({ busy: '', found });
                setQ((cur) => draftFromFindings(found, cur));
            } finally { await w.terminate(); }
        } catch (e) { setShot({ busy: '', found: null }); setErr(`Couldn't read the picture: ${(e as Error).message}`); }
    };
    const setBook = (i: number, k: 'book' | 'a' | 'b' | 'draw', v: string) => setQ({ ...q, books: q.books.map((b, j) => (j === i ? { ...b, [k]: v } : b)) });
    const sides = q.market === 'totals' || q.market === 'prop' ? ['Over', 'Under'] : [q.away || 'Away', q.home || 'Home'];

    const save = () => {
        if (!res) return;
        const add: Snapshot = { name: res.name, savedAt: Date.now(), observedFrom: res.observedFrom, observedTo: res.observedTo, rows: res.accepted.length, events: res.events, sources: [res.source] };
        if (merge && current) onSave({ ...current, name: `${current.name} + ${res.name}`, savedAt: Date.now(), observedFrom: Math.min(current.observedFrom, add.observedFrom), observedTo: Math.max(current.observedTo, add.observedTo), rows: current.rows + add.rows, events: mergeEvents(current.events, add.events), sources: [...new Set([...(current.sources ?? []), res.source])] });
        else onSave(add);
        setRes(null); if (mode === 'quick') setQ(blankQuick());
    };

    const Found = ({ title, list }: { title: string; list: { value: string; confidence: number; sure: boolean }[] }) => list.length ? (
        <div className="imp__found"><b>{title}</b><ul>{list.slice(0, 12).map((x, i) => <li key={`${x.value}-${i}`} className={x.sure ? 'ok' : 'no'}>{x.value} <small>{x.confidence}%{x.sure ? '' : ' · not sure, not used'}</small></li>)}</ul></div>
    ) : null;

    return (
        <section className="imp" aria-label="Import prices">
            <div className="imp__head">
                <h3>Bring in prices</h3>
                <p className="pro-muted">Free, with no key: type prices from your sportsbook apps, read a screenshot, or import a file. Use prices you are allowed to use. Imported prices are a snapshot from when you saw them and are never shown as live.</p>
            </div>
            <div className="pro-seg" role="tablist" aria-label="How to add prices">
                {([['quick', 'Quick entry'], ['shot', 'Screenshot'], ['file', 'File'], ['type', 'Paste rows']] as [Mode, string][]).map(([m, l]) => (
                    <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); setErr(''); setRes(null); }}>{l}</button>
                ))}
            </div>

            {(mode === 'quick' || (mode === 'shot' && shot.found)) && (
                <div className="imp__quick">
                    {mode === 'shot' && <p className="sc-warn" role="note">Check every box against your screenshot before you press Check. Numbers the reader wasn't sure of were left empty.</p>}
                    <div className="imp__grid">
                        <label className="field"><span>League</span><select value={q.league} onChange={(e) => setQ({ ...q, league: e.target.value })}>{LEAGUES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
                        <label className="field"><span>Starts</span><input type="datetime-local" value={q.start} onChange={(e) => setQ({ ...q, start: e.target.value })} /></label>
                        <label className="field"><span>Away team</span><input value={q.away} onChange={(e) => setQ({ ...q, away: e.target.value })} placeholder="Patriots" /></label>
                        <label className="field"><span>Home team</span><input value={q.home} onChange={(e) => setQ({ ...q, home: e.target.value })} placeholder="Chiefs" /></label>
                        <label className="field"><span>Market</span><select value={q.market} onChange={(e) => setQ({ ...q, market: e.target.value as QuickMarket })}>
                            <option value="h2h">Moneyline</option><option value="h2h3">Moneyline with draw (3-way)</option><option value="spreads">Spread</option><option value="totals">Total (over/under)</option><option value="prop">Player prop (over/under)</option></select></label>
                        {q.market !== 'h2h' && q.market !== 'h2h3' && <label className="field"><span>{q.market === 'spreads' ? `Line for ${q.away || 'the away team'}` : 'Line'}</span><input inputMode="decimal" value={q.line} onChange={(e) => setQ({ ...q, line: e.target.value })} placeholder={q.market === 'spreads' ? '+3.5' : '220.5'} /></label>}
                        {q.market === 'prop' && <>
                            <label className="field"><span>Player</span><input value={q.player} onChange={(e) => setQ({ ...q, player: e.target.value })} placeholder="Player name" /></label>
                            <label className="field"><span>Stat</span><select value={q.stat} onChange={(e) => setQ({ ...q, stat: e.target.value })}>{PROP_STATS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
                        </>}
                    </div>
                    <table className="imp__books"><caption className="sr-only">Prices by sportsbook, in American odds</caption>
                        <thead><tr><th scope="col">Sportsbook</th><th scope="col">{sides[0]}</th><th scope="col">{sides[1]}</th>{q.market === 'h2h3' && <th scope="col">Draw</th>}<th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
                        <tbody>{q.books.map((b, i) => (
                            <tr key={i}>
                                <td><input aria-label={`Sportsbook ${i + 1}`} list="imp-books" value={b.book} onChange={(e) => setBook(i, 'book', e.target.value)} placeholder="DraftKings" /></td>
                                <td><input aria-label={`${sides[0]} price at book ${i + 1}`} inputMode="numeric" value={b.a} onChange={(e) => setBook(i, 'a', e.target.value)} placeholder="-110" /></td>
                                <td><input aria-label={`${sides[1]} price at book ${i + 1}`} inputMode="numeric" value={b.b} onChange={(e) => setBook(i, 'b', e.target.value)} placeholder="-110" /></td>
                                {q.market === 'h2h3' && <td><input aria-label={`Draw price at book ${i + 1}`} inputMode="numeric" value={b.draw} onChange={(e) => setBook(i, 'draw', e.target.value)} placeholder="+240" /></td>}
                                <td>{q.books.length > 1 && <button className="pro-btn ghost sm" aria-label={`Remove book ${i + 1}`} onClick={() => setQ({ ...q, books: q.books.filter((_, j) => j !== i) })}>✕</button>}</td>
                            </tr>))}</tbody>
                    </table>
                    <datalist id="imp-books">{['FanDuel', 'DraftKings', 'BetMGM', 'Caesars', 'Fanatics', 'bet365', 'BetRivers', 'Hard Rock', 'ESPN BET', 'Pinnacle', 'PS3838', 'Circa', 'BookMaker', 'Novig'].map((b) => <option key={b} value={b} />)}</datalist>
                    <div className="imp__row">
                        <button className="pro-btn ghost" onClick={() => setQ({ ...q, books: [...q.books, { book: '', a: '', b: '', draw: '' }] })}>Add a sportsbook</button>
                        <button className="pro-btn" onClick={() => { try { check(quickToCsv(q), q.market === 'prop' ? `${q.player} ${PROP_STATS.find((s) => s.id === q.stat)?.label}` : `${q.away} @ ${q.home}`, mode === 'shot' ? 'Screenshot (reviewed)' : 'Typed'); } catch (e) { setRes(null); setErr((e as Error).message); } }}>Check prices</button>
                    </div>
                    <p className="pro-muted">EV needs the same market from two or more books: the other books set the fair price. Saved as seen now.</p>
                </div>
            )}

            {mode === 'shot' && (
                <div className="imp__shot">
                    <div className="imp__row">
                        <button className="pro-btn" disabled={!!shot.busy} onClick={() => img.current?.click()}>{shot.found ? 'Read another screenshot' : 'Choose a screenshot'}</button>
                        <input ref={img} type="file" accept="image/png,image/jpeg,image/webp,image/heic" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readShot(f); }} />
                    </div>
                    <p className="pro-muted">The picture is read on this device and isn't uploaded or kept. Lines with money amounts, balances or account details are skipped. A number is only used when the reader is at least {SURE}% sure.</p>
                    {shot.busy && <p role="status"><span className="pro-spin" /> {shot.busy}</p>}
                    {shot.found && (
                        <div className="imp__findings" aria-label="What the reader found">
                            <Found title="Sportsbooks" list={shot.found.books} /><Found title="Teams" list={shot.found.teams} /><Found title="Players and names" list={shot.found.names} />
                            <Found title="Lines" list={shot.found.lines} /><Found title="Odds" list={shot.found.odds} /><Found title="Dates" list={shot.found.dates} />
                            {shot.found.dropped > 0 && <p className="pro-muted">{shot.found.dropped} line{shot.found.dropped === 1 ? '' : 's'} with personal or account details skipped.</p>}
                        </div>
                    )}
                </div>
            )}

            {mode === 'file' && (
                <div className="imp__row">
                    <button className="pro-btn" onClick={() => file.current?.click()}>Choose CSV, Excel or JSON</button>
                    <input ref={file} type="file" accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f); }} />
                    <button className="pro-btn ghost" onClick={() => download('picklabs-prices-template.csv', templateCsv())}>Download template</button>
                </div>
            )}
            {mode === 'type' && (
                <div className="imp__type">
                    <label className="field"><span>Rows (first line is the column names)</span>
                        <textarea rows={7} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
                    </label>
                    <button className="pro-btn" onClick={() => check(text, 'Pasted prices', 'Pasted')}>Check rows</button>
                </div>
            )}
            {(mode === 'file' || mode === 'type') && (
                <details className="imp__help"><summary>Column guide</summary>
                    <ul>
                        <li><b>start_utc, observed_utc</b>: full UTC times, for example 2026-12-21T00:30:00Z. observed_utc is when you saw the price. In Excel, real date cells work too.</li>
                        <li><b>market</b>: h2h (moneyline; add a Draw row for soccer 3-way), spreads, totals, or a player market such as player_points. <b>period</b>: game (full game only for now).</li>
                        <li><b>line</b>: empty for h2h; the spread or total number otherwise. <b>outcome</b>: the team, Draw, or Over / Under.</li>
                        <li><b>participant_id</b>: the player for player markets. <b>settlement_rule</b>: for example incl_ot; every row of one market must use the same rule.</li>
                        <li><b>decimal_odds</b>: 2.00 is even money (+100). Each book needs every side of a line, or the line is rejected.</li>
                        <li>Optional <b>home_team, away_team</b> name the teams. JSON: a list of objects with these names.</li>
                    </ul>
                </details>
            )}

            {err && <p className="sc-warn" role="alert">{err}</p>}
            {res && (
                <div className="imp__res" role="status">
                    <p><b>{res.accepted.length}</b> price{res.accepted.length === 1 ? '' : 's'} accepted, <b>{res.rejected.length}</b> rejected{res.accepted.length ? `, from ${res.events.length} event${res.events.length === 1 ? '' : 's'} seen ${when(res.observedFrom)}${res.observedTo !== res.observedFrom ? ` to ${when(res.observedTo)}` : ''}` : ''}.</p>
                    {res.rejected.length > 0 && (
                        <div className="sc-mini-wrap"><table className="sc-mini"><caption className="sr-only">Rejected rows</caption><thead><tr><th scope="col">Row</th><th scope="col">Why it was rejected</th></tr></thead>
                            <tbody>{res.rejected.slice(0, 200).map((x, i) => <tr key={`${x.n}-${i}`}><td className="num">{x.n}</td><td>{x.reason}</td></tr>)}</tbody></table>
                            {res.rejected.length > 200 && <p className="pro-muted">…and {res.rejected.length - 200} more.</p>}</div>
                    )}
                    {current && <label className="imp__merge"><input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} /> Add to the {current.rows} prices already imported (instead of replacing them)</label>}
                    <div className="imp__row">
                        <button className="pro-btn" disabled={!res.accepted.length} onClick={save}>{merge && current ? 'Add these prices' : 'Use these prices'}</button>
                        <button className="pro-btn ghost" onClick={() => setRes(null)}>Discard</button>
                    </div>
                </div>
            )}
            {onCancel && <button className="pro-btn ghost" onClick={onCancel}>Close</button>}
        </section>
    );
}
