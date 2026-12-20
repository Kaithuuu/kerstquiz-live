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
