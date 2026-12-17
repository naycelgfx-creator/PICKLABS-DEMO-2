import { useEffect, useRef, useState } from 'react';
import type { Page } from '../../App';

const NAV: { page: Page; label: string }[] = [
    { page: 'app', label: 'PickLabs' },
    { page: 'live', label: 'LIVE' },
    { page: 'teams', label: 'Teams' },
    { page: 'players', label: 'Players' },
];

export function SiteHeader({ page, onNavigate, isAdmin, onSignOut }: { page: Page; onNavigate: (p: string) => void; isAdmin: boolean; onSignOut: () => void }) {
    const [open, setOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setOpen(false); };
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
    }, [open]);

    return (
        <header className="site-header">
            <div className="site-container site-header__row">
                <button className="site-header__logo" onClick={() => onNavigate('app')} aria-label="PickLabs home">
                    <img src="/picklabs-logo.svg" alt="PickLabs" height="30" style={{ height: 30, width: 'auto' }} />
                </button>
                <nav className="site-header__nav" aria-label="Main">
                    {NAV.map(n => (
                        <button key={n.page} className="site-header__link" aria-current={page === n.page ? 'page' : undefined} onClick={() => onNavigate(n.page)}>{n.label}</button>
                    ))}
                </nav>
                <div className="site-header__account" ref={menuRef}>
                    <button className="site-header__link" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>Account</button>
                    {open && (
                        <div className="site-menu" role="menu">
                            <button role="menuitem" onClick={() => { setOpen(false); onNavigate('account'); }}>Settings</button>
                            <button role="menuitem" onClick={() => { setOpen(false); onNavigate('pricing'); }}>Plans</button>
                            {isAdmin && <button role="menuitem" onClick={() => { setOpen(false); onNavigate('admin'); }}>Admin</button>}
                            <button role="menuitem" onClick={() => { setOpen(false); onSignOut(); }}>Log out</button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
