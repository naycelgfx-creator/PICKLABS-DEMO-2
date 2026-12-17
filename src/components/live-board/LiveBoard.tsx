import React, { useState, useEffect, useCallback } from 'react';
import { SportsNav } from './SportsNav';
import { SoccerLeagueNav } from './SoccerLeagueNav';
import { TennisSubNav } from './TennisSubNav';
import { NASCARSubNav } from './NASCARSubNav';
import { GolfSubNav } from './GolfSubNav';
import { TennisTournamentPanel } from './TennisTournamentPanel';
import { GolfLeaderboardPanel } from './GolfLeaderboardPanel';
import { NASCARRacePanel } from './NASCARRacePanel';
import { GameCard } from './GameCard';
import { BetSlip } from './BetSlip';
import { DateFilter } from './DateFilter';
import { StandingsWidget } from './StandingsWidget';
import { SPORTS, Game } from '../../data/mockGames';
import { BetPick } from '../../App';
import { ESPNScoreboardPanel } from './ESPNScoreboardPanel';
import { APP_SPORT_TO_ESPN, SOCCER_LEAGUES, fetchESPNScoreboardByDate, ESPNGame, SportKey } from '../../data/espnScoreboard';
import { generateAIPrediction, fetchTeamLastFive } from '../../data/espnTeams';
import { RookieGuideBanner } from '../shared/RookieGuideBanner';
import { useRookieMode } from '../../contexts/RookieModeContext';
import { getCurrentUser, isAdminEmail } from '../../data/PickLabsAuthDB';
import { useActiveSports } from '../../hooks/useActiveSports';
import { PickLabsAnalysisModal } from './PickLabsAnalysisModal';

// Removed LockedPremiumCard as it's replaced by LockedGameCard

const LockedGameCard = ({ onUnlock }: { onUnlock: () => boolean | void }) => {
    const [isShaking, setIsShaking] = useState(false);
    return (
        <div className="flex justify-center items-center p-8 bg-neutral-900 border border-primary/20 rounded-[3.5rem]">
            <div className="text-center">
                <div className="w-12 h-12 mx-auto rounded-full border border-primary/30 flex items-center justify-center mb-4 bg-primary/5 shadow-[0_0_10px_rgba(163,255,0,0.1)]">
                    <span className="material-symbols-outlined text-primary text-2xl">lock</span>
                </div>
                <h3 className="text-xl font-black text-white italic tracking-tighter uppercase mb-2">Locked Game</h3>
                <p className="text-[10px] text-slate-400 font-medium mb-4 leading-relaxed max-w-[250px] mx-auto">
                    Use <span className="text-primary font-bold">1 AI Token</span> to unlock predictions for this specific game.
                </p>
                <button
                    onClick={() => {
                        const success = onUnlock();
                        if (!success) {
                            setIsShaking(true);
                            setTimeout(() => setIsShaking(false), 500);
                        }
                    }}
                    className={`w-full bg-primary text-black font-black uppercase tracking-widest text-[10px] py-3 rounded-full hover:bg-white hover:shadow-[0_0_15px_rgba(163,255,0,0.4)] transition-all flex items-center justify-center gap-1.5 group ${isShaking ? 'animate-shake bg-red-500/20 text-red-500 hover:bg-red-500/30' : ''}`}
                >
                    <span className="material-symbols-outlined text-black group-hover:-rotate-12 transition-transform text-sm">key</span>
                    Unlock Game
                </button>
            </div>
        </div>
    );
};

interface LiveBoardProps {
    setCurrentView: (view: 'live-board' | 'matchup-terminal') => void;
    onSelectGame: (game: Game) => void;
    betSlip: BetPick[];
    setBetSlip: React.Dispatch<React.SetStateAction<BetPick[]>>;
    activeTickets: BetPick[][];
    setActiveTickets: React.Dispatch<React.SetStateAction<BetPick[][]>>;
    onAddBet: (bet: Omit<BetPick, 'id'>) => void;
    onPlaceTicket?: (ticket: BetPick[], stake: number) => void;
    onResolveTicket?: (ticketIndex: number, status: 'WON' | 'LOST', stake: number, payout: number) => void;
}

