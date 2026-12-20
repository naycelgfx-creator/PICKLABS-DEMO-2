import { useRef, useState } from 'react';
import './landing.css';
import { DiscordIcon, Tilt, IslandScore, Dashboard, LineupMock, LockScreen, DiscordMock, DottedSurface, useSpotlight } from './LandingParts';

interface LandingPageViewProps { onNavigate: (page: string) => void; }

// Real plans and prices from whop.com/picklabs (checked Dec 20 2026). Paying happens on Whop.
const WHOP = 'https://whop.com/picklabs/';
const FREE_DISCORD = 'https://whop.com/picklabs/picklabs-free-access/';
const PLANS = [
    { key: 'weekly', name: 'Weekly', price: '$25', per: '/week', note: '1-day trial', url: 'https://whop.com/picklabs/picklabs-pro/' },
    { key: 'monthly', name: 'Monthly', price: '$60', per: '/month', note: '1-day trial', url: 'https://whop.com/picklabs/picklabs-pro-copy/' },
    { key: '3m', name: '3 months', price: '$160', per: '', note: '', url: 'https://whop.com/picklabs/picklabs-pro-copy-fd/' },
    { key: '6m', name: '6 months', price: '$280', per: '', note: '', url: 'https://whop.com/picklabs/picklabs-pro-copy-db/' },
    { key: 'yearly', name: 'Yearly', price: '$500', per: '/year', note: 'About $9.62 a week', url: 'https://whop.com/picklabs/picklabs-pro-copy-52/' },
];
// What Pro includes, as the PickLabs Whop page describes it.
const PRO = ['Daily Top Picks', 'Player props with last-10 charts', 'Live board and lineup alerts', 'VIP Discord and VIP chat'];

// League logos (ESPN) and sportsbook icons (each site's own icon) for the sliding rows.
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
        <div className={`lpx-stores${small ? ' sm' : ''}`} role="group" aria-label="Mobile apps">
            <span className="lpx-store" aria-label="iPhone app, coming soon"><Apple /><span><small>Coming soon on</small><b>iPhone</b></span></span>
            <span className="lpx-store" aria-label="Android app, coming soon"><Android /><span><small>Coming soon on</small><b>Android</b></span></span>
        </div>
    );
}

/** Sliding row of real logos. Two copies so the loop is seamless. */
function Marquee({ items, reverse = false, label }: { items: [string, string][]; reverse?: boolean; label: string }) {
    const row = items.map(([n, src]) => <span className="lpx-logo" key={n} title={n}><img src={src} alt="" loading="lazy" /></span>);
    return (
        <div className="lpx-marquee" aria-label={label} role="img">
            <div className={`lpx-track${reverse ? ' rev' : ''}`}>{row}{row}</div>
        </div>
    );
}

/** The app's prop card, drawn for the page. Labelled as an example: the app shows live numbers. */
function PropCardExample() {
    const last10 = [27, 20, 27, 13, 37, 22, 24, 17, 25, 28], line = 24.5;
    return (
        <div className="lpx-card" aria-label="Example player prop card">
            <div className="lpx-card__top">
                <span className="lpx-face" aria-hidden="true" />
                <div><b>Example Player</b><small>HOME vs AWAY</small></div>
                <span className="lpx-hot">HOT</span>
            </div>
            <div className="lpx-card__line"><div><b>Points · Over {line}</b><small>0.9 over the line</small></div><span className="lpx-proj"><b>25.4</b><small>PROJ</small></span></div>
            <div className="lpx-bars" aria-hidden="true">
                {last10.map((v, i) => <i key={i} className={v > line ? 'hit' : ''} style={{ height: `${(v / 40) * 100}%` }} />)}
                <em style={{ bottom: `${(line / 40) * 100}%` }} />
            </div>
            <div className="lpx-chips">
                {[['L5', '40%', 'miss'], ['L10', '50%', ''], ['L20', '55%', ''], ['SZN', '50%', ''], ['H2H', '67%', 'hit']].map(([k, v, c]) => <span key={k}><small>{k}</small><b className={c}>{v}</b></span>)}
            </div>
        </div>
    );
}

