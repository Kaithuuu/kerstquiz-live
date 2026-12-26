import type { CSSProperties } from 'react';
import { useReducedMotionConfig } from 'framer-motion';
import { useOptionalTheme } from '../../theme';

export interface BorderBeamProps {
  className?: string;
  size?: number;
  duration?: number;
  borderWidth?: number;
  anchor?: number;
  colorFrom?: string;
  colorTo?: string;
  delay?: number;
}

/**
 * Animated glowing beam tracing the border of a `relative overflow-hidden` container.
 * Uses a GPU-composited rotating conic-gradient masked to the border ring (zero main-thread
 * offset-path repaints) and unmounts on Host Studio or when reduced motion / ambient FX is off.
 */
export function BorderBeam({
  className = '',
  size = 180,
  duration = 12,
  borderWidth = 1.5,
  anchor = 90,
  colorFrom = 'rgb(var(--t-gold))',
  colorTo = 'rgb(var(--t-amber))',
  delay = 0,
}: BorderBeamProps): JSX.Element | null {
  const reducedMotion = useReducedMotionConfig();
  const themeCtx = useOptionalTheme();
  if (reducedMotion || themeCtx?.hostStudio) {
    return null;
  }

  // Sweep arc scales gently with requested `size` while keeping exact glowing-beam look
  const arcDeg = Math.max(48, Math.min(96, Math.round(size * 0.34)));
  const startDeg = 360 - arcDeg;
  const midDeg = Math.round(startDeg + arcDeg * 0.62);

  const wrapperStyle = {
    padding: `${borderWidth}px`,
    mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
    WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
    maskComposite: 'exclude',
    WebkitMaskComposite: 'xor',
  } as CSSProperties;

  const spinnerStyle = {
    '--duration': duration,
    animationDelay: `-${delay + (anchor / 360) * duration}s`,
    background: `conic-gradient(from 0deg, transparent 0deg, transparent ${startDeg}deg, ${colorFrom} ${midDeg}deg, ${colorTo} 354deg, transparent 360deg)`,
  } as CSSProperties;

  return (
    <div
      aria-hidden="true"
      style={wrapperStyle}
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className}`}
    >
      <div
        style={spinnerStyle}
        className="animate-border-beam-spin absolute left-1/2 top-1/2 aspect-square w-[220%] -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
}

export default BorderBeam;
