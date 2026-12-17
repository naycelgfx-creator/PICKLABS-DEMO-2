import { Compare } from './compare';

// Example ticket for the landing page. Left of the line: the ticket as it looks after it is played (open, nothing settled).
// Right of the line: the same ticket after every leg wins. Move the line to the left to see it win.
const BETS = [
    { player: 'Patrick Mahomes', market: 'Passing Yards', line: 'Over 289.5', odds: '-115', book: 'FanDuel', result: '312 yds' },
    { player: 'Tyreek Hill', market: 'Receiving Yards', line: 'Over 74.5', odds: '-110', book: 'DraftKings', result: '96 yds' },
    { player: 'Travis Kelce', market: 'Receptions', line: 'Over 5.5', odds: '-120', book: 'BetMGM', result: '8 rec' },
    { player: 'Chiefs ML', market: 'Moneyline', line: 'Kansas City', odds: '-140', book: 'Bet365', result: 'W 27-20' },
];

function SlipHeader({ won }: { won: boolean }) {
    return (
        <div className={`flex items-center justify-between mb-4 pb-3 border-b ${won ? 'border-primary/30' : 'border-neutral-800'}`}>
            <div>
                <p className={`text-[9px] font-black uppercase tracking-[0.3em] ${won ? 'text-primary/70' : 'text-slate-500'}`}>Example Ticket · #PL-20481</p>
                <p className="text-xs font-black italic uppercase text-text-main">4-Leg Parlay</p>
            </div>
            <div className="text-right">
                <p className={`text-[9px] uppercase tracking-widest font-bold ${won ? 'text-primary/70' : 'text-slate-500'}`}>{won ? 'Paid out' : 'Potential payout'}</p>
                <p className={`text-lg font-black italic tracking-tighter ${won ? 'text-primary drop-shadow-[0_0_12px_rgba(13,242,13,0.7)]' : 'text-text-main'}`}>{won ? '+$247.50' : '$247.50'}</p>
            </div>
        </div>
    );
}

function PlayedSlip() {
    return (
        <div className="w-full h-full bg-neutral-950 flex flex-col p-5 font-display">
            <SlipHeader won={false} />
            <div className="flex-1 space-y-3">
                {BETS.map((bet, i) => (
                    <div key={i} className="p-3 bg-neutral-900 border border-neutral-800">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-[10px] font-black uppercase tracking-wide text-text-main truncate">{bet.player}</p>
                            <span className="text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 border border-neutral-700 text-slate-400">Open</span>
                        </div>
                        <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{bet.market}</p>
                        <div className="flex items-center justify-between mt-1.5">
                            <span className="text-[10px] font-black text-slate-300 italic">{bet.line}</span>
                            <div className="flex items-center gap-2">
                                <span className="text-[9px] font-bold text-slate-600 uppercase">{bet.book}</span>
                                <span className="text-[10px] font-black text-slate-400">{bet.odds}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            <div className="mt-4 pt-3 border-t border-neutral-800">
                <div className="flex items-center justify-between mb-3">
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Wager</span>
                    <span className="text-sm font-black italic text-text-main">$25.00</span>
                </div>
                <div className="w-full py-3 border-2 border-neutral-700 text-center text-[10px] font-black uppercase tracking-[0.2em] italic text-slate-400">
                    Bet placed · 0 of 4 settled
                </div>
            </div>
        </div>
    );
}

function WonSlip() {
    return (
        <div className="w-full h-full bg-neutral-950 flex flex-col p-5 font-display">
            <SlipHeader won />
            <div className="flex-1 space-y-3">
                {BETS.map((bet, i) => (
                    <div key={i} className="p-3 bg-primary/5 border border-primary/30">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-[10px] font-black uppercase tracking-wide text-text-main truncate">{bet.player}</p>
                            <span className="flex items-center gap-1 text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 bg-primary text-black">
                                <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" /></svg>
                                Won
                            </span>
                        </div>
                        <p className="text-[9px] font-bold text-primary/60 uppercase tracking-widest">{bet.market} · {bet.result}</p>
                        <div className="flex items-center justify-between mt-1.5">
                            <span className="text-[10px] font-black text-primary italic">{bet.line}</span>
                            <div className="flex items-center gap-2">
                                <span className="text-[9px] font-bold text-slate-600 uppercase">{bet.book}</span>
                                <span className="text-[10px] font-black text-primary/70">{bet.odds}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            <div className="mt-4 pt-3 border-t border-primary/20">
                <div className="flex items-center justify-between mb-3">
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Wager</span>
                    <span className="text-sm font-black italic text-text-main">$25.00</span>
                </div>
                <div className="w-full py-3 bg-primary/10 border-2 border-primary/60 text-center text-[10px] font-black uppercase tracking-[0.2em] italic text-primary shadow-[0_0_16px_rgba(13,242,13,0.25)]">
                    Winner · 4 of 4 won
                </div>
            </div>
        </div>
    );
}

export function BetSlipCompare() {
    return (
        <div className="relative" aria-label="Example ticket: played, then won">
            <div className="absolute -top-6 left-0 right-0 flex justify-between px-1 pointer-events-none z-10">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Played</span>
                <span className="text-[9px] font-black uppercase tracking-widest text-primary/70">← Won</span>
            </div>
            <Compare
                firstContent={<PlayedSlip />}
                secondContent={<WonSlip />}
                className="w-full h-[540px] border border-neutral-800 shadow-[0_0_40px_rgba(13,242,13,0.08)] overflow-hidden"
                initialSliderPercentage={97}
                slideMode="hover"
                showHandlebar={true}
            />
            <p className="text-center text-[9px] font-black uppercase tracking-[0.25em] text-slate-500 mt-3">
                ← Move the line to see the ticket win
            </p>
        </div>
    );
}
