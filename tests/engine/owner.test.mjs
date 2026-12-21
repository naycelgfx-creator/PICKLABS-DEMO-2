import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Owner tools must open only for a cloud (Supabase) sign-in with the owner's email, never for an account kept in this browser.
const out = join(tmpdir(), `owner-${process.pid}.mjs`);
await build({ entryPoints: ['src/data/PickLabsAuthDB.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
    define: { 'import.meta.env.VITE_OWNER_EMAIL': JSON.stringify('owner@example.com') } });
const { isOwnerSession, isAdminEmail } = await import(out);

const s = (email, provider) => ({ userId: 'u1', email, isPremium: false, expiry: Date.now() + 1e6, ...(provider ? { provider } : {}) });

test('a cloud sign-in with the owner email opens owner tools', () => {
    assert.equal(isOwnerSession(s('Owner@Example.com', 'cloud')), true);
});
test('a device-only account with the owner email does not', () => {
    assert.equal(isAdminEmail('owner@example.com'), true);
    assert.equal(isOwnerSession(s('owner@example.com')), false);
});
test('other people and no session do not', () => {
    assert.equal(isOwnerSession(s('someone@example.com', 'cloud')), false);
    assert.equal(isOwnerSession(null), false);
});
