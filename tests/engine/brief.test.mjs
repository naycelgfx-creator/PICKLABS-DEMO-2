// Checks from the free-research brief: the Sharp Gamelines preset, the fair-price explanation, CSV imports and safe exports.
// All prices here are made up for the tests only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-brief-${process.pid}.mjs`);
await build({ stdin: { contents: "export * from './src/components/pro/engine/math.ts'; export * from './src/components/pro/engine/scan.ts'; export * from './src/components/pro/engine/presets.ts'; export * from './src/components/pro/engine/csv.ts'; export * from './src/components/pro/engine/identity.ts'; export * from './src/components/pro/engine/splits.ts'; export * from './src/components/pro/engine/predict.ts';", resolveDir: process.cwd(), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const E = await import(pathToFileURL(out).href);
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const NOW = Date.parse('2026-12-20T20:00:00Z'); const ago = (m) => new Date(NOW - m * 60000).toISOString();
const inH = (h) => new Date(NOW + h * 3600e3).toISOString();
const book = (key, a, b, age = 1, mk = 'h2h') => ({ key, title: key.toUpperCase(), markets: [{ key: mk, last_update: ago(age), outcomes: [{ name: 'East', price: a }, { name: 'West', price: b }] }] });
const event = (books, start = inH(3)) => ({ id: 'e1', sport_key: 'basketball_nba', sport_title: 'NBA', commence_time: start, home_team: 'West', away_team: 'East', bookmakers: books });
const sharp = { ...E.DEFAULT_SETTINGS, ...E.SHARP_GAMELINES.settings };

/* ---------- Acceptance numbers ---------- */
test('a 6-hit, 3-miss, 1-push sample is 66.67% over 9 decisions', () => {
    const r = E.hitRate([25, 25, 25, 25, 25, 25, 10, 10, 10, 20], 20, 'over');
    assert.equal(r.hits, 6); assert.equal(r.misses, 3); assert.equal(r.pushes, 1); assert.equal(r.n, 9); near(r.pct, 6 / 9, 1e-12);
});

/* ---------- Sharp Gamelines ---------- */
test('Sharp Gamelines preset is exactly as supplied', () => {
    const p = E.SHARP_GAMELINES;
    assert.deepEqual(p.settings, { fair: 'consensus', method: 'average', weights: { ps3838: 50, circa: 50, bookmaker: 50 }, required: [], minFairBooks: 1 });
    assert.equal(p.filter.minEv, 1); assert.equal(p.filter.maxVig, 8); assert.equal(p.filter.maxVar, 3);
    assert.equal(p.filter.fairLo, -300); assert.equal(p.filter.fairHi, 200); assert.equal(p.filter.betType, 'games'); assert.equal(p.filter.when, 'next24'); assert.equal(p.filter.kx, 0.5);
    assert.deepEqual(p.sports, ['baseball_mlb', 'americanfootball_nfl', 'basketball_nba', 'icehockey_nhl']);
    assert.doesNotThrow(() => E.parsePreset(JSON.parse(JSON.stringify(p))));
});
test('Sharp Gamelines: three qualifying references count one third each; target book excluded', () => {
    const e = event([book('ps3838', 1.9, 1.95), book('circa', 1.88, 1.97), book('bookmaker', 1.91, 1.93), book('fanduel', 2.2, 1.7)]);
    const x = E.explainLine(e, { marketKey: 'h2h', side: 'East', bookKey: 'fanduel' }, sharp, NOW);
    assert.equal(x.eligible, 3); assert.equal(x.problem, null);
    for (const k of ['ps3838', 'circa', 'bookmaker']) near(x.entries.find((r) => r.book === k).effective, 1 / 3, 1e-12);
    const t = x.entries.find((r) => r.book === 'fanduel'); assert.equal(t.status, 'target'); assert.equal(t.effective, 0);
});
test('Sharp Gamelines: one reference is enough, and it then counts fully', () => {
    const e = event([book('circa', 1.9, 1.95), book('fanduel', 2.2, 1.7)]);
    const x = E.explainLine(e, { marketKey: 'h2h', side: 'East', bookKey: 'fanduel' }, sharp, NOW);
    assert.equal(x.eligible, 1); near(x.entries.find((r) => r.book === 'circa').effective, 1, 1e-12);
});
test('No reference book: no fair price, explained, nothing substituted', () => {
    const e = event([book('draftkings', 1.9, 1.95), book('fanduel', 2.2, 1.7)]);
    const x = E.explainLine(e, { marketKey: 'h2h', side: 'East', bookKey: 'fanduel' }, sharp, NOW);
    assert.equal(x.fair, null); assert.equal(x.eligible, 0); assert.match(x.problem, /No reference book/);
    assert.equal(x.entries.find((r) => r.book === 'draftkings').status, 'zero');
    assert.equal(E.evScan([e], sharp, NOW).length, 0);
});
test('stale and one-sided reference prices are left out, with the reason', () => {
    const one = { key: 'bookmaker', title: 'BookMaker', markets: [{ key: 'h2h', last_update: ago(1), outcomes: [{ name: 'East', price: 1.9 }] }] };
    const e = event([book('ps3838', 1.9, 1.95, 90), one, book('circa', 1.9, 1.95), book('fanduel', 2.2, 1.7)]);
    const x = E.explainLine(e, { marketKey: 'h2h', side: 'East', bookKey: 'fanduel' }, sharp, NOW);
    assert.equal(x.entries.find((r) => r.book === 'ps3838').status, 'stale');
    assert.equal(x.entries.find((r) => r.book === 'bookmaker').status, 'incomplete');
    assert.equal(x.eligible, 1);
});
test('Sharp Gamelines filter keeps game lines in the next 24 hours inside the fair range', () => {
    const e = event([book('ps3838', 1.9, 1.95), book('circa', 1.88, 1.97), book('bookmaker', 1.91, 1.93), book('fanduel', 2.2, 1.7)]);
    const rows = E.evScan([e], sharp, NOW);
    assert.ok(rows.length >= 1);
    assert.equal(E.filterEv(rows, E.SHARP_GAMELINES.filter, NOW).length, rows.filter((r) => r.ev >= 1 && r.vig <= 8 && r.variation <= 3).length);
    assert.equal(E.filterEv(E.evScan([event(e.bookmakers, inH(30))], sharp, NOW), E.SHARP_GAMELINES.filter, NOW).length, 0, 'more than 24 hours away');
    assert.equal(E.filterEv(rows.map((r) => ({ ...r, player: 'Someone' })), E.SHARP_GAMELINES.filter, NOW).length, 0, 'props are excluded');
    assert.equal(E.filterEv(rows.map((r) => ({ ...r, fairOdds: 5 })), E.SHARP_GAMELINES.filter, NOW).length, 0, 'fair odds above +200');
});
test('malformed presets are rejected', () => {
    assert.throws(() => E.parsePreset({ version: 2, name: 'x', filter: {} }), /version/);
    assert.throws(() => E.parsePreset({ version: 1, name: '', filter: {} }), /name/);
    assert.throws(() => E.parsePreset({ version: 1, name: 'x', filter: { minEv: 'lots' } }), /minEv/);
    assert.throws(() => E.parsePreset({ version: 1, name: 'x', filter: { fairLo: 200, fairHi: -300 } }), /lowest/);
    assert.throws(() => E.parsePreset({ version: 1, name: 'x', filter: {}, settings: { method: 'magic' } }), /method/);
    assert.throws(() => E.parsePreset({ version: 1, name: 'x', filter: {}, settings: { weights: { pinnacle: 500 } } }), /0–100/);
});

/* ---------- CSV import ---------- */
const H = E.CSV_COLUMNS.join(',');
const r = (o) => E.CSV_COLUMNS.map((c) => o[c] ?? '').join(',');
const base = { event_id: 'g1', start_utc: '2026-12-21T00:30:00Z', sport: 'basketball_nba', league: 'NBA', market: 'h2h', period: 'game', settlement_rule: 'incl_ot', book: 'Book A', observed_utc: '2026-12-20T19:50:00Z' };
test('CSV: full sets are accepted, incomplete and bad rows rejected with reasons', () => {
    const text = [H,
        r({ ...base, outcome: 'East', decimal_odds: '2.00' }), r({ ...base, outcome: 'West', decimal_odds: '1.85' }),
        r({ ...base, book: 'Book B', outcome: 'East', decimal_odds: '1.95' }),                         // other side missing
        r({ ...base, market: 'totals', line: '220.5', outcome: 'over', decimal_odds: '1.9' }), r({ ...base, market: 'totals', line: '220.5', outcome: 'Under', decimal_odds: '1.9' }),
        r({ ...base, outcome: 'East', decimal_odds: '0.9', book: 'Book C' }),                          // bad odds
        r({ ...base, outcome: 'East', decimal_odds: '2.0', observed_utc: '2027-01-01T00:00:00Z', book: 'Book D' }), // future
        r({ ...base, period: '1h', outcome: 'East', decimal_odds: '2.0', book: 'Book E' }),            // period
        r({ ...base, outcome: 'East', decimal_odds: '2.05' }),                                         // duplicate of row 2 (same time): older kept
    ].join('\n');
    const res = E.validate(text, NOW);
    assert.equal(res.accepted.length, 4);
    const why = (n) => res.rejected.find((x) => x.n === n)?.reason ?? '';
    assert.match(why(4), /both|every team/i); assert.match(why(7), /above 1\.00/); assert.match(why(8), /future/); assert.match(why(9), /full-game/); assert.match(why(10), /Duplicate/);
    const ev = res.events[0]; assert.equal(ev.id, 'import:g1'); assert.equal(ev.bookmakers.length, 1);
    assert.equal(ev.bookmakers[0].markets.find((m) => m.key === 'totals').outcomes[0].name, 'Over');
});
test('CSV: missing columns, mixed settlement rules and one-sided spreads are refused', () => {
    assert.throws(() => E.validate('event_id,book\n1,a', NOW), /missing these columns/);
    const t = [H,
        r({ ...base, market: 'spreads', line: '-3.5', outcome: 'East', decimal_odds: '1.9' }), r({ ...base, market: 'spreads', line: '-3.5', outcome: 'West', decimal_odds: '1.9' }),
        r({ ...base, book: 'Book B', settlement_rule: 'reg_time', outcome: 'East', decimal_odds: '2.0' }), r({ ...base, book: 'Book B', outcome: 'West', decimal_odds: '1.8' }),
    ].join('\n');
    const res = E.validate(t, NOW);
    assert.equal(res.accepted.length, 0);
    assert.ok(res.rejected.some((x) => /opposite numbers/.test(x.reason)));
    assert.ok(res.rejected.some((x) => /Settlement rule/.test(x.reason)));
});
test('CSV parser handles quotes, commas and line breaks inside values', () => {
    assert.deepEqual(E.parseCsv('a,b\r\n"x, y","say ""hi""\nthere"\n'), [['a', 'b'], ['x, y', 'say "hi"\nthere']]);
    assert.throws(() => E.parseCsv('a\n"open'), /quoted/);
});
test('CSV exports never start a cell with a formula', () => {
    assert.equal(E.safeCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
    assert.equal(E.safeCell('+1+1'), "'+1+1"); assert.equal(E.safeCell('@SUM(A1)'), "'@SUM(A1)");
    assert.equal(E.safeCell('-110'), '-110'); assert.equal(E.safeCell(-3.5), '-3.5');
    assert.equal(E.templateCsv().trim(), [...E.CSV_COLUMNS, ...E.CSV_OPTIONAL].join(','));
});
test('imported snapshot prices run through the same engine', () => {
    const rows = [H,
        ...['Book A', 'Pinnacle'].flatMap((b, i) => [r({ ...base, book: b, outcome: 'East', decimal_odds: i ? '1.80' : '2.20' }), r({ ...base, book: b, outcome: 'West', decimal_odds: i ? '2.10' : '1.70' })]),
    ].join('\n');
    const { events } = E.validate(rows, NOW);
    const ev = E.evScan(events, { ...E.DEFAULT_SETTINGS, weights: { pinnacle: 50 }, staleMin: 30 }, Date.parse('2026-12-20T19:55:00Z'));
    const east = ev.find((x) => x.side === 'East' && x.bookKey === 'booka');
    assert.ok(east, 'East at Book A is +EV against the Pinnacle reference');
    const pin = E.devig([1.8, 2.1], 'average').probs[0]; near(east.fairProb, pin, 1e-12); near(east.ev, (pin * 2.2 - 1) * 100, 1e-9);
});

/* ---------- Player splits ---------- */
const g = (date, atVs, opp, min) => ({ date: `${date}T00:00Z`, atVs, opp, s: { minutes: min, points: 20 } });
const log = [g('2026-12-01', 'vs', 'BOS', 34), g('2026-12-02', '@', 'NYK', 12), g('2026-12-05', '@', 'BOS', 30), g('2026-12-07', 'vs', 'MIA', 28)];
test('splits: home/away, minutes, rest, opponent and dates', () => {
    assert.equal(E.applySplit(log, { ...E.NO_FILTER, where: 'home' }).length, 2);
    assert.equal(E.applySplit(log, { ...E.NO_FILTER, where: 'away' }).length, 2);
    assert.equal(E.applySplit(log, { ...E.NO_FILTER, minMinutes: 25 }).length, 3);
    assert.deepEqual(E.applySplit(log, { ...E.NO_FILTER, rest: 'b2b' }).map((x) => x.opp), ['NYK']);
    assert.deepEqual(E.applySplit(log, { ...E.NO_FILTER, rest: '1' }).map((x) => x.opp), ['MIA']);
    assert.deepEqual(E.applySplit(log, { ...E.NO_FILTER, rest: '2+' }).map((x) => x.opp), ['BOS']);
    assert.equal(E.applySplit(log, { ...E.NO_FILTER, opp: 'BOS' }).length, 2);
    assert.equal(E.applySplit(log, { ...E.NO_FILTER, from: '2026-12-02', to: '2026-12-05' }).length, 2);
    assert.deepEqual(E.describeSplit({ ...E.NO_FILTER, where: 'home', minMinutes: 20 }), ['Home games', '20+ minutes']);
});
test('splits: a minutes filter never keeps games without minutes recorded', () => {
    assert.equal(E.applySplit([{ date: '2026-12-01T00:00Z', atVs: 'vs', opp: 'X', s: { points: 9 } }], { ...E.NO_FILTER, minMinutes: 1 }).length, 0);
    assert.equal(E.minutesOf({ points: 3 }), null);
});

/* ---------- Prediction check ---------- */
const day = (i) => new Date(Date.UTC(2026, 9, 1) + i * 86400e3).toISOString();
test('Brier and log loss match hand-worked values', () => {
    const r = E.scoreProbabilities([{ p: 0.8, y: 1 }, { p: 0.6, y: 0 }]);
    near(r.brier, (0.04 + 0.36) / 2, 1e-12); near(r.logLoss, -(Math.log(0.8) + Math.log(0.4)) / 2, 1e-12);
    near(E.scoreProbabilities([{ p: 0.5, y: 1 }, { p: 0.5, y: 0 }]).brier, 0.25, 1e-12);
});
test('walk-forward never uses the game being predicted', () => {
    // A player who always scores 10, then 40 once at the end: the last check must still have predicted from the 10s.
    const h = Array.from({ length: 31 }, (_, i) => ({ date: day(i), value: i === 30 ? 40 : 10 }));
    const r = E.predictProp(h, 20.5);
    assert.equal(r.tests, 21); assert.equal(r.verdict, 'no-better'); // every earlier forecast was a low over chance; the last game proves it wrong
    // Independent check: with n earlier games all under, the over chance is 1 / (W + 2), W = sum of weights 2^(-k/8), k < min(n, 20).
    const p = (n) => 1 / (Array.from({ length: Math.min(n, 20) }, (_, k) => 2 ** (-k / 8)).reduce((a, b) => a + b, 0) + 2);
    let sum = 0; for (let n = 10; n < 30; n++) sum += p(n) ** 2; sum += (1 - p(30)) ** 2;
    near(r.model.brier, sum / 21, 1e-12);
});
test('too few checks says insufficient evidence; pushes are skipped', () => {
    const h = Array.from({ length: 25 }, (_, i) => ({ date: day(i), value: i % 2 ? 22 : 20 }));
    const r = E.predictProp(h, 20);
    assert.equal(r.verdict, 'insufficient'); assert.ok(r.tests < 20);
    assert.equal(E.predictProp(h.slice(0, 4), 20), null);
});
test('calibration buckets count forecasts and outcomes', () => {
    const c = E.calibration([{ p: 0.65, y: 1 }, { p: 0.62, y: 0 }, { p: 0.3, y: 0 }]);
    const b = c.find((x) => x.lo === 0.6); assert.equal(b.n, 2); near(b.actual, 0.5, 1e-12); near(b.predicted, 0.635, 1e-12);
});
