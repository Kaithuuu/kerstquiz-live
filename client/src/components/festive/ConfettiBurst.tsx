import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  DEFAULT_THEME_PREFERENCE,
  isAppleColorMode,
  isQuizThemeId,
  type AppleColorMode,
  type QuizThemeId,
} from '@shared/types';
import { getThemeConfettiColors } from '../../theme/themes';
import { isTvStageActive, shouldReduceMotion } from '../../lib/motion';

export type ConfettiMode = 'win' | 'podium' | 'award' | 'subtle';

function prefersReducedMotion(): boolean {
  return shouldReduceMotion();
}

function resolveActiveConfettiColors(
  themeId?: QuizThemeId,
  appleColorMode?: AppleColorMode
): string[] {
  let resolvedTheme: QuizThemeId = themeId ?? DEFAULT_THEME_PREFERENCE.theme;
  let resolvedAppleMode: AppleColorMode =
    appleColorMode ?? DEFAULT_THEME_PREFERENCE.appleColorMode;

  if (typeof document !== 'undefined') {
    if (!themeId) {
      const domTheme = document.documentElement.dataset.theme;
      if (isQuizThemeId(domTheme)) {
        resolvedTheme = domTheme;
      }
    }
    if (!appleColorMode) {
      const domMode = document.documentElement.dataset.appleMode;
      if (isAppleColorMode(domMode)) {
        resolvedAppleMode = domMode;
      }
    }
  }

  return getThemeConfettiColors(resolvedTheme, resolvedAppleMode);
}

export function triggerFestiveConfetti(
  mode: ConfettiMode = 'award',
  themeId?: QuizThemeId,
  appleColorMode?: AppleColorMode
): (() => void) | void {
  if (prefersReducedMotion()) return;

  const colors = resolveActiveConfettiColors(themeId, appleColorMode);
  const disableForReducedMotion = !isTvStageActive();

  try {
    if (mode === 'subtle') {
      confetti({
        particleCount: 38,
        spread: 60,
        origin: { y: 0.72 },
        colors,
        disableForReducedMotion,
      });
      return;
    }

    if (mode === 'award') {
      confetti({
        particleCount: 70,
        spread: 75,
        origin: { y: 0.65 },
        colors,
        disableForReducedMotion,
      });
      return;
    }

    if (mode === 'podium') {
      confetti({
        particleCount: 55,
        angle: 60,
        spread: 55,
        origin: { x: 0.1, y: 0.7 },
        colors,
        disableForReducedMotion,
      });
      confetti({
        particleCount: 55,
        angle: 120,
        spread: 55,
        origin: { x: 0.9, y: 0.7 },
        colors,
        disableForReducedMotion,
      });
      return;
    }

    // 'win' fireworks cascade (throttled to ~120ms; caller can cancel on unmount)
    const end = Date.now() + 2600;
    let rafId = 0;
    let lastBurst = 0;
    const frame = (now: number) => {
      if (prefersReducedMotion()) return;
      if (now - lastBurst >= 120) {
        lastBurst = now;
        confetti({
          particleCount: 4,
          angle: 60,
          spread: 58,
          origin: { x: 0.05, y: 0.72 },
          colors,
          disableForReducedMotion,
        });
        confetti({
          particleCount: 4,
          angle: 120,
          spread: 58,
          origin: { x: 0.95, y: 0.72 },
          colors,
          disableForReducedMotion,
        });
      }
      if (Date.now() < end) {
        rafId = requestAnimationFrame(frame);
      }
    };
    confetti({
      particleCount: 110,
      spread: 100,
      origin: { y: 0.55 },
      colors,
      disableForReducedMotion,
    });
    rafId = requestAnimationFrame(frame);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  } catch {
    // Ignore confetti errors in headless/restricted environments
  }
}

export function clearFestiveConfetti(): void {
  try {
    confetti.reset();
  } catch {
    // Ignore in restricted environments
  }
}

export function ConfettiBurst({
  triggerKey,
  mode = 'award',
  themeId,
  appleColorMode,
}: {
  triggerKey: string | number | boolean | null | undefined;
  mode?: ConfettiMode;
  themeId?: QuizThemeId;
  appleColorMode?: AppleColorMode;
}) {
  useEffect(() => {
    if (!triggerKey) return;
    const cancel = triggerFestiveConfetti(mode, themeId, appleColorMode);
    return () => {
      cancel?.();
      clearFestiveConfetti();
    };
  }, [triggerKey, mode, themeId, appleColorMode]);

  return null;
}
