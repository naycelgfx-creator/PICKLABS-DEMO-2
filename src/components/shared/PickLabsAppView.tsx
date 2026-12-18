/**
 * PickLabs LIVE with the PickLabs screens added to its sidebar (see public/app/live/site-embed.js).
 * It fills the whole window; its own sidebar is the site's menu once you're signed in.
 */
export function PickLabsAppView({ screen }: { screen?: string }) {
    const src = `/app/live/index.html${screen ? `#pl=${encodeURIComponent(screen)}` : ''}`;
    return <iframe src={src} title="PickLabs" className="app-frame app-frame--full" allow="fullscreen; clipboard-write; web-share" allowFullScreen />;
}
