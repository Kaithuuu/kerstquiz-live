import { useEffect, useState } from 'react';
import { useTheme } from '../../theme';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { emitPixelFx } from '../../vfx/pixelfx/pixelFxBus';
import { SakugaButton } from '../../vfx/sakuga';

interface RerollButtonProps {
  rerollsLeft: number;
  nextRerollCost: number;
  currentSlotRerollCount: number;
  hasReserveCategories?: boolean;
  disabled?: boolean;
  onTriggerReroll: () => Promise<boolean> | void;
}

const CONFIRM_WINDOW_MS = 4500;

export function RerollButton({
  rerollsLeft,
  nextRerollCost,
  currentSlotRerollCount,
  hasReserveCategories = true,
  disabled = false,
  onTriggerReroll,
}: RerollButtonProps) {
  const { themeId, appleColorMode, isLightMode } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [progressShrunk, setProgressShrunk] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const notEnoughRerolls = rerollsLeft < nextRerollCost;
  const isCounterReroll = currentSlotRerollCount > 0;
  const isDisabled =
    disabled || submitting || notEnoughRerolls || !hasReserveCategories;

  useEffect(() => {
    if (!confirming) {
      setProgressShrunk(false);
      return;
    }

    const raf = requestAnimationFrame(() => {
      setProgressShrunk(true);
    });

    const timer = window.setTimeout(() => {
      setConfirming(false);
      setProgressShrunk(false);
    }, CONFIRM_WINDOW_MS);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [confirming]);

  // Reset confirmation if cost or slot changes
  useEffect(() => {
    setConfirming(false);
    setProgressShrunk(false);
  }, [nextRerollCost, currentSlotRerollCount]);

  const handleTap = async () => {
    if (isDisabled) return;

    if (!confirming) {
      playerTactileAudio.trigger('tap', themeId);
      setConfirming(true);
      return;
    }

    playerTactileAudio.trigger('reroll', themeId);
    emitPixelFx({ type: 'reroll', surface: 'mobile' });
    setConfirming(false);
    setProgressShrunk(false);
    setSubmitting(true);
    try {
      await onTriggerReroll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelConfirm = () => {
    playerTactileAudio.trigger('tap', themeId);
    setConfirming(false);
    setProgressShrunk(false);
  };

  let disabledReason: string | null = null;
  if (!hasReserveCategories) {
    disabledReason = 'Geen reservecategorieën meer beschikbaar';
  } else if (notEnoughRerolls) {
    disabledReason = `Niet genoeg rerolls (nodig: ${nextRerollCost}, je hebt: ${rerollsLeft})`;
  }

  const idleButtonCls = isDisabled
    ? isLightMode
      ? 'cursor-not-allowed border-black/10 bg-black/[0.04] text-theme-muted'
      : 'cursor-not-allowed border-[var(--border-subtle)] bg-theme-deep/60 text-theme-muted'
    : isCounterReroll
    ? 'border-amber-400/75 bg-gradient-to-r from-sky-600 via-cyan-600 to-amber-500 text-white shadow-rerollGlow hover:brightness-105'
    : isLightMode
    ? 'border-sky-600/35 bg-sky-500/12 text-sky-900 shadow-sm hover:border-sky-600/55 hover:bg-sky-500/18'
    : 'border-theme-reroll/50 bg-gradient-to-r from-sky-950/90 via-theme-elevated to-theme-hover text-sky-100 shadow-rerollGlow hover:border-theme-reroll';

  return (
    <div className="space-y-1.5">
      {confirming && !isDisabled ? (
        <div className="relative overflow-hidden rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-600 to-rose-600 p-1.5 shadow-[0_0_24px_rgba(245,196,81,0.4)]">
          <div className="flex items-center gap-2">
            <SakugaButton
              type="button"
              sakugaPreset="reroll"
              themeId={themeId}
              appleMode={appleColorMode}
              onClick={handleTap}
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl px-3 py-2 text-center text-sm font-extrabold tracking-wide text-white transition"
            >
              Nogmaals tikken = Vraag voor iedereen weggooien!
            </SakugaButton>
            <button
              type="button"
              onClick={handleCancelConfirm}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-white/35 bg-black/25 px-3 py-2 text-xs font-bold text-white transition hover:bg-black/45 active:scale-95"
            >
              Annuleer
            </button>
          </div>
          <div
            aria-hidden="true"
            className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-black/30"
          >
            <div
              className="h-full origin-left rounded-full bg-white"
              style={{
                transform: progressShrunk ? 'scaleX(0)' : 'scaleX(1)',
                transitionProperty: 'transform',
                transitionDuration: `${CONFIRM_WINDOW_MS}ms`,
                transitionTimingFunction: 'linear',
              }}
            />
          </div>
        </div>
      ) : (
        <SakugaButton
          type="button"
          sakugaPreset="click"
          themeId={themeId}
          appleMode={appleColorMode}
          fxScale={0.85}
          disabled={isDisabled}
          onClick={handleTap}
          className={`w-full min-h-[52px] rounded-2xl border-2 px-4 py-3 text-sm font-extrabold tracking-wide transition-colors ${idleButtonCls}`}
        >
          {submitting
            ? '🎲 Reroll wordt gestart...'
            : isCounterReroll
            ? `🔥 Counter-reroll! (kost ${nextRerollCost})`
            : `🎲 Reroll voor iedereen (kost ${nextRerollCost})`}
        </SakugaButton>
      )}

      {disabledReason && (
        <p className="text-center text-xs font-medium text-theme-muted">
          {disabledReason}
        </p>
      )}
    </div>
  );
}
