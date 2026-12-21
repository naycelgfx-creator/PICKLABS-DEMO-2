import { useEffect, useId, useRef, useState } from 'react';
import { scoped } from '../../lib/profile';

/*
 * Plain-language help: a small "?" next to a term opens its definition (tap, click or keyboard; Escape closes).
 * Also the Simple / Pro preference. Both modes use the same data and math; Simple shows fewer controls.
 */
export const GLOSSARY = {
    ev: { term: 'Expected value (EV)', body: 'What a bet would return on average per dollar, if the estimated probability is right. +5% means about 5 cents per dollar over many bets like it. Any single bet can still lose.' },
    implied: { term: 'Implied probability', body: 'The chance a price stands for. −110 implies 52.4%. The sportsbook\'s prices on both sides add up to more than 100%; the extra is its cut.' },
    novig: { term: 'No-vig (fair) probability', body: 'The chance after the sportsbook\'s cut is removed from both sides, so they add up to 100%. PickLabs uses this as the fair price.' },
    hitrate: { term: 'Hit rate', body: 'How often a player went over (or under) a line in past games. It describes the past; it is not a prediction of the next game.' },
    variance: { term: 'Variation', body: 'How far apart the reference sportsbooks are on the fair probability, in percentage points. Small means they agree; large means the fair price is less certain.' },
    ci: { term: 'Range (confidence interval)', body: 'The span the true value is likely in, given how much data there is. Fewer games mean a wider range.' },
    movement: { term: 'Line movement', body: 'How a price or line changed between the times PickLabs looked. A move alone doesn\'t say who bet or why.' },
    sample: { term: 'Sample size', body: 'How many games or bets a number is based on. Under about 10, a rate can swing a lot from one game.' },
    accuracy: { term: 'Model accuracy', body: 'How close past estimates were to what happened, checked only on games after each estimate was made. Lower error is better; it says nothing certain about the next game.' },
    kelly: { term: 'Kelly stake', body: 'A bet size based on your edge and the price. Half or quarter Kelly bets less, because the estimated probability can be wrong.' },
    brier: { term: 'Brier score', body: 'Average squared gap between the estimated probability and what happened (1 or 0). 0 is perfect; always saying 50% scores 0.25. Lower is better.' },
} as const;
export type TermKey = keyof typeof GLOSSARY;

export function Learn({ k, label }: { k: TermKey; label?: string }) {
    const [open, setOpen] = useState(false);
    const id = useId(); const ref = useRef<HTMLSpanElement>(null);
    const g = GLOSSARY[k];
    useEffect(() => {
        if (!open) return;
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        const click = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('keydown', key); document.addEventListener('mousedown', click);
        return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', click); };
    }, [open]);
    return (
        <span className="pl-learn" ref={ref}>
            {label}
            <button type="button" className="pl-learn__q" aria-expanded={open} aria-controls={id} aria-label={`What is ${g.term}?`} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>?</button>
            {open && <span role="note" id={id} className="pl-learn__pop"><b>{g.term}</b>{g.body}</span>}
        </span>
    );
}

/* ---------- Simple / Pro ---------- */
export type Mode = 'simple' | 'pro';
const KEY = () => scoped('pl_mode');
export const MODE_CHANGED = 'pl-mode-changed';
export function getMode(): Mode { try { return localStorage.getItem(KEY()) === 'simple' ? 'simple' : 'pro'; } catch { return 'pro'; } }
export function setMode(m: Mode) { try { localStorage.setItem(KEY(), m); } catch { /* storage blocked */ } window.dispatchEvent(new Event(MODE_CHANGED)); }
export function useMode(): Mode {
    const [m, setM] = useState<Mode>(getMode);
    useEffect(() => { const f = () => setM(getMode()); window.addEventListener(MODE_CHANGED, f); return () => window.removeEventListener(MODE_CHANGED, f); }, []);
    return m;
}
export function ModeSwitch() {
    const m = useMode();
    return (
        <div className="pl-mode" role="radiogroup" aria-label="Interface">
            <button role="radio" aria-checked={m === 'simple'} className={m === 'simple' ? 'on' : ''} onClick={() => setMode('simple')}>Simple</button>
            <button role="radio" aria-checked={m === 'pro'} className={m === 'pro' ? 'on' : ''} onClick={() => setMode('pro')}>Pro</button>
        </div>
    );
}

/* ---------- Dark / Light (research pages, track record and charts) ---------- */
export type Theme = 'dark' | 'light';
export function getTheme(): Theme { try { return localStorage.getItem('pl_theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; } }
export function applyTheme(t: Theme) { document.documentElement.dataset.theme = t; }
export function ThemeSwitch() {
    const [t, setT] = useState<Theme>(getTheme);
    const set = (v: Theme) => { setT(v); applyTheme(v); try { localStorage.setItem('pl_theme', v); } catch { /* storage blocked */ } };
    return (
        <div className="pl-mode" role="radiogroup" aria-label="Appearance">
            <button role="radio" aria-checked={t === 'dark'} className={t === 'dark' ? 'on' : ''} onClick={() => set('dark')}>Dark</button>
            <button role="radio" aria-checked={t === 'light'} className={t === 'light' ? 'on' : ''} onClick={() => set('light')}>Light</button>
        </div>
    );
}
