import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotionConfig } from 'framer-motion';
import { useTheme } from '../../theme';

export interface TvTimerProps {
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  totalMs: number;
  statusLeft?: ReactNode;
  statusRight?: ReactNode;
}

function computeRemainingMs(
  questionEndsAt: number | null,
  isPaused: boolean,
  pausedRemainingMs: number | null
): number {
  if (isPaused && typeof pausedRemainingMs === 'number') {
    return Math.max(0, pausedRemainingMs);
  }
  if (typeof questionEndsAt === 'number') {
    return Math.max(0, questionEndsAt - Date.now());
  }
  return 0;
}

const RADIUS = 32;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export const TvTimer = memo(function TvTimer({
  questionStartedAt,
  questionEndsAt,
  isPaused,
  pausedRemainingMs,
  totalMs,
  statusLeft,
  statusRight,
}: TvTimerProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  const { themeId, isLightMode } = useTheme();
  const circleRef = useRef<SVGCircleElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  const safeTotal = Math.max(1000, totalMs);
  const initialRemMs = computeRemainingMs(
    questionEndsAt,
    isPaused,
    pausedRemainingMs
  );
  const initialRatio = Math.max(0, Math.min(1, initialRemMs / safeTotal));

  const [remainingSec, setRemainingSec] = useState<number>(() =>
    Math.ceil(initialRemMs / 1000)
  );

  useEffect(() => {
    const sync = () => {
      const rem = computeRemainingMs(
        questionEndsAt,
        isPaused,
        pausedRemainingMs
      );
      const ratio = Math.max(0, Math.min(1, rem / safeTotal));
      if (circleRef.current) {
        circleRef.current.style.strokeDashoffset = String(
          CIRCUMFERENCE * (1 - ratio)
        );
      }
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${ratio})`;
      }
      const nextSec = Math.ceil(rem / 1000);
      setRemainingSec((prev) => (prev === nextSec ? prev : nextSec));
    };

    sync();
    if (isPaused) {
      return;
    }

    const id = window.setInterval(sync, 100);
    return () => window.clearInterval(id);
  }, [questionStartedAt, questionEndsAt, isPaused, pausedRemainingMs, safeTotal]);

  const isUrgent = remainingSec <= 5 && remainingSec > 0 && !isPaused;
  const strokeDashoffset = CIRCUMFERENCE * (1 - initialRatio);

  // Theme-calibrated ring colors
  const ringFill = isLightMode
    ? 'rgba(255, 255, 255, 0.88)'
    : themeId === 'pub_arcade'
    ? 'rgba(9, 11, 20, 0.90)'
    : 'rgb(var(--t-sunken) / 0.86)';

  const ringTrack = isLightMode
    ? 'rgba(29, 29, 31, 0.11)'
    : 'rgba(255, 255, 255, 0.14)';

  const activeStroke = isUrgent
    ? themeId === 'pub_arcade'
      ? '#FF3B8B'
      : isLightMode
      ? '#FF3B30'
      : 'rgb(var(--t-holly))'
    : themeId === 'pub_arcade'
    ? '#00E5FF'
    : 'rgb(var(--t-gold))';

  const progressGradientClass = isUrgent
    ? themeId === 'pub_arcade'
      ? 'bg-gradient-to-r from-[#FF3B8B] via-rose-500 to-[#FFD23F] shadow-[0_0_16px_rgba(255,59,139,0.55)]'
      : 'bg-gradient-to-r from-theme-highlight via-rose-500 to-theme-accent2 shadow-crimsonGlow'
    : themeId === 'apple_studio'
    ? isLightMode
      ? 'bg-gradient-to-r from-[#0071E3] via-[#32ADE6] to-[#5AC8FA]'
      : 'bg-gradient-to-r from-[#2997FF] via-[#64D2FF] to-[#BF5AF2]'
    : themeId === 'pub_arcade'
    ? 'bg-gradient-to-r from-[#22E584] via-[#00E5FF] to-[#FFD23F]'
    : 'bg-gradient-to-r from-emerald-400 via-theme-accent to-theme-accent2';

  const numberToneClass = isUrgent
    ? isLightMode
      ? 'text-[#D70015]'
      : themeId === 'pub_arcade'
      ? 'text-[#FF3B8B]'
      : 'text-rose-400'
    : themeId === 'pub_arcade'
    ? 'text-[#00E5FF] font-arcade'
    : 'text-theme-accent';

  return (
    <div className="flex flex-col gap-3">
      {/* Top Status Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {statusLeft ? (
          <div className="flex flex-wrap items-center gap-2.5">{statusLeft}</div>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-4">
          {statusRight}

          {/* Circular Countdown Ring */}
          <div
            className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full ${
              isLightMode
                ? 'shadow-[0_6px_20px_rgba(15,23,42,0.08)]'
                : isUrgent
                ? 'shadow-crimsonGlow'
                : ''
            }`}
            aria-label={`Resterende tijd: ${remainingSec} seconden`}
          >
            <svg
              className="h-20 w-20 -rotate-90"
              viewBox="0 0 80 80"
              aria-hidden="true"
            >
              <circle
                cx="40"
                cy="40"
                r={RADIUS}
                fill={ringFill}
                stroke={ringTrack}
                strokeWidth="6"
              />
              <circle
                ref={circleRef}
                cx="40"
                cy="40"
                r={RADIUS}
                fill="none"
                stroke={activeStroke}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-100 ease-linear"
              />
            </svg>
            <motion.span
              animate={
                isUrgent && !prefersReducedMotion
                  ? { scale: [1, 1.16, 1] }
                  : { scale: 1 }
              }
              transition={
                isUrgent && !prefersReducedMotion
                  ? { duration: 0.45, repeat: Infinity }
                  : undefined
              }
              className={`absolute text-2xl font-extrabold tabular-nums ${numberToneClass}`}
            >
              {remainingSec}
            </motion.span>
          </div>
        </div>
      </div>

      {/* Single GPU-composited scaleX Progress Bar */}
      <div
        className={`h-2.5 w-full overflow-hidden rounded-full ring-1 ${
          isLightMode
            ? 'bg-black/[0.08] ring-black/[0.06]'
            : 'bg-theme-deep/90 ring-[var(--border-subtle)]'
        }`}
        aria-hidden="true"
      >
        <div
          ref={barRef}
          style={{ transform: `scaleX(${initialRatio})` }}
          className={`h-full w-full origin-left rounded-full transition-transform duration-100 ease-linear will-change-transform ${progressGradientClass}`}
        />
      </div>
    </div>
  );
});
