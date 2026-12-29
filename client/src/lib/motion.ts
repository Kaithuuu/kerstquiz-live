/**
 * `/tv` is a dedicated public stage display (with its own Sfeer-effecten toggle),
 * so OS reduced-motion (e.g. Windows ClientAreaAnimation off) must never freeze it.
 */
export function isTvStageActive(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    document.documentElement.dataset.tvStage === 'true' ||
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/tv'))
  );
}

export function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined' || isTvStageActive()) return false;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Feed it every animation frame timestamp; returns true once the frame rate has
 * stayed clearly below 60 fps for ~10 s (e.g. a laptop that is thermally throttling).
 */
export function createSlowFrameDetector(): (now: number) => boolean {
  let windowStart: number | null = null;
  let frames = 0;
  let slowWindows = 0;
  return (now) => {
    if (windowStart === null) {
      windowStart = now;
      return false;
    }
    frames += 1;
    const elapsed = now - windowStart;
    if (elapsed < 2000) return false;
    // A window over 4 s means the tab was hidden (rAF paused), not slow
    slowWindows = elapsed < 4000 && (frames * 1000) / elapsed < 48 ? slowWindows + 1 : 0;
    windowStart = now;
    frames = 0;
    return slowWindows >= 5;
  };
}
