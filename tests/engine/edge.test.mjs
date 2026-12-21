// "Is this line fair?" — the spec's worked example as regression tests, plus pushes, commission and wording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(tmpdir(), `pl-edge-${process.pid}.mjs`);
await build({ entryPoints: ['src/components/pro/engine/edge.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const E = await import(pathToFileURL(out).href);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: expected ${b}, got ${a}`);

test('-110 with a 57.20% model: the spec numbers', () => {
    const r = E.analyze({ american: -110 }, 0.572);
    near(r.decimal, 1.9090909, 1e-7, 'decimal');
    near(r.implied * 100, 52.38095, 1e-5, 'implied %');
    near(r.breakEven * 100, 52.38095, 1e-5, 'break-even %');
    near(r.edgePts, 4.81905, 1e-5, 'probability edge (points)');
    near(r.ev, 9.20, 0.005, 'expected value %');
    assert.equal(r.fairAmerican, -134, 'model fair odds');
});
test('probability edge and EV are different numbers', () => {
    const r = E.analyze({ american: -110 }, 0.572);
    assert.ok(Math.abs(r.edgePts - r.ev) > 4, 'they must not be confused');
});
test('no model estimate: no edge, no EV, plain words say so', () => {
    const r = E.analyze({ american: +150 }, null);
    assert.equal(r.edgePts, null); assert.equal(r.ev, null); assert.equal(r.fairAmerican, null);
    near(r.breakEven * 100, 40, 1e-9, 'break-even at +150');
    assert.match(E.explain(r, null), /doesn't have a reliable estimate/);
});
test('pushes: a 10% push chance lowers break-even and the stake comes back', () => {
    near(E.breakEven(2, 0.1), 0.45, 1e-12, 'break-even with pushes');
    near(E.expectedValue(0.45, 2, 0.1), 0, 1e-9, 'EV at break-even is zero');
    near(E.expectedValue(0.5, 2, 0.1), 10, 1e-9, 'win 50%, push 10%, lose 40% at even money');
});
test('commission comes off winnings before the break-even', () => {
    const r = E.analyze({ american: 100, commission: 0.02 }, 0.5);
    near(r.breakEven, 1 / 1.98, 1e-12, 'break-even after 2% commission');
    near(r.ev, -1, 1e-9, '50% at even money less 2% commission');
});
test('the explanation uses the computed numbers', () => {
    const r = E.analyze({ american: -110 }, 0.572);
    const s = E.explain(r, 0.572);
    assert.match(s, /At -110, the sportsbook price needs a 52\.38% win chance to break even\./);
    assert.match(s, /estimates 57\.20%, 4\.82 percentage points above that/);
    assert.match(s, /\+9\.20% per bet/); assert.match(s, /Fair odds by this estimate: -134/);
});
test('alternative lines: higher lines get lower over chances, pushes left out', () => {
    const vals = Array.from({ length: 20 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, value: 20 + (i % 10) }));
    const alt = E.altLines(vals, 24.5, 1, 2);
    assert.deepEqual(alt.map((x) => x.line), [22.5, 23.5, 24.5, 25.5, 26.5]);
    for (let i = 1; i < alt.length; i++) assert.ok(alt[i].over < alt[i - 1].over);
});
