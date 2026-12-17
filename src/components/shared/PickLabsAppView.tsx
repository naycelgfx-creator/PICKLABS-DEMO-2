import React from 'react';

/**
 * Shows a section of the real PickLabs app (the same one that ships on desktop and iPhone) inside the website.
 * Everything in it is computed from live ESPN data or from prices the user supplies; nothing is randomly generated.
 */
export type AppSection = '' | 'props-table' | 'props-proj' | 'props-market' | 'props-ev' | 'props-tracker' | 'props-parlay' | 'scores' | 'results' | 'more';

export const PickLabsAppView: React.FC<{ title: string; blurb: string; section?: AppSection; live?: boolean }> = ({ title, blurb, section = '', live = false }) => {
    const src = live ? '/app/live/index.html' : `/app/index.html${section ? `#${section}` : ''}`;
    return (
        <div className="w-full max-w-[1100px] mx-auto px-3 sm:px-6 py-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black uppercase italic tracking-tight text-text-main">{title}</h1>
                    <p className="text-xs sm:text-sm text-text-muted max-w-2xl">{blurb}</p>
                </div>
                <a href={src} target="_blank" rel="noreferrer" className="text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full border border-border text-text-main hover:border-primary hover:text-primary transition">
                    Open full screen
                </a>
            </div>
            <iframe
                key={src}
                src={src}
                title={title}
                className="w-full rounded-2xl border border-border bg-black"
                style={{ height: 'calc(100vh - 190px)', minHeight: 560 }}
            />
        </div>
    );
};

/** Shown where a page used to display invented numbers and has no real data source yet. */
export const NotBuiltYetView: React.FC<{ title: string; why: string; onOpenApp: () => void }> = ({ title, why, onOpenApp }) => (
    <div className="w-full max-w-xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <span className="material-symbols-outlined text-5xl text-text-muted">construction</span>
        <h1 className="text-2xl font-black uppercase italic text-text-main">{title}</h1>
        <p className="text-sm text-text-muted">{why}</p>
        <button onClick={onOpenApp} className="px-5 py-2.5 rounded-full bg-primary text-black text-xs font-black uppercase tracking-widest">Open the PickLabs app</button>
    </div>
);
