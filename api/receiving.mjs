/*
 * GET /api/receiving?season=2026 → targets and catches by zone for every NFL receiver, every defense and the league,
 * built from nflverse play-by-play (CC BY 4.0, credited on the chart). The files are large, so the result is kept
 * in memory for 6 hours and cached by the CDN for 6 hours (served stale for up to a day while it refreshes).
 */
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { csvReader, zoneTally } from './_receiving.mjs';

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
    const t = zoneTally();
    await readCsv(`${BASE}/pbp/play_by_play_${season}.csv.gz`, true, (f) => t.row(f));
    const want = t.receiverIds(), espnOf = new Map();
    let gi = -1, ei = -1;
    await readCsv(`${BASE}/players/players.csv`, false, (f) => {
        if (gi < 0) { gi = f.indexOf('gsis_id'); ei = f.indexOf('espn_id'); if (gi < 0 || ei < 0) throw new Error('nflverse player list changed'); return; }
        const g = f[gi], e = f[ei];
        if (want.has(g) && /^\d{1,12}$/.test(e)) espnOf.set(g, e);
    });
    return t.result(season, espnOf);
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
        return res.status(200).json(m.data);
    } catch {
        return res.status(502).json({ error: 'The NFL play-by-play data is unavailable right now.' });
    }
}
