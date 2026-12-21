/*
 * GET /api/receiving?season=2026 → targets and catches by zone for every NFL receiver, every defense and the league,
 * built from nflverse play-by-play (CC BY 4.0, credited on the chart).
 * GET /api/receiving?view=matchup&off=CHI&def=GB&season=2026 → that offense's pass/run split and each player's carries
 * and targets, what every defense allows per game (overall and by position, for ranks), and every opposing player's
 * line in the defense's last 10 games with that player's own season average. The files are large, so the result is kept
 * in memory for 6 hours and cached by the CDN for 6 hours (served stale for up to a day while it refreshes).
 */
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { csvReader, zoneTally, gameTally, matchupSlice } from './_receiving.mjs';

const BASE = 'https://github.com/nflverse/nflverse-data/releases/download';
const KEEP_MS = 6 * 3600e3;
const memo = new Map(); // season -> { at, data } | { at, pending }

async function readCsv(url, gz, onRow) {
    const r = await fetch(url, { signal: AbortSignal.timeout(90_000) });
    if (!r.ok || !r.body) throw new Error(`nflverse answered ${r.status}`);
    let s = Readable.fromWeb(r.body); if (gz) s = s.pipe(createGunzip());
    s.setEncoding('utf8');
    const csv = csvReader(onRow);
    for await (const chunk of s) csv.push(chunk);
    csv.end();
}

async function build(season) {
    const t = zoneTally(), m = gameTally();
    await readCsv(`${BASE}/pbp/play_by_play_${season}.csv.gz`, true, (f) => { t.row(f); m.row(f); });
    const want = new Set([...t.receiverIds(), ...m.ids()]), espnOf = new Map(), posOf = new Map();
    let gi = -1, ei = -1, pi = -1;
    await readCsv(`${BASE}/players/players.csv`, false, (f) => {
        if (gi < 0) { gi = f.indexOf('gsis_id'); ei = f.indexOf('espn_id'); pi = f.indexOf('position'); if (gi < 0 || ei < 0 || pi < 0) throw new Error('nflverse player list changed'); return; }
        const g = f[gi], e = f[ei];
        if (!want.has(g)) return;
        if (/^\d{1,12}$/.test(e)) espnOf.set(g, e);
        if (f[pi] && f[pi] !== 'NA') posOf.set(g, f[pi]);
    });
    return { zones: t.result(season, espnOf), matchup: m.result(season, espnOf, posOf) };
}

export default async function handler(req, res) {
    const now = new Date(), latest = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1; // the season starts in September
    const season = Number(req.query.season ?? latest);
    if (req.method !== 'GET' || !Number.isInteger(season) || season < 2016 || season > latest) return res.status(400).json({ error: 'Pick a season from 2016 to ' + latest + '.' });
    res.setHeader('Access-Control-Allow-Origin', '*'); // public numbers; the iPhone app reads them too
    try {
        let m = memo.get(season);
        if (!m || Date.now() - m.at > KEEP_MS) {
            const pending = build(season);
            m = { at: Date.now(), pending }; memo.set(season, m);
            try { m.data = await pending; } catch (e) { memo.delete(season); throw e; }
        } else if (!m.data) m.data = await m.pending;
        res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=21600, stale-while-revalidate=86400');
        if (req.query.view === 'matchup') {
            const team = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
            const off = team(req.query.off), def = team(req.query.def);
            if (!off || !def) return res.status(400).json({ error: 'Pass off and def team abbreviations.' });
            return res.status(200).json(matchupSlice(m.data.matchup, off, def));
        }
        return res.status(200).json(m.data.zones);
    } catch {
        return res.status(502).json({ error: 'The NFL play-by-play data is unavailable right now.' });
    }
}
