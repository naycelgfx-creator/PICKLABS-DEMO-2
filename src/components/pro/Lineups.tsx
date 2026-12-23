/*
 * Lineups & Impact (open to everyone): both teams' players with tonight's injury status, and what each one being
 * out has meant this season.
 *   Your side:     the player's average in games that teammate sat, against games they both played.
 *   Opponent side: what the opponent's defense allowed (points, or goals in hockey) in games that player sat,
 *                  against games he played. Games before his first appearance for the team are left out.
 * Every number is counted from ESPN box scores (game logs and the team schedule); nothing is projected. ESPN doesn't
 * publish starting lineups before tip-off, so players are ordered by recent minutes (or games), not called starters.
 */
import { useEffect, useMemo, useState } from 'react';
import { getJson, type Game, type League } from './data';
import { series, avg, hits, type Defense, type Injury, type RosterPlayer } from './explorer';
import type { LogGame, StatDef } from './research';
import { Avatar } from './PlayerView';

interface SP extends RosterPlayer { game: Game; opp: Game['home']; home: boolean }
const OUT = /^(out|injured reserve|doubtful)/i;
const fmt = (v: number | null | undefined, d = 1) => (v == null ? '—' : Number.isInteger(v) ? String(v) : v.toFixed(d));
const sign = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;
const played = (g: LogGame) => (g.s.minutes ?? 1) > 0;

