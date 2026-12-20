import { WHOP, FREE_DISCORD, PLANS, PRO } from '../../lib/plans';

const FREE = [
    'Free account in your browser',
    'Today’s games, scores and PickLabs predictions',
    'Free Game Day Chat on Discord',
];

export function PlansPage({ onNavigate, signedIn }: { onNavigate: (p: string) => void; signedIn: boolean }) {
    return (
        <div className="site-container plans">
            <h1>Plans</h1>
            <p className="plans__lead">Start free. PickLabs Pro is sold through Whop, where you pay, cancel and enter promo codes.</p>
            <div className="plans__grid">
                <div className="plans__card">
                    <div className="plans__head"><h2>Free</h2><p className="plans__price"><span>$0</span></p></div>
                    <ul>{FREE.map(i => <li key={i}>{i}</li>)}</ul>
                    <div className="plans__btns">
                        <button className="btn btn--primary btn--lg" onClick={() => onNavigate(signedIn ? 'app' : 'create')}>{signedIn ? 'Open PickLabs' : 'Create a free account'}</button>
                        <a className="btn btn--quiet btn--lg" href={FREE_DISCORD} target="_blank" rel="noopener noreferrer">Join the free Discord</a>
                    </div>
                </div>
                <div className="plans__card plans__card--pro">
                    <div className="plans__head"><h2>PickLabs Pro</h2></div>
                    <ul>{PRO.map(i => <li key={i}>{i}</li>)}</ul>
                    <div className="plans__list">
                        {PLANS.map(p => (
                            <a key={p.key} href={p.url} target="_blank" rel="noopener noreferrer" className={p.key === 'yearly' ? 'is-best' : ''}>
                                <span><b>{p.name}</b>{p.note && <small>{p.note}</small>}</span>
                                <em>{p.price}<small>{p.per}</small></em>
                            </a>
                        ))}
                    </div>
                    <a className="btn btn--primary btn--lg" href={WHOP} target="_blank" rel="noopener noreferrer">See PickLabs Pro on Whop</a>
                </div>
            </div>
            <p className="plans__fine">Sportsbook prices need a free key from The Odds API, which you create yourself; PickLabs doesn’t charge for it. 21+ only.</p>
        </div>
    );
}
