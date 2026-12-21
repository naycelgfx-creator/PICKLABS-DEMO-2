import { useEffect, useMemo, useState } from 'react';
import './track-record.css';

/*
 * PickLabs track record: every Daily Top Pick the app locked before its game and graded from the final score.
 * Data comes only from /data/pick-record.json, published from the app's own record. Nothing is estimated.
 */
type Result = 'win' | 'loss' | 'push' | 'void' | null;
interface TeamPick { league: string | null; pick: string; pickAbbr: string | null; pickLogo: string | null; opp: string | null; oppLogo: string | null; home: boolean; prob: number | null; start: string | null; result: Result; actual: string | null }
interface PlayerPick { stat: string; name: string; team: string | null; teamLogo: string | null; headshot: string | null; opp: string | null; line: number | null; projection: number | null; start: string | null; result: Result; actual: string | null }
interface Day { day: string; lockedAt: string; teams: TeamPick[]; players: PlayerPick[] }
interface Record { publishedAt: string; days: Day[] }
type Any = (TeamPick & { kind: 'team'; day: string }) | (PlayerPick & { kind: 'player'; day: string });

const LEAGUE: { [k: string]: string } = { nba: 'NBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', ncaab: 'NCAAB', ncaaf: 'NCAAF', epl: 'Premier League', ucl: 'Champions League', laliga: 'La Liga', bundesliga: 'Bundesliga', seriea: 'Serie A', ligue1: 'Ligue 1', mls: 'MLS' };
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
function tally(ps: { result: Result }[]) {
    const w = ps.filter((p) => p.result === 'win').length, l = ps.filter((p) => p.result === 'loss').length, p = ps.filter((x) => x.result === 'push').length;
    const v = ps.filter((x) => x.result === 'void').length, pending = ps.filter((x) => !x.result).length;
    return { w, l, p, v, pending, pct: w + l ? w / (w + l) : null };
}
const rec = (t: ReturnType<typeof tally>) => `${t.w}-${t.l}${t.p ? `-${t.p}` : ''}`;
const pctTxt = (t: ReturnType<typeof tally>) => (t.pct == null ? '—' : `${Math.round(t.pct * 100)}%`);

