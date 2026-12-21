import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { getCurrentUser, isAdminEmail, logout, initDB } from './data/PickLabsAuthDB';
import { clearAuth } from './utils/auth';
import { clearTabSecrets } from './lib/profile';
import { startCloud, cloudSignOut } from './lib/cloudAuth';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { PickLabsAppView } from './components/shared/PickLabsAppView';

// Every page loads only when it is opened, so the first visit downloads as little as possible.
const ForecastLab = lazy(() => import('./components/forecastLab/PopularBetsView').then(m => ({ default: m.PopularBetsView })));
// The homepage starts downloading right away when the visitor is on it, instead of after the app code runs.
const landingImport = () => import('./components/landing/LandingPageView');
if (typeof window !== 'undefined' && window.location.pathname === '/') void landingImport();
const LandingPageView = lazy(() => landingImport().then(m => ({ default: m.LandingPageView })));
const AuthPage = lazy(() => import('./components/site/AuthPage').then(m => ({ default: m.AuthPage })));
const PlansPage = lazy(() => import('./components/site/PlansPage').then(m => ({ default: m.PlansPage })));
const AccountPage = lazy(() => import('./components/site/AccountPage').then(m => ({ default: m.AccountPage })));
const PrivacyPage = lazy(() => import('./components/site/PrivacyPage').then(m => ({ default: m.PrivacyPage })));
const TrackRecord = lazy(() => import('./components/site/TrackRecord').then(m => ({ default: m.TrackRecord })));
const ProApp = lazy(() => import('./components/pro/ProApp').then(m => ({ default: m.ProApp })));
const AdminPanel = lazy(() => import('./components/admin/AdminPanel').then(m => ({ default: m.AdminPanel })));

export type Page = 'forecast' | 'landing' | 'login' | 'create' | 'pricing' | 'app' | 'live' | 'teams' | 'players' | 'account' | 'admin' | 'pro' | 'record' | 'reset' | 'privacy';

const PATHS: Record<Page, string> = {
  forecast: '/forecast', landing: '/', login: '/login', create: '/signup', pricing: '/pricing',
  app: '/picklabs', live: '/live', teams: '/teams', players: '/players', account: '/account', admin: '/admin', pro: '/pro', record: '/record', reset: '/reset', privacy: '/privacy',
};
// Research is free and open without an account. Only the account page and admin tools need a sign-in.
const PUBLIC_PAGES = new Set<Page>(['landing', 'login', 'create', 'pricing', 'record', 'pro', 'app', 'live', 'teams', 'players', 'forecast', 'reset', 'privacy']);
const FULL_BLEED = new Set<Page>(['pro', 'landing', 'login', 'create', 'reset', 'app', 'live', 'teams', 'players']);

// Older page names still used inside some screens map onto the new pages.
const LEGACY: Record<string, Page> = {
  'landing-page': 'landing', 'login-page': 'login', 'pricing-page': 'pricing', signup: 'create',
  'account-settings': 'account', 'admin-panel': 'admin', 'teams-directory': 'teams', 'player-directory': 'players', 'picklabs-live': 'live',
};
export function toPage(name: string): Page {
  if ((Object.keys(PATHS) as string[]).includes(name)) return name as Page;
  return LEGACY[name] ?? 'app';
}
function pageFromLocation(): Page {
  // Old links used "#/name"; accept them once and move to a normal address.
  const h = window.location.hash;
  const path = h.startsWith('#/') && h.length > 2 ? '/' + h.slice(2) : window.location.pathname;
  const found = (Object.entries(PATHS) as [Page, string][]).find(([, p]) => p === path);
  if (found) return found[0];
  return path === '/' ? 'landing' : toPage(path.replace(/^\//, ''));
}
function allowed(page: Page): Page {
  const user = getCurrentUser();
  if (!user) return PUBLIC_PAGES.has(page) ? page : 'login';
  if (page === 'landing' || page === 'login' || page === 'create') return 'app';
  if (page === 'reset') return 'reset';
  if (PUBLIC_PAGES.has(page)) return page;
  if (page === 'admin' && !isAdminEmail(user.email)) return 'app';
  return page;
}

function PublicTop({ onNavigate }: { onNavigate: (p: string) => void }) {
  return (
    <header className="lp-top">
      <div className="site-container lp-top__row">
        <a className="site-header__logo" href="/" aria-label="PickLabs home"><img src="/picklabs-logo.svg" alt="PickLabs" style={{ height: 30, width: 'auto' }} /></a>
        <div className="lp-top__actions" style={{ marginLeft: 'auto' }}>
          <button className="btn btn--quiet" onClick={() => onNavigate('login')}>Log in</button>
          <button className="btn btn--primary" onClick={() => onNavigate('create')}>Create account</button>
        </div>
      </div>
    </header>
  );
}

function Loading() {
  return <div className="flex h-[60vh] w-full items-center justify-center" role="status" aria-label="Loading"><div className="w-8 h-8 border-2 border-primary border-t-transparent animate-spin" /></div>;
}

// Hash sections inside /pro that may be restored after login. Anything else is dropped.
const PRO_HASH = /^#(insights|games|props|ev|arb|mid|calc|scan(\/(ev|arb|mid|moves|compare|saved|calc|history|alerts))?)$/;
const RETURN_KEY = 'pl_return';
/** Remember where the visitor was before opening Log in, so they come back to it. Only known pages are kept. */
function rememberReturn() {
  const here = pageFromLocation();
  if (here === 'login' || here === 'create' || here === 'landing') return;
  const hash = here === 'pro' && PRO_HASH.test(window.location.hash) ? window.location.hash : '';
  try { sessionStorage.setItem(RETURN_KEY, JSON.stringify({ page: here, hash })); } catch { /* storage blocked */ }
}
function takeReturn(): { page: Page; hash: string } | null {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY); sessionStorage.removeItem(RETURN_KEY);
    const v = raw ? JSON.parse(raw) as { page?: string; hash?: string } : null;
    if (!v || typeof v.page !== 'string' || !(v.page in PATHS)) return null;
    return { page: v.page as Page, hash: v.page === 'pro' && typeof v.hash === 'string' && PRO_HASH.test(v.hash) ? v.hash : '' };
  } catch { return null; }
}

