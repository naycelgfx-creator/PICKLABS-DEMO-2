import { GlowBars } from '../charts/GlowBars';
import { CrossLine } from '../charts/CrossLine';
import { DitherDonut } from '../charts/DitherDonut';
import { CalendarHeat } from '../charts/CalendarHeat';

/* Track record charts, loaded only when the record has data. Every number comes from the published record. */
export interface DayTally { day: string; w: number; l: number; p: number; v: number }
const short = (d: string) => d.slice(5).replace('-', '/');

export default function RecordCharts({ days, totals, open, setOpen, hide = [] }: { days: DayTally[]; totals: { w: number; l: number; p: number; v: number }; open: string | null; setOpen: (d: string | null) => void; hide?: ('byDay' | 'everyDay' | 'results')[] }) {
    const asc = [...days].sort((a, b) => a.day.localeCompare(b.day));
    let net = 0;
    const line = asc.map((d) => { net += d.w - d.l; return { day: short(d.day), Net: net }; });
    const bars = asc.map((d) => ({ day: short(d.day), full: d.day, Won: d.w, Push: d.p, Lost: d.l }));
    const today = new Date(); const to = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return (
        <div className="tr-charts">
            {!hide.includes('byDay') && <GlowBars title="By day" data={bars} xKey="day" selected={open ? short(open) : null} onSelect={(r) => setOpen(open === r.full ? null : String(r.full))}
                series={[{ key: 'Won', label: 'Won', color: '#b6ff3b' }, { key: 'Push', label: 'Push', color: '#9aa3b2' }, { key: 'Lost', label: 'Lost', color: '#f05264' }]} />}
            <div className="tr-charts__two">
                {!hide.includes('results') && <DitherDonut title="Results" center={{ big: `${totals.w}-${totals.l}`, small: totals.w + totals.l ? `${Math.round((totals.w / (totals.w + totals.l)) * 100)}% won` : 'no results yet' }}
                    data={[{ label: 'Won', value: totals.w, color: '#b6ff3b' }, { label: 'Lost', value: totals.l, color: '#f05264' }, { label: 'Push', value: totals.p, color: '#9aa3b2' }, ...(totals.v ? [{ label: 'Void', value: totals.v, color: '#9567ff' }] : [])]} />}
                {asc.length > 0 && !hide.includes('everyDay') && <CalendarHeat title="Every day" days={asc} from={asc[0].day} to={to} selected={open} onPick={(d) => setOpen(open === d ? null : d)} />}
            </div>
            {asc.length > 1 && <CrossLine title="Running record" data={line} xKey="day" zero format={(v) => String(v)}
                series={[{ key: 'Net', label: 'Wins minus losses', color: '#b6ff3b' }]} />}
        </div>
    );
}
