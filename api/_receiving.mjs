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