// Convert an ESPN game into the app's Game shape — uses real AI prediction engine
export const espnGameToGame = (eg: ESPNGame, homeForm: ('W' | 'L' | 'D')[] = [], awayForm: ('W' | 'L' | 'D')[] = []): Game => {
    const isLive = eg.status === 'in';
    const isFinal = eg.status === 'post';

    // Use real AI prediction engine from espnTeams
    const prediction = generateAIPrediction(
        eg.homeTeam.record,
        eg.awayTeam.record,
        eg.sport,
        homeForm,
        awayForm,
    );

    const gameDate = eg.date ? eg.date.split('T')[0] : new Date().toISOString().split('T')[0];
    const statusLabel = isLive
        ? eg.statusDetail || 'LIVE'
        : isFinal
            ? `Final • ${eg.awayTeam.score}–${eg.homeTeam.score}`
            : eg.statusDetail || 'Upcoming';

    // Fallback form from record pct when ESPN schedule data unavailable
    const recordForm = (record: string): ('W' | 'L')[] => {
        const [w, l] = record.split('-').map(Number);
        const pct = (w || 0) / Math.max((w || 0) + (l || 0), 1);
        return Array.from({ length: 5 }, (_, i) => {
            // deterministic from record
            return ((w || 0) + i) % Math.round(1 / Math.max(1 - pct, 0.01)) === 0 ? 'L' : 'W';
        });
    };

    return {
        id: `espn-${eg.id}`,
        sport: eg.sport,
        sportLogo: eg.sport === 'CBB' ? '/CBB_logo.webp' :
            eg.sport === 'NCAAW' ? '/NCAAW_logo.webp' :
                eg.sport === 'CFB' ? '/NCAAF_logo.webp' :
                    `https://a.espncdn.com/i/teamlogos/leagues/500/${eg.sport.toLowerCase()}.png`,
        status: isLive ? 'LIVE' : 'UPCOMING',
        timeLabel: statusLabel,
        matchupId: `#PL-${eg.id}`,
        date: gameDate,
        league: eg.sport,
        broadcast: eg.broadcast,
        venue: {
            name: eg.venue,
            location: eg.city,
        },
        awayTeam: {
            id: eg.awayTeam.id,
            name: eg.awayTeam.displayName,
            logo: eg.awayTeam.logo,
            record: eg.awayTeam.record,
            color: `#${eg.awayTeam.color}`,
            winProb: prediction.awayWinProb,
            recentForm: (awayForm.length >= 3 ? awayForm : recordForm(eg.awayTeam.record)).map(f => f === 'D' ? 'L' : f) as ('W' | 'L')[],
            score: isLive || isFinal ? parseInt(eg.awayTeam.score) || undefined : undefined,
        },
        homeTeam: {
            id: eg.homeTeam.id,
            name: eg.homeTeam.displayName,
            logo: eg.homeTeam.logo,
            record: eg.homeTeam.record,
            color: `#${eg.homeTeam.color}`,
            winProb: prediction.homeWinProb,
            recentForm: (homeForm.length >= 3 ? homeForm : recordForm(eg.homeTeam.record)).map(f => f === 'D' ? 'L' : f) as ('W' | 'L')[],
            score: isLive || isFinal ? parseInt(eg.homeTeam.score) || undefined : undefined,
        },
        odds: {
            moneyline: prediction.moneylineHome,
            spread: prediction.spread,
            overUnder: { value: prediction.total, pick: prediction.overUnderPick },
        },
        streakLabel: `PickLabs AI · ${prediction.confidence}% confidence · ${prediction.insight}`,
    };
};

