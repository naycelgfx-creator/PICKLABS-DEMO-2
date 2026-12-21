/*
 * Receiving zones from nflverse play-by-play (https://github.com/nflverse/nflverse-data, CC BY 4.0: credit "nflverse").
 * Pure helpers, shared by api/receiving.mjs and the tests: a streaming CSV reader and the zone tallies.
 *
 * A target is a pass attempt with a named receiver, an air-yards value and a pass direction (sacks, spikes and
 * two-point tries are left out). Depth comes from air yards, measured from the line of scrimmage:
 *   b  = behind the line (under 0)   0 = 0–9 yards   10 = 10–19 yards   20 = 20 or more
 * Direction comes from pass_location: l, m, r. That gives 12 zones such as "20-l" or "b-r".
 */
export const DEPTHS = ['20', '10', '0', 'b'];
export const SIDES = ['l', 'm', 'r'];
export const ZONES = DEPTHS.flatMap((d) => SIDES.map((s) => `${d}-${s}`));
const SIDE = { left: 'l', middle: 'm', right: 'r' };
// nflverse and ESPN spell two teams differently.
export const TEAM = (t) => (t === 'LA' ? 'LAR' : t === 'WAS' ? 'WSH' : t);

export function depthOf(air) { return air >= 20 ? '20' : air >= 10 ? '10' : air >= 0 ? '0' : 'b'; }

/** Streaming CSV reader (RFC 4180: quoted fields, "" inside quotes, line breaks inside quotes). Calls onRow(fields). */
export function csvReader(onRow) {
    let field = '', row = [], quoted = false, pendingQuote = false;
    const endField = () => { row.push(field); field = ''; };
    const endRow = () => { endField(); onRow(row); row = []; };
    return {
        push(chunk) {
            for (let i = 0; i < chunk.length; i++) {
                const ch = chunk[i];
                if (pendingQuote) {
                    pendingQuote = false;
                    if (ch === '"') { field += '"'; continue; } // "" inside quotes
                    quoted = false; // the quote closed the field
                }
                if (quoted) { if (ch === '"') pendingQuote = true; else field += ch; continue; }
                if (ch === '"' && field === '') quoted = true;
                else if (ch === ',') endField();
                else if (ch === '\n') endRow();
                else if (ch !== '\r') field += ch;
            }
        },
        end() { if (pendingQuote) { pendingQuote = false; quoted = false; } if (field !== '' || row.length) endRow(); },
    };
}

/** Tallies targets and catches by receiver, by defense and for the league, zone by zone. */
export function zoneTally() {
    const blank = () => Object.fromEntries(ZONES.map((z) => [z, [0, 0]]));
    const league = blank(), defenses = new Map(), receivers = new Map();
    let idx = null, lastGame = '', plays = 0;
    const NEED = ['play_type', 'pass_attempt', 'sack', 'qb_spike', 'two_point_attempt', 'receiver_player_id', 'receiver_player_name', 'air_yards', 'pass_location', 'complete_pass', 'posteam', 'defteam', 'game_id', 'game_date'];
    return {
        row(f) {
            if (!idx) { idx = Object.fromEntries(NEED.map((n) => [n, f.indexOf(n)])); const miss = NEED.filter((n) => idx[n] < 0); if (miss.length) throw new Error(`nflverse file is missing ${miss.join(', ')}`); return; }
            const g = (n) => f[idx[n]];
            if (g('play_type') !== 'pass' || g('pass_attempt') !== '1' || g('sack') === '1' || g('qb_spike') === '1' || g('two_point_attempt') === '1') return;
            const rid = g('receiver_player_id'), side = SIDE[g('pass_location')], air = Number(g('air_yards'));
            if (!rid || rid === 'NA' || !side || g('air_yards') === '' || g('air_yards') === 'NA' || !Number.isFinite(air)) return;
            const z = `${depthOf(air)}-${side}`, caught = g('complete_pass') === '1' ? 1 : 0;
            const def = TEAM(g('defteam')), off = TEAM(g('posteam')), date = g('game_date');
            plays++; if (date > lastGame) lastGame = date;
            league[z][0]++; league[z][1] += caught;
            let d = defenses.get(def); if (!d) defenses.set(def, (d = blank()));
            d[z][0]++; d[z][1] += caught;
            let r = receivers.get(rid);
            if (!r) receivers.set(rid, (r = { name: g('receiver_player_name'), team: off, lastDate: '', games: new Set(), z: blank() }));
            r.z[z][0]++; r.z[z][1] += caught; r.games.add(g('game_id'));
            if (date >= r.lastDate) { r.lastDate = date; r.team = off; }
        },
        /** espnOf maps an nflverse player id (gsis) to an ESPN athlete id; receivers without one are left out. */
        result(season, espnOf) {
            const players = {};
            for (const [gsis, r] of receivers) {
                const espn = espnOf.get(gsis); if (!espn) continue;
                players[espn] = { n: r.name, tm: r.team, g: r.games.size, z: r.z };
            }
            const defs = Object.fromEntries([...defenses].map(([t, z]) => [t, z]));
            return { season, source: 'nflverse play-by-play', license: 'CC BY 4.0', through: lastGame, targets: plays, zones: ZONES, league, defenses: defs, players };
        },
        receiverIds: () => new Set(receivers.keys()),
    };
}

