export function SiteFooter({ onNavigate }: { onNavigate: (p: string) => void }) {
    return (
        <footer className="site-footer">
            <div className="site-container site-footer__row">
                <p>© {new Date().getFullYear()} PickLabs. Scores, rosters and stats from public sports data feeds. Prices from sources you connect.</p>
                <nav aria-label="Footer">
                    <button onClick={() => onNavigate('pricing')}>Plans</button>
                    <button onClick={() => onNavigate('account')}>Account</button>
                    <button onClick={() => onNavigate('privacy')}>Privacy</button>
                </nav>
            </div>
            <div className="site-container site-footer__legal">
                <p>21+ only. PickLabs is research software, not a sportsbook, and nothing here guarantees a result. If gambling is a problem for you or someone you know, call 1-800-GAMBLER.</p>
            </div>
        </footer>
    );
}
