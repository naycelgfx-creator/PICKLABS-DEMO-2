import { useRef, useState } from 'react';
import { validate, templateCsv, CSV_COLUMNS, CSV_OPTIONAL, MAX_FILE_BYTES, type ImportResult } from './engine/csv';
import type { OddsEvent } from './engine/scan';

/*
 * Bring in prices without a live feed: a CSV file in the PickLabs layout, or rows typed or pasted by hand.
 * Every row is checked first; the visitor sees what was accepted and what was rejected (and why) before saving.
 */
export interface Snapshot { name: string; savedAt: number; observedFrom: number; observedTo: number; rows: number; events: OddsEvent[] }

const when = (t: number) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function download(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ImportPrices({ onSave, onCancel }: { onSave: (s: Snapshot) => void; onCancel?: () => void }) {
    const [mode, setMode] = useState<'file' | 'type'>('file');
    const [text, setText] = useState(`${[...CSV_COLUMNS, ...CSV_OPTIONAL].join(',')}\n`);
    const [res, setRes] = useState<(ImportResult & { name: string }) | null>(null);
    const [err, setErr] = useState('');
    const file = useRef<HTMLInputElement>(null);

    const check = (body: string, name: string) => {
        setErr(''); setRes(null);
        try { setRes({ ...validate(body), name }); } catch (e) { setErr((e as Error).message); }
    };
    const pick = async (f: File) => {
        if (!/\.csv$/i.test(f.name) && f.type !== 'text/csv') { setErr('Choose a .csv file.'); return; }
        if (f.size > MAX_FILE_BYTES) { setErr(`This file is ${(f.size / 1e6).toFixed(1)} MB; the limit is ${MAX_FILE_BYTES / 1e6} MB.`); return; }
        check(await f.text(), f.name);
    };

    return (
        <section className="imp" aria-label="Import prices">
            <div className="imp__head">
                <h3>Import prices</h3>
                <p className="pro-muted">Use prices you are allowed to use, such as your own notes or an export from a service you pay for. Imported prices are a snapshot from the time you saw them; they are never shown as live.</p>
            </div>
            <div className="pro-seg" role="tablist" aria-label="How to add prices">
                <button role="tab" aria-selected={mode === 'file'} className={mode === 'file' ? 'on' : ''} onClick={() => setMode('file')}>CSV file</button>
                <button role="tab" aria-selected={mode === 'type'} className={mode === 'type' ? 'on' : ''} onClick={() => setMode('type')}>Type or paste rows</button>
            </div>
            {mode === 'file' ? (
                <div className="imp__row">
                    <button className="pro-btn" onClick={() => file.current?.click()}>Choose CSV file</button>
                    <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f); }} />
                    <button className="pro-btn ghost" onClick={() => download('picklabs-prices-template.csv', templateCsv())}>Download template</button>
                </div>
            ) : (
                <div className="imp__type">
                    <label className="field"><span>Rows (first line is the column names)</span>
                        <textarea rows={7} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
                    </label>
                    <button className="pro-btn" onClick={() => check(text, 'Typed prices')}>Check rows</button>
                </div>
            )}
            <details className="imp__help"><summary>Column guide</summary>
                <ul>
                    <li><b>start_utc, observed_utc</b>: full UTC times, for example 2026-12-21T00:30:00Z. observed_utc is when you saw the price.</li>
                    <li><b>market</b>: h2h (moneyline), spreads, totals, or a player market such as player_points. <b>period</b>: game (full game only for now).</li>
                    <li><b>line</b>: empty for h2h; the spread or total number otherwise. <b>outcome</b>: the team, or Over / Under.</li>
                    <li><b>participant_id</b>: the player for player markets. <b>settlement_rule</b>: for example incl_ot; every row of one market must use the same rule.</li>
                    <li><b>decimal_odds</b>: 2.00 is even money (+100). Each book needs every side of a line, or the line is rejected.</li>
                    <li>Optional <b>home_team, away_team</b> name the teams.</li>
                </ul>
            </details>
            {err && <p className="sc-warn" role="alert">{err}</p>}
            {res && (
                <div className="imp__res" role="status">
                    <p><b>{res.accepted.length}</b> row{res.accepted.length === 1 ? '' : 's'} accepted, <b>{res.rejected.length}</b> rejected{res.accepted.length ? `, from ${res.events.length} event${res.events.length === 1 ? '' : 's'} seen ${when(res.observedFrom)}${res.observedTo !== res.observedFrom ? ` to ${when(res.observedTo)}` : ''}` : ''}.</p>
                    {res.rejected.length > 0 && (
                        <div className="sc-mini-wrap"><table className="sc-mini"><caption className="sr-only">Rejected rows</caption><thead><tr><th scope="col">Row</th><th scope="col">Why it was rejected</th></tr></thead>
                            <tbody>{res.rejected.slice(0, 200).map((x, i) => <tr key={`${x.n}-${i}`}><td className="num">{x.n}</td><td>{x.reason}</td></tr>)}</tbody></table>
                            {res.rejected.length > 200 && <p className="pro-muted">…and {res.rejected.length - 200} more.</p>}</div>
                    )}
                    <div className="imp__row">
                        <button className="pro-btn" disabled={!res.accepted.length} onClick={() => onSave({ name: res.name, savedAt: Date.now(), observedFrom: res.observedFrom, observedTo: res.observedTo, rows: res.accepted.length, events: res.events })}>Use {res.accepted.length} row{res.accepted.length === 1 ? '' : 's'}</button>
                        <button className="pro-btn ghost" onClick={() => setRes(null)}>Discard</button>
                    </div>
                </div>
            )}
            {onCancel && <button className="pro-btn ghost" onClick={onCancel}>Close</button>}
        </section>
    );
}
