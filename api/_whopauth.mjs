/*
 * Pure helpers for PickLabs app sign-in (no network, so they can be tested).
 * Sessions and the OAuth "state" are sealed with AES-256-GCM using a key derived from the server-only
 * WHOP_CLIENT_SECRET, so nothing secret is ever sent to the phone and a session can't be forged or edited.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => Buffer.from(String(s), 'base64url');

export function keyFrom(secret, purpose) {
    if (!secret || String(secret).length < 16) throw new Error('server sign-in secret is not set');
    return createHash('sha256').update(`picklabs:${purpose}:`).update(String(secret)).digest();
}

/** Seal any JSON value. The result is a URL-safe string. */
export function seal(value, key) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
    return `${b64u(iv)}.${b64u(body)}.${b64u(c.getAuthTag())}`;
}

/** Open a sealed value; returns null if it was changed, made with another key, or is not ours. */
export function unseal(token, key) {
    try {
        const [iv, body, tag] = String(token).split('.');
        if (!iv || !body || !tag) return null;
        const d = createDecipheriv('aes-256-gcm', key, unb64u(iv));
        d.setAuthTag(unb64u(tag));
        return JSON.parse(Buffer.concat([d.update(unb64u(body)), d.final()]).toString('utf8'));
    } catch { return null; }
}

export function pkcePair() {
    const verifier = b64u(randomBytes(32));
    const challenge = b64u(createHash('sha256').update(verifier).digest());
    return { verifier, challenge };
}

export const SESSION_DAYS = 7;
export function newSession({ sub, email, name, src }, now = Date.now()) {
    return { v: 1, sub, email: email ?? '', name: name ?? '', src, iat: now, exp: now + SESSION_DAYS * 864e5 };
}
export function sessionValid(s, now = Date.now()) {
    return !!s && s.v === 1 && typeof s.sub === 'string' && s.sub.length > 0 && (s.src === 'whop' || s.src === 'owner') && Number.isFinite(s.exp) && s.exp > now;
}

/** Whop answers { has_access, access_level }; customers and admins of the PickLabs account may open the app. */
export function whopAllows(r) {
    return !!r && r.has_access === true && (r.access_level === 'customer' || r.access_level === 'admin');
}

/** Case-insensitive, constant-time check of the signed-in Google email against the admin list (commas between addresses). */
export function isOwnerEmail(email, owners) {
    const a = Buffer.from(String(email ?? '').trim().toLowerCase());
    let hit = false;
    for (const o of String(owners ?? '').split(',')) {
        const b = Buffer.from(o.trim().toLowerCase());
        if (b.length > 3 && a.length === b.length && timingSafeEqual(a, b)) hit = true;
    }
    return hit;
}

/** Only the app's own address may receive the result. */
export const APP_RETURN = 'com.picklabs.app://auth';
export function appReturn(params) {
    const q = new URLSearchParams(params);
    return `${APP_RETURN}?${q}`;
}
