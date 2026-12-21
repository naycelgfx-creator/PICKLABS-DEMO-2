import './charts.css';

/*
 * One square per day, by week, colored by that day's result: lime for more wins than losses, red for more losses,
 * gray for an even day, empty for no graded picks. Every square says its numbers to screen readers.
 */
export interface HeatDay { day: string; w: number; l: number; p: number }
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const label = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export function CalendarHeat({ days, from, to, title, onPick, selected }: { days: HeatDay[]; from: string; to: string; title: string; onPick?: (day: string) => void; selected?: string | null }) {
    const by = new Map(days.map((d) => [d.day, d]));
    const start = new Date(`${from}T12:00:00`); start.setDate(start.getDate() - start.getDay());
    const end = new Date(`${to}T12:00:00`);
    const weeks: string[][] = []; const cur = new Date(start);
    while (cur <= end) { const w: string[] = []; for (let i = 0; i < 7; i++) { w.push(cur.toISOString().slice(0, 10)); cur.setDate(cur.getDate() + 1); } weeks.push(w); }
    const tone = (d?: HeatDay) => {
        if (!d || d.w + d.l === 0) return d && d.p ? 'even' : 'none';
        const net = d.w - d.l; const k = Math.min(3, Math.ceil(Math.abs(net) / Math.max(1, (d.w + d.l) / 3)));
        return net > 0 ? `win${k}` : net < 0 ? `loss${k}` : 'even';
    };
    return (
        <figure className="ch">
            <figcaption>{title}</figcaption>
            <div className="ch-heat" role="grid" aria-label={title}>
                <div className="ch-heat__dow" aria-hidden="true">{DOW.map((d, i) => <span key={d}>{i % 2 ? d.slice(0, 1) : ''}</span>)}</div>
                {weeks.map((w) => (
                    <div className="ch-heat__wk" role="row" key={w[0]}>
                        {w.map((d) => {
                            const x = by.get(d); const out = d < from || d > to;
                            const name = out ? '' : `${label(d)}: ${x ? `${x.w} won, ${x.l} lost${x.p ? `, ${x.p} push` : ''}` : 'no graded picks'}`;
                            return out ? <span key={d} className="ch-heat__c out" role="gridcell" aria-hidden="true" /> :
                                <button key={d} role="gridcell" className={`ch-heat__c ${tone(x)}${selected === d ? ' sel' : ''}`} aria-label={name} title={name} disabled={!x} onClick={() => x && onPick?.(d)} />;
                        })}
                    </div>
                ))}
            </div>
            <div className="ch-heat__key" aria-hidden="true"><span>More losses</span><i className="loss3" /><i className="loss1" /><i className="even" /><i className="win1" /><i className="win3" /><span>More wins</span></div>
        </figure>
    );
}
