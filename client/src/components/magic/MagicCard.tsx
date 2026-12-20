import {
  useCallback,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotionConfig,
} from 'framer-motion';

export interface MagicCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  gradientSize?: number;
  gradientColor?: string;
  gradientOpacity?: number;
  borderSpotlight?: boolean;
}

export function MagicCard({
  children,
  className = '',
  gradientSize = 240,
  gradientColor = 'rgb(var(--t-gold) / 0.18)',
  gradientOpacity = 0.9,
  borderSpotlight = true,
  onPointerMove,
  onPointerLeave,
  ...rest
}: MagicCardProps): JSX.Element {
  const reducedMotion = useReducedMotionConfig();
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!reducedMotion && e.pointerType !== 'touch') {
        const rect = e.currentTarget.getBoundingClientRect();
        mouseX.set(e.clientX - rect.left);
        mouseY.set(e.clientY - rect.top);
      }
      onPointerMove?.(e);
    },
    [mouseX, mouseY, onPointerMove, reducedMotion]
  );

  const handlePointerLeave = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      mouseX.set(-gradientSize);
      mouseY.set(-gradientSize);
      onPointerLeave?.(e);
    },
    [gradientSize, mouseX, mouseY, onPointerLeave]
  );

  const spotlightBg = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${gradientColor}, transparent 75%)`;
  const borderGlowBg = useMotionTemplate`radial-gradient(${Math.round(
    gradientSize * 0.85
  )}px circle at ${mouseX}px ${mouseY}px, rgb(var(--t-gold) / 0.42), transparent 72%)`;

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`group relative overflow-hidden theme-surface-card transition-colors duration-200 ${className}`}
      {...rest}
    >
      {!reducedMotion && borderSpotlight && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background: borderGlowBg,
            mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            maskComposite: 'exclude',
            WebkitMaskComposite: 'xor',
            padding: '1px',
          }}
        />
      )}

      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background: spotlightBg,
            opacity: gradientOpacity,
          }}
        />
      )}

      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
}

export default MagicCard;
