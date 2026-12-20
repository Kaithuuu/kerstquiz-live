import { useMemo, type ReactNode } from 'react';
import { motion, useReducedMotionConfig } from 'framer-motion';

export interface SparklesTextProps {
  text?: string;
  children?: ReactNode;
  className?: string;
  sparklesCount?: number;
  colors?: {
    first: string;
    second: string;
  };
}

interface SparkleSpec {
  id: number;
  x: string;
  y: string;
  color: string;
  delay: number;
  duration: number;
  scale: number;
}

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 91.3458) * 47453.5453;
  return x - Math.floor(x);
}

export function SparklesText({
  text,
  children,
  className = '',
  sparklesCount = 8,
  colors = {
    first: 'rgb(var(--t-gold))',
    second: 'rgb(var(--t-amber))',
  },
}: SparklesTextProps): JSX.Element {
  const reducedMotion = useReducedMotionConfig();

  const sparkles = useMemo<SparkleSpec[]>(() => {
    const count = Math.max(0, Math.min(20, sparklesCount));
    return Array.from({ length: count }, (_, idx) => {
      const rx = seededUnit(idx * 3 + 1);
      const ry = seededUnit(idx * 3 + 2);
      const rs = seededUnit(idx * 3 + 3);
      return {
        id: idx,
        x: `${Math.round(rx * 100)}%`,
        y: `${Math.round(ry * 90)}%`,
        color: idx % 2 === 0 ? colors.first : colors.second,
        delay: Number((rs * 1.8).toFixed(2)),
        duration: Number((1.4 + (1 - rs) * 1.2).toFixed(2)),
        scale: Number((0.45 + rs * 0.65).toFixed(2)),
      };
    });
  }, [sparklesCount, colors.first, colors.second]);

  return (
    <span className={`relative inline-block ${className}`}>
      {!reducedMotion &&
        sparkles.map((sparkle) => (
          <motion.svg
            key={sparkle.id}
            aria-hidden="true"
            viewBox="0 0 21 21"
            fill="none"
            className="pointer-events-none absolute z-20 h-4 w-4"
            style={{
              left: sparkle.x,
              top: sparkle.y,
              marginLeft: '-0.5rem',
              marginTop: '-0.5rem',
            }}
            initial={{ opacity: 0, scale: 0, rotate: 0 }}
            animate={{
              opacity: [0, 1, 0],
              scale: [0, sparkle.scale, 0],
              rotate: [0, 75, 150],
            }}
            transition={{
              duration: sparkle.duration,
              delay: sparkle.delay,
              repeat: Infinity,
              repeatDelay: 0.9,
              ease: 'easeInOut',
            }}
          >
            <path
              d="M10.5 0L12.7 8.3L21 10.5L12.7 12.7L10.5 21L8.3 12.7L0 10.5L8.3 8.3L10.5 0Z"
              fill={sparkle.color}
            />
          </motion.svg>
        ))}
      <span className="relative z-10">{children ?? text}</span>
    </span>
  );
}

export default SparklesText;