/*
 * Matchup tallies from the same play-by-play: each player's line in each game, each offense's pass and run plays,
 * and (at result time) what each defense allowed, by position. Kneels, spikes and two-point tries are left out.
 * A pass play is a dropback (pass attempt or sack); a run is a rush attempt (QB scrambles count as runs, as in nflverse).
 */
const LINE = ['pyd', 'cmp', 'att', 'ptd', 'int', 'ra', 'ry', 'rtd', 'tg', 'rec', 'recyd', 'rectd'];
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export function gameTally() {
    const NEED = ['play_type', 'pass_attempt', 'rush_attempt', 'sack', 'qb_spike', 'qb_kneel', 'two_point_attempt', 'receiver_player_id', 'receiver_player_name', 'rusher_player_id', 'rusher_player_name',
        'passer_player_id', 'passer_player_name', 'posteam', 'defteam', 'game_id', 'game_date', 'passing_yards', 'rushing_yards', 'receiving_yards', 'complete_pass', 'pass_touchdown', 'rush_touchdown', 'interception'];
    let idx = null, lastGame = '';
    const games = new Map(), teams = new Map(), players = new Map(), sacks = new Map();
    const line = (id, name, gid, tm, opp) => {
        let p = players.get(id); if (!p) players.set(id, (p = { n: name, tm, last: '', games: new Map() }));
        let l = p.games.get(gid); if (!l) p.games.set(gid, (l = { tm, opp, s: Object.fromEntries(LINE.map((k) => [k, 0])) }));
        const d = games.get(gid).date; if (d >= p.last) { p.last = d; p.tm = tm; }
        return l.s;
    };
    return {
        row(f) {
            if (!idx) { idx = Object.fromEntries(NEED.map((n) => [n, f.indexOf(n)])); const miss = NEED.filter((n) => idx[n] < 0); if (miss.length) throw new Error(`nflverse file is missing ${miss.join(', ')}`); return; }
            const g = (n) => f[idx[n]], ok = (v) => v && v !== 'NA';
            if (g('two_point_attempt') === '1' || g('qb_spike') === '1' || g('qb_kneel') === '1') return;
            const off = ok(g('posteam')) ? TEAM(g('posteam')) : '', def = ok(g('defteam')) ? TEAM(g('defteam')) : '', gid = g('game_id'), date = g('game_date');
            if (!off || !def || !gid) return;
            if (!games.has(gid)) games.set(gid, { date, teams: new Set() });
            games.get(gid).teams.add(off); if (date > lastGame) lastGame = date;
            let t = teams.get(off); if (!t) teams.set(off, (t = { pass: 0, run: 0, games: new Set() }));
            t.games.add(gid);
            if (g('pass_attempt') === '1') {
                t.pass++;
                if (g('sack') === '1') { const k = `${def}|${gid}`; sacks.set(k, (sacks.get(k) ?? 0) + 1); return; }
                const done = g('complete_pass') === '1', td = g('pass_touchdown') === '1';
                if (ok(g('passer_player_id'))) {
                    const s = line(g('passer_player_id'), g('passer_player_name'), gid, off, def);
                    s.att++; if (done) s.cmp++; s.pyd += num(g('passing_yards')); if (td) s.ptd++; if (g('interception') === '1') s.int++;
                }
                if (ok(g('receiver_player_id'))) {
                    const s = line(g('receiver_player_id'), g('receiver_player_name'), gid, off, def);
                    s.tg++; if (done) s.rec++; s.recyd += num(g('receiving_yards')); if (td) s.rectd++;
                }
            } else if (g('rush_attempt') === '1') {
                t.run++;
                if (ok(g('rusher_player_id'))) {
                    const s = line(g('rusher_player_id'), g('rusher_player_name'), gid, off, def);
                    s.ra++; s.ry += num(g('rushing_yards')); if (g('rush_touchdown') === '1') s.rtd++;
                }
            }
        },
        ids: () => new Set(players.keys()),
        /** Everything a matchup screen needs, sliced on request. espnOf/posOf map nflverse ids to ESPN ids and positions. */
        result(season, espnOf, posOf) {
            const grp = (pos) => (pos === 'WR' || pos === 'TE' || pos === 'RB' || pos === 'QB' ? pos : pos === 'FB' || pos === 'HB' ? 'RB' : '');
            const P = [...players].map(([id, p]) => ({ id, espn: espnOf.get(id) ?? null, n: p.n, tm: p.tm, pos: grp(posOf.get(id) ?? ''), games: p.games }));
            // Per defense, per game: totals allowed, and by position.
            const allowed = new Map();
            const cell = (def, gid) => { let d = allowed.get(def); if (!d) allowed.set(def, (d = new Map())); let c = d.get(gid); if (!c) d.set(gid, (c = { all: Object.fromEntries(LINE.map((k) => [k, 0])), by: {}, sacks: sacks.get(`${def}|${gid}`) ?? 0 })); return c; };
            for (const p of P) for (const [gid, l] of p.games) {
                const c = cell(l.opp, gid);
                for (const k of LINE) c.all[k] += l.s[k];
                if (p.pos) { const b = (c.by[p.pos] ??= Object.fromEntries(LINE.map((k) => [k, 0]))); for (const k of LINE) b[k] += l.s[k]; }
            }
            for (const [k, n] of sacks) { const [def, gid] = k.split('|'); cell(def, gid).sacks = n; }
            return { season, through: lastGame, games, teams, players: P, allowed };
        },
    };
}
export const LINE_KEYS = LINE;

