import { lazy, Suspense, useEffect, useRef, useState } from 'react';
const ChartsSection = lazy(() => import('./charts'));

/** Loads the chart code only when the visitor scrolls near the charts, so the first page load stays light. */
function ChartsGate() {
    const ref = useRef<HTMLDivElement>(null);
    const [near, setNear] = useState(false);
    useEffect(() => {
        const el = ref.current; if (!el) return;
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '600px 0px' });
        io.observe(el); return () => io.disconnect();
    }, []);
    const skel = <div className="ch-grid"><div className="ch-card wide"><div className="sc-skel"><span /><span /><span /></div></div></div>;
    return <div ref={ref}>{near ? <Suspense fallback={skel}><ChartsSection /></Suspense> : skel}</div>;
}
import './home.css';
import { WHOP, FREE_DISCORD, PLANS } from '../../lib/plans';
import { LightTrails, AskBox, LeagueMarquee, ScrollWords, StepsTimeline } from './effects';
import { SportsSection } from './sports';
import { PhoneScene, AndroidScene, TabletScene, ChatScene, PropChartCard, TicketCard, WinChanceCard, PropsBoardCard, PickBuilderCard } from './scenes';

interface LandingPageViewProps { onNavigate: (page: string) => void; }

// League logos and sportsbook icons (each site's own icon) for the sliding rows.
const LEAGUES: [string, string][] = [
    ['NBA', 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png'], ['NFL', 'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png'],
    ['MLB', 'https://a.espncdn.com/i/teamlogos/leagues/500/mlb.png'], ['NHL', 'https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png'],
    ['WNBA', 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png'], ['Premier League', 'https://a.espncdn.com/i/leaguelogos/soccer/500/23.png'],
    ['Champions League', 'https://a.espncdn.com/i/leaguelogos/soccer/500/2.png'], ['LaLiga', 'https://a.espncdn.com/i/leaguelogos/soccer/500/15.png'],
    ['MLS', 'https://a.espncdn.com/i/leaguelogos/soccer/500/19.png'], ['UFC', 'https://a.espncdn.com/i/teamlogos/leagues/500/ufc.png'],
    ['Formula 1', 'https://a.espncdn.com/i/teamlogos/leagues/500/f1.png'], ['College', '/ncaa-logo.webp'],
];
const BOOKS: [string, string][] = [
    ['FanDuel', 'fanduel.com'], ['DraftKings', 'draftkings.com'], ['PrizePicks', 'prizepicks.com'], ['Underdog', 'underdogfantasy.com'],
    ['BetMGM', 'betmgm.com'], ['Caesars', 'caesars.com'], ['Fanatics', 'sportsbook.fanatics.com'], ['BetRivers', 'betrivers.com'],
    ['Hard Rock Bet', 'hardrock.bet'], ['Sleeper', 'sleeper.com'], ['Kalshi', 'kalshi.com'], ['Novig', 'novig.us'],
];
const icon = (d: string) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128`;

const FAQ = [
    ['Is PickLabs free?', 'You can create a free account and start in your browser. PickLabs Pro adds the Daily Top Picks, player props with last-10 charts, the live board and the VIP Discord.'],
    ['Where do the numbers come from?', 'Scores, rosters, injuries, box scores and game logs come from public sports data feeds. Hit rates, projections and fair lines are calculated by PickLabs from them. Sportsbook prices come from your own The Odds API key or prices you enter.'],
    ['Will PickLabs guarantee I win?', 'No. PickLabs shows the history, the matchup and a model estimate. Every number is an estimate, not a promise, and nothing here guarantees a result.'],
    ['Does PickLabs place bets for me?', 'No. PickLabs is research software, not a sportsbook. It never connects to your sportsbook account. You can copy a pick and place it yourself.'],
    ['Is there an app?', 'The iPhone and Android apps are coming soon. PickLabs runs in your browser on any phone or computer today.'],
    ['How do I pay or cancel?', 'Plans are sold on Whop. You can cancel any time from your Whop account.'],
];

function Apple() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.400 12.600c0-2.400 2-3.600 2.100-3.700-1.100-1.700-2.900-1.900-3.500-1.900-1.500-.2-2.900.9-3.700.9-.8 0-1.900-.9-3.200-.8-1.600 0-3.100 1-4 2.400-1.700 3-.4 7.400 1.200 9.800.8 1.200 1.800 2.500 3 2.400 1.200 0 1.700-.8 3.100-.8 1.500 0 1.900.8 3.200.8 1.300 0 2.200-1.200 3-2.400.9-1.400 1.300-2.700 1.300-2.800 0 0-2.500-1-2.500-3.900ZM14 5.400c.7-.8 1.100-1.900 1-3-1 0-2.100.7-2.800 1.500-.6.700-1.200 1.800-1 2.900 1.100.1 2.100-.6 2.800-1.400Z" /></svg>; }
function Android() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 9h12v8.500a1.500 1.500 0 0 1-1.500 1.500H15v2.500a1.250 1.250 0 0 1-2.500 0V19h-1v2.500a1.250 1.250 0 0 1-2.500 0V19H7.500A1.500 1.500 0 0 1 6 17.500Zm-2.750 0A1.250 1.250 0 0 1 4.500 10.250v5a1.250 1.250 0 0 1-2.500 0v-5A1.250 1.250 0 0 1 3.250 9Zm17.500 0A1.250 1.250 0 0 1 22 10.250v5a1.250 1.250 0 0 1-2.500 0v-5A1.250 1.250 0 0 1 20.750 9ZM15.500 3.200l1.100-1.600a.3.3 0 0 0-.5-.3L15 2.900a6.700 6.700 0 0 0-6 0L7.900 1.300a.3.3 0 0 0-.5.3l1.100 1.600A5.500 5.500 0 0 0 6 7.800V8h12v-.2a5.500 5.500 0 0 0-2.500-4.600ZM9.500 6.200a.7.7 0 1 1 0-1.400.7.7 0 0 1 0 1.400Zm5 0a.7.7 0 1 1 0-1.400.7.7 0 0 1 0 1.400Z" /></svg>; }

/** "Coming soon" store buttons. They link nowhere until the apps are live. */
function StoreSoon({ small = false }: { small?: boolean }) {
    return (
        <div className={`hp-stores${small ? ' sm' : ''}`} role="group" aria-label="Mobile apps">
            <span className="hp-store" aria-label="iPhone app, coming soon"><Apple /><span><small>Coming soon on</small><b>iPhone</b></span></span>
            <span className="hp-store" aria-label="Android app, coming soon"><Android /><span><small>Coming soon on</small><b>Android</b></span></span>
        </div>
    );
}

/** Sliding row of real logos. Two copies so the loop is seamless. */
function Marquee({ items, reverse = false, label }: { items: [string, string][]; reverse?: boolean; label: string }) {
    const row = items.map(([n, src]) => <span className="hp-logo" key={n} title={n}><img src={src} alt="" loading="lazy" /></span>);
    return (
        <div className="hp-marquee" aria-label={label} role="img">
            <div className={`hp-track${reverse ? ' rev' : ''}`}>{row}{row}</div>
        </div>
    );
}


function DiscordIcon() {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.300 5.300A16.600 16.600 0 0 0 15.200 4l-.5 1a15.300 15.300 0 0 0-5.400 0l-.5-1a16.500 16.500 0 0 0-4.100 1.300C2.100 9.200 1.400 13 1.700 16.800a16.700 16.700 0 0 0 5 2.500l1.100-1.700a10.700 10.700 0 0 1-1.700-.8l.4-.3a11.900 11.900 0 0 0 11 0l.4.300a10.700 10.700 0 0 1-1.700.8l1.100 1.700a16.600 16.600 0 0 0 5-2.500c.4-4.400-.7-8.200-3-11.500ZM8.500 14.500c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2Zm7 0c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2Z" /></svg>;
}

function Check() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" /></svg>; }

const FEATURES: [string, string, string][] = [
    ['Daily Top Picks', 'The teams most likely to win today, each with its win chance, fair line and the reasons behind it.', 'M4 19V9m6 10V5m6 14v-7m4 7H2'],
    ['Player props', 'Hit rates over the last 5, 10 and 20 games, season and head-to-head, charted against the line.', 'M3 17l6-6 4 4 8-8M15 7h6v6'],
    ['Live tracking', 'Every leg of your ticket counts up during the game and is graded when it goes final.', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
    ['Game center', 'Lineups, play-by-play, team stats and a live win-chance line for each game.', 'M3 5h18v14H3zM12 5v14M3 12h18'],
    ['Injury and lineup alerts', 'Know when a starter is questionable before you lock anything in.', 'M12 9v4m0 4h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z'],
    ['Results you can check', 'Every PickLabs pick is graded against the final box score, with the record by sport.', 'M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
];

function Cross() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" d="M7 7l10 10M17 7 7 17" /></svg>; }

const COMPARE: [string, string, string, string][] = [
    ['Research on picklabs.bet, no account needed', 'M4 5h16v11H4zM8 20h8M12 16v4', 'Included', 'Included'],
    ['Game Day Chat on Discord', 'M7 9h10M7 13h6M5 19l2-3h11a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v13Z', 'Free channels', 'Free + VIP channels'],
    ['Daily Top Picks', 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4', 'On the website', 'Website + VIP Discord'],
    ['Player props with last-10 charts', 'M3 17l6-6 4 4 8-8M15 7h6v6', 'L5, L10, L20, season, H2H', 'L5, L10, L20, season, H2H'],
    ['Live board and lineup alerts', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', 'On the website', 'Website + VIP Discord'],
    ['VIP Discord and VIP chat', 'M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6L12 16.4 6.6 19.4l1.2-6L3.3 9.3l6.1-.7Z', '', 'Per-sport channels'],
    ['Price', 'M12 3v18M16 7H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H7', '$0', 'From $25 a week'],
];

const WEEKS: Record<string, number> = { weekly: 1, monthly: 52 / 12, '3m': 13, '6m': 26, yearly: 52 };
const INCLUDED: [string, string][] = [
    ['Daily Top Picks: the teams most likely to win, with fair lines', 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z'],
    ['Player props with last-10 charts and hit rates', 'M3 17l6-6 4 4 8-8M15 7h6v6'],
    ['Live board and lineup alerts', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
    ['VIP Discord and VIP chat for each sport', 'M7 9h10M7 13h6M5 19l2-3h11a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v13Z'],
];

function Pricing({ onNavigate }: { onNavigate: (p: string) => void }) {
    const [k, setK] = useState('monthly');
    const plan = PLANS.find((p) => p.key === k) ?? PLANS[0];
    const weekly = Number(PLANS.find((p) => p.key === 'weekly')?.price.replace(/[^0-9.]/g, '')) || 0;
    const amount = Number(plan.price.replace(/[^0-9.]/g, ''));
    const save = (key: string, price: string) => { const n = Number(price.replace(/[^0-9.]/g, '')); return key === 'weekly' || !weekly ? 0 : Math.round((1 - n / (weekly * WEEKS[key])) * 100); };
    const perWeek = amount / WEEKS[k];
    return (
        <div className="hp-pr">
            <div className="hp-pr__toggle" role="radiogroup" aria-label="Billing period">
                {PLANS.map((p) => { const sv = save(p.key, p.price); return <button key={p.key} role="radio" aria-checked={p.key === k} className={p.key === k ? 'on' : ''} onClick={() => setK(p.key)}>{p.name}{sv > 0 && <em>Save {sv}%</em>}</button>; })}
            </div>
            <div className="hp-pr__cards">
                <div className="hp-pr__card pro">
                    <div className="hp-pr__top"><div><h3>PickLabs Pro</h3><p>The VIP Discord, on top of the free website</p></div>{k === 'yearly' ? <span className="hp-pr__badge">Best value</span> : <span className="hp-pr__badge">Most popular</span>}</div>
                    <div className="hp-pr__price"><b>{plan.price}</b><span>{plan.per || ` for ${plan.name.toLowerCase()}`}</span></div>
                    <p className="hp-pr__note">{k === 'weekly' ? '1-day trial. ' : k === 'monthly' ? '1-day trial. ' : ''}{k !== 'weekly' ? `About $${perWeek.toFixed(2)} a week. ` : ''}Cancel anytime on Whop.</p>
                    <a className="hp-btn block lg" href={plan.url} target="_blank" rel="noopener noreferrer">Get Pro {plan.name.toLowerCase()}</a>
                    <div className="hp-pr__inc"><small>What's included</small>{INCLUDED.map(([t, d]) => <div key={t}><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i>{t}</div>)}</div>
                </div>
                <div className="hp-pr__card">
                    <div className="hp-pr__top"><div><h3>Free</h3><p>Start in your browser</p></div></div>
                    <div className="hp-pr__price"><b>$0</b><span>forever</span></div>
                    <p className="hp-pr__note">No card needed.</p>
                    <button className="hp-btn quiet block lg" onClick={() => onNavigate('pro')}>Explore free</button>
                    <div className="hp-pr__inc"><small>What's included</small>{[['Every research page, no account needed', 'M4 5h16v11H4zM8 20h8M12 16v4'], ["Games, player props, Daily Top Picks and the calculators", 'M3 5h18v14H3zM12 5v14M3 12h18'], ['Free Game Day Chat on Discord', 'M7 9h10M7 13h6M5 19l2-3h11a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v13Z']].map(([t, d]) => <div key={t}><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i>{t}</div>)}</div>
                </div>
            </div>
            <p className="hp-fine center">Paying, cancelling and promo codes are handled on Whop. Savings are compared with paying weekly.</p>
        </div>
    );
}

export function LandingPageView({ onNavigate }: LandingPageViewProps) {
    const [faq, setFaq] = useState<number | null>(0);
    const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;
    // Open a page with its section (for example /pro#scan/calc) without reloading the site.
    const goTo = (to: string) => { window.history.pushState({}, '', to); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); };
    return (
        <div className="hp">
            <a className="hp-bar" href={FREE_DISCORD} {...ext}><DiscordIcon /><span>Join the <b>free PickLabs Discord</b> for game-day chat and free picks</span><em aria-hidden="true">→</em></a>
            <header className="hp-top">
                <div className="hp-wrap">
                    <div className="hp-pill">
                        <a href="/" aria-label="PickLabs home" className="hp-brand"><img src="/picklabs-full-logo.svg" alt="PickLabs" /></a>
                        <nav className="hp-nav" aria-label="Sections"><a href="#sports">Sports</a><a href="#charts">Charts</a><a href="#product">Product</a><a href="#compare">Free vs Pro</a><a href="/record">Track record</a><a href="#pricing">Pricing</a></nav>
                        <div className="hp-top__end">
                            <button className="hp-btn quiet sm" onClick={() => onNavigate('login')}>Log in</button>
                            <button className="hp-btn sm" onClick={() => onNavigate('pro')}>Explore free</button>
                        </div>
                    </div>
                </div>
            </header>

            <main>
                <section className="hp-hero">
                    <LightTrails />
                    <div className="hp-wrap hp-hero__grid">
                        <div className="hp-hero__copy">
                            <span className="hp-eyebrow"><i className="hp-pulse" />Live scores, props and picks</span>
                            <h1>Research <i>player props</i> and compare matchups</h1>
                            <p className="hp-lead">Hit rates, matchups, projections and live tracking for every game, built from real game logs. One place for the NBA, NFL, NHL, MLB, soccer and more.</p>
                            <AskBox onGo={goTo} />
                            <div className="hp-actions">
                                <button className="hp-btn lg" onClick={() => onNavigate('pro')}>Explore free</button>
                                <a className="hp-btn lg quiet" href="#product">See what's inside</a>
                            </div>
                            <p className="hp-free-note">No account or card needed. Saves stay on your device.</p>
                            <StoreSoon />
                        </div>
                        <div className="hp-stage" aria-label="The PickLabs app on an iPhone and an Android phone">
                            <div className="hp-dev hp-dev--and"><div className="hp-dev__screen"><span className="hp-punch" /><AndroidScene /></div></div>
                            <div className="hp-dev hp-dev--ios"><div className="hp-dev__screen"><span className="hp-island" /><PhoneScene /></div></div>
                        </div>
                    </div>
                    <div className="hp-rows" aria-hidden="false">
                        <Marquee items={LEAGUES} label="Leagues covered" />
                        <Marquee items={BOOKS.map(([n, d]) => [n, icon(d)])} reverse label="Sportsbooks and apps you can compare" />
                    </div>
                </section>

                <LeagueMarquee />

                <section className="hp-sec hp-duo-sec">
                    <div className="hp-wrap hp-duo">
                        <div className="hp-duo__item"><PropsBoardCard /><h2 className="hp-duo__h">Daily props board</h2><p>The best player props of the day, ranked by how often each player has cleared his line lately. Real game logs, updated every day.</p></div>
                        <div className="hp-duo__item"><PickBuilderCard /><h2 className="hp-duo__h">Easy pick builder</h2><p>Tap Over or Under on each player, then copy your list and place it in the app you use. PickLabs never places bets for you.</p></div>
                    </div>
                </section>

                <section className="hp-sec fx-how" aria-labelledby="how-title">
                    <div className="hp-wrap">
                        <ScrollWords text="Every number on PickLabs comes from a real game log or a price you can check. When a number isn't there, you see a dash, not a guess." strong={['real', 'check', 'dash']} />
                        <div className="hp-head"><h2 id="how-title">How PickLabs <i>works</i></h2></div>
                        <StepsTimeline steps={[
                            { title: 'Pick a game or a player', body: "Start from today's games or the props board. No account needed.", note: 'Games · Props · Insights' },
                            { title: 'Read the game log', body: 'See how often he cleared the line in his last 5, 10 and 20 games, this season and against tonight\'s opponent, with home, road, rest and minutes filters.', note: 'L5 · L10 · L20 · Season · H2H' },
                            { title: 'Check the price', body: 'Add your own odds key or import prices. Every fair price shows which books it came from and which were left out, and why.', note: 'Fair price = weighted average of reference books, cut removed' },
                            { title: 'Save it and track it', body: 'Picks and saved prices stay on your device. Every PickLabs Daily Top Pick is graded on the public track record.', note: 'Saved on this device · Track record' },
                        ]} />
                    </div>
                </section>

                <section id="sports" className="hp-sec hp-sports">
                    <div className="hp-wrap">
                        <div className="hp-head"><h2>Support for your <i>favorite sports</i></h2><p>One account covers 20+ leagues and tours: NBA, WNBA, NFL, MLB, NHL, college basketball and football, the top soccer leagues, UFC, tennis and more.</p></div>
                        <SportsSection />
                    </div>
                </section>

                <section id="charts" className="hp-sec hp-charts">
                    <div className="hp-wrap">
                        <div className="hp-head"><h2>The numbers, <i>charted</i></h2><p>Every chart below is drawn from this season's real box scores. Hover or tap for the game.</p></div>
                        <ChartsGate />
                    </div>
                </section>

                <section id="product" className="hp-sec">
                    <div className="hp-wrap">
                        <div className="hp-head"><h2>Research a prop in <i>seconds</i></h2><p>Every number on a card comes from game logs and box scores. When a number isn't available, PickLabs shows a dash instead of guessing.</p></div>
                        <div className="hp-story">
                            <div className="hp-story__copy"><h3>The history behind every line</h3><p>See how often a player cleared the line in his last 5, 10 and 20 games, this season and against tonight's opponent. Each of the last 10 games is drawn against the line, so a streak or a slump is obvious.</p><ul className="hp-ticks"><li><Check />Hit rates for L5, L10, L20, season and head-to-head</li><li><Check />PickLabs projection and its gap to the line</li><li><Check />Hot and cold form, minutes and matchup</li></ul></div>
                            <PropChartCard />
                        </div>
                        <div className="hp-story rev">
                            <div className="hp-story__copy"><h3>Every pick, graded</h3><p>Build a ticket from any picks. During the game each leg counts up toward its line, and when the game ends it's graded against the final box score, like these from each player's last game.</p><ul className="hp-ticks"><li><Check />Live stat and what each leg still needs</li><li><Check />Graded automatically at the final</li><li><Check />Your record, kept by sport</li></ul></div>
                            <TicketCard />
                        </div>
                        <div className="hp-story">
                            <div className="hp-story__copy"><h3>Inside every game</h3><p>A live win-chance line, team stats side by side, lineups and play-by-play. Fair lines show what the PickLabs model thinks a price should be.</p><ul className="hp-ticks"><li><Check />Win chance that moves with the game</li><li><Check />Fair moneyline, spread and total</li><li><Check />Lineups, injuries and play-by-play</li></ul></div>
                            <WinChanceCard />
                        </div>
                    </div>
                </section>

                <section className="hp-sec alt">
                    <div className="hp-wrap">
                        <div className="hp-head"><h2>Everything for <i>game day</i></h2></div>
                        <div className="hp-feats">
                            {FEATURES.map(([t, b, d]) => (
                                <div className="hp-feat" key={t}>
                                    <span className="hp-feat__ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                                    <h3>{t}</h3><p>{b}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section id="every-screen" className="hp-sec">
                    <div className="hp-wrap hp-devices">
                        <div className="hp-head left"><h2>On your phone, tablet <i>and computer</i></h2><p>PickLabs works in any browser today. The iPhone app is on its way to the App Store, with Android after it.</p><StoreSoon /></div>
                        <div className="hp-dev hp-dev--tab"><div className="hp-dev__screen"><TabletScene /></div></div>
                    </div>
                </section>

                <section id="community" className="hp-sec alt">
                    <div className="hp-wrap hp-story">
                        <div className="hp-story__copy"><h2>Join the Discord <i>free</i></h2><p>Free picks, lineup alerts and graded results land in the free channels. Pro members also get the VIP channels for each sport.</p><div className="hp-actions"><a className="hp-btn lg" href={FREE_DISCORD} {...ext}><DiscordIcon /> Join the free Discord</a></div></div>
                        <div className="hp-win"><div className="hp-win__bar"><i /><i /><i /><span>PickLabs community</span></div><ChatScene /></div>
                    </div>
                </section>

                <section className="hp-sec">
                    <div className="hp-wrap hp-trust">
                        <div className="hp-head left"><h2>Where every number <i>comes from</i></h2><p>If PickLabs can't source a number, it doesn't show one. When a feed is late, the screen says so instead of filling the gap.</p></div>
                        <dl className="hp-src">
                            <div><dt>Scores, rosters, injuries, box scores, game logs</dt><dd>Public sports data feeds</dd></div>
                            <div><dt>Sportsbook prices</dt><dd>Your own The Odds API key, or prices you enter</dd></div>
                            <div><dt>Hit rates, projections, fair lines</dt><dd>Calculated by PickLabs from the data above</dd></div>
                        </dl>
                    </div>
                </section>

                <section id="compare" className="hp-sec">
                    <div className="hp-wrap">
                        <div className="hp-head"><h2>Free vs <i className="hp-ul">Pro</i></h2><p>All research on picklabs.bet is free, with no account. A Pro membership adds the VIP Discord channels for each sport.</p></div>
                        <div className="hp-cmp" role="table" aria-label="What Free and Pro include">
                            <div className="hp-cmp__row head" role="row"><span role="columnheader">Feature</span><span role="columnheader">Free</span><span role="columnheader" className="pro"><img src="/picklabs-logo.svg" alt="" />Pro <em>Best</em></span></div>
                            {COMPARE.map(([f, d, free, pro]) => (
                                <div className="hp-cmp__row" role="row" key={f}>
                                    <span role="cell"><i className="hp-cmp__ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i>{f}</span>
                                    <span role="cell" className={free ? 'yes' : 'no'}>{free ? <><Check />{free}</> : <><Cross /><b className="hp-cmp__nt">Not included</b></>}</span>
                                    <span role="cell" className="pro yes"><Check />{pro}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section id="pricing" className="hp-sec alt">
                    <div className="hp-wrap">
                        <div className="hp-head"><h2><i>Pricing</i></h2><p>Cancel anytime. Every Pro plan includes the VIP Discord.</p></div>
                        <Pricing onNavigate={onNavigate} />
                    </div>
                </section>

                <section className="hp-sec">
                    <div className="hp-wrap hp-faqwrap">
                        <h2>Questions</h2>
                        <div className="hp-faq">
                            {FAQ.map(([q, a], i) => (
                                <div key={q} className={`hp-q${faq === i ? ' open' : ''}`}>
                                    <button aria-expanded={faq === i} onClick={() => setFaq(faq === i ? null : i)}>{q}<span aria-hidden="true" /></button>
                                    <div className="hp-q__a" hidden={faq !== i}><p>{a}</p></div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="hp-cta">
                    <div className="hp-wrap hp-cta__in">
                        <h2>Start with today's <i>slate</i></h2>
                        <p>Free in your browser now, no account needed. iPhone and Android apps are coming soon.</p>
                        <div className="hp-actions center"><button className="hp-btn lg" onClick={() => onNavigate('pro')}>Explore free</button></div>
                    </div>
                </section>
            </main>

            <footer className="hp-foot">
                <div className="hp-wrap hp-foot__grid">
                    <div><img src="/picklabs-full-logo.svg" alt="PickLabs" className="hp-foot__logo" /><p>Sports research on real data.</p></div>
                    <nav aria-label="Product"><b>Product</b><a href="#product">Features</a><a href="#every-screen">Apps</a><a href="/record">Track record</a><a href="#pricing">Pricing</a></nav>
                    <nav aria-label="Community"><b>Community</b><a href={FREE_DISCORD} {...ext}>Free Discord</a><a href={WHOP} {...ext}>Whop</a></nav>
                    <nav aria-label="Account"><b>Account</b><button onClick={() => onNavigate('login')}>Log in</button><button onClick={() => onNavigate('create')}>Create account</button><a href="/privacy">Privacy</a></nav>
                </div>
                <div className="hp-wrap hp-legal">
                    <p><span className="hp-21">21+</span> PickLabs is research software, not a sportsbook. Numbers are model estimates from public data, not guarantees and not betting advice. If gambling is a problem for you or someone you know, call 1-800-GAMBLER.</p>
                    <p>© {new Date().getFullYear()} PickLabs. League logos and sportsbook icons belong to their owners; PickLabs is not affiliated with them. Phone, tablet and chat screens are design previews; player cards and charts use real data.</p>
                </div>
            </footer>
        </div>
    );
}
