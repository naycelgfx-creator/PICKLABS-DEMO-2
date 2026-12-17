import React from 'react';
import { Footer } from '../layout/Footer';
import { GlowingEffect } from '../ui/glowing-effect';
import { LogoCloud } from '../ui/logo-cloud-3';
import { BetSlipCompare } from '../ui/BetSlipCompare';

import { BlurFade } from '../ui/blur-fade';
import { ShimmerButton } from '../ui/shimmer-button';
import { ContainerScroll } from '../ui/container-scroll-animation';

import { ViewType } from '../shared/PremiumLockView';
import { ThemeToggle } from '../ui/theme-toggle';

interface LandingPageViewProps {
    onNavigate: (view: ViewType) => void;
}


const SPORTSBOOK_LOGOS = [
    { src: 'https://www.google.com/s2/favicons?domain=fanduel.com&sz=128', alt: 'FanDuel' },
    { src: 'https://www.google.com/s2/favicons?domain=draftkings.com&sz=128', alt: 'DraftKings' },
    { src: 'https://www.google.com/s2/favicons?domain=betmgm.com&sz=128', alt: 'BetMGM' },
    { src: 'https://www.google.com/s2/favicons?domain=caesars.com&sz=128', alt: 'Caesars Sportsbook' },
    { src: 'https://www.google.com/s2/favicons?domain=bet365.com&sz=128', alt: 'Bet365' },
    { src: 'https://www.google.com/s2/favicons?domain=kalshi.com&sz=128', alt: 'Kalshi' },
    { src: 'https://www.google.com/s2/favicons?domain=underdogfantasy.com&sz=128', alt: 'Underdog Fantasy' },
    { src: 'https://www.google.com/s2/favicons?domain=betrivers.com&sz=128', alt: 'BetRivers' },
    { src: 'https://www.google.com/s2/favicons?domain=getfliff.com&sz=128', alt: 'Fliff' },
    { src: 'https://www.google.com/s2/favicons?domain=sleeper.com&sz=128', alt: 'Sleeper' },
    { src: 'https://www.google.com/s2/favicons?domain=prizepicks.com&sz=128', alt: 'PrizePicks' },
    { src: 'https://www.google.com/s2/favicons?domain=hardrock.bet&sz=128', alt: 'Hard Rock Bet' },
    { src: 'https://www.google.com/s2/favicons?domain=novig.us&sz=128', alt: 'Novig' },
    { src: 'https://www.google.com/s2/favicons?domain=thescore.com&sz=128', alt: 'theScore Bet' },
    { src: 'https://www.google.com/s2/favicons?domain=pinnacle.com&sz=128', alt: 'Pinnacle' },
    { src: 'https://www.google.com/s2/favicons?domain=pointsbet.com&sz=128', alt: 'PointsBet' },
    { src: 'https://www.google.com/s2/favicons?domain=williamhill.com&sz=128', alt: 'William Hill' },
    { src: 'https://www.google.com/s2/favicons?domain=bovada.lv&sz=128', alt: 'Bovada' },
];






