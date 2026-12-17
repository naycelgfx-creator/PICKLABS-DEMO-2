const INCLUDED = [
    'Today’s picks and results, graded against final box scores',
    'Prop hit rates over the last 5, 10 and 20 games',
    'Sportsbook price comparison with your own Odds API key',
    'Expected value with the vig removed',
    'Pick tracker with a running record',
    'Team and player directories from ESPN',
    'PickLabs LIVE',
];

export function PlansPage({ onNavigate, signedIn }: { onNavigate: (p: string) => void; signedIn: boolean }) {
    return (
        <div className="site-container plans">
            <h1>Plans</h1>
            <p className="plans__lead">PickLabs is free while it’s in development. Paid plans aren’t on sale yet; when they are, this page will list exactly what each one adds.</p>
            <div className="plans__card">
                <div className="plans__head">
                    <h2>Free</h2>
                    <p className="plans__price"><span>$0</span> during development</p>
                </div>
                <ul>
                    {INCLUDED.map(i => <li key={i}>{i}</li>)}
                </ul>
                <button className="btn btn--primary btn--lg" onClick={() => onNavigate(signedIn ? 'app' : 'create')}>{signedIn ? 'Open PickLabs' : 'Create a free account'}</button>
            </div>
            <p className="plans__fine">Sportsbook prices need a free key from The Odds API, which you create yourself; PickLabs doesn’t charge for it.</p>
        </div>
    );
}
