import { useEffect, useState } from 'react';
import { getJson, type League, type Game } from './data';
import { TeamRadar, pairColors, type RadarAxis } from '../charts/TeamRadar';

/*
 * Season team stats for both teams in a game, from the public sports feed, on a radar in each team's colors.
 * Only stats both teams have are drawn; with fewer than three the chart is not shown.
 */
const AXES: Record<string, RadarAxis[]> = {
    basketball: [
        { key: 'avgPoints', label: 'Points' }, { key: 'fieldGoalPct', label: 'FG %' }, { key: 'threePointFieldGoalPct', label: '3PT %' },
        { key: 'avgRebounds', label: 'Rebounds' }, { key: 'avgAssists', label: 'Assists' }, { key: 'avgSteals', label: 'Steals' }, { key: 'avgBlocks', label: 'Blocks' },
        { key: 'avgTurnovers', label: 'Turnovers', lowerIsBetter: true },
    ],
    football: [
        { key: 'totalPointsPerGame', label: 'Points' }, { key: 'yardsPerGame', label: 'Yards' }, { key: 'netPassingYardsPerGame', label: 'Pass yards' },
        { key: 'rushingYardsPerGame', label: 'Rush yards' }, { key: 'thirdDownConvPct', label: '3rd down %' }, { key: 'completionPct', label: 'Comp %' },
        { key: 'totalTakeaways', label: 'Takeaways' },
    ],
    hockey: [
        { key: 'avgGoals', label: 'Goals' }, { key: 'avgShots', label: 'Shots' }, { key: 'powerPlayPct', label: 'Power play %' },
        { key: 'penaltyKillPct', label: 'Penalty kill %' }, { key: 'savePct', label: 'Save %' }, { key: 'avgGoalsAgainst', label: 'Goals against', lowerIsBetter: true },
    ],
    baseball: [
        { key: 'runs', label: 'Runs' }, { key: 'avg', label: 'Batting avg' }, { key: 'OPS', label: 'OPS' }, { key: 'homeRuns', label: 'Home runs' },
        { key: 'ERA', label: 'ERA', lowerIsBetter: true }, { key: 'WHIP', label: 'WHIP', lowerIsBetter: true },
    ],
};

type Stats = { v: Record<string, number>; r: Record<string, number> };
const TEAMS: Record<string, number> = { nba: 30, nfl: 32, nhl: 32, mlb: 30 };
const cache = new Map<string, Promise<Stats>>();
/** Every numeric stat the feed lists for a team this season, by its feed name. */
function teamStats(lg: League, id: string): Promise<Stats> {
    const k = lg.id + id; let p = cache.get(k);
    if (!p) {
        p = getJson(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/teams/${id}/statistics`).then((j) => {
            const out: Stats = { v: {}, r: {} };
            const cats = j?.results?.stats?.categories ?? j?.statistics?.splits?.categories ?? j?.splits?.categories ?? [];
            for (const c of cats) for (const s of c.stats ?? []) {
                const v = typeof s.value === 'number' ? s.value : Number(s.value);
                if (s.name && Number.isFinite(v) && out.v[s.name] === undefined) { out.v[s.name] = v; const r = Number(s.rank); if (Number.isInteger(r) && r > 0) out.r[s.name] = r; }
            }
            return out;
        });
        p.catch(() => cache.delete(k)); cache.set(k, p);
    }
    return p;
}

export default function GameRadar({ lg, g }: { lg: League; g: Game }) {
    const [s, setS] = useState<[Stats, Stats] | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => {
        let live = true;
        Promise.all([teamStats(lg, g.away.id), teamStats(lg, g.home.id)]).then((x) => live && setS(x)).catch((e) => live && setErr((e as Error).message));
        return () => { live = false; };
    }, [lg, g.away.id, g.home.id]);
    if (err) return <p className="pro-muted" role="status">Team stats couldn't be loaded ({err}).</p>;
    if (!s) return <p className="pro-muted" role="status"><span className="pro-spin" />Loading team stats…</p>;
    const sport = lg.path.split('/')[0];
    const axes = (AXES[sport] ?? []).filter((x) => Number.isFinite(s[0].v[x.key]) && Number.isFinite(s[1].v[x.key]));
    if (axes.length < 3) return <p className="pro-muted">The feed doesn't list enough season stats for both teams to compare them here.</p>;
    const [ca, cb] = pairColors({ color: g.away.color, alt: g.away.alt }, { color: g.home.color, alt: g.home.alt });
    return (
        <TeamRadar title={`${g.away.abbr} vs ${g.home.abbr} · season stats`} axes={axes} teams={TEAMS[lg.id]}
            a={{ abbr: g.away.abbr, name: g.away.name, color: ca, values: s[0].v, ranks: s[0].r }} b={{ abbr: g.home.abbr, name: g.home.name, color: cb, values: s[1].v, ranks: s[1].r }} />
    );
}
