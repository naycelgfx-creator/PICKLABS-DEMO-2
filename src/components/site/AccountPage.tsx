import { useState } from 'react';
import { getAllUsers, saveAllUsers } from '../../data/PickLabsAuthDB';

export function AccountPage({ email, onSignOut }: { email: string; onSignOut: () => void }) {
    const [confirm, setConfirm] = useState(false);
    const user = getAllUsers().find(u => u.email.toLowerCase() === email.toLowerCase());
    const since = user?.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : null;

    const remove = () => {
        if (!confirm) { setConfirm(true); return; }
        saveAllUsers(getAllUsers().filter(u => u.email.toLowerCase() !== email.toLowerCase()));
        onSignOut();
    };

    return (
        <div className="site-container account">
            <h1>Account</h1>
            <dl className="account__list">
                <div><dt>Email</dt><dd>{email}</dd></div>
                {since && <div><dt>Member since</dt><dd>{since}</dd></div>}
                <div><dt>Plan</dt><dd>Free (during development)</dd></div>
                <div><dt>Where your account lives</dt><dd>In this browser only. App settings, saved picks and keys are kept on each device.</dd></div>
            </dl>
            <div className="account__actions">
                <button className="btn btn--quiet" onClick={onSignOut}>Log out</button>
                <button className="btn btn--danger" onClick={remove}>{confirm ? 'Press again to delete this account' : 'Delete account'}</button>
            </div>
            {confirm && <p className="account__warn" role="alert">This removes the account from this browser. It can’t be undone.</p>}
        </div>
    );
}
