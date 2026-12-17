import React from 'react';
import { cn } from '../../lib/utils';
import { SPORTS } from '../../data/mockGames';

// ── Sport logos — 2-tier fallback ────────────────────────────────────────────
// Tier 1 (primary): ESPN CDN — best quality, real league logos for major US sports
// Tier 2 (fallback): CBS Sports SVG CDN — sport category icons (confirmed working)
// Tier 3: Material Symbols icon (always available)
export const SPORT_LOGOS: Record<string, { primary: string; fallback: string }> = {
    NBA: {
        primary: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png',
        fallback: 'https://sports.cbsimg.net/fly/images/icon-logos/basketball.svg',
    },
    NFL: {
        primary: 'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png',
        fallback: 'https://sports.cbsimg.net/fly/images/icon-logos/football.svg',
    },
    MLB: {
        primary: 'https://a.espncdn.com/i/teamlogos/leagues/500/mlb.png',
        fallback: 'https://sports.cbsimg.net/fly/images/icon-logos/baseball.svg',
    },
    NHL: {
        primary: 'https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png',
        fallback: 'https://sports.cbsimg.net/fly/images/icon-logos/hockey.svg',
    },
    WNBA: {
        primary: '/wnba-logo-new.webp',
        fallback: 'https://sports.cbsimg.net/fly/images/icon-logos/basketball.svg',
    },
    CFB: {
        primary: '/NCAAF_logo.webp',
        fallback: '/NCAAF_logo.webp',
    },
    NCAAM: {
        primary: '/CBB_logo.webp',
        fallback: '/CBB_logo.webp',
    },
    NCAAB: {
        primary: '/NCAAB_logo.webp',
        fallback: '/NCAAB_logo.webp',
    },
    NCAAW: {
        primary: '/NCAAW_logo.webp',
        fallback: '/NCAAW_logo.webp',
    },
    // Soccer/Tennis/Golf — CBS Sports SVGs confirmed working
    Soccer: {
        primary: '/FIFA-Logo.svg',
        fallback: '/FIFA-Logo.svg',
    },
    WBC: {
        primary: '/wbc-logo-new.webp',
        fallback: '/wbc-logo-new.webp',
    },
    Tennis: {
        primary: '/Wimbledon.svg.webp',
        fallback: '/Wimbledon.svg.webp',
    },
    Golf: {
        primary: '/pga_tour.webp',
        fallback: '/pga_tour.webp',
    },
    UFC: {
        primary: 'https://a.espncdn.com/i/teamlogos/leagues/500/ufc.png',
        fallback: 'https://sports.cbsimg.net/fly/images/icon-logos/boxing.svg',
    },
    Esports: {
        primary: 'https://a.espncdn.com/i/teamlogos/leagues/500/esports.png',
        fallback: 'https://sports.cbsimg.net/fly/images/icon-logos/esports.svg',
    },
    NASCAR: {
        primary: '/nascar-header-logo.webp',
        fallback: '/racing-flag.png', // using standard fallback if available or relying on material
    },
};

// Material Symbols icon — last-resort fallback
const SPORT_ICON_MATERIAL: Record<string, string> = {
    NBA: 'sports_basketball',
    NFL: 'sports_football',
    MLB: 'sports_baseball',
    NHL: 'sports_hockey',
    WNBA: 'sports_basketball',
    Soccer: 'sports_soccer',
    Tennis: 'sports_tennis',
    Golf: 'sports_golf',
    UFC: 'sports_mma',
    Esports: 'sports_esports',
    NCAAM: 'sports_basketball',
    NCAAB: 'sports_baseball',
    NCAAW: 'sports_basketball',
    CFB: 'sports_football',
    NASCAR: 'sports_score', // default material icon
    WBC: 'sports_baseball',
};

interface SportsNavProps {
    activeSport: string;
    onSelectSport: (sport: string) => void;
    activeSports?: Record<string, boolean>;
}

export const SportsNav: React.FC<SportsNavProps> = ({ activeSport, onSelectSport, activeSports }) => {
    return (
        <div className="bg-white dark:bg-neutral-900/40 border-b border-border-muted z-40 w-full">
            <div className="max-w-[1536px] mx-auto py-1 sm:py-2">
                <div className="flex overflow-x-auto scrollbar-hide items-center justify-between xl:justify-center gap-2 sm:gap-3 lg:gap-4 px-4 py-4 w-full snap-x">
                    {SPORTS.map(sport => {
                        const entry = SPORT_LOGOS[sport];
                        const primarySrc = entry?.primary;
                        const fallbackSrc = entry?.fallback;
                        const materialIcon = SPORT_ICON_MATERIAL[sport] ?? 'sports';

                        // Default to active if the status hasn't loaded or isn't provided
                        const isInactive = activeSports ? activeSports[sport] === false : false;

                        return (
                            <div
                                key={sport}
                                className={cn(
                                    "sport-chip shrink-0 snap-start flex-1 flex flex-col items-center justify-center text-center gap-1.5 p-1.5 sm:p-2 rounded-[2rem] transition-all cursor-pointer border hover:-translate-y-1 hover:shadow-lg",
                                    activeSport === sport
                                        ? "bg-neutral-800 border-primary shadow-[0_0_20px_rgba(163,255,0,0.15)] text-white z-10 scale-[1.05]"
                                        : "bg-[#111] border-neutral-800/80 text-slate-400 hover:text-white hover:bg-neutral-800 hover:border-neutral-600",
                                    "aspect-square min-w-[76px] sm:min-w-[85px] max-w-[90px] sm:max-w-[110px]"
                                )}
                                onClick={() => onSelectSport(sport)}
                                title={isInactive ? 'No games scheduled' : `${sport} Actions Available`}
                            >
                                <span className={cn(
                                    "relative flex items-center justify-center w-full min-h-[32px] max-h-[44px] sm:max-h-[50px] mb-0.5 transition-transform duration-300",
                                    !isInactive && "group-hover:scale-110"
                                )}>
                                    {!isInactive && (
                                        <div className="absolute inset-0 bg-primary/5 blur-xl rounded-full animate-pulse pointer-events-none" />
                                    )}
                                    <img
                                        src={primarySrc}
                                        alt={sport}
                                        className={cn(
                                            "h-full w-full object-contain drop-shadow-md relative z-10",
                                            isInactive ? "brightness-50" : "brightness-100"
                                        )}
                                        onError={e => {
                                            const img = e.currentTarget;
                                            if (fallbackSrc && img.src !== fallbackSrc) {
                                                // Try CBS Sports SVG fallback
                                                img.src = fallbackSrc;
                                            } else {
                                                // Last resort: Material Symbols icon
                                                img.classList.add('hidden');
                                                const icon = img.nextElementSibling as HTMLElement | null;
                                                if (icon) icon.classList.remove('hidden');
                                            }
                                        }}
                                    />
                                    <span
                                        className="hidden material-symbols-outlined text-[24px] sm:text-[28px] text-text-muted"
                                    >
                                        {materialIcon}
                                    </span>
                                </span>
                                <span className="text-[10px] sm:text-[11px] leading-none font-black tracking-[0.05em] uppercase w-full px-0.5 truncate">
                                    {sport === 'CFB' ? "NCAAF" : sport}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
