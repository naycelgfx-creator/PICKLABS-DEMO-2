import { BetSlipCompare } from '../ui/BetSlipCompare';

interface LandingPageViewProps { onNavigate: (page: string) => void; }

const FEATURES = [
    { title: 'Prop hit rates', body: 'How often a player has cleared a line over his last 5, 10 and 20 games, straight from ESPN game logs.' },
    { title: 'Sportsbook prices side by side', body: 'The best price on each side, every book’s vig and a no-vig consensus, from your own Odds API key or prices you enter.' },
    { title: 'Expected value', body: 'The edge of a price against the fair line with the vig removed, so you see the cost of a bet before you place it.' },
    { title: 'Pick tracking', body: 'Save picks, see them graded against the final box score, and keep a running record by sport.' },
];

const STEPS = [
    { title: 'Choose a game or a player', body: 'Today’s slate loads from ESPN with scores, rosters and injuries.' },
    { title: 'Check the history and the price', body: 'Hit rates, recent form, matchup splits and every sportsbook’s line on one screen.' },
    { title: 'Save it and see how it graded', body: 'Your pick is checked against the final result, with no manual scorekeeping.' },
];

const SOURCES = [
    { what: 'Scores, schedules, rosters, injuries, box scores and game logs', from: 'ESPN’s public data feeds' },
    { what: 'Sportsbook prices', from: 'Your own The Odds API key, or prices you type or import' },
    { what: 'Hit rates, no-vig lines and expected value', from: 'Calculated by PickLabs from the two sources above' },
];

export function LandingPageView({ onNavigate }: LandingPageViewProps) {
    return (
        <div className="lp">
            <header className="lp-top">
                <div className="site-container lp-top__row">
                    <a className="site-header__logo" href="/" aria-label="PickLabs home">
                        <img src="/picklabs-logo.svg" alt="PickLabs" height="30" style={{ height: 30, width: 'auto' }} />
                    </a>
                    <nav className="lp-top__nav" aria-label="Sections">
                        <a href="#features">Features</a>
                        <a href="#how">How it works</a>
                        <a href="#data">Data</a>
                        <button onClick={() => onNavigate('pricing')}>Pricing</button>
                    </nav>
                    <div className="lp-top__actions">
                        <button className="btn btn--quiet" onClick={() => onNavigate('login')}>Log in</button>
                        <button className="btn btn--primary" onClick={() => onNavigate('create')}>Create account</button>
                    </div>
                </div>
            </header>

            <section className="site-container lp-hero">
                <div className="lp-hero__copy">
                    <h1>Know the number before you bet.</h1>
                    <p>PickLabs puts real game logs and real sportsbook prices on one screen, so every prop and every game comes with its history, its price and its fair line.</p>
                    <div className="lp-hero__actions">
                        <button className="btn btn--primary btn--lg" onClick={() => onNavigate('create')}>Create a free account</button>
                        <button className="btn btn--quiet btn--lg" onClick={() => onNavigate('pricing')}>See plans</button>
                    </div>
                    <p className="lp-note">Built on ESPN data. No invented odds, picks or records.</p>
                </div>
                <div className="lp-hero__ticket">
                    <BetSlipCompare />
                </div>
            </section>

            <section id="features" className="lp-band">
                <div className="site-container">
                    <h2>What you get</h2>
                    <div className="lp-grid">
                        {FEATURES.map(f => (
                            <div key={f.title} className="lp-grid__cell">
                                <h3>{f.title}</h3>
                                <p>{f.body}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section id="how" className="lp-band">
                <div className="site-container">
                    <h2>How it works</h2>
                    <ol className="lp-steps">
                        {STEPS.map((s, i) => (
                            <li key={s.title}>
                                <span className="lp-steps__n" aria-hidden="true">{i + 1}</span>
                                <h3>{s.title}</h3>
                                <p>{s.body}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            <section id="data" className="lp-band">
                <div className="site-container lp-data">
                    <div>
                        <h2>Where every number comes from</h2>
                        <p>If PickLabs can’t source a number, it doesn’t show one. When a feed is missing or late, the screen says so instead of filling the gap.</p>
                    </div>
                    <table className="lp-table">
                        <thead><tr><th scope="col">What you see</th><th scope="col">Source</th></tr></thead>
                        <tbody>
                            {SOURCES.map(s => <tr key={s.what}><td>{s.what}</td><td>{s.from}</td></tr>)}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="lp-band lp-cta">
                <div className="site-container lp-cta__row">
                    <div>
                        <h2>Start with today’s slate.</h2>
                        <p>Runs in your browser. Desktop apps for Mac and Windows and an iPhone app are in development.</p>
                    </div>
                    <button className="btn btn--primary btn--lg" onClick={() => onNavigate('create')}>Create a free account</button>
                </div>
            </section>

            <footer className="site-footer">
                <div className="site-container site-footer__legal">
                    <p>© {new Date().getFullYear()} PickLabs. 21+ only. PickLabs is research software, not a sportsbook, and nothing here guarantees a result. If gambling is a problem for you or someone you know, call 1-800-GAMBLER.</p>
                </div>
            </footer>
        </div>
    );
}