function Ticket() {
    return (
        <div className="lpx-ticket" aria-label="Example ticket">
            <div className="lpx-ticket__head"><b>PICKLABS</b><span>LIVE</span></div>
            {[['Over 24.5 points', 21, 24.5, 84], ['Over 9.5 rebounds', 9, 9.5, 90], ['Home team to win', 0, 0, 62]].map(([t, n, l, w]) => (
                <div className="lpx-leg" key={t as string}>
                    <b>{t}</b>
                    <div className="lpx-rail"><i style={{ width: `${w}%` }} />{(n as number) > 0 && <em style={{ left: `${w}%` }}>{n}</em>}</div>
                    {(l as number) > 0 && <small>{l}</small>}
                </div>
            ))}
        </div>
    );
}

export function LandingPageView({ onNavigate }: LandingPageViewProps) {
    const [faq, setFaq] = useState<number | null>(0);
    const root = useRef<HTMLDivElement>(null);
    useSpotlight(root);
    return (
        <div className="lpx" ref={root}>
            <a className="lpx-announce" href={FREE_DISCORD} target="_blank" rel="noopener noreferrer"><DiscordIcon /><span>Join our <b>free Discord</b>: game-day chat and free picks</span><em aria-hidden="true">→</em></a>
            <header className="lpx-top">
                <div className="lpx-wrap lpx-top__row">
                    <a href="/" aria-label="PickLabs home"><img src="/picklabs-full-logo.svg" alt="PickLabs" className="lpx-logo-img" /></a>
                    <nav className="lpx-nav" aria-label="Sections">
                        <a href="#features">Features</a><a href="#game-center">Game center</a><a href="#sports">Sports</a><a href="#pricing">Pricing</a><a href={FREE_DISCORD} target="_blank" rel="noopener noreferrer">Discord</a>
                    </nav>
                    <div className="lpx-top__end">
                        <StoreSoon small />
                        <button className="lpx-btn ghost" onClick={() => onNavigate('login')}>Log in</button>
                        <button className="lpx-btn glow" onClick={() => onNavigate('create')}>Get started</button>
                    </div>
                </div>
            </header>

            <section className="lpx-hero">
                <DottedSurface />
                <div className="lpx-orb a" aria-hidden="true" /><div className="lpx-orb b" aria-hidden="true" />
                <div className="lpx-wrap lpx-hero__grid">
                    <div className="lpx-hero__copy">
                        <a className="lpx-pill" href={FREE_DISCORD} target="_blank" rel="noopener noreferrer"><DiscordIcon /> Join our free Discord <span aria-hidden="true">→</span></a>
                        <h1>Know which props <i>hit</i> before you lock in</h1>
                        <p>Hit rates, matchups, projections and live tracking for every game, built from real game logs. One screen for the NBA, NFL, NHL, MLB, soccer and more.</p>
                        <div className="lpx-actions">
                            <button className="lpx-btn lg glow" onClick={() => onNavigate('create')}>Get started free</button>
                            <a className="lpx-btn lg ghost" href={FREE_DISCORD} target="_blank" rel="noopener noreferrer"><DiscordIcon /> Join Discord free</a>
                        </div>
                        <StoreSoon />
                    </div>
                    <Tilt className="lpx-stage" max={12}>
                        <div className="lpx-stage__inner">
                            <div className="lpx-phone">
                                <div className="lpx-phone__island" />
                                <div className="lpx-phone__screen">
                                    <img src="/picklabs-full-logo.svg" alt="" className="lpx-phone__logo" />
                                    <div className="lpx-tilt"><PropCardExample /></div>
                                    <p className="lpx-phone__hl">Know which props <i>hit</i></p>
                                    <span className="lpx-phone__go">Get started</span>
                                </div>
                            </div>
                            <div className="lpx-float f1"><IslandScore /></div>
                            <div className="lpx-float f2"><span className="lpx-chipbig"><small>L10</small><b>8/10</b><em>Over 24.5</em></span></div>
                            <div className="lpx-float f3"><span className="lpx-chipbig vio"><small>PROJ</small><b>27.4</b><em>points</em></span></div>
                        </div>
                    </Tilt>
                </div>
                <p className="lpx-wrap lpx-example">Players, teams and numbers on this page are examples of the layout. The app fills them with live data.</p>
                <div className="lpx-wrap lpx-dashwrap"><Tilt className="lpx-dashtilt" max={6}><Dashboard /></Tilt></div>
                <div className="lpx-rows">
                    <Marquee items={BOOKS.map(([n, d]) => [n, icon(d)])} label="Sportsbooks and apps you can track" />
                    <Marquee items={LEAGUES} reverse label="Leagues covered" />
                </div>
                <div className="lpx-wrap lpx-stats">
                    <div className="lpx-spot"><b>20+</b><span>leagues and tours</span></div>
                    <div className="lpx-spot"><b>{BOOKS.length}</b><span>books & apps to track</span></div>
                    <div className="lpx-spot"><b>5</b><span>hit-rate windows: L5, L10, L20, SZN, H2H</span></div>
                    <div className="lpx-spot"><b>$0</b><span>to start in your browser</span></div>
                </div>
            </section>

            <section id="features" className="lpx-band">
                <div className="lpx-wrap lpx-split">
                    <div className="lpx-split__copy">
                        <span className="lpx-kicker">Player analysis</span>
                        <h2>Every prop, with its <i>history</i></h2>
                        <p>See how often a player cleared the line over his last 5, 10 and 20 games, this season and against tonight's opponent. The last 10 games are drawn against the line, so a streak or a slump shows at a glance.</p>
                        <ul className="lpx-ticks"><li>Hit rates for L5, L10, L20, season and head-to-head</li><li>PickLabs projection and how far it sits from the line</li><li>Averages, highs and a HOT or COLD form tag</li></ul>
                    </div>
                    <Tilt className="lpx-split__art" max={8}><div className="lpx-stack"><div className="lpx-stack__back b2" /><div className="lpx-stack__back b1" /><PropCardExample /></div></Tilt>
                </div>
            </section>

            <section className="lpx-band alt">
                <div className="lpx-wrap lpx-split rev">
                    <div className="lpx-split__copy">
                        <span className="lpx-kicker">Live ticket tracker</span>
                        <h2>Watch your ticket <i>go live</i></h2>
                        <p>Build a ticket from any picks. During the game each leg counts up live, with a bar to the line and what it still needs. When the game ends, PickLabs grades it against the final box score.</p>
                        <ul className="lpx-ticks"><li>Live stat for every leg, refreshed during games</li><li>Graded automatically when games go final</li><li>Your record kept by sport</li></ul>
                    </div>
                    <Tilt className="lpx-split__art" max={8}><Ticket /></Tilt>
                </div>
            </section>

            <section id="game-center" className="lpx-band">
                <div className="lpx-wrap">
                    <span className="lpx-kicker">Game center</span>
                    <h2>Inside every <i>game</i></h2>
                    <div className="lpx-gc">
                        <div className="lpx-gc__card lpx-spot"><h3>Lineups</h3><p>Both teams on the pitch in their formation, with player photos, goals, cards and subs.</p><LineupMock /></div>
                        <div className="lpx-gc__card lpx-spot"><h3>On your Lock Screen</h3><p>In the iPhone app (coming soon), a followed game's score stays on your Lock Screen and in the Dynamic Island.</p><LockScreen /></div>
                        <div className="lpx-gc__card lpx-spot"><h3>Timeline & plays</h3><p>Goals, cards and subs as they happen, play-by-play for basketball, hockey and baseball, and drives for football.</p>
                            <ol className="lpx-tl">{[["63'", 'Goal', 'Example Forward', 'g'], ["58'", 'Sub', 'Example Mid on', 'v'], ["41'", 'Card', 'Example Back', 'y'], ["12'", 'Goal', 'Example Wing', 'g']].map(([m, k, n, c]) => <li key={m}><span>{m}</span><i className={c} /><b>{n}</b><small>{k}</small></li>)}</ol>
                        </div>
                    </div>
                </div>
            </section>

            <section className="lpx-band alt">
                <div className="lpx-wrap">
                    <span className="lpx-kicker">Everything in one place</span>
                    <h2>Built for game day</h2>
                    <div className="lpx-bento">
                        {[
                            ['Daily Top Picks', 'The teams most likely to win today, each with its win chance, fair line and the reason behind it.'],
                            ['Matchups', 'Team rankings, records, strength of schedule and injuries side by side.'],
                            ['Favorites', 'Star your teams and players. Their games show first and get a star.'],
                            ['Prices you trust', 'Compare sportsbook prices from your own Odds API key, with the vig removed.'],
                            ['Results & record', 'Every saved pick graded against the final box score, with your record by sport.'],
                            ['Works everywhere', 'In your browser on any phone or computer today. iPhone and Android apps coming soon.'],
                        ].map(([t, b], i) => <div key={t} className={`lpx-tile lpx-spot t${i}`}><h3>{t}</h3><p>{b}</p></div>)}
                    </div>
                </div>
            </section>

            <section className="lpx-band">
                <div className="lpx-wrap">
                    <span className="lpx-kicker">How it works</span>
                    <h2>From slate to <i>slip</i> in three steps</h2>
                    <ol className="lpx-steps">
                        {[['Pick a game or a player', 'Today’s slate loads with live scores, rosters and injuries.'], ['Check the history and the price', 'Hit rates, recent form, matchup splits and the line on one screen.'], ['Track it live', 'Save it, watch it count up during the game, and see how it graded.']].map(([t, b], i) => (
                            <li key={t} className="lpx-spot"><span className="lpx-steps__n">{i + 1}</span><h3>{t}</h3><p>{b}</p></li>
                        ))}
                    </ol>
                </div>
            </section>

            <section id="sports" className="lpx-band alt">
                <div className="lpx-wrap">
                    <span className="lpx-kicker">Sports</span>
                    <h2>Your leagues, all <i>covered</i></h2>
                    <div className="lpx-leagues">
                        {LEAGUES.map(([n, src]) => <div key={n} className="lpx-spot"><span className="lpx-logo"><img src={src} alt="" loading="lazy" /></span><b>{n}</b></div>)}
                    </div>
                </div>
            </section>

            <section className="lpx-band">
                <div className="lpx-wrap lpx-split">
                    <div className="lpx-split__copy">
                        <span className="lpx-kicker">Community</span>
                        <h2>Join the <i>Discord</i> free</h2>
                        <p>Talk through the slate with other bettors in the free game-day chat. Pro members also get the VIP channels for each sport.</p>
                        <div className="lpx-actions"><a className="lpx-btn lg glow" href={FREE_DISCORD} target="_blank" rel="noopener noreferrer"><DiscordIcon /> Join our free Discord</a></div>
                    </div>
                    <Tilt className="lpx-split__art" max={8}><DiscordMock /></Tilt>
                </div>
            </section>

            <section className="lpx-band alt">
                <div className="lpx-wrap lpx-data">
                    <div><span className="lpx-kicker">Trust</span><h2>Where every number <i>comes from</i></h2><p>If PickLabs can't source a number, it doesn't show one. When a feed is late, the screen says so instead of filling the gap.</p></div>
                    <div className="lpx-sources">
                        {[['Scores, rosters, injuries, box scores and game logs', 'Public sports data feeds'], ['Sportsbook prices', 'Your own The Odds API key, or prices you enter'], ['Hit rates, projections and fair lines', 'Calculated by PickLabs from the data above']].map(([w, f]) => <div key={w} className="lpx-spot"><b>{w}</b><span>{f}</span></div>)}
                    </div>
                </div>
            </section>

            <section id="pricing" className="lpx-band">
                <div className="lpx-wrap">
                    <span className="lpx-kicker">Pricing</span>
                    <h2>Start free. Go <i>Pro</i> when you're ready.</h2>
                    <div className="lpx-pricing">
                        <div className="lpx-plan lpx-spot">
                            <h3>Free</h3><div className="lpx-price">$0</div>
                            <ul className="lpx-ticks"><li>Free account in your browser</li><li>Today's games and scores</li><li>Free Game Day Chat on Discord</li></ul>
                            <button className="lpx-btn ghost" onClick={() => onNavigate('create')}>Create a free account</button>
                            <a className="lpx-btn ghost" href={FREE_DISCORD} target="_blank" rel="noopener noreferrer"><DiscordIcon /> Join Discord free</a>
                        </div>
                        <div className="lpx-plan pro lpx-spot">
                            <h3>PickLabs Pro</h3>
                            <ul className="lpx-ticks">{PRO.map(p => <li key={p}>{p}</li>)}</ul>
                            <div className="lpx-planlist">
                                {PLANS.map(p => <a key={p.key} href={p.url} target="_blank" rel="noopener noreferrer" className={p.key === 'yearly' ? 'best' : ''}><span><b>{p.name}</b>{p.note && <small>{p.note}</small>}</span><em>{p.price}<small>{p.per}</small></em></a>)}
                            </div>
                            <a className="lpx-btn glow" href={WHOP} target="_blank" rel="noopener noreferrer">Join PickLabs Pro on Whop</a>
                            <p className="lpx-fine">Paying and cancelling happen on Whop. Promo codes are entered there.</p>
                        </div>
                    </div>
                </div>
            </section>

            <section id="faq" className="lpx-band alt">
                <div className="lpx-wrap lpx-faqwrap">
                    <h2>Questions</h2>
                    <div className="lpx-faq">
                        {FAQ.map(([q, a], i) => (
                            <div key={q} className={`lpx-q${faq === i ? ' open' : ''}`}>
                                <button aria-expanded={faq === i} onClick={() => setFaq(faq === i ? null : i)}>{q}<span aria-hidden="true">+</span></button>
                                {faq === i && <p>{a}</p>}
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section className="lpx-cta">
                <div className="lpx-bars" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 8) * 0.15}s`, height: `${30 + ((i * 37) % 60)}%` }} />)}</div>
                <div className="lpx-wrap lpx-cta__row">
                    <div><h2>Start with today's <i>slate</i></h2><p>Free in your browser now. The iPhone and Android apps are coming soon.</p><StoreSoon /></div>
                    <div className="lpx-cta__btns"><button className="lpx-btn lg glow" onClick={() => onNavigate('create')}>Get started free</button><a className="lpx-btn lg ghost" href={FREE_DISCORD} target="_blank" rel="noopener noreferrer"><DiscordIcon /> Join Discord free</a></div>
                </div>
            </section>

            <footer className="lpx-foot">
                <div className="lpx-wrap lpx-foot__grid">
                    <div><img src="/picklabs-full-logo.svg" alt="PickLabs" className="lpx-logo-img" /><StoreSoon small /></div>
                    <nav aria-label="Product"><b>Product</b><a href="#features">Features</a><a href="#game-center">Game center</a><a href="#sports">Sports</a><a href="#pricing">Pricing</a></nav>
                    <nav aria-label="Community"><b>Community</b><a href={FREE_DISCORD} target="_blank" rel="noopener noreferrer">Free Discord</a><a href={WHOP} target="_blank" rel="noopener noreferrer">Whop</a><a href="#faq">FAQ</a></nav>
                </div>
                <div className="lpx-wrap">
                    <p><span className="lpx-21">21+</span> PickLabs is research software, not a sportsbook. Numbers are model estimates from public data, not guarantees and not betting advice. If gambling is a problem for you or someone you know, call 1-800-GAMBLER.</p>
                    <p className="lpx-fine">© {new Date().getFullYear()} PickLabs. League logos from ESPN. Sportsbook icons belong to their owners; PickLabs is not affiliated with them.</p>
                </div>
            </footer>
        </div>
    );
}
