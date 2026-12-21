import { Avatar } from './PlayerView';

/*
 * One player card for every list, with the same size and layout whatever data is missing:
 * a missing number shows an em dash (never 0), a missing photo shows the team jersey, and nothing is hidden.
 */
export interface PlayerCardData {
    name: string; photo?: string; jersey?: string; color?: string; teamLogo?: string; pos?: string;
    team?: string; opp?: string; when?: string; market: string; line: number | null; lineSource: string;
    projection?: number | null; rates: { l5: number | null; l10: number | null; l20: number | null; szn: number | null };
    last?: number[]; // most recent games, oldest first, for the small chart
}
const pct = (v: number | null) => (v == null ? '—' : `${v}%`);
const tone = (v: number | null) => (v == null ? '' : v >= 60 ? 'hi' : v <= 40 ? 'lo' : '');

export function PlayerCard({ d, onOpen, added, onAdd }: { d: PlayerCardData; onOpen: () => void; added: boolean; onAdd: () => void }) {
    const max = Math.max(1, d.line ?? 0, ...(d.last ?? []));
    return (
        <article className="pl-card">
            <header className="pl-card__top">
                <Avatar src={d.photo} jersey={d.jersey} color={d.color} logo={d.teamLogo} size={48} />
                <div className="pl-card__who">
                    <button className="pl-card__name" onClick={onOpen}>{d.name}</button>
                    <small>{[d.pos, d.team].filter(Boolean).join(' · ') || '—'}{d.opp ? ` · vs ${d.opp}` : ''}</small>
                    <small>{d.when ?? 'Game time —'}</small>
                </div>
                <button className={`pro-add${added ? ' on' : ''}`} aria-pressed={added} aria-label={`${added ? 'Remove' : 'Add'} ${d.name} ${d.market} ${d.line ?? ''}`} onClick={onAdd}>{added ? '✓' : '+'}</button>
            </header>
            <div className="pl-card__line">
                <span><small>{d.market}</small><b>{d.line ?? '—'}</b><em>{d.lineSource}</em></span>
                <span><small>Projection</small><b>{d.projection == null ? '—' : d.projection.toFixed(1)}</b><em>average of recent games</em></span>
            </div>
            <dl className="pl-card__rates">
                {([['L5', d.rates.l5], ['L10', d.rates.l10], ['L20', d.rates.l20], ['Season', d.rates.szn]] as const).map(([k, v]) => (
                    <div key={k}><dt>{k}</dt><dd className={tone(v)}>{pct(v)}</dd></div>
                ))}
            </dl>
            <div className="pl-card__spark" role="img" aria-label={d.last?.length ? `Last ${d.last.length} games: ${d.last.join(', ')}` : 'No recent games'}>
                {d.last?.length ? d.last.map((v, i) => <i key={i} className={d.line == null ? '' : v > d.line ? 'hit' : v < d.line ? 'miss' : 'push'} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />) : <span className="pro-muted">No recent games</span>}
            </div>
        </article>
    );
}
