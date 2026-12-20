import { useState } from 'react';
import { login, signup } from '../../data/PickLabsAuthDB';
import { saveAuth } from '../../utils/auth';

export function AuthPage({ onNavigate, initialMode = 'signin' }: { onNavigate: (p: string) => void; initialMode?: 'signin' | 'create' }) {
    const [mode, setMode] = useState<'signin' | 'create'>(initialMode);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [show, setShow] = useState(false);
    const creating = mode === 'create';

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage('');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setMessage('Enter a valid email address.'); return; }
        if (password.length < (creating ? 8 : 1)) { setMessage(creating ? 'Use at least 8 characters for your password.' : 'Enter your password.'); return; }
        setBusy(true);
        try {
            if (creating) {
                const made = await signup(email.trim(), password);
                if (!made.ok) { setMessage(made.message.replace(/^\W+\s*/, '')); return; }
            }
            const res = await login(email.trim(), password);
            if (!res.ok) { setMessage(res.message.replace(/^\W+\s*/, '')); return; }
            saveAuth();
            onNavigate('app');
        } finally { setBusy(false); }
    };

    return (
        <div className="auth">
            <header className="lp-top">
                <div className="site-container lp-top__row">
                    <a className="site-header__logo" href="/" aria-label="PickLabs home"><img src="/picklabs-logo.svg" alt="PickLabs" style={{ height: 30, width: 'auto' }} /></a>
                </div>
            </header>
            <div className="auth__body">
                <form className="auth__card" onSubmit={submit} noValidate>
                    <h1>{creating ? 'Create your account' : 'Log in'}</h1>
                    <p className="auth__lead">{creating ? 'Free while PickLabs is in development.' : 'Welcome back.'}</p>
                    <label className="field">
                        <span>Email</span>
                        <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
                    </label>
                    <label className="field">
                        <span>Password</span>
                        <span className="pw">
                            <input type={show ? 'text' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required />
                            <button type="button" className="pw__btn" onClick={() => setShow(v => !v)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
                        </span>
                    </label>
                    {message && <p className="auth__error" role="alert">{message}</p>}
                    <button className="btn btn--primary btn--lg auth__submit" type="submit" disabled={busy}>{busy ? 'One moment…' : creating ? 'Create account' : 'Log in'}</button>
                    <p className="auth__switch">
                        {creating ? 'Already have an account?' : 'New to PickLabs?'}{' '}
                        <button type="button" onClick={() => { setMode(creating ? 'signin' : 'create'); setMessage(''); }}>{creating ? 'Log in' : 'Create an account'}</button>
                    </p>
                    <p className="auth__fine">Accounts are stored in this browser only for now. Clearing your browser data removes them.</p>
                </form>
            </div>
        </div>
    );
}
