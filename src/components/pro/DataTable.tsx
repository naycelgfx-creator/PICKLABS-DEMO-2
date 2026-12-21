import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { scoped } from '../../lib/profile';

/*
 * One table for every scanner view: sticky header, click-to-sort columns, a column chooser saved in this browser,
 * compact or comfortable rows, and windowed rendering for long lists (only the rows on screen are drawn).
 */
export interface Col<T> { id: string; label: string; sort?: (r: T) => number | string; render: (r: T) => React.ReactNode; num?: boolean; hide?: boolean; width?: number }
const load = (k: string) => { try { return JSON.parse(localStorage.getItem(scoped(k)) ?? 'null'); } catch { return null; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(scoped(k), JSON.stringify(v)); } catch { /* blocked */ } };

function TableImpl<T>({ id, rows, cols, rowKey, onRow, density, initialSort, empty, selected }: { id: string; rows: T[]; cols: Col<T>[]; rowKey: (r: T) => string; onRow?: (r: T) => void; density: 'compact' | 'comfortable'; initialSort?: [string, 'asc' | 'desc']; empty: React.ReactNode; selected?: string | null }) {
    const [hidden, setHidden] = useState<string[]>(() => load(`pl_cols_${id}`) ?? cols.filter((c) => c.hide).map((c) => c.id));
    const [sort, setSort] = useState<[string, 'asc' | 'desc'] | null>(initialSort ?? null);
    const [pick, setPick] = useState(false);
    const shown = cols.filter((c) => !hidden.includes(c.id));
    const sorted = useMemo(() => {
        if (!sort) return rows; const c = cols.find((x) => x.id === sort[0]); if (!c?.sort) return rows;
        const k = c.sort; const dir = sort[1] === 'asc' ? 1 : -1;
        return [...rows].sort((a, b) => { const x = k(a), y = k(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
    }, [rows, sort, cols]);
    // Windowed rendering: rows have a fixed height, so only the visible slice (plus a margin) is drawn.
    const rowH = density === 'compact' ? 40 : 56; const box = useRef<HTMLDivElement>(null); const [top, setTop] = useState(0);
    const windowed = sorted.length > 120; const viewH = 640;
    const first = windowed ? Math.max(0, Math.floor(top / rowH) - 10) : 0; const last = windowed ? Math.min(sorted.length, first + Math.ceil(viewH / rowH) + 20) : sorted.length;
    useEffect(() => { if (box.current) box.current.scrollTop = 0; setTop(0); }, [rows]);
    return (
        <div className={`dt dt--${density}`}>
            <div className="dt__bar">
                <span className="pro-muted">{rows.length.toLocaleString()} row{rows.length === 1 ? '' : 's'}</span>
                <button className="pro-btn ghost dt__cols" aria-expanded={pick} onClick={() => setPick((v) => !v)}>Columns</button>
            </div>
            {pick && (
                <div className="dt__pick" role="group" aria-label="Visible columns">
                    {cols.map((c) => <label key={c.id}><input type="checkbox" checked={!hidden.includes(c.id)} onChange={(e) => { const next = e.target.checked ? hidden.filter((x) => x !== c.id) : [...hidden, c.id]; setHidden(next); save(`pl_cols_${id}`, next); }} />{c.label}</label>)}
                </div>
            )}
            {!rows.length ? <div className="pro-empty">{empty}</div> : (
                <div className="dt__scroll" ref={box} style={windowed ? { maxHeight: viewH } : undefined} onScroll={windowed ? (e) => setTop((e.target as HTMLDivElement).scrollTop) : undefined}>
                    <table className="dt__table">
                        <thead><tr>{shown.map((c) => (
                            <th key={c.id} className={c.num ? 'num' : ''} style={c.width ? { minWidth: c.width } : undefined} aria-sort={sort?.[0] === c.id ? (sort[1] === 'asc' ? 'ascending' : 'descending') : 'none'}>
                                {c.sort ? <button onClick={() => setSort(sort?.[0] === c.id ? [c.id, sort[1] === 'desc' ? 'asc' : 'desc'] : [c.id, 'desc'])}>{c.label}{sort?.[0] === c.id ? (sort[1] === 'desc' ? ' ↓' : ' ↑') : ''}</button> : c.label}
                            </th>
                        ))}</tr></thead>
                        <tbody>
                            {first > 0 && <tr aria-hidden="true" style={{ height: first * rowH }} />}
                            {sorted.slice(first, last).map((r) => { const k = rowKey(r); return (
                                <tr key={k} className={selected === k ? 'on' : ''} style={{ height: rowH }} onClick={onRow ? () => onRow(r) : undefined} tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? (e) => { if (e.key === 'Enter') onRow(r); } : undefined}>
                                    {shown.map((c) => <td key={c.id} className={c.num ? 'num' : ''}>{c.render(r)}</td>)}
                                </tr>
                            ); })}
                            {last < sorted.length && <tr aria-hidden="true" style={{ height: (sorted.length - last) * rowH }} />}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
export const DataTable = memo(TableImpl) as typeof TableImpl;
