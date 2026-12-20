import { Suspense, lazy, useLayoutEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ThemeProvider } from './theme';

const PlayerView = lazy(() => import('./pages/PlayerView'));
const TvView = lazy(() => import('./pages/TvView'));
const HostView = lazy(() => import('./pages/HostView'));

function RouteLoadingFallback() {
  return (
    <main
      role="status"
      aria-live="polite"
      className="festive-bg flex min-h-screen items-center justify-center p-6 text-festive-champagne"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <div
          aria-hidden="true"
          className="h-8 w-8 animate-spin rounded-full border-2 border-festive-gold/30 border-t-festive-gold"
        />
        <p className="text-sm font-medium text-festive-secondary">
          QuizLive wordt geladen...
        </p>
      </div>
    </main>
  );
}

function RoutedAppShell() {
  const location = useLocation();
  const isHostStudio = location.pathname.startsWith('/host');
  const isTvStage = location.pathname.startsWith('/tv');

  if (typeof document !== 'undefined') {
    document.documentElement.dataset.tvStage = isTvStage ? 'true' : 'false';
  }

  useLayoutEffect(() => {
    document.documentElement.dataset.tvStage = isTvStage ? 'true' : 'false';
    return () => {
      document.documentElement.dataset.tvStage = 'false';
    };
  }, [isTvStage]);

  return (
    <MotionConfig reducedMotion={isTvStage ? 'never' : 'user'}>
      <ThemeProvider hostStudio={isHostStudio}>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<PlayerView />} />
            <Route path="/play" element={<PlayerView />} />
            <Route path="/tv" element={<TvView />} />
            <Route path="/host" element={<HostView />} />
            <Route path="/host/*" element={<HostView />} />
            <Route path="*" element={<Navigate to="/play" replace />} />
          </Routes>
        </Suspense>
      </ThemeProvider>
    </MotionConfig>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <RoutedAppShell />
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
