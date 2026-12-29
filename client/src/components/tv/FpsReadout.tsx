import { useEffect, useRef } from 'react';

function readGraphicsChip(): string {
  const gl = document.createElement('canvas').getContext('webgl');
  if (!gl) return 'geen WebGL';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return chip;
}

/** Speed readout for `/tv?fps`, to check a laptop before the quiz night. */
export function FpsReadout({ backdropScale }: { backdropScale: number }): JSX.Element {
  const ref = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    const chip = readGraphicsChip();
    let rafId = 0;
    let since = performance.now();
    let last = since;
    let frames = 0;
    let worst = 0;
    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      frames += 1;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - since < 1000) return;
      if (ref.current) {
        const width = Math.round(window.innerWidth * window.devicePixelRatio);
        const height = Math.round(window.innerHeight * window.devicePixelRatio);
        ref.current.textContent = [
          `${Math.round((frames * 1000) / (now - since))} fps, traagste beeld ${Math.round(worst)} ms`,
          `${width}x${height}, achtergrond ${Math.round(backdropScale * 100)}%`,
          chip,
        ].join('\n');
      }
      since = now;
      frames = 0;
      worst = 0;
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [backdropScale]);

  return (
    <pre
      ref={ref}
      className="pointer-events-none fixed left-2 top-2 z-[60] rounded-lg bg-black/80 px-3 py-2 font-mono text-sm text-white"
    />
  );
}