// Enrich a list of raw ESPN games with real last-5 form data (async)
export const enrichWithLastFive = async (games: ESPNGame[], sport: string): Promise<Game[]> => {
    const results = await Promise.allSettled(
        games.map(async eg => {
            const [homeForm, awayForm] = await Promise.all([
                fetchTeamLastFive(eg.homeTeam.displayName, sport).catch(() => [] as ('W' | 'L' | 'D')[]),
                fetchTeamLastFive(eg.awayTeam.displayName, sport).catch(() => [] as ('W' | 'L' | 'D')[]),
            ]);
            return espnGameToGame(eg, homeForm, awayForm);
        })
    );
    return results.map((r, i) =>
        r.status === 'fulfilled' ? r.value : espnGameToGame(games[i])
    );
};

export const LiveBoard: React.FC<LiveBoardProps> = ({ setCurrentView, onSelectGame, betSlip, setBetSlip, activeTickets, setActiveTickets, onAddBet, onPlaceTicket }) => {
    const [activeSport, setActiveSport] = useState<string>(SPORTS[0]);
    const [activeTab, setActiveTab] = useState<'espn' | 'simulated' | 'standings'>('espn');
    const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');
    const [showPublicBets, setShowPublicBets] = useState<boolean>(true);
    const [showBetSlip, setShowBetSlip] = useState<boolean>(true);
    const today = (() => { const d = new Date(); const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${day}`; })();
    const [selectedDate, setSelectedDate] = useState<string>(today);
    const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
    const [analysisModalGame, setAnalysisModalGame] = useState<Game | null>(null);

    const { activeSports } = useActiveSports(selectedDate);

    const toggleSection = (label: string) => {
        setCollapsedSections(prev => ({ ...prev, [label]: !prev[label] }));
    };

    // Persist unlocked free mode games
    const [unlockedGames, setUnlockedGames] = useState<Set<string>>(() => {
        try {
            const saved = localStorage.getItem('picklabs_unlocked_games');
            if (saved) return new Set(JSON.parse(saved));
        } catch { /* ignore */ }
        return new Set();
    });

    useEffect(() => {
        localStorage.setItem('picklabs_unlocked_games', JSON.stringify(Array.from(unlockedGames)));
    }, [unlockedGames]);

    // Context / Auth for Premium feature gating
    const { incrementQuota } = useRookieMode();
    const user = getCurrentUser();
    const isPremiumUser = user?.isPremium || isAdminEmail(user?.email || '');

    // Soccer league sub-selection (defaults to EPL)
    const [activeSoccerLeague, setActiveSoccerLeague] = useState<SportKey>('Soccer.EPL');
    const isSoccer = activeSport === 'Soccer';

    // Tennis tour sub-selection (defaults to ATP)
    const [activeTennisTour, setActiveTennisTour] = useState<SportKey>('Tennis.ATP');
    const isTennis = activeSport === 'Tennis';
    const isGolf = activeSport === 'Golf';

    // NASCAR series sub-selection (defaults to Cup)
    const [activeNASCARSeries, setActiveNASCARSeries] = useState<SportKey>('Racing.NASCAR.CUP');
    const isNASCAR = activeSport === 'NASCAR';

    // Golf league sub-selection (defaults to PGA)
    const [activeGolfLeague, setActiveGolfLeague] = useState<SportKey>('Golf.PGA');

    // Sports that use TennisTournamentPanel (player-vs-player matches)
    const useTennisPanel = isTennis;
    // Golf uses dedicated leaderboard panel
    const useGolfPanel = isGolf;
    // NASCAR uses dedicated race panel
    const useNASCARPanel = isNASCAR;

    // The effective ESPN key: for Soccer use selected sub-league, for Tennis use selected tour, for Golf use PGA
    const effectiveEspnKey: SportKey | null = isSoccer
        ? activeSoccerLeague
        : isTennis
            ? activeTennisTour
            : isNASCAR
                ? activeNASCARSeries
                : isGolf
                    ? activeGolfLeague
                    : (APP_SPORT_TO_ESPN[activeSport] as SportKey | null);

    // Real ESPN games for Simulated tab
    const [espnGames, setEspnGames] = useState<Game[]>([]);
    const [loadingEspn, setLoadingEspn] = useState(false);

    const hasESPN = effectiveEspnKey !== null;

    const loadGamesData = useCallback(async () => {
        if (!effectiveEspnKey) {
            // Sport has no ESPN scoreboard support — show no games
            setEspnGames([]);
            return;
        }
        setLoadingEspn(true);
        try {
            const raw = await fetchESPNScoreboardByDate(effectiveEspnKey, selectedDate);
            let games = raw.length > 0 ? raw.map(eg => espnGameToGame(eg)) : [];
            // First pass: fast render with record-based prediction
            setEspnGames(games);

            if (raw.length > 0) {
                if (activeTab === 'simulated') {
                    try {
                        const payload = {
                            games: games.map(g => {
                                let decOdds = 1.90; // Default -110 odds manually parse
                                if (g.odds.moneyline && g.odds.moneyline !== 'N/A') {
                                    const ml = parseInt(g.odds.moneyline.replace(/[^0-9-]/g, ''));
                                    if (!isNaN(ml)) {
                                        decOdds = ml < 0 ? (100 / Math.abs(ml)) + 1 : (ml / 100) + 1;
                                    }
                                }
                                return { id: g.id, odds: decOdds };
                            })
                        };
                        const res = await fetch('http://localhost:8005/api/predict', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(payload)
                        });
                        const data = await res.json();
                        if (data.status === 'success' && data.predictions) {
                            games = games.map(g => {
                                if (data.predictions[g.id]) {
                                    return {
                                        ...g,
                                        aiData: data.predictions[g.id],
                                        streakLabel: <><span className="material-symbols-outlined text-orange-500 text-[10px] align-middle mr-1">local_fire_department</span> AI STRATEGY ACTIVE</>
                                    };
                                }
                                return g;
                            });
                        }
                    } catch {
                        console.warn('Backend AI API unavailable, generating local strategy fallback');
                        // Fallback: Generate reasonable AI data locally so buttons always work
                        games = games.map(g => {
                            const prob = g.homeTeam.winProb || 50;
                            const edge = parseFloat((Math.random() * 8 + 1).toFixed(1));
                            return {
                                ...g,
                                aiData: {
                                    ai_probability: prob,
                                    edge,
                                    suggestions: {
                                        kelly: Math.max(10, prob * 2),
                                        fixed: 50,
                                        target: Math.max(20, (100 - prob) * 1.5)
                                    }
                                },
                                streakLabel: <><span className="material-symbols-outlined text-orange-500 text-[10px] align-middle mr-1">local_fire_department</span> LOCAL AI STRATEGY</>
                            };
                        });
                    }
                    setEspnGames(games);
                } else {
                    // Second pass: enrich with real last-5 W/L from ESPN schedule (async)
                    const enriched = await enrichWithLastFive(raw, activeSport);
                    setEspnGames(enriched);
                }
            }
        } catch {
            setEspnGames([]);
        } finally {
            setLoadingEspn(false);
        }
    }, [effectiveEspnKey, selectedDate, activeSport, activeTab]);

    useEffect(() => {
        loadGamesData();
    }, [loadGamesData]);

    // Split games into three status buckets
    const liveGames = espnGames.filter(g => g.status === 'LIVE');
    const upcomingGames = espnGames.filter(g => g.status === 'UPCOMING');
    const finalGames = espnGames.filter(g => g.status !== 'LIVE' && g.status !== 'UPCOMING');

    const statusSections = [
        { label: 'LIVE NOW', games: liveGames, dot: 'green' as const },
        { label: 'UPCOMING', games: upcomingGames, dot: 'yellow' as const },
        { label: 'FINAL', games: finalGames, dot: 'grey' as const },
    ].filter(s => s.games.length > 0);

    return (
        <>
            <SportsNav activeSport={activeSport} activeSports={activeSports} onSelectSport={(sport) => {
                setActiveSport(sport);
                const espnKey = sport === 'Soccer' ? activeSoccerLeague
                    : sport === 'Tennis' ? activeTennisTour
                        : APP_SPORT_TO_ESPN[sport];
                setActiveTab(espnKey ? 'espn' : 'simulated');
            }} />

            {/* Soccer league sub-nav */}
            {isSoccer && (
                <SoccerLeagueNav
                    activeLeague={activeSoccerLeague}
                    onSelectLeague={(league) => {
                        setActiveSoccerLeague(league);
                        setActiveTab('espn');
                    }}
                />
            )}

            {/* Tennis tour sub-nav — ATP / WTA */}
            {isTennis && (
                <TennisSubNav
                    activeTour={activeTennisTour}
                    onSelectTour={(tour) => {
                        setActiveTennisTour(tour);
                        setActiveTab('espn');
                    }}
                />
            )}

            {/* NASCAR series sub-nav — Cup / Xfinity / Truck */}
            {isNASCAR && (
                <NASCARSubNav
                    activeSeries={activeNASCARSeries}
                    onSelectSeries={(series) => {
                        setActiveNASCARSeries(series);
                        setActiveTab('espn');
                    }}
                />
            )}

            {/* Golf league sub-nav — PGA / LIV / LPGA */}
            {isGolf && (
                <GolfSubNav
                    activeLeague={activeGolfLeague}
                    onSelectLeague={(league) => {
                        setActiveGolfLeague(league);
                        setActiveTab('espn');
                    }}
                />
            )}

            <DateFilter selectedDate={selectedDate} onSelectDate={setSelectedDate} activeSport={activeSport} />
            <main className="max-w-[1536px] mx-auto px-2 sm:px-6 py-2 grid grid-cols-12 gap-2 sm:gap-6 relative w-full overflow-hidden">
                <div className="col-span-12 lg:col-span-9 space-y-4 sm:space-y-6">
                    <RookieGuideBanner />
                    {/* Header (Bento) */}
                    <div className="bento-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0 mb-6 p-6">
                        <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto">
                            {/* Title: show league/tour name for soccer/tennis/golf, else sport name */}
                            {isSoccer ? (
                                <div className="flex items-center gap-3">
                                    <h2 className="text-2xl font-black text-text-main italic uppercase">
                                        {SOCCER_LEAGUES.find(l => l.key === activeSoccerLeague)?.label ?? 'Soccer'} Live Board
                                    </h2>
                                    <img
                                        src={SOCCER_LEAGUES.find(l => l.key === activeSoccerLeague)?.logo}
                                        alt=""
                                        className="h-7 w-7 object-contain"
                                        onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                    />
                                </div>
                            ) : isTennis ? (
                                <h2 className="text-2xl font-black text-text-main italic uppercase">
                                    {activeTennisTour === 'Tennis.ATP' ? 'ATP Tour' : 'WTA Tour'} Live Board
                                </h2>
                            ) : isNASCAR ? (
                                <h2 className="text-2xl font-black text-text-main italic uppercase">
                                    {activeNASCARSeries === 'Racing.NASCAR.CUP' ? 'Cup Series' : activeNASCARSeries === 'Racing.NASCAR.XFINITY' ? 'Xfinity Series' : 'Truck Series'} Live Board
                                </h2>
                            ) : isGolf ? (
                                <h2 className="text-2xl font-black text-text-main italic uppercase">
                                    {activeGolfLeague === 'Golf.PGA' ? 'PGA Tour' : activeGolfLeague === 'Golf.LIV' ? 'LIV Golf' : 'LPGA Tour'} Live Board
                                </h2>
                            ) : (
                                <h2 className="text-2xl font-black text-text-main italic uppercase">{activeSport} Live Board</h2>
                            )}
                        </div>

                        <div className="flex flex-wrap sm:flex-nowrap gap-1 w-full sm:w-auto overflow-x-auto scrollbar-hide">
                            {/* Refresh toggle */}
                            <button
                                onClick={() => loadGamesData()}
                                title="Refresh Data"
                                className={`flex items-center gap-1.5 px-4 py-2 rounded-full border text-[10px] font-black uppercase tracking-wider transition-all ${loadingEspn
                                    ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-400'
                                    : 'border-white/10 text-text-muted hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                <span className={`material-symbols-outlined text-sm ${loadingEspn ? 'animate-spin' : ''}`}>refresh</span>
                                <span className="hidden sm:inline">Refresh</span>
                            </button>
                            {/* Public Bets toggle */}
                            <button
                                onClick={() => setShowPublicBets(p => !p)}
                                title={showPublicBets ? 'Hide Public Bets' : 'Show Public Bets'}
                                className={`flex items-center gap-1.5 px-4 py-2 rounded-full border text-[10px] font-black uppercase tracking-wider transition-all ${showPublicBets
                                    ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-400'
                                    : 'border-white/10 text-text-muted hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                <span className="material-symbols-outlined text-sm">group</span>
                                <span className="hidden sm:inline">Public</span>
                            </button>
                            {/* Bet Slip toggle */}
                            <button
                                onClick={() => setShowBetSlip(p => !p)}
                                title={showBetSlip ? 'Hide Bet Slip' : 'Show Bet Slip'}
                                className={`flex items-center gap-1.5 px-4 py-2 rounded-full border text-[10px] font-black uppercase tracking-wider transition-all ${showBetSlip
                                    ? 'bg-accent-purple/10 border-accent-purple/40 text-accent-purple'
                                    : 'border-white/10 text-text-muted hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                <span className="material-symbols-outlined text-sm">receipt_long</span>
                                <span className="hidden sm:inline">Slip</span>
                                {betSlip.length > 0 && (
                                    <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-accent-purple text-white text-[9px] font-black">
                                        {betSlip.length}
                                    </span>
                                )}
                            </button>
                            {/* List view */}
                            <button
                                onClick={() => setLayoutMode('list')}
                                title="List View"
                                className={`p-2 rounded-full border transition-all ${layoutMode === 'list'
                                    ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-400'
                                    : 'border-white/10 text-text-muted hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                <span className="material-symbols-outlined text-sm">view_list</span>
                            </button>
                            <button
                                onClick={() => setLayoutMode('grid')}
                                title="Grid View"
                                className={`p-2 rounded-full border transition-all ${layoutMode === 'grid'
                                    ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-400'
                                    : 'border-white/10 text-text-muted hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                <span className="material-symbols-outlined text-sm">grid_view</span>
                            </button>
                        </div>
                    </div>

                    {/* Tab Toggle */}
                    <div className="flex gap-1 bg-neutral-900 border border-neutral-800 rounded-full p-1.5 w-fit">
                        <button
                            onClick={() => setActiveTab('espn')}
                            disabled={!hasESPN}
                            className={`flex items-center gap-2 px-6 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all ${activeTab === 'espn' && hasESPN
                                ? 'bg-primary text-black shadow'
                                : 'text-slate-500 hover:text-text-main disabled:opacity-30 disabled:cursor-not-allowed'
                                }`}
                        >
                            <span className="material-symbols-outlined text-[14px]">wifi</span>
                            PickLabs Live
                        </button>
                        <button
                            onClick={() => setActiveTab('simulated')}
                            className={`flex items-center gap-2 px-6 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all ${activeTab === 'simulated'
                                ? 'bg-neutral-700 text-white shadow'
                                : 'text-slate-500 hover:text-text-main'
                                }`}
                        >
                            <span className="material-symbols-outlined text-[14px]">smart_toy</span>
                            AI Predictions
                        </button>
                        <button
                            onClick={() => setActiveTab('standings')}
                            className={`flex items-center gap-2 px-6 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all ${activeTab === 'standings'
                                ? 'bg-neutral-700 text-white shadow'
                                : 'text-slate-500 hover:text-text-main'
                                }`}
                        >
                            <span className="material-symbols-outlined text-[14px]">leaderboard</span>
                            Standings
                        </button>
                    </div>

                    {/* Standings Tab */}
                    {activeTab === 'standings' && (
                        <StandingsWidget sportKey={effectiveEspnKey || activeSport} />
                    )}

                    {/* ESPN Live Tab */}
                    {activeTab === 'espn' && hasESPN && (
                        useTennisPanel ? (
                            // Tennis: player-vs-player with sets & country flags
                            <TennisTournamentPanel
                                sportKey={effectiveEspnKey!}
                                selectedDate={selectedDate}
                                onSelectGame={(game) => {
                                    onSelectGame(game);
                                    setCurrentView('matchup-terminal');
                                }}
                            />
                        ) : useGolfPanel ? (
                            // Golf: full tournament leaderboard
                            <GolfLeaderboardPanel
                                sportKey={effectiveEspnKey!}
                                selectedDate={selectedDate}
                                onSelectGame={(game) => {
                                    onSelectGame(game);
                                    setCurrentView('matchup-terminal');
                                }}
                            />
                        ) : useNASCARPanel ? (
                            <NASCARRacePanel
                                sportKey={effectiveEspnKey!}
                                onSelectGame={(game) => {
                                    onSelectGame(game);
                                    setCurrentView('matchup-terminal');
                                }}
                            />
                        ) : (
                            // All team sports: standard ESPN scoreboard panel
                            <ESPNScoreboardPanel
                                sport={activeSport}
                                selectedDate={selectedDate}
                                overrideSportKey={effectiveEspnKey ?? undefined}
                                layoutMode={layoutMode}
                                onSelectGame={(espnGame) => {
                                    const game = espnGameToGame(espnGame);
                                    onSelectGame(game);
                                    setCurrentView('matchup-terminal');
                                }}
                            />
                        )
                    )}

                    {/* AI Predictions Tab — real ESPN games mapped to Game format */}
                    {activeTab === 'simulated' && (
                        <div className="space-y-8">
                            {/* Banner explaining this uses real ESPN game context */}
                            <div className="flex items-center gap-2 p-4 bg-primary/5 border border-primary/20 rounded-[2rem]">
                                <span className="material-symbols-outlined text-primary text-sm">psychology</span>
                                <p className="text-[11px] text-slate-400">
                                    <span className="text-primary font-bold">PickLabs AI Predictions — </span>
                                    Real games with AI-generated odds, props &amp; win probabilities. Click any card to open full AI Matchup Analysis.
                                </p>
                                {loadingEspn && (
                                    <span className="ml-auto text-[9px] text-slate-600 font-bold animate-pulse">Loading games...</span>
                                )}
                            </div>

                            {espnGames.length > 0 ? (
                                <div className="space-y-10">
                                    {statusSections.map(section => {
                                        const isCollapsed = collapsedSections[section.label];
                                        return (
                                            <div key={section.label} className="space-y-4">
                                                {/* Section header with colored indicator dot */}
                                                <div
                                                    className="flex items-center gap-3 pb-2 border-b border-border-muted/40 cursor-pointer group"
                                                    onClick={() => toggleSection(section.label)}
                                                >
                                                    {section.dot === 'green' && (
                                                        <span className="relative flex h-2.5 w-2.5">
                                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                                                        </span>
                                                    )}
                                                    {section.dot === 'yellow' && (
                                                        <span className="inline-flex rounded-full h-2.5 w-2.5 bg-yellow-400"></span>
                                                    )}
                                                    {section.dot === 'grey' && (
                                                        <span className="inline-flex rounded-full h-2.5 w-2.5 bg-neutral-500"></span>
                                                    )}
                                                    <h3 className={`font-black uppercase tracking-widest text-xs ${section.dot === 'green' ? 'text-green-400' :
                                                        section.dot === 'yellow' ? 'text-yellow-400' :
                                                            'text-neutral-500'
                                                        }`}>{section.label}</h3>
                                                    <span className="text-[10px] font-bold text-neutral-600">({section.games.length})</span>
                                                    <div className="h-px bg-gradient-to-r from-border-muted/40 to-transparent flex-1 transition-colors group-hover:from-border-muted/60"></div>
                                                    <span className={`material-symbols-outlined text-slate-500 text-[16px] transition-transform duration-300 ${isCollapsed ? '-rotate-90' : 'rotate-0'}`}>
                                                        expand_more
                                                    </span>
                                                </div>

                                                {!isCollapsed && (
                                                    <div className={layoutMode === 'grid'
                                                        ? 'grid grid-cols-1 xl:grid-cols-2 gap-6'
                                                        : 'flex flex-col gap-3'
                                                    }>
                                                        {section.games.map(game => {
                                                            // Block AI predictions individually for all non-premium users unless unlocked
                                                            if (activeTab === 'simulated' && !isPremiumUser && !unlockedGames.has(game.id)) {
                                                                return <LockedGameCard key={`locked-${game.id}`} onUnlock={() => {
                                                                    if (incrementQuota()) {
                                                                        setUnlockedGames(prev => new Set(prev).add(game.id));
                                                                        return true;
                                                                    }
                                                                    return false;
                                                                }} />;
                                                            }

                                                            // Otherwise, render the standard game card
                                                            return (
                                                                <GameCard
                                                                    key={game.id}
                                                                    game={game}
                                                                    betSlip={betSlip}
                                                                    isUnlocked={unlockedGames.has(game.id)}
                                                                    publicBettingOpen={showPublicBets}
                                                                    onPublicBettingToggle={() => setShowPublicBets(p => !p)}
                                                                    onSelectGame={() => {
                                                                        setAnalysisModalGame(game);
                                                                    }}
                                                                    onAddBet={onAddBet}
                                                                />
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>
                            ) : loadingEspn ? (
                                <div className="col-span-full py-20 flex flex-col items-center justify-center text-center border border-dashed border-border-muted rounded-[3.5rem] bg-[#0a0f16]">
                                    <span className="material-symbols-outlined text-4xl text-primary mb-2 animate-pulse">sports_basketball</span>
                                    <h3 className="text-text-main font-black uppercase tracking-widest text-sm mb-1">Loading Games</h3>
                                    <p className="text-text-muted text-xs">Fetching live data...</p>
                                </div>
                            ) : (
                                <div className="col-span-full py-20 flex flex-col items-center justify-center text-center border border-dashed border-border-muted rounded-[3.5rem] bg-[#0a0f16]">
                                    <span className="material-symbols-outlined text-4xl text-slate-500 mb-2">event_busy</span>
                                    <h3 className="text-text-main font-black uppercase tracking-widest text-sm mb-1">No Games Scheduled</h3>
                                    <p className="text-text-muted text-xs">
                                        There are no {activeSport} games on {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                {showBetSlip && <BetSlip betSlip={betSlip} setBetSlip={setBetSlip} activeTickets={activeTickets} setActiveTickets={setActiveTickets} onPlaceTicket={onPlaceTicket} onClose={() => setShowBetSlip(false)} />}
            </main>
            {analysisModalGame && (
                <PickLabsAnalysisModal
                    game={analysisModalGame}
                    onClose={() => setAnalysisModalGame(null)}
                    onAddBet={(bet) => {
                        onAddBet(bet);
                        setAnalysisModalGame(null);
                    }}
                />
            )}
        </>
    );
};
