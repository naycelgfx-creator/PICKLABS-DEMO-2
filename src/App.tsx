import { useCallback, useEffect, useState, lazy, Suspense } from 'react';
import { getCurrentUser, isAdminEmail, logout, initDB } from './data/PickLabsAuthDB';
import { clearAuth } from './utils/auth';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { PickLabsAppView } from './components/shared/PickLabsAppView';

// Every page loads only when it is opened, so the first visit downloads as little as possible.
const LandingPageView = lazy(() => import('./components/landing/LandingPageView').then(m => ({ default: m.LandingPageView })));
const LoginPageView = lazy(() => import('./components/auth/LoginPageView').then(m => ({ default: m.LoginPageView })));
const PricingPageView = lazy(() => import('./components/onboarding/PricingPageView').then(m => ({ default: m.PricingPageView })));
const SportSelectionView = lazy(() => import('./components/onboarding/SportSelectionView').then(m => ({ default: m.SportSelectionView })));
const TeamSelectionView = lazy(() => import('./components/onboarding/TeamSelectionView').then(m => ({ default: m.TeamSelectionView })));
const TeamsDirectory = lazy(() => import('./components/directory/TeamsDirectory').then(m => ({ default: m.TeamsDirectory })));
const PlayerDirectory = lazy(() => import('./components/directory/PlayerDirectory').then(m => ({ default: m.PlayerDirectory })));
const AccountSettingsView = lazy(() => import('./components/account/AccountSettingsView').then(m => ({ default: m.AccountSettingsView })));
const AdminPanel = lazy(() => import('./components/admin/AdminPanel').then(m => ({ default: m.AdminPanel })));

export type Page = 'landing' | 'login' | 'pricing' | 'sports' | 'teams-pick' | 'app' | 'live' | 'teams' | 'players' | 'account' | 'admin';

const PATHS: Record<Page, string> = {
  landing: '/', login: '/login', pricing: '/pricing', sports: '/welcome/sports', 'teams-pick': '/welcome/teams',
  app: '/picklabs', live: '/live', teams: '/teams', players: '/players', account: '/account', admin: '/admin',
};
const PUBLIC_PAGES = new Set<Page>(['landing', 'login', 'pricing']);
const FULL_BLEED = new Set<Page>(['landing', 'login', 'pricing', 'sports', 'teams-pick']);

// Older page names still used inside some screens map onto the new pages.
const LEGACY: Record<string, Page> = {
  'landing-page': 'landing', 'login-page': 'login', 'pricing-page': 'pricing', 'sport-selection': 'sports', 'team-selection': 'teams-pick',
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
  if (page === 'landing') return 'app';
  if (page === 'admin' && !isAdminEmail(user.email)) return 'app';
  return page;
}

function Loading() {
  return <div className="flex h-[60vh] w-full items-center justify-center" role="status" aria-label="Loading"><div className="w-8 h-8 border-2 border-primary border-t-transparent animate-spin" /></div>;
}

export default function App() {
  const [page, setPage] = useState<Page>(() => allowed(pageFromLocation()));

  useEffect(() => { void initDB(); }, []);

  const go = useCallback((target: string) => {
    const next = allowed(toPage(target));
    setPage(next);
    if (window.location.pathname !== PATHS[next] || window.location.hash) window.history.pushState({}, '', PATHS[next]);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setPage(allowed(pageFromLocation()));
    window.addEventListener('popstate', onPop);
    if (window.location.pathname !== PATHS[page] || window.location.hash) window.history.replaceState({}, '', PATHS[page]);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const titles: Partial<Record<Page, string>> = { app: 'PickLabs', live: 'PickLabs LIVE', teams: 'Teams', players: 'Players', account: 'Account', login: 'Log in', pricing: 'Pricing' };
    document.title = page === 'app' ? 'PickLabs' : titles[page] ? `${titles[page]} · PickLabs` : 'PickLabs · Sports research on real data';
  }, [page]);

  const user = getCurrentUser();
  const signOut = () => { clearAuth(); logout(); go('login'); };

  return (
    <div className="min-h-screen flex flex-col bg-background-dark text-text-main">
      {!FULL_BLEED.has(page) && <SiteHeader page={page} onNavigate={go} isAdmin={!!user && isAdminEmail(user.email)} onSignOut={signOut} />}
      <main className="flex-1" id="main">
        <Suspense fallback={<Loading />}>
          {page === 'landing' && <LandingPageView onNavigate={go} />}
          {page === 'login' && <LoginPageView onNavigate={go} />}
          {page === 'pricing' && <PricingPageView onNavigate={go} />}
          {page === 'sports' && <SportSelectionView onNavigate={go} />}
          {page === 'teams-pick' && <TeamSelectionView onNavigate={go} />}
          {page === 'app' && <PickLabsAppView />}
          {page === 'live' && <PickLabsAppView live />}
          {page === 'teams' && <div className="site-container py-8"><TeamsDirectory /></div>}
          {page === 'players' && <div className="site-container py-8"><PlayerDirectory /></div>}
          {page === 'account' && <div className="site-container py-8"><AccountSettingsView onLogout={signOut} /></div>}
          {page === 'admin' && user && <div className="site-container py-8"><AdminPanel currentUserEmail={user.email} onClose={() => go('app')} /></div>}
        </Suspense>
      </main>
      {!FULL_BLEED.has(page) && page !== 'app' && page !== 'live' && <SiteFooter onNavigate={go} />}
    </div>
  );
}