export const LandingPageView: React.FC<LandingPageViewProps> = ({ onNavigate }) => {

    // handleScrollToPricing removed as we navigate to pricing-page
    return (
        <div className="overflow-x-hidden w-full font-display bg-background-dark text-slate-100 min-h-screen selection:bg-primary selection:text-black">
            <header className="px-6 py-8 max-w-7xl mx-auto flex items-center justify-between">
                <a className="brand-logo flex items-center gap-3 w-fit group" href="#" onClick={(e) => { e.preventDefault(); onNavigate('landing-page'); }}>
                    <img
                        src="/picklabs-full-logo.svg"
                        alt="PickLabs Logo"
                        className="h-16 w-auto transition-transform duration-300 drop-shadow-[0_0_15px_rgba(13,242,13,0.3)] hover:scale-105"
                    />
                </a>
                <nav className="hidden md:flex items-center gap-8 text-[10px] font-black uppercase tracking-widest text-text-muted">
                    <a className="hover:text-primary transition-colors" href="#how-it-works">How It Works</a>
                    <a className="hover:text-primary transition-colors cursor-pointer" onClick={(e) => { e.preventDefault(); onNavigate('pricing-page'); }}>Pricing</a>
                    <a className="hover:text-primary transition-colors" href="#data-feed">Data Feed</a>
                    <a className="hover:text-primary transition-colors" href="/app/index.html" target="_blank" rel="noreferrer">Open App</a>
                </nav>
                <div className="flex items-center gap-2">
                    <ThemeToggle className="hidden md:flex" />
                    <button
                        onClick={() => onNavigate('live-board')}
                        className="hidden md:block px-5 py-2 bg-neutral-800 border border-border-muted rounded-full text-[10px] font-black uppercase tracking-widest text-text-main hover:border-primary/50 transition-all">
                        Enter
                    </button>
                    <button
                        onClick={() => onNavigate('login-page')}
                        className="px-6 py-2 bg-neutral-800 border border-border-muted rounded-full text-[10px] font-black uppercase tracking-widest text-text-main hover:border-primary/50 transition-all">
                        Log In
                    </button>
                </div>
            </header>

            <section className="relative pt-20 pb-16 px-6 hero-gradient">
                <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-12 lg:gap-16">

                    {/* ── Left: headline + CTAs ── */}
                    <div className="flex-1 text-center lg:text-left space-y-8">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-purple/10 border border-accent-purple/30 text-accent-purple text-[10px] font-black uppercase tracking-widest mb-4">
                            <span className="material-symbols-outlined text-sm">auto_awesome</span>
                            New: live sportsbook price comparison
                        </div>
                        {/* Hero headline — BlurFade staggered entrance */}
                        <BlurFade delay={0.1} inView blur="8px" duration={0.5}>
                            <h2 className="text-5xl md:text-7xl font-black italic uppercase tracking-tight text-text-main leading-tight">
                                Predict the <span className="text-primary">Unpredictable.</span>
                            </h2>
                        </BlurFade>
                        <p className="text-lg md:text-xl text-text-muted max-w-xl leading-relaxed">
                            Prop hit rates from real game logs, side-by-side sportsbook prices, EV with the vig removed, and a tracker that grades your picks. Built on free ESPN data.
                        </p>
                        <div className="flex flex-col md:flex-row items-center justify-center lg:justify-start gap-4 pt-4">
                            <ShimmerButton
                                onClick={(e) => { e.preventDefault(); onNavigate('pricing-page'); }}
                                shimmerColor="#ffffff"
                                shimmerDuration="2.5s"
                                shimmerSize="0.08em"
                                borderRadius="12px"
                                background="rgb(12 168 16)"
                                className="w-full md:w-auto px-10 py-5 font-black uppercase tracking-[0.2em] italic text-black text-sm hover:scale-105 transition-transform"
                            >
                                Start 7-Day Free Trial
                            </ShimmerButton>
                        </div>
                    </div>

                    {/* ── Right: Bet Slip Compare ── */}
                    <div className="flex-shrink-0 w-full lg:w-[340px] xl:w-[380px] pt-8 lg:pt-0">
                        <BetSlipCompare />
                    </div>

                </div>
            </section>

            <div className="bg-background-dark border-y border-border-muted py-4 px-6">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Available on Windows, Mac, iPhone and the web</p>
                    <div className="flex items-center gap-6 text-text-main drop-shadow-[0_0_12px_rgba(0,0,0,0.2)] dark:text-white dark:drop-shadow-[0_0_12px_rgba(255,255,255,0.5)]">
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-lg">laptop_windows</span>
                            <span className="text-[9px] font-bold uppercase tracking-tighter">Windows</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-lg">desktop_mac</span>
                            <span className="text-[9px] font-bold uppercase tracking-tighter">macOS</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-lg">phone_iphone</span>
                            <span className="text-[9px] font-bold uppercase tracking-tighter">iOS</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="bg-background-dark border-b border-border-muted">
                <div className="py-3 text-center mb-1">
                    <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-600">Compare prices across US sportsbooks with your own free Odds API key</p>
                </div>
                <LogoCloud
                    logos={SPORTSBOOK_LOGOS}
                    className="pb-4"
                />
            </div>

            <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-32 border-b border-border-muted">
                <div className="mb-20">
                    <h3 className="text-xs font-black uppercase tracking-[0.4em] text-primary mb-4">The Methodology</h3>
                    <h2 className="text-4xl md:text-5xl font-black italic uppercase text-text-main">How It Works</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                    <div className="terminal-panel p-8 group border-primary/10 relative">
                        <GlowingEffect spread={40} glow={true} disabled={false} proximity={64} inactiveZone={0.01} borderWidth={2} variant="green" />
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-6 group-hover:bg-primary group-hover:text-black transition-all">
                            <span className="material-symbols-outlined">hub</span>
                        </div>
                        <h4 className="text-lg font-black italic uppercase text-text-main mb-3 leading-tight">Hit Rates & Expected Value</h4>
                        <p className="text-sm text-slate-500 mb-6 font-medium">Proprietary engines running 10k+ game runs per matchup.</p>
                        <ul className="space-y-2">
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-primary rounded-full"></span> Monte Carlo v4.2
                            </li>
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-primary rounded-full"></span> Live Roster Sync
                            </li>
                        </ul>
                    </div>

                    <div className="terminal-panel p-8 group border-accent-purple/10 relative">
                        <GlowingEffect spread={40} glow={true} disabled={false} proximity={64} inactiveZone={0.01} borderWidth={2} variant="green" />
                        <div className="w-12 h-12 rounded-full bg-accent-purple/10 flex items-center justify-center text-accent-purple mb-6 group-hover:bg-accent-purple group-hover:text-white transition-all">
                            <span className="material-symbols-outlined">visibility</span>
                        </div>
                        <h4 className="text-lg font-black italic uppercase text-white mb-3 leading-tight">Sharp & Whale Intelligence</h4>
                        <p className="text-sm text-slate-500 mb-6 font-medium">Tracking pro money movements and large volume signals.</p>
                        <ul className="space-y-2">
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-accent-purple rounded-full"></span> Money Flow Heatmaps
                            </li>
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-accent-purple rounded-full"></span> Vegas Line Alerts
                            </li>
                        </ul>
                    </div>
                    <div className="terminal-panel p-8 group border-accent-blue/10 relative">
                        <GlowingEffect spread={40} glow={true} disabled={false} proximity={64} inactiveZone={0.01} borderWidth={2} variant="green" />
                        <div className="w-12 h-12 rounded-full bg-accent-blue/10 flex items-center justify-center text-accent-blue mb-6 group-hover:bg-accent-blue group-hover:text-white transition-all">
                            <span className="material-symbols-outlined">analytics</span>
                        </div>
                        <h4 className="text-lg font-black italic uppercase text-text-main mb-3 leading-tight">Stat-Prop Engine</h4>
                        <p className="text-sm text-slate-500 mb-6 font-medium">Historical player performance mapped against defenses.</p>
                        <ul className="space-y-2">
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-accent-blue rounded-full"></span> Micro-Trend Analysis
                            </li>
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-accent-blue rounded-full"></span> Value-Prop Alerts
                            </li>
                        </ul>
                    </div>
                    <div className="terminal-panel p-8 group border-primary/10 relative">
                        <GlowingEffect spread={40} glow={true} disabled={false} proximity={64} inactiveZone={0.01} borderWidth={2} variant="green" />
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-6 group-hover:bg-primary group-hover:text-black transition-all">
                            <span className="material-symbols-outlined">balance</span>
                        </div>
                        <h4 className="text-lg font-black italic uppercase text-white mb-3 leading-tight">Arbitrage & EV+ Tools</h4>
                        <p className="text-sm text-slate-500 mb-6 font-medium">Real game logs and real prices, with the vig removed.</p>
                        <ul className="space-y-2">
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-primary rounded-full"></span> EV From Real Prices
                            </li>
                            <li className="text-[10px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1 h-1 bg-primary rounded-full"></span> Best Price Per Side
                            </li>
                        </ul>
                    </div>
                </div>
            </section>







            {/* ── CONSUMER DATA FEED ── */}
            <section id="data-feed" className="w-full px-4 sm:px-6 py-24 bg-background-dark border-b border-border-muted">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">

                    {/* Left — copy */}
                    <div className="flex flex-col gap-6">
                        <span className="inline-flex items-center gap-2 self-start px-4 py-2 rounded-full border border-primary/30 bg-primary/5 text-[10px] font-black uppercase tracking-widest text-primary">
                            <span className="material-symbols-outlined text-sm">bolt</span>
                            Consumer Data Feed
                        </span>

                        <h2 className="text-4xl md:text-5xl font-black italic uppercase text-text-main tracking-tight leading-none">
                            The Fastest <span className="text-primary">Data<br />Engine</span> In Sports.
                        </h2>

                        <p className="text-text-muted text-sm leading-relaxed max-w-md">
                            PickLabs isn't just analytics; it's a fully integrated data pipeline. Get real-time game logs, precise player proposition tracking, and instant injury updates seconds before the sportsbooks react.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-2">
                            {[
                                { icon: 'sports_score', title: 'Live Match Coverage', desc: 'Live scores and play-by-play from ESPN.' },
                                { icon: 'personal_injury', title: 'Injury Intelligence', desc: 'Instant depth chart and roster adjustments.' },
                                { icon: 'query_stats', title: 'Advanced Player Logs', desc: 'Deep L5/L10/L20 vs Opponent historicals.' },
                                { icon: 'newspaper', title: 'Breaking News Filters', desc: 'Team and league news from ESPN.' },
                            ].map((feat, i) => (
                                <div key={i} className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                                        <span className="material-symbols-outlined text-primary text-base">{feat.icon}</span>
                                    </div>
                                    <div>
                                        <h4 className="text-[11px] font-black uppercase tracking-widest text-text-main">{feat.title}</h4>
                                        <p className="text-[10px] text-text-muted mt-0.5 leading-relaxed">{feat.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Right — live play-by-play terminal */}
                    <div className="relative rounded-[3.5rem] overflow-hidden border border-neutral-800 bg-[#0d0d0d] shadow-2xl">
                        {/* Window chrome */}
                        <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-800 bg-neutral-900/80">
                            <span className="w-3 h-3 rounded-full bg-red-500/80"></span>
                            <span className="w-3 h-3 rounded-full bg-yellow-500/80"></span>
                            <span className="w-3 h-3 rounded-full bg-primary/80"></span>
                            <span className="ml-4 text-[10px] font-mono font-bold text-slate-500 uppercase tracking-widest">Live Play-by-Play Feed</span>
                        </div>
                        {/* Feed rows */}
                        <div className="p-5 font-mono text-[11px] space-y-0 divide-y divide-neutral-800/60">
                            {[
                                { q: 'Q4', t: '02:14', type: 'EVENT', typeColor: 'text-primary', desc: 'L. James makes 28-foot three point jumper (A. Davis assists)' },
                                { q: 'Q4', t: '02:40', type: 'ALERT', typeColor: 'text-orange-400', desc: 'LAL Moneyline shifts from -110 to -145 across 4 books.' },
                                { q: 'Q4', t: '03:01', type: 'INJURY', typeColor: 'text-red-400', desc: 'S. Curry (GSW) heading to locker room (Ankle).' },
                                { q: 'Q4', t: '03:15', type: 'EVENT', typeColor: 'text-primary', desc: 'Golden State full timeout.' },
                                { q: 'Q4', t: '03:44', type: 'ALERT', typeColor: 'text-orange-400', desc: 'GSW spread moves from +3 to +5.5 at 3 books.' },
                                { q: 'Q4', t: '04:10', type: 'EVENT', typeColor: 'text-primary', desc: 'A. Davis with the block — turnover GSW.' },
                            ].map((row, i) => (
                                <div key={i} className="flex items-start gap-3 py-3">
                                    <div className="flex flex-col items-end w-12 flex-shrink-0">
                                        <span className="text-slate-600 text-[10px]">{row.q}</span>
                                        <span className="text-slate-500 text-[10px]">{row.t}</span>
                                    </div>
                                    <span className={`text-[9px] font-black uppercase w-12 flex-shrink-0 pt-0.5 ${row.typeColor}`}>{row.type}</span>
                                    <span className="text-slate-300 leading-relaxed text-[10px]">{row.desc}</span>
                                </div>
                            ))}
                            <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-16 mt-1 align-middle"></span>
                        </div>
                    </div>
                </div>
            </section>

            {/* ── SCROLL ANIMATION ── */}
            <section className="w-full bg-background-dark border-b border-border-muted overflow-hidden">
                <div className="flex flex-col overflow-hidden">
                    <ContainerScroll
                        titleComponent={
                            <>
                                <h1 className="text-4xl md:text-5xl font-black italic uppercase text-text-main tracking-tight leading-none mb-4">
                                    Witness the <span className="text-primary">Power</span> of <br />
                                    <span className="text-4xl md:text-[6rem] font-black mt-2 leading-none">
                                        Data Intelligence
                                    </span>
                                </h1>
                            </>
                        }
                    >
                        <img
                            src="/Screenshot 2026-02-28 at 6.02.26 AM.png"
                            alt="PickLabs Dashboard"
                            className="mx-auto rounded-[3.5rem] object-cover h-full object-left-top"
                            draggable={false}
                        />
                    </ContainerScroll>
                </div>
            </section>

            {/* Section pricing removed to push users to the new page */}

            <Footer />
        </div >
    );
};
