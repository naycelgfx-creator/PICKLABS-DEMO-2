// Import center: Excel without a library, JSON, quick entry in American odds, 3-way moneylines, screenshot findings
// (personal lines dropped, unsure numbers never used) and adding one import to another.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
const out = join(tmpdir(), `pl-imp-${process.pid}.mjs`);
await build({ stdin: { contents: "export * from './src/components/pro/engine/importers.ts'; export { validate } from './src/components/pro/engine/csv.ts'; export { arbScan, evScan, DEFAULT_SETTINGS } from './src/components/pro/engine/scan.ts';", resolveDir: process.cwd(), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const I = await import(pathToFileURL(out).href);
const NOW = new Date('2026-12-21T15:00:00Z');

/** A minimal .xlsx: workbook, rels, shared strings and one sheet, stored deflated like Excel does. */
function xlsx(rows) {
    const strings = [], si = (s) => { let i = strings.indexOf(s); if (i < 0) { i = strings.length; strings.push(s); } return i; };
    const col = (i) => String.fromCharCode(65 + i);
    const sheet = `<worksheet><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => typeof v === 'number' ? `<c r="${col(ci)}${ri + 1}"><v>${v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="s"><v>${si(v)}</v></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
    const files = { 'xl/workbook.xml': '<workbook><sheets><sheet name="Prices" sheetId="1" r:id="rId1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/sharedStrings.xml': `<sst>${strings.map((s) => `<si><t>${s.replace(/&/g, '&amp;')}</t></si>`).join('')}</sst>`, 'xl/worksheets/sheet1.xml': sheet };
    const locals = [], cens = []; let off = 0;
    for (const [name, text] of Object.entries(files)) {
        const nb = Buffer.from(name), raw = Buffer.from(text), data = deflateRawSync(raw);
        const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
        const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
        locals.push(lh, nb, data); cens.push(ch, nb); off += 30 + nb.length + data.length;
    }
    const cen = Buffer.concat(cens), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(cens.length / 2, 8); end.writeUInt16LE(cens.length / 2, 10); end.writeUInt32LE(cen.length, 12); end.writeUInt32LE(off, 16);
    const b = Buffer.concat([...locals, cen, end]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const HEAD = ['event_id', 'start_utc', 'sport', 'league', 'participant_id', 'market', 'period', 'settlement_rule', 'line', 'outcome', 'book', 'decimal_odds', 'observed_utc'];
const row = (book, team, odds) => ['e1', '2026-12-22T01:15:00Z', 'americanfootball_nfl', 'NFL', '', 'h2h', 'game', '', '', team, book, odds, 46012.5]; // 46012.5 = 2025-12-21 12:00 UTC as an Excel date

test('Excel: shared strings, numbers and Excel dates come through and pass the checks', async () => {
    const rows = await I.readXlsx(xlsx([HEAD, row('DraftKings', 'Chiefs', 1.17), row('DraftKings', 'Patriots', 5.5), row('Pinnacle', 'Chiefs', 1.19), row('Pinnacle', 'Patriots', 5.1)]));
    assert.deepEqual(rows[0], HEAD);
    assert.equal(rows[1][12], '2025-12-21T12:00:00Z');
    const r = I.validate(I.rowsToCsv(rows), NOW.getTime());
    assert.equal(r.accepted.length, 4); assert.equal(r.rejected.length, 0);
});

test('Excel: a file that is not a zip is refused with a plain reason', async () => {
    await assert.rejects(() => I.readXlsx(new TextEncoder().encode('not a spreadsheet').buffer), /valid Excel/);
});

test('JSON rows use the template names; anything else is refused', () => {
    const csv = I.jsonToCsv(JSON.stringify([{ event_id: 'e1', start_utc: '2026-12-22T01:15:00Z', sport: 'x', league: 'NFL', market: 'h2h', period: 'game', outcome: 'Chiefs', book: 'DK', decimal_odds: 1.2, observed_utc: '2026-12-21T12:00:00Z' }]));
    assert.match(csv.split('\r\n')[1], /^e1,2026-12-22T01:15:00Z,x,NFL,,h2h,game,,,Chiefs,DK,1.2,2026-12-21T12:00:00Z/);
    assert.throws(() => I.jsonToCsv('{"a":1}'), /list of price rows/);
    assert.throws(() => I.jsonToCsv('nope'), /valid JSON/);
});

test('American odds: -110, +145 and EVEN convert; anything else is refused', () => {
    assert.ok(Math.abs(I.parseAmerican('-110') - 1.909090909) < 1e-6); assert.equal(I.parseAmerican('+145'), 2.45); assert.equal(I.parseAmerican('EVEN'), 2);
    for (const bad of ['-99', '110.5', '', 'abc', '+5']) assert.equal(I.parseAmerican(bad), null, bad);
});

const quick = (o) => ({ league: 'NFL', away: 'Patriots', home: 'Chiefs', start: '2026-12-22T01:15:00Z', market: 'h2h', line: '', player: '', stat: 'player_points', rule: '', books: [], ...o });
test('Quick entry: a moneyline at two books becomes four checked prices', () => {
    const r = I.validate(I.quickToCsv(quick({ books: [{ book: 'DraftKings', a: '+450', b: '-610', draw: '' }, { book: 'Pinnacle', a: '+420', b: '-520', draw: '' }] }), NOW), NOW.getTime());
    assert.equal(r.accepted.length, 4); assert.equal(r.events.length, 1);
    assert.equal(r.events[0].home_team, 'Chiefs');
});
test('Quick entry: a wrong price or missing book name is refused, never guessed', () => {
    assert.throws(() => I.quickToCsv(quick({ books: [{ book: 'DK', a: '+45', b: '-610', draw: '' }] }), NOW), /isn't American odds/);
    assert.throws(() => I.quickToCsv(quick({ books: [{ book: '', a: '+450', b: '-610', draw: '' }] }), NOW), /sportsbook's name/);
    assert.throws(() => I.quickToCsv(quick({ market: 'totals', books: [{ book: 'DK', a: '-110', b: '-110', draw: '' }] }), NOW), /Type the line/);
});
test('Quick entry: spread sides get opposite numbers; a player prop needs the player', () => {
    const r = I.validate(I.quickToCsv(quick({ market: 'spreads', line: '+10.5', books: [{ book: 'DK', a: '-109', b: '-110', draw: '' }] }), NOW), NOW.getTime());
    assert.deepEqual(r.accepted.map((x) => x.line).sort(), [-10.5, 10.5]);
    assert.throws(() => I.quickToCsv(quick({ market: 'prop', line: '272.5', books: [{ book: 'DK', a: '-110', b: '-110', draw: '' }] }), NOW), /player's name/);
});

test('A moneyline with a draw is a three-way market, and a real three-way arbitrage is found', () => {
    const q = quick({ league: 'EPL', away: 'Arsenal', home: 'Chelsea', market: 'h2h3', books: [{ book: 'BookA', a: '+250', b: '+150', draw: '+290' }, { book: 'BookB', a: '+215', b: '+190', draw: '+220' }, { book: 'BookC', a: '+200', b: '+140', draw: '+300' }] });
    const r = I.validate(I.quickToCsv(q, NOW), NOW.getTime());
    assert.equal(r.events[0].bookmakers[0].markets[0].key, 'h2h_3_way');
    // Best prices 3.50 / 2.90 / 4.00: 1/3.5 + 1/2.9 + 1/4 = 0.8805 < 1, so an arbitrage exists.
    const arb = I.arbScan(r.events, { ...I.DEFAULT_SETTINGS, staleMin: 0, myBooks: null, commission: {} }, 100, 0, NOW.getTime());
    assert.equal(arb.length, 1); assert.equal(arb[0].legs.length, 3);
    assert.ok(arb[0].profitPct > 13 && arb[0].profitPct < 14, `profit ${arb[0].profitPct}`);
});

const line = (text, confidence = 95) => ({ text, confidence, words: text.split(/\s+/).map((w) => ({ text: w, confidence })) });
test('Screenshot findings: books, teams, lines and odds are found; account and money lines are dropped', () => {
    const f = I.readFindings([line('DraftKings Sportsbook'), line('Patriots +10.5 -109'), line('Chiefs -10.5 -110'), line('Over 37.5 -101'), line('Balance $1,240.55'), line('john@example.com'), line('Mon 8:15 PM')]);
    assert.deepEqual(f.books.map((x) => x.value), ['DraftKings']);
    assert.deepEqual(f.teams.map((x) => x.value).sort(), ['Chiefs', 'Patriots']);
    assert.deepEqual(f.odds.map((x) => x.value), ['-109', '-110', '-101']);
    assert.ok(f.lines.some((x) => x.value === 'Over 37.5'));
    assert.equal(f.dropped, 2);
    assert.ok(!JSON.stringify(f).includes('1,240') && !JSON.stringify(f).includes('john@'));
});
test('Screenshot findings: a number the reader is unsure of is flagged and never drafted', () => {
    const f = I.readFindings([{ text: 'Chiefs -150', confidence: 90, words: [{ text: 'Chiefs', confidence: 95 }, { text: '-150', confidence: 61 }] }, line('Patriots +130')]);
    assert.equal(f.odds.find((x) => x.value === '-150').sure, false);
    const d = I.draftFromFindings(f, quick({ books: [{ book: '', a: '', b: '', draw: '' }] }));
    assert.equal(d.books[0].a, '+130'); assert.equal(d.books[0].b, '', 'the unsure -150 is left empty for the person to type');
});

test('Adding one import to another keeps both books and replaces a book\'s older copy of the same market', () => {
    const a = I.validate(I.quickToCsv(quick({ books: [{ book: 'DraftKings', a: '+450', b: '-610', draw: '' }] }), NOW), NOW.getTime()).events;
    const b = I.validate(I.quickToCsv(quick({ books: [{ book: 'Pinnacle', a: '+420', b: '-520', draw: '' }, { book: 'DraftKings', a: '+460', b: '-620', draw: '' }] }), NOW), NOW.getTime()).events;
    const m = I.mergeEvents(a, b);
    assert.equal(m.length, 1); assert.equal(m[0].bookmakers.length, 2);
    const dk = m[0].bookmakers.find((x) => x.key === 'draftkings');
    assert.equal(dk.markets.length, 1); assert.equal(dk.markets[0].outcomes.find((o) => o.name === 'Patriots').price, 5.6);
});
