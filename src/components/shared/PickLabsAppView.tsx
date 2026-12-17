/**
 * The real PickLabs app (the same one that ships on desktop and iPhone), shown inside the website.
 * Everything in it is computed from live ESPN data or from prices the user supplies.
 */
export function PickLabsAppView({ live = false }: { live?: boolean }) {
    const src = live ? '/app/live/index.html' : '/app/index.html';
    return (
        <iframe
            key={src}
            src={src}
            title={live ? 'PickLabs LIVE' : 'PickLabs'}
            className="app-frame"
            loading="eager"
        />
    );
}
