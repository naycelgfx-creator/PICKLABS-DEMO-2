// Publishes PickLabs' real pick record to the website.
// Usage: node scripts/publish-record.mjs <pick-record.json> [<another pick-record.json> …]
// Reads the record the PickLabs app keeps (each day's Daily Top Picks, locked when the first game started and graded
// from final scores). Only locked days are published; picks not yet graded stay "pending". Nothing is added or changed.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) { console.error('Give the path of at least one pick-record.json'); process.exit(1); }
const days = new Map();
const graded = (d) => [...(d.teams ?? []), ...Object.values(d.players ?? {}).flat()].filter((p) => p.result).length;
for (const f of files) {
    const s = JSON.parse(readFileSync(f, 'utf8'));
    for (const [day, d] of Object.entries(s.days ?? {})) { const cur = days.get(day); if (!cur || graded(d) > graded(cur)) days.set(day, d); }
}
const RESULTS = new Set(['win', 'loss', 'push', 'void']);
const clean = (r) => (RESULTS.has(r) ? r : null);
const out = [...days.values()].sort((a, b) => b.day.localeCompare(a.day)).map((d) => ({
    day: d.day, lockedAt: d.lockedAt,
    teams: (d.teams ?? []).map((t) => ({ league: t.leagueId ?? null, pick: t.pick, pickAbbr: t.pickAbbr ?? null, pickLogo: t.pickLogo ?? null, opp: t.opp ?? null, oppLogo: t.oppLogo ?? null, home: !!t.atHome, prob: typeof t.prob === 'number' ? t.prob : null, start: t.start ?? null, result: clean(t.result), actual: t.actual ?? null })),
    players: Object.entries(d.players ?? {}).flatMap(([stat, list]) => (list ?? []).map((p) => ({ stat: p.stat ?? stat, name: p.name, team: p.team ?? null, teamLogo: p.teamLogo ?? null, headshot: p.headshot ?? null, opp: p.opp ?? null, line: p.hitRate?.line ?? null, projection: typeof p.projection === 'number' ? p.projection : null, start: p.start ?? null, result: clean(p.result), actual: p.actual ?? null }))),
}));
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/pick-record.json', JSON.stringify({ publishedAt: new Date().toISOString(), source: 'PickLabs app pick record', days: out }));
const all = out.flatMap((d) => [...d.teams, ...d.players]);
const n = (r) => all.filter((p) => p.result === r).length;
console.log(`Published ${out.length} days, ${all.length} picks: ${n('win')}-${n('loss')}-${n('push')} (void ${n('void')}, pending ${all.filter((p) => !p.result).length}).`);