export default function App() {
  // Keep only known internal destinations and validated scanner tabs across login.
  const [entry] = useState(() => {
    const target = pageFromLocation();
    const hash = window.location.hash;
    const suffix = target === 'pro' && PRO_HASH.test(hash) ? hash : '';
    return { target, suffix, redirect: !getCurrentUser() && !PUBLIC_PAGES.has(target) };
  });
  const [page, setPage] = useState<Page>(() => allowed(pageFromLocation()));

  useEffect(() => { void initDB(); }, []);
  // Cloud accounts: pick up a sign-in from an email link or Google, and follow sign-ins in other tabs.
  const [, bump] = useState(0);
  useEffect(() => {
    void startCloud(() => {
      bump((x) => x + 1);
      // Back from Google or an email link on the log-in page, now signed in: continue where the visitor was.
      if (getCurrentUser() && (window.location.pathname === '/login' || window.location.pathname === '/signup')) afterAuthRef.current('app');
    }).catch(() => { /* account service unreachable: browser profiles still work */ });
  }, []);

  const go = useCallback((target: string) => {
    if (target === 'login' || target === 'create') rememberReturn();
    const next = allowed(toPage(target));
    setPage(next);
    if (window.location.pathname !== PATHS[next] || window.location.hash) window.history.pushState({}, '', PATHS[next]);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setPage(allowed(pageFromLocation()));
    window.addEventListener('popstate', onPop);
    if (window.location.pathname !== PATHS[page] || (window.location.hash && page !== 'pro' && page !== 'landing')) window.history.replaceState({}, '', PATHS[page]);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const titles: Partial<Record<Page, string>> = { forecast: 'Forecast Lab', app: 'PickLabs', live: 'PickLabs LIVE', teams: 'Teams', players: 'Players', pro: 'Pro tools', record: 'Track record', account: 'Account', login: 'Log in', create: 'Create account', pricing: 'Plans' };
    document.title = page === 'app' ? 'PickLabs' : titles[page] ? `${titles[page]} · PickLabs` : 'PickLabs · Sports research on real data';
  }, [page]);

  const user = getCurrentUser();
  const afterAuth = (target: string) => {
    if (target !== 'app') return go(target);
    const back = entry.redirect ? { page: entry.target, hash: entry.suffix } : takeReturn();
    if (!back) return go(target);
    const next = allowed(back.page);
    window.history.replaceState({}, '', PATHS[next] + (next === 'pro' ? back.hash : ''));
    setPage(next);
    window.scrollTo(0, 0);
  };
  // Signing out ends the account's session on this device and forgets the tab's odds key; the guest's own saves stay.
  const afterAuthRef = useRef(afterAuth); afterAuthRef.current = afterAuth;
  const signOut = () => { clearAuth(); logout(); clearTabSecrets(); void cloudSignOut(); go('landing'); };

  return (
    <div className="min-h-screen flex flex-col bg-background-dark text-text-main">
      {!FULL_BLEED.has(page) && !((page === 'pricing' || page === 'record' || page === 'privacy') && !user) && <SiteHeader page={page} onNavigate={go} isAdmin={!!user && isAdminEmail(user.email)} onSignOut={signOut} />}
      {/* One loading boundary for page and footer, so the footer doesn't jump down when the page arrives. */}
      <Suspense fallback={<main className="flex-1" id="main"><Loading /></main>}>
      <main className="flex-1" id="main">
          {page === 'landing' && <LandingPageView onNavigate={go} />}
          {page === 'login' && <AuthPage key="signin" onNavigate={afterAuth} initialMode="signin" />}
          {page === 'create' && <AuthPage key="create" onNavigate={afterAuth} initialMode="create" />}
          {page === 'reset' && <AuthPage key="reset" onNavigate={afterAuth} initialMode="reset" />}
          {page === 'pricing' && (user ? <PlansPage onNavigate={go} signedIn /> : <><PublicTop onNavigate={go} /><PlansPage onNavigate={go} signedIn={false} /></>)}
          {page === 'forecast' && <ForecastLab />}
          {page === 'pro' && <ProApp key={user?.email ?? 'guest'} onNavigate={go} signedIn={!!user} />}
          {page === 'record' && (user ? <TrackRecord /> : <><PublicTop onNavigate={go} /><TrackRecord /></>)}
          {page === 'privacy' && (user ? <PrivacyPage /> : <><PublicTop onNavigate={go} /><PrivacyPage /></>)}
          {page === 'app' && <PickLabsAppView />}
          {page === 'live' && <PickLabsAppView />}
          {page === 'teams' && <PickLabsAppView screen="Teams" />}
          {page === 'players' && <PickLabsAppView screen="Players" />}
          {page === 'account' && user && <AccountPage email={user.email} onSignOut={signOut} />}
          {page === 'admin' && user && <div className="site-container py-8"><AdminPanel currentUserEmail={user.email} onClose={() => go('app')} /></div>}
      </main>
      {!FULL_BLEED.has(page) && <SiteFooter onNavigate={go} />}
      </Suspense>
    </div>
  );
}
