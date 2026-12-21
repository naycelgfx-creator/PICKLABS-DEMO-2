import { useEffect, useState } from 'react';
import { login, signup } from '../../data/PickLabsAuthDB';
import { saveAuth } from '../../utils/auth';
import { cloudEnabled, cloudSignIn, cloudSignUp, cloudResetEmail, cloudGoogle, cloudGoogleApp, cloudSetPassword } from '../../lib/cloudAuth';

type Mode = 'signin' | 'create' | 'forgot' | 'reset';
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/*
 * Log in, create an account, reset a password, or sign in with Google.
 * With cloud accounts set up (Supabase), accounts work on every device. Without them, or when someone picks
 * "Use a profile saved only in this browser", the older browser-only profile is used.
 */
/**
 * inApp: used inside the iPhone app, which keeps its own on-phone data (no browser-only profiles).
 * appGoogle: the app's way to open Google sign-in in Apple's secure window; without it the app shows email only.
 */
export function AuthPage({ onNavigate, initialMode = 'signin', inApp = false, appGoogle }: { onNavigate: (p: string) => void; initialMode?: Mode; inApp?: boolean; appGoogle?: (url: string) => Promise<string | null> }) {
    const [mode, setMode] = useState<Mode>(initialMode);
    const [local, setLocal] = useState(!cloudEnabled);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [show, setShow] = useState(false);
    const creating = mode === 'create';
    useEffect(() => { setMessage(''); setNote(''); }, [mode, local]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setMessage(''); setNote('');
        if (mode !== 'reset' && !validEmail(email)) { setMessage('Enter a valid email address.'); return; }
        if (mode !== 'forgot' && password.length < (creating || mode === 'reset' ? 8 : 1)) { setMessage(creating || mode === 'reset' ? 'Use at least 8 characters for your password.' : 'Enter your password.'); return; }
        setBusy(true);
        try {
            if (!local) {
                if (mode === 'forgot') { const r = await cloudResetEmail(email.trim()); (r.ok ? setNote : setMessage)(r.message); return; }
                if (mode === 'reset') { const r = await cloudSetPassword(password); if (!r.ok) { setMessage(r.message); return; } saveAuth(); onNavigate('app'); return; }
                if (creating) {
                    const r = await cloudSignUp(email.trim(), password);
                    if (!r.ok) { setMessage(r.message); return; }
                    if (r.needsConfirm) { setNote(r.message); return; }
                } else {
                    const r = await cloudSignIn(email.trim(), password);
                    if (!r.ok) { setMessage(r.message); return; }
                }
                saveAuth(); onNavigate('app'); return;
            }
            if (creating) { const made = await signup(email.trim(), password); if (!made.ok) { setMessage(made.message.replace(/^\W+\s*/, '')); return; } }
            const res = await login(email.trim(), password);
            if (!res.ok) { setMessage(res.message.replace(/^\W+\s*/, '')); return; }
            saveAuth(); onNavigate('app');
        } catch {
            setMessage(local ? 'Couldn’t access your profile. Allow site storage in this browser and try again.' : 'Couldn’t reach the account service. Check your connection and try again.');
        } finally { setBusy(false); }
    };
    const google = async () => {
        setBusy(true); setMessage('');
        if (appGoogle) {
            const r = await cloudGoogleApp(appGoogle).catch((e) => ({ ok: false, message: (e as Error).message }));
            setBusy(false); if (r.ok) { saveAuth(); onNavigate('app'); } else if (r.message) setMessage(r.message);
            return;
        }
        const r = await cloudGoogle().catch((e) => ({ ok: false, message: (e as Error).message })); if (!r.ok) { setMessage(r.message); setBusy(false); }
    };

    const title = mode === 'forgot' ? 'Reset your password' : mode === 'reset' ? 'Choose a new password' : creating ? 'Create your account' : 'Log in';
    const lead = local ? (creating ? 'This profile is saved only in this browser.' : 'Use the browser where you created your profile.')
        : mode === 'forgot' ? 'Enter your email and we’ll send a link to choose a new password.'
        : mode === 'reset' ? 'Enter a new password for your account.'
        : 'Your account and saved picks work on any device.';

    return (
        <div className="auth">
            <header className="lp-top">
                <div className="site-container lp-top__row">
                    <a className="site-header__logo" href="/" aria-label="PickLabs home"><img src="/picklabs-logo.svg" alt="PickLabs" style={{ height: 30, width: 'auto' }} /></a>
                </div>
            </header>
            <div className="auth__body">
                <form className="auth__card" onSubmit={submit} noValidate>
                    <h1>{title}</h1>
                    <p className="auth__lead">{lead}</p>
                    {!local && (!inApp || appGoogle) && (mode === 'signin' || creating) && <>
                        <button type="button" className="btn btn--quiet btn--lg auth__google" onClick={() => void google()} disabled={busy}>
                            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9Z" /><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24Z" /><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1Z" /><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" /></svg>
                            Continue with Google
                        </button>
                        <p className="auth__or"><span>or with email</span></p>
                    </>}
                    {mode !== 'reset' && <label className="field">
                        <span>Email</span>
                        <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
                    </label>}
                    {mode !== 'forgot' && <label className="field">
                        <span>{mode === 'reset' ? 'New password (8 or more characters)' : `Password${creating ? ' (8 or more characters)' : ''}`}</span>
                        <span className="pw">
                            <input type={show ? 'text' : 'password'} autoComplete={creating || mode === 'reset' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required />
                            <button type="button" className="pw__btn" onClick={() => setShow(v => !v)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
                        </span>
                    </label>}
                    {!local && mode === 'signin' && <p className="auth__switch" style={{ marginTop: 0 }}><button type="button" onClick={() => setMode('forgot')}>Forgot your password?</button></p>}
                    {local && <p className="auth__fine">Browser-only profiles do not sync across devices. Clearing site data removes them.</p>}
                    {message && <p className="auth__error" role="alert">{message}</p>}
                    {note && <p className="auth__note" role="status">{note}</p>}
                    <button className="btn btn--primary btn--lg auth__submit" type="submit" disabled={busy}>{busy ? 'One moment…' : mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Save new password' : creating ? 'Create account' : 'Log in'}</button>
                    {(mode === 'signin' || creating) && <p className="auth__switch">
                        {creating ? 'Already have an account?' : 'New to PickLabs?'}{' '}
                        <button type="button" onClick={() => setMode(creating ? 'signin' : 'create')}>{creating ? 'Log in' : 'Create an account'}</button>
                    </p>}
                    {mode === 'forgot' && <p className="auth__switch"><button type="button" onClick={() => setMode('signin')}>Back to log in</button></p>}
                    {cloudEnabled && !inApp && (mode === 'signin' || creating) && <p className="auth__switch auth__fine">
                        <button type="button" onClick={() => setLocal((v) => !v)}>{local ? 'Use a PickLabs account that works on every device' : 'Use a profile saved only in this browser'}</button>
                    </p>}
                    {!inApp && <p className="auth__fine auth__privacy"><a href="/privacy">Privacy policy</a></p>}
                </form>
            </div>
        </div>
    );
}