export function TrackRecord() {
    const [data, setData] = useState<Record | null>(null);
    const [state, setState] = useState<'loading' | 'missing' | 'error' | 'ok'>('loading');
    const [range, setRange] = useState<7 | 30 | 0>(30);
    const [kind, setKind] = useState<'all' | 'team' | 'player'>('all');
    const [open, setOpen] = useState<string | null>(null);
    useEffect(() => {
        fetch('/data/pick-record.json', { cache: 'no-cache' }).then(async (r) => {
            if (r.status === 404) { setState('missing'); return; }
            if (!r.ok) throw new Error(); const j = (await r.json()) as Record;
            if (!Array.isArray(j.days)) throw new Error(); setData(j); setState(j.days.length ? 'ok' : 'missing');
        }).catch(() => setState('error'));
    }, []);
    const picks: Any[] = useMemo(() => (data?.days ?? []).flatMap((d) => [...d.teams.map((t) => ({ ...t, kind: 'team' as const, day: d.day })), ...d.players.map((p) => ({ ...p, kind: 'player' as const, day: d.day }))]), [data]);
    const cutoff = useMemo(() => { if (!range) return ''; const x = new Date(); x.setDate(x.getDate() - range); return x.toISOString().slice(0, 10); }, [range]);
    const inRange = picks.filter((p) => (!cutoff || p.day > cutoff) && (kind === 'all' || p.kind === kind));
    const all = tally(inRange), teams = tally(inRange.filter((p) => p.kind === 'team')), players = tally(inRange.filter((p) => p.kind === 'player'));
    const leagues = [...new Set(inRange.filter((p) => p.kind === 'team').map((p) => (p as TeamPick).league ?? '?'))].map((l) => ({ l, t: tally(inRange.filter((p) => p.kind === 'team' && (p as TeamPick).league === l)) }));
    const days = (data?.days ?? []).filter((d) => !cutoff || d.day > cutoff);
    // Current streak over settled picks, newest first (pushes and voids don't break or extend it).
    const streak = (() => { const s = picks.filter((p) => p.result === 'win' || p.result === 'loss').sort((a, b) => (b.day + (b.start ?? '')).localeCompare(a.day + (a.start ?? ''))); if (!s.length) return null; let n = 0; for (const p of s) { if (p.result === s[0].result) n++; else break; } return `${s[0].result === 'win' ? 'W' : 'L'}${n}`; })();

    return (
        <div className="tr">
            <header className="tr-head">
                <h1>Track record</h1>
                <p>Every Daily Top Pick PickLabs made, locked before its game started and graded from the final score. Wins and losses count; pushes and voided picks (postponed games, players who didn't play) are shown but left out of the win rate.</p>
            </header>
            {state === 'loading' && <div className="tr-empty" role="status">Loading the record…</div>}
            {state === 'error' && <div className="tr-empty">The record couldn't be loaded. Try again in a moment.</div>}
            {state === 'missing' && <div className="tr-empty">The track record hasn't been published yet. It comes straight from the picks the PickLabs app locked and graded, and will appear here once it's added.</div>}
            {state === 'ok' && data && (<>
                <div className="tr-controls">
                    <div className="tr-seg" role="group" aria-label="Time range">{([[7, 'Last 7 days'], [30, 'Last 30 days'], [0, 'All']] as const).map(([v, t]) => <button key={v} className={range === v ? 'on' : ''} aria-pressed={range === v} onClick={() => setRange(v)}>{t}</button>)}</div>
                    <div className="tr-seg" role="group" aria-label="Pick type">{([['all', 'All picks'], ['team', 'Team picks'], ['player', 'Player props']] as const).map(([v, t]) => <button key={v} className={kind === v ? 'on' : ''} aria-pressed={kind === v} onClick={() => setKind(v)}>{t}</button>)}</div>
                </div>
                <section className="tr-kpis" aria-label="Summary">
                    <div className="tr-kpi big"><small>Record</small><b>{rec(all)}</b><em>{pctTxt(all)} win rate</em></div>
                    <div className="tr-kpi"><small>Team picks</small><b>{rec(teams)}</b><em>{pctTxt(teams)}</em></div>
                    <div className="tr-kpi"><small>Player props</small><b>{rec(players)}</b><em>{pctTxt(players)}</em></div>
                    <div className="tr-kpi"><small>Current streak</small><b>{streak ?? '—'}</b><em>{all.pending ? `${all.pending} still to play` : 'all graded'}</em></div>
                </section>
                <section className="tr-days" aria-label="Wins and losses by day">
                    <h2>By day</h2>
                    <div className="tr-bars">
                        {[...days].reverse().map((d) => { const t = tally([...d.teams, ...d.players].filter((p) => kind === 'all' || (kind === 'team') === ('pick' in p))); const max = Math.max(1, ...days.map((x) => x.teams.length + x.players.length)); return (
                            <button key={d.day} className={`tr-bar${open === d.day ? ' on' : ''}`} onClick={() => setOpen(open === d.day ? null : d.day)} aria-label={`${dayLabel(d.day)}: ${t.w} wins, ${t.l} losses`}>
                                <span className="tr-bar__stack" style={{ height: `${((t.w + t.l + t.p) / max) * 100}%` }}><i className="w" style={{ flex: t.w }} /><i className="p" style={{ flex: t.p }} /><i className="l" style={{ flex: t.l }} /></span>
                                <small>{d.day.slice(5).replace('-', '/')}</small>
                            </button>
                        ); })}
                    </div>
                </section>
                {kind !== 'player' && leagues.length > 1 && (
                    <section className="tr-leagues"><h2>Team picks by sport</h2><div>{leagues.map(({ l, t }) => <span key={l}><b>{LEAGUE[l] ?? l.toUpperCase()}</b> {rec(t)} · {pctTxt(t)}</span>)}</div></section>
                )}
                <section className="tr-list" aria-label="Every pick">
                    <h2>Every pick</h2>
                    {days.map((d) => {
                        const ps = [...d.teams.map((t) => ({ ...t, kind: 'team' as const })), ...d.players.map((p) => ({ ...p, kind: 'player' as const }))].filter((p) => kind === 'all' || p.kind === kind);
                        if (!ps.length) return null; const t = tally(ps);
                        return (
                            <details key={d.day} className="tr-day" open={open === d.day || days.indexOf(d) < 2}>
                                <summary><b>{dayLabel(d.day)}</b><span>{rec(t)}{t.pending ? ` · ${t.pending} pending` : ''}</span></summary>
                                <ul>{ps.map((p, i) => (
                                    <li key={i} className={`tr-pick ${p.result ?? 'pending'}`}>
                                        {p.kind === 'team' ? (<>
                                            <span className="tr-logos">{p.pickLogo ? <img src={p.pickLogo} alt="" width={28} height={28} loading="lazy" /> : null}</span>
                                            <div><b>{p.pick} to win</b><small>{LEAGUE[p.league ?? ''] ?? ''}{p.opp ? ` · ${p.home ? 'vs' : 'at'} ${p.opp}` : ''}{p.prob != null ? ` · model ${Math.round(p.prob * 100)}%` : ''}</small></div>
                                        </>) : (<>
                                            <span className="tr-logos">{p.headshot ? <img className="hs" src={p.headshot} alt="" width={28} height={28} loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} /> : null}</span>
                                            <div><b>{p.name} {p.line ?? ''}+ {p.stat}</b><small>{p.team ?? ''}{p.opp ? ` vs ${p.opp}` : ''}{p.projection != null ? ` · projected ${p.projection.toFixed(1)}` : ''}</small></div>
                                        </>)}
                                        <span className="tr-actual">{p.actual ?? (p.result ? '' : 'Not final yet')}</span>
                                        <span className={`tr-badge ${p.result ?? 'pending'}`}>{p.result ? { win: 'Win', loss: 'Loss', push: 'Push', void: 'Void' }[p.result] : 'Pending'}</span>
                                    </li>
                                ))}</ul>
                            </details>
                        );
                    })}
                </section>
                <p className="tr-note">Updated {new Date(data.publishedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. Past results don't guarantee future results. Model picks, not betting advice. 21+.</p>
            </>)}
        </div>
    );
}
