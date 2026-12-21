import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appReturn, isOwnerEmail, keyFrom, newSession, pkcePair, seal, sessionValid, unseal, whopAllows } from '../../api/_whopauth.mjs';

const k = keyFrom('test-secret-0123456789', 'session');

test('sealed sessions open with the same key and fail with another', () => {
    const s = newSession({ sub: 'user_1', email: 'a@b.co', name: 'A', src: 'whop' }, 1000);
    const t = seal(s, k);
    assert.deepEqual(unseal(t, k), s);
    assert.equal(unseal(t, keyFrom('other-secret-0123456789', 'session')), null);
    assert.equal(unseal(t, keyFrom('test-secret-0123456789', 'state')), null);
});

test('an edited session is rejected', () => {
    const t = seal(newSession({ sub: 'user_1', src: 'whop' }), k);
    const [iv, body, tag] = t.split('.');
    const flipped = body.slice(0, -2) + (body.slice(-2) === 'AA' ? 'AB' : 'AA');
    assert.equal(unseal(`${iv}.${flipped}.${tag}`, k), null);
    assert.equal(unseal('nonsense', k), null);
});

test('sessions expire after 7 days and need a known source', () => {
    const s = newSession({ sub: 'user_1', src: 'whop' }, 0);
    assert.equal(sessionValid(s, 6 * 864e5), true);
    assert.equal(sessionValid(s, 7 * 864e5 + 1), false);
    assert.equal(sessionValid({ ...s, src: 'google' }, 1), false);
    assert.equal(sessionValid(null), false);
});

test('only customers and admins of the Whop may open the app', () => {
    assert.equal(whopAllows({ has_access: true, access_level: 'customer' }), true);
    assert.equal(whopAllows({ has_access: true, access_level: 'admin' }), true);
    assert.equal(whopAllows({ has_access: false, access_level: 'no_access' }), false);
    assert.equal(whopAllows({ has_access: true, access_level: 'no_access' }), false);
    assert.equal(whopAllows(undefined), false);
});

test('owner email match ignores case and spaces, nothing else', () => {
    assert.equal(isOwnerEmail(' Owner@Gmail.com ', 'owner@gmail.com'), true);
    assert.equal(isOwnerEmail('owner@gmail.co', 'owner@gmail.com'), false);
    assert.equal(isOwnerEmail('x@y.z', ''), false);
});

test('either admin address on the list is accepted, nobody else', () => {
    const list = 'picklabscommunity@gmail.com, naycelgfx@gmail.com';
    assert.equal(isOwnerEmail('picklabscommunity@gmail.com', list), true);
    assert.equal(isOwnerEmail('NaycelGFX@gmail.com', list), true);
    assert.equal(isOwnerEmail('someone@gmail.com', list), false);
    assert.equal(isOwnerEmail('', list), false);
});

test('PKCE challenge is the S256 of the verifier', () => {
    const { verifier, challenge } = pkcePair();
    assert.equal(challenge, createHash('sha256').update(verifier).digest('base64url'));
});

test('results only go back to the app address', () => {
    assert.match(appReturn({ error: 'not_member' }), /^com\.picklabs\.app:\/\/auth\?error=not_member$/);
});

test('a missing secret is refused', () => {
    assert.throws(() => keyFrom('', 'x'));
});
