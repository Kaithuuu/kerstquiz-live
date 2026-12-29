import { useEffect, useState } from 'react';
import { getSemanticToneClass } from './playerThemeStyles';

export interface PlayerTimerProps {
  variant: 'badge' | 'bar';
  questionEndsAt: number | null;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  totalLimitMs: number;
  clockOffsetMs: number;
  isLightMode: boolean;
}

function computeRemainingMs(
  questionEndsAt: number | null,
  isPaused: boolean,
  pausedRemainingMs: number | null,
  clockOffsetMs: number
): number {
  if (isPaused && typeof pausedRemainingMs === 'number') {
    return Math.max(0, pausedRemainingMs);
  }
  if (typeof questionEndsAt === 'number') {
    return Math.max(0, questionEndsAt - (Date.now() + clockOffsetMs));
  }
  return 0;
}

export function PlayerTimer({
  variant,
  questionEndsAt,
  isPaused,
  pausedRemainingMs,
  totalLimitMs,
  clockOffsetMs,
  isLightMode,
}: PlayerTimerProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    computeRemainingMs(questionEndsAt, isPaused, pausedRemainingMs, clockOffsetMs)
  );

  useEffect(() => {
    const update = () => {
      setRemainingMs(
        computeRemainingMs(
          questionEndsAt,
          isPaused,
          pausedRemainingMs,
          clockOffsetMs
        )
      );
    };

    update();
    if (isPaused || !questionEndsAt) {
      return;
    }

    const id = window.setInterval(update, 200);
    return () => window.clearInterval(id);
  }, [questionEndsAt, isPaused, pausedRemainingMs, clockOffsetMs]);

  const safeTotal = Math.max(1000, totalLimitMs);
  const timerPct = Math.max(0, Math.min(100, (remainingMs / safeTotal) * 100));
  const timerSec = Math.ceil(remainingMs / 1000);
  const isUrgent = !isPaused && timerSec <= 5 && timerSec > 0;

  if (variant === 'badge') {
    return (
      <span
        className={`shrink-0 rounded-full border px-2.5 py-0.5 font-extrabold tabular-nums ${
          isPaused
            ? getSemanticToneClass('warning', isLightMode)
            : isUrgent
            ? 'border-rose-500 bg-rose-600 text-white'
            : isLightMode
            ? 'border-theme-accent/30 bg-theme-accent/10 text-theme-accent'
            : 'border-theme-accent/35 bg-theme-surface text-theme-accent'
        }`}
      >
        {isPaused ? '⏸️ Pauze' : `⏱️ ${timerSec} sec`}
      </span>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-x-0 bottom-0 h-[3px] overflow-hidden ${
        isLightMode ? 'bg-black/10' : 'bg-black/45'
      }`}
    >
      <div
        className={`h-full w-full origin-left transition-transform duration-200 ${
          isUrgent
            ? 'bg-gradient-to-r from-rose-500 to-red-500'
            : 'bg-gradient-to-r from-emerald-500 via-theme-accent to-theme-accent2'
        }`}
        style={{ transform: `scaleX(${timerPct / 100})` }}
      />
    </div>
  );
}