/** The matchup slice for one offense and one defense (small enough to send to a phone). */
export function matchupSlice(m, off, def, lastN = 10) {
    const sum = (rows) => { const o = Object.fromEntries(LINE.map((k) => [k, 0])); for (const r of rows) for (const k of LINE) o[k] += r[k]; return o; };
    // Defense table: per-game averages allowed, overall and by position, for every team (for ranks).
    const defense = {};
    for (const [team, gs] of m.allowed) {
        const cells = [...gs.values()], g = cells.length;
        const per = (o) => Object.fromEntries(LINE.map((k) => [k, Math.round((o[k] / g) * 100) / 100]));
        const by = {}; for (const pos of ['QB', 'RB', 'WR', 'TE']) by[pos] = per(sum(cells.map((c) => c.by[pos] ?? Object.fromEntries(LINE.map((k) => [k, 0])))));
        defense[team] = { g, all: per(sum(cells.map((c) => c.all))), sacks: Math.round((cells.reduce((t, c) => t + c.sacks, 0) / g) * 100) / 100, by };
    }
    // Offense usage: team pass/run plays and each player's carries and targets.
    const t = m.teams.get(off);
    const usage = t ? {
        team: off, g: t.games.size, pass: t.pass, run: t.run,
        players: m.players.filter((p) => [...p.games.values()].some((l) => l.tm === off)).map((p) => {
            const mine = [...p.games.values()].filter((l) => l.tm === off).map((l) => l.s), s = sum(mine);
            return { id: p.espn, n: p.n, pos: p.pos, g: mine.length, ra: s.ra, ry: s.ry, tg: s.tg, rec: s.rec, recyd: s.recyd };
        }).filter((p) => p.ra || p.tg).sort((a, b) => b.ra + b.tg - (a.ra + a.tg)),
    } : null;
    // The defense's last N games: every opposing player's line, with that player's own season per-game average.
    const dg = [...(m.allowed.get(def)?.keys() ?? [])].sort((a, b) => m.games.get(b).date.localeCompare(m.games.get(a).date)).slice(0, lastN);
    const vs = [];
    for (const p of m.players) for (const gid of dg) {
        const l = p.games.get(gid); if (!l || l.opp !== def) continue;
        if (!(l.s.att || l.s.ra || l.s.tg)) continue;
        const all = [...p.games.values()].map((x) => x.s), n = all.length, tot = sum(all);
        vs.push({ id: p.espn, n: p.n, pos: p.pos, tm: l.tm, gid, date: m.games.get(gid).date, s: l.s, avg: Object.fromEntries(LINE.map((k) => [k, Math.round((tot[k] / n) * 100) / 100])), gp: n });
    }
    return { season: m.season, through: m.through, source: 'nflverse play-by-play', license: 'CC BY 4.0', off, def, usage, defense, vs, vsGames: dg.length };
}
