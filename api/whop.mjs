/*
 * PickLabs iPhone app sign-in. Only members of the PickLabs Whop (and the owner's Google account) may open the app.
 *
 *   GET  /api/whop/login     → sends the phone to Whop's sign-in page
 *   GET  /api/whop/callback  → Whop sends the person back here; we check their PickLabs membership, then hand the
 *                              phone a sealed session at com.picklabs.app://auth?pl=…
 *   POST /api/whop/session   → { token } → is this session still good? (membership is re-checked with Whop)
 *   POST /api/whop/owner     → { access_token } from Google sign-in (Supabase) → a session, only for the admin addresses in OWNER_EMAIL (commas between them)
 *
 * Server settings (Vercel → Environment Variables): WHOP_CLIENT_ID, WHOP_CLIENT_SECRET (the app's apik_ key; also used
 * for the membership check unless WHOP_API_KEY is set),
 * WHOP_COMPANY_ID, OWNER_EMAIL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY. Secrets never leave the server.
 */
import { randomBytes } from 'node:crypto';
import { appReturn, isOwnerEmail, keyFrom, newSession, pkcePair, seal, sessionValid, unseal, whopAllows } from './_whopauth.mjs';

const WHOP = 'https://api.whop.com';
const CALLBACK = 'https://picklabs.bet/api/whop/callback';
const env = (k) => String(process.env[k] ?? '').trim();
const keys = () => ({ state: keyFrom(env('WHOP_CLIENT_SECRET'), 'state'), session: keyFrom(env('WHOP_CLIENT_SECRET'), 'session') });

async function whopJson(url, init) {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
    const text = await r.text();
    let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ }
    if (!r.ok) throw Object.assign(new Error(`Whop answered ${r.status}`), { status: r.status, body });
    return body;
}

/** true / false from Whop, or null when Whop could not be asked. */
async function hasAccess(userId) {
    try {
        const r = await whopJson(`${WHOP}/api/v1/users/${encodeURIComponent(userId)}/access/${encodeURIComponent(env('WHOP_COMPANY_ID'))}`,
            { headers: { Authorization: `Bearer ${env('WHOP_API_KEY') || env('WHOP_CLIENT_SECRET')}` } }); // the app's key is its client secret
        return whopAllows(r);
    } catch (e) {
        if (e.status === 404) return false;
        console.error('whop access check failed', e.status ?? '', e.message);
        return null;
    }
}

function login(req, res) {
    const { verifier, challenge } = pkcePair();
    const nonce = randomBytes(16).toString('base64url');
    const state = seal({ v: verifier, n: nonce, t: Date.now() }, keys().state);
    const q = new URLSearchParams({
        response_type: 'code', client_id: env('WHOP_CLIENT_ID'), redirect_uri: CALLBACK, scope: 'openid profile email',
        state, nonce, code_challenge: challenge, code_challenge_method: 'S256',
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(302, `${WHOP}/oauth/authorize?${q}`);
}

async function callback(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const back = (p) => res.redirect(302, appReturn(p));
    if (req.query.error) return back({ error: 'cancelled' });
    const st = unseal(req.query.state, keys().state);
    if (!st || Date.now() - st.t > 15 * 60e3 || !req.query.code) return back({ error: 'expired' });
    let tok;
    try {
        tok = await whopJson(`${WHOP}/oauth/token`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ grant_type: 'authorization_code', code: String(req.query.code), redirect_uri: CALLBACK,
                client_id: env('WHOP_CLIENT_ID'), client_secret: env('WHOP_CLIENT_SECRET'), code_verifier: st.v }),
        });
    } catch (e) { console.error('whop token exchange failed', e.status ?? '', e.message); return back({ error: 'whop' }); }
    let me;
    try { me = await whopJson(`${WHOP}/oauth/userinfo`, { headers: { Authorization: `Bearer ${tok.access_token}` } }); }
    catch (e) { console.error('whop userinfo failed', e.status ?? '', e.message); return back({ error: 'whop' }); }
    if (!me?.sub) return back({ error: 'whop' });
    const ok = await hasAccess(me.sub);
    if (ok === null) return back({ error: 'whop' });
    if (!ok) return back({ error: 'not_member' });
    const s = newSession({ sub: me.sub, email: me.email, name: me.name ?? me.preferred_username, src: 'whop' });
    return back({ pl: seal(s, keys().session), name: s.name || '' });
}

async function session(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const s = unseal(req.body?.token, keys().session);
    if (!sessionValid(s)) return res.status(401).json({ ok: false, reason: 'signed_out' });
    if (s.src === 'whop') {
        const ok = await hasAccess(s.sub);
        if (ok === false) return res.status(403).json({ ok: false, reason: 'not_member' });
        // ok === null: Whop could not be asked right now; the session stays good until it expires.
    }
    return res.status(200).json({ ok: true, name: s.name, email: s.email, src: s.src, exp: s.exp });
}

async function owner(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const at = String(req.body?.access_token ?? '');
    if (!at || !env('OWNER_EMAIL')) return res.status(403).json({ ok: false, reason: 'not_owner' });
    let u;
    try {
        u = await whopJson(`${env('VITE_SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: env('VITE_SUPABASE_PUBLISHABLE_KEY'), Authorization: `Bearer ${at}` } });
    } catch { return res.status(401).json({ ok: false, reason: 'signed_out' }); }
    const google = (u?.identities ?? []).some((i) => i.provider === 'google') || u?.app_metadata?.provider === 'google';
    if (!google || !u?.email_confirmed_at || !isOwnerEmail(u.email, env('OWNER_EMAIL'))) return res.status(403).json({ ok: false, reason: 'not_owner' });
    const s = newSession({ sub: `owner:${u.id}`, email: u.email, name: u.user_metadata?.full_name ?? 'PickLabs', src: 'owner' });
    return res.status(200).json({ ok: true, token: seal(s, keys().session), name: s.name, email: s.email, exp: s.exp });
}

const APP_ORIGINS = new Set(['capacitor://localhost', 'https://picklabs.bet']);

export default async function handler(req, res) {
    const origin = String(req.headers.origin ?? '');
    if (APP_ORIGINS.has(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        return res.status(204).end();
    }
    const step = String(req.query.step ?? '');
    const missing = ['WHOP_CLIENT_ID', 'WHOP_CLIENT_SECRET', 'WHOP_COMPANY_ID'].filter((k) => !env(k));
    if (missing.length) { console.error('sign-in settings missing:', missing.join(', ')); return res.status(503).json({ ok: false, reason: 'not_configured' }); }
    try {
        if (req.method === 'GET' && step === 'login') return login(req, res);
        if (req.method === 'GET' && step === 'callback') return await callback(req, res);
        if (req.method === 'POST' && step === 'session') return await session(req, res);
        if (req.method === 'POST' && step === 'owner') return await owner(req, res);
        return res.status(404).json({ ok: false });
    } catch (e) {
        console.error('sign-in error', e.message);
        return res.status(500).json({ ok: false, reason: 'server' });
    }
}
