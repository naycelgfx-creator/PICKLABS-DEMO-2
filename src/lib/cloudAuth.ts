/*
 * Cloud accounts through Supabase Auth: email and password, password reset by email, Google sign-in and synced saves.
 * Off unless VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set (the publishable key is meant for browsers;
 * the database's row-level security decides what each signed-in person can read or change).
 * The library loads only when it is needed, so visitors who never sign in don't download it.
 *
 * The rest of the site reads the signed-in person from the 'picklabs_session' entry (PickLabsAuthDB.getCurrentUser).
 * After a cloud sign-in that entry is written with the cloud user's id and email, and it is kept in step with Supabase.
 */
import type { SupabaseClient, Session } from '@supabase/supabase-js';

const URL_ = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const KEY_ = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
export const cloudEnabled = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(URL_) && KEY_.length > 20;

const SESSION_KEY = 'picklabs_session';
// Email links must open the website. Inside the iPhone app the page address isn't a web address, so links point at picklabs.bet.
const SITE = typeof location !== 'undefined' && location.protocol === 'https:' ? location.origin : 'https://picklabs.bet';
let client: Promise<SupabaseClient> | null = null;
export function cloud(): Promise<SupabaseClient> {
    if (!cloudEnabled) return Promise.reject(new Error('Cloud accounts are not set up on this site yet.'));
    if (!client) client = import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }));
    return client;
}

/** Mirror the cloud session into the site's own session entry (or remove a cloud one when signed out). */
function mirror(s: Session | null) {
    try {
        const cur = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as { provider?: string } | null;
        if (s?.user) {
            const expiry = (s.expires_at ? s.expires_at * 1000 : Date.now() + 3600e3) + 7 * 86400e3; // refreshed by Supabase while open
            localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: s.user.id, email: s.user.email ?? '', isPremium: false, expiry, provider: 'cloud' }));
        } else if (cur?.provider === 'cloud') localStorage.removeItem(SESSION_KEY);
    } catch { /* storage blocked: the person stays signed out on this site */ }
}

/** On page load: pick up a session from an email link or Google redirect, and keep the mirror in step. */
export async function startCloud(onChange: () => void) {
    if (!cloudEnabled) return;
    const sb = await cloud();
    const { data } = await sb.auth.getSession();
    mirror(data.session); onChange();
    sb.auth.onAuthStateChange((event, s) => { mirror(s); if (event !== 'TOKEN_REFRESHED') onChange(); });
}

const plain = (m: string) => {
    if (/invalid login credentials/i.test(m)) return 'That email and password don\'t match an account.';
    if (/email not confirmed/i.test(m)) return 'Confirm your email first: open the link we sent you.';
    if (/already registered|already been registered/i.test(m)) return 'There is already an account with this email. Log in instead.';
    if (/password should be at least/i.test(m)) return 'Use at least 8 characters for your password.';
    if (/rate limit/i.test(m)) return 'Too many tries. Wait a minute and try again.';
    if (/provider is not enabled|unsupported provider/i.test(m)) return 'Google sign-in isn\'t switched on yet. Use email and password for now.';
    return m;
};

export async function cloudSignIn(email: string, password: string) {
    const sb = await cloud(); const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, message: plain(error.message) };
    mirror(data.session); return { ok: true, message: '' };
}
export async function cloudSignUp(email: string, password: string) {
    const sb = await cloud();
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${SITE}/login` } });
    if (error) return { ok: false, needsConfirm: false, message: plain(error.message) };
    if (data.session) { mirror(data.session); return { ok: true, needsConfirm: false, message: '' }; }
    return { ok: true, needsConfirm: true, message: 'Check your email and open the link to finish creating your account.' };
}
export async function cloudResetEmail(email: string) {
    const sb = await cloud(); const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${SITE}/reset` });
    // Same answer whether or not the email has an account, so this can't be used to check who has one.
    return error && !/rate limit/i.test(error.message) ? { ok: false, message: plain(error.message) } : { ok: !error, message: error ? plain(error.message) : 'If an account uses that email, a reset link is on its way.' };
}
export async function cloudSetPassword(password: string) {
    const sb = await cloud(); const { error } = await sb.auth.updateUser({ password });
    return error ? { ok: false, message: plain(error.message) } : { ok: true, message: 'Password changed.' };
}
export async function cloudGoogle() {
    const sb = await cloud(); const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${SITE}/login` } });
    return error ? { ok: false, message: plain(error.message) } : { ok: true, message: '' };
}
/**
 * Google sign-in inside the iPhone app. The app opens the sign-in page in Apple's secure sign-in window (openAuth)
 * and gets back the com.picklabs.app://auth address Supabase finishes on; its one-time code is swapped for a session here.
 */
export const APP_CALLBACK = 'com.picklabs.app://auth';
export async function cloudGoogleApp(openAuth: (url: string) => Promise<string | null>) {
    const sb = await cloud();
    const { data, error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: APP_CALLBACK, skipBrowserRedirect: true } });
    if (error || !data?.url) return { ok: false, message: plain(error?.message ?? 'Couldn\'t start Google sign-in.') };
    const back = await openAuth(data.url);
    if (!back) return { ok: false, message: '' }; // closed the window
    const u = new URL(back);
    const q = new URLSearchParams(u.search || u.hash.replace(/^#/, ''));
    const code = q.get('code');
    if (!code) return { ok: false, message: plain(q.get('error_description') ?? 'Google sign-in didn\'t finish. Try again.') };
    const r = await sb.auth.exchangeCodeForSession(code);
    if (r.error) return { ok: false, message: plain(r.error.message) };
    mirror(r.data.session); return { ok: true, message: '' };
}
export async function cloudSignOut() { if (!cloudEnabled) return; try { const sb = await cloud(); await sb.auth.signOut(); } catch { /* already signed out */ } mirror(null); }
export function isCloudSession() { try { return (JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as { provider?: string } | null)?.provider === 'cloud'; } catch { return false; } }

/* ---------- Synced saves: one row per person, readable and writable only by that person (row-level security) ---------- */
export async function pushSaves(bundle: unknown) {
    const sb = await cloud(); const { data: u } = await sb.auth.getUser(); if (!u.user) return { ok: false, message: 'Log in to sync.' };
    const { error } = await sb.from('saves').upsert({ user_id: u.user.id, data: bundle, updated_at: new Date().toISOString() });
    return error ? { ok: false, message: `Couldn't sync: ${error.message}` } : { ok: true, message: 'Synced to your account.' };
}
export async function pullSaves(): Promise<{ ok: boolean; message: string; data?: unknown; at?: string }> {
    const sb = await cloud(); const { data: u } = await sb.auth.getUser(); if (!u.user) return { ok: false, message: 'Log in to sync.' };
    const { data, error } = await sb.from('saves').select('data, updated_at').eq('user_id', u.user.id).maybeSingle();
    if (error) return { ok: false, message: `Couldn't load: ${error.message}` };
    return data ? { ok: true, message: '', data: data.data, at: data.updated_at as string } : { ok: true, message: 'Nothing saved to your account yet.' };
}