/** Points (or goals) the team allowed in each finished game this season, keyed by ESPN event id. */
const allowedMemo = new Map<string, Promise<Map<string, { allowed: number; date: string }>>>();
function loadAllowed(lg: League, teamId: string) {
    const key = `${lg.id}:${teamId}`;
    let p = allowedMemo.get(key);
    if (!p) {
        p = (async () => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ESPN's schedule JSON is loosely shaped; every field is read with a fallback
            const j: any = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/teams/${teamId}/schedule`);
            const out = new Map<string, { allowed: number; date: string }>();
            for (const e of j?.events ?? []) {
                const c = e?.competitions?.[0]; if (!c?.status?.type?.completed) continue;
                const them = (c.competitors ?? []).find((x: { id?: string; team?: { id?: string } }) => String(x.team?.id ?? x.id) !== String(teamId));
                const sc = Number(them?.score?.value ?? them?.score?.displayValue ?? them?.score);
                if (Number.isFinite(sc)) out.set(String(e.id), { allowed: sc, date: String(e.date ?? '') });
            }
            return out;
        })();
        p.catch(() => allowedMemo.delete(key)); allowedMemo.set(key, p);
    }
    return p;
}

interface Props { lg: League; p: SP; d: StatDef; all: LogGame[] | null; players: SP[]; logs: Record<string, LogGame[] | null | undefined>; inj: Map<string, Injury>; line: number | null; oppDef: Defense | null; defCount: number }

export function Lineups({ lg, p, d, all, players, logs, inj, line, oppDef, defCount }: Props) {
    const [open, setOpen] = useState(true);
    const [allowed, setAllowed] = useState<Map<string, { allowed: number; date: string }> | null | undefined>(undefined);
    useEffect(() => { let live = true; setAllowed(undefined); loadAllowed(lg, p.opp.id).then((m) => live && setAllowed(m)).catch(() => live && setAllowed(null)); return () => { live = false; }; }, [lg, p.opp.id]);
    const unit = lg.id === 'nhl' ? 'goals' : lg.id === 'mlb' ? 'runs' : 'points';
    const usesMinutes = lg.id === 'nba' || lg.id === 'ncaab';

    const usage = (log: LogGame[]) => {
        const mine = log.filter((g) => g.season === 'this' && played(g));
        const last5 = mine.slice(-5).map((g) => g.s.minutes).filter((v): v is number => v != null);
        return { gp: mine.length, min5: last5.length ? avg(last5) : null };
    };
    const status = (x: SP) => inj.get(x.id) ?? x.injury;

    const mates = useMemo(() => {
        const mine = series((all ?? []).filter((g) => g.season === 'this'), d);
        return players.filter((x) => x.teamId === p.teamId && x.id !== p.id).flatMap((m) => {
            const log = logs[m.id]; if (!log) return [];
            const u = usage(log); if (!u.gp && !status(m)) return [];
            const set = new Set(log.filter(played).map((g) => g.id));
            const w = mine.filter((x) => set.has(x.g.id)).map((x) => x.v), wo = mine.filter((x) => !set.has(x.g.id)).map((x) => x.v);
            const ok = w.length >= 2 && wo.length >= 2;
            return [{ m, ...u, sat: wo.length, diff: ok ? avg(wo)! - avg(w)! : null, without: ok ? avg(wo) : null, hit: ok && line != null ? hits(wo, line) : null }];
        }).sort((a, b) => (b.min5 ?? 0) - (a.min5 ?? 0) || b.gp - a.gp).slice(0, 13);
    }, [players, logs, all, d, p.teamId, p.id, line]); // eslint-disable-line react-hooks/exhaustive-deps

    const opps = useMemo(() => {
        if (!allowed) return [];
        const games = [...allowed.entries()];
        return players.filter((x) => x.teamId === p.opp.id || (x.team === p.opp.abbr && x.game.id === p.game.id)).flatMap((m) => {
            const log = logs[m.id]; if (!log) return [];
            const u = usage(log); if (!u.gp && !status(m)) return [];
            const mineThis = log.filter((g) => g.season === 'this');
            const set = new Set(mineThis.filter(played).map((g) => g.id));
            const first = mineThis.map((g) => g.date).sort()[0];
            const span = first ? games.filter(([, v]) => v.date >= first) : [];
            const w = span.filter(([id]) => set.has(id)).map(([, v]) => v.allowed), wo = span.filter(([id]) => !set.has(id)).map(([, v]) => v.allowed);
            const ok = w.length >= 2 && wo.length >= 2;
            return [{ m, ...u, sat: wo.length, diff: ok ? avg(wo)! - avg(w)! : null, without: ok ? avg(wo) : null }];
        }).sort((a, b) => (b.min5 ?? 0) - (a.min5 ?? 0) || b.gp - a.gp).slice(0, 13);
    }, [players, logs, allowed, p.opp.id, p.opp.abbr, p.game.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const Tag = ({ x }: { x: SP }) => { const i = status(x); return i ? <span className={`px-inj ${OUT.test(i.status) ? 'out' : 'q'}`} title={i.note || i.status}>{i.status.replace(/injured reserve/i, 'IR').replace(/day-to-day/i, 'DTD')}</span> : <span className="lu-ok">Active</span>; };
    const vsLine = (h: ReturnType<typeof hits> | null) => (h?.pct != null ? `${h.over}/${h.n} over` : '');

    return (
        <section className="px-card px-wide2 lu">
            <div className="lu-head">
                <h3>Lineups &amp; Impact <span className="nv-info" tabIndex={0} role="note" title={`Who's available tonight and what each player being out has meant this season. Left: ${p.short}'s ${d.long.toLowerCase()} in games that teammate sat. Right: ${unit} ${p.opp.abbr} allowed in games that player sat.`} aria-label={`Who's available tonight and what each player being out has meant this season.`}>i</span></h3>
                <button className={`lu-toggle ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Hide lineups' : 'Show lineups'} <span aria-hidden="true">{open ? '⌃' : '⌄'}</span></button>
            </div>
            {open && (
                <div className="lu-cols">
                    <div className="lu-col">
                        <div className="lu-team"><img src={p.teamLogo} alt="" width={28} height={28} /><div><b>{p.teamName}</b><small>{p.short}'s {d.long.toLowerCase()} when each teammate sat</small></div></div>
                        {!all ? <p className="pro-muted" role="status">Loading game logs…</p> : !mates.length ? <p className="pro-muted">Teammates' game logs are still loading.</p> : (
                            <table className="px-mini lu-table">
                                <thead><tr><th scope="col">Player</th><th scope="col">Status</th><th scope="col">{usesMinutes ? 'Min L5' : 'GP'}</th><th scope="col">Sat</th><th scope="col">{p.short} without</th><th scope="col">Change</th></tr></thead>
                                <tbody>{mates.map((r) => (
                                    <tr key={r.m.id}>
                                        <td><span className="lu-pl"><Avatar src={r.m.headshot} jersey={r.m.jersey} color={r.m.color} size={30} /><span><b>{r.m.short}</b><small>{r.m.pos}</small></span></span></td>
                                        <td><Tag x={r.m} /></td>
                                        <td className="num">{usesMinutes ? fmt(r.min5) : r.gp}</td>
                                        <td className="num">{r.sat}</td>
                                        <td className="num">{fmt(r.without)}{r.hit ? <small> · {vsLine(r.hit)}</small> : null}</td>
                                        <td className={`num ${r.diff == null ? '' : r.diff >= 0 ? 'px-up' : 'px-down'}`}>{r.diff == null ? <small>too few</small> : sign(r.diff)}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        )}
                    </div>
                    <div className="lu-col">
                        <div className="lu-team"><img src={p.opp.logo} alt="" width={28} height={28} /><div><b>{p.opp.name}</b><small>{oppDef ? `Allow ${oppDef.allowed.toFixed(1)} ${unit} a game · #${oppDef.rank} of ${defCount} (1 allows the fewest)${oppDef.record ? ` · ${oppDef.record}` : ''}` : `${unit[0].toUpperCase()}${unit.slice(1)} they allowed when each player sat`}</small></div></div>
                        {allowed === undefined ? <p className="pro-muted" role="status">Loading {p.opp.abbr}'s schedule…</p> : allowed === null ? <p className="pro-muted">{p.opp.abbr}'s schedule didn't load.</p> : !opps.length ? <p className="pro-muted">{p.opp.abbr} game logs are still loading.</p> : (
                            <table className="px-mini lu-table">
                                <thead><tr><th scope="col">Player</th><th scope="col">Status</th><th scope="col">{usesMinutes ? 'Min L5' : 'GP'}</th><th scope="col">Sat</th><th scope="col">Allowed without</th><th scope="col">Change</th></tr></thead>
                                <tbody>{opps.map((r) => (
                                    <tr key={r.m.id}>
                                        <td><span className="lu-pl"><Avatar src={r.m.headshot} jersey={r.m.jersey} color={r.m.color} size={30} /><span><b>{r.m.short}</b><small>{r.m.pos}</small></span></span></td>
                                        <td><Tag x={r.m} /></td>
                                        <td className="num">{usesMinutes ? fmt(r.min5) : r.gp}</td>
                                        <td className="num">{r.sat}</td>
                                        <td className="num">{fmt(r.without)}</td>
                                        <td className={`num ${r.diff == null ? '' : r.diff >= 0 ? 'px-up' : 'px-down'}`} title={r.diff == null ? '' : `${p.opp.abbr} allowed ${fmt(Math.abs(r.diff))} ${r.diff >= 0 ? 'more' : 'fewer'} ${unit} a game without him`}>{r.diff == null ? <small>too few</small> : sign(r.diff)}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}
            {open && <p className="nv-src">Sat = games this season the player missed (2 or more on each side needed for a change). Green means better for {p.short}: he averages more, or {p.opp.abbr} allowed more. Counted from ESPN box scores; injury status from ESPN's report. ESPN doesn't post starting lineups before the game, so players are ordered by recent {usesMinutes ? 'minutes' : 'games played'}.</p>}
        </section>
    );
}
