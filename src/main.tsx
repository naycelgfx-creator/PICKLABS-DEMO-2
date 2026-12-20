// Fonts are served from this site (no request to Google), so nothing blocks the first paint.
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-900-italic.css';
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

import { RookieModeProvider } from './contexts/RookieModeContext'
import { SportsbookProvider } from './contexts/SportsbookContext'
import { LiveBetsProvider } from './contexts/LiveBetsContext'
import { TicketCartProvider } from './contexts/TicketCartContext'
import { ErrorBoundary } from './components/ErrorBoundary'

// A logo that fails to load (for example one ESPN no longer serves) is hidden instead of showing a broken-image icon.
window.addEventListener('error', (e) => {
  const t = e.target as HTMLElement | null;
  if (t && t.tagName === 'IMG') (t as HTMLImageElement).style.visibility = 'hidden';
}, true);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <SportsbookProvider>
        <LiveBetsProvider>
          <RookieModeProvider>
            <TicketCartProvider>
              <App />
            </TicketCartProvider>
          </RookieModeProvider>
        </LiveBetsProvider>
      </SportsbookProvider>
    </ErrorBoundary>
  </StrictMode>,
)

