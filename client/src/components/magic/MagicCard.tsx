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

function MagicCardInteractive({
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
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'touch') {
        const rect = e.currentTarget.getBoundingClientRect();
        mouseX.set(e.clientX - rect.left);
        mouseY.set(e.clientY - rect.top);
      }
      onPointerMove?.(e);
    },
    [mouseX, mouseY, onPointerMove]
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
      {borderSpotlight && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px z-20 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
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

      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: spotlightBg,
          opacity: gradientOpacity,
        }}
      />

      <div className="h-full w-full">{children}</div>
    </div>
  );
}

export function MagicCard(props: MagicCardProps): JSX.Element {
  const reducedMotion = useReducedMotionConfig();
  const isTvStage =
    typeof document !== 'undefined' &&
    document.documentElement.dataset.tvStage === 'true';

  if (reducedMotion || isTvStage) {
    const {
      children,
      className = '',
      gradientSize: _gs,
      gradientColor: _gc,
      gradientOpacity: _go,
      borderSpotlight: _bs,
      ...rest
    } = props;
    return (
      <div
        className={`group relative overflow-hidden theme-surface-card transition-colors duration-200 ${className}`}
        {...rest}
      >
        <div className="h-full w-full">{children}</div>
      </div>
    );
  }

  return <MagicCardInteractive {...props} />;
}

export default MagicCard;
