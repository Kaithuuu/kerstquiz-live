import { diceLabel } from '../../lib/labels';
import { useEffect, useState } from 'react';
import { motion, useReducedMotionConfig } from 'framer-motion';
import { Dices, Flame, Sparkles } from 'lucide-react';
import type { ActiveRerollState } from '@shared/types';
import { useTheme } from '../../theme';
import { emitPixelFx, isPixelFxThemeVariant } from '../../vfx/pixelfx';
import { triggerSakuga } from '../../vfx/sakuga';
import { BorderBeam, MagicCard } from '../magic';
import { AvatarBadge } from '../festive/AvatarBadge';
import {
  getMagicCardGradientColor,
  getTvCardClass,
  getTvTonePillClass,
} from './tvThemeStyles';

interface RerollOverlayProps {
  rerollState: ActiveRerollState;
  currentSlotRerollCount: number;
  ambientFxEnabled?: boolean;
}

export function RerollOverlay({
  rerollState,
  currentSlotRerollCount,
  ambientFxEnabled = true,
}: RerollOverlayProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  const { themeId, appleColorMode, theme, isLightMode } = useTheme();
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, rerollState.expiresAt - Date.now())
  );

  // Fire coordinated PixelFX + Sakuga reroll burst when a reroll triggers
  useEffect(() => {
    if (!ambientFxEnabled) return;
    if (isPixelFxThemeVariant(themeId)) {
      emitPixelFx({ type: 'reroll', surface: 'tv', intensity: 1.15 });
    }
    triggerSakuga('reroll', 'center', themeId, appleColorMode);
  }, [
    ambientFxEnabled,
    rerollState.triggeredByPlayerId,
    rerollState.expiresAt,
    themeId,
    appleColorMode,
  ]);

  useEffect(() => {
    const update = () => {
      setRemainingMs(Math.max(0, rerollState.expiresAt - Date.now()));
    };
    update();
    const id = window.setInterval(update, 200);
    return () => window.clearInterval(id);
  }, [rerollState.expiresAt]);

  const ratio = Math.max(0, Math.min(1, remainingMs / 15000));
  const sec = Math.ceil(remainingMs / 1000);
  const heroCardClass = getTvCardClass(themeId, isLightMode, 'hero');
  const categoryCardClass = getTvCardClass(themeId, isLightMode, 'default');

  return (
    <motion.div
      key={`${rerollState.triggeredByPlayerId}-${rerollState.expiresAt}`}
      initial={{ opacity: 0, x: 0 }}
      animate={
        prefersReducedMotion || themeId === 'apple_studio'
          ? { opacity: 1 }
          : {
              opacity: 1,
              x: [0, -12, 12, -8, 8, -4, 4, 0],
            }
      }
      transition={{ duration: prefersReducedMotion ? 0.2 : 0.52 }}
      className="relative mx-auto flex min-h-full w-full max-w-6xl flex-col items-center justify-center gap-6 overflow-y-auto px-6 py-5 text-center"
    >
      {/* Theme-calibrated Reroll Aura */}
      <motion.div
        initial={{ opacity: prefersReducedMotion ? 0.4 : 0.78 }}
        animate={
          prefersReducedMotion
            ? { opacity: 0.4 }
            : { opacity: [0.6, 0.25, 0.45, 0.25] }
        }
        transition={
          prefersReducedMotion ? undefined : { duration: 1.8, repeat: Infinity }
        }
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background: isLightMode
            ? 'radial-gradient(circle at center, rgba(0,122,255,0.16), rgba(90,200,250,0.10) 45%, transparent 75%)'
            : 'radial-gradient(circle at center, rgb(var(--t-reroll) / 0.30), rgb(var(--t-gold) / 0.12) 45%, transparent 75%)',
        }}
      />

      {/* Dramatic Caller Banner */}
      <motion.div
        initial={{
          scale: prefersReducedMotion ? 1 : 0.9,
          y: prefersReducedMotion ? 0 : -16,
        }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        className="w-full max-w-4xl"
      >
        <MagicCard
          gradientColor={getMagicCardGradientColor(themeId, isLightMode)}
          className={`relative border-2 px-8 py-5 md:px-10 md:py-6 ${heroCardClass} ${
            isLightMode
              ? 'border-[#007AFF]/45'
              : 'border-theme-reroll/60 shadow-rerollGlow'
          }`}
        >
          <BorderBeam
            size={240}
            duration={7}
            colorFrom={isLightMode ? '#007AFF' : 'rgb(var(--t-reroll))'}
            colorTo={isLightMode ? '#5AC8FA' : 'rgb(var(--t-gold))'}
          />

          <div className="flex flex-col items-center gap-4">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1 text-xs sm:text-sm font-extrabold tracking-wide ${getTvTonePillClass(
                  'sky',
                  isLightMode
                )}`}
              >
                <Dices className="h-4 w-4" aria-hidden="true" />
                {theme.copy.rerollTitle}
              </span>
              {currentSlotRerollCount > 1 && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1 text-xs sm:text-sm font-extrabold tracking-wide ${getTvTonePillClass(
                    'amber',
                    isLightMode
                  )}`}
                >
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  {currentSlotRerollCount}e keer gewisseld
                </span>
              )}
            </div>

            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <AvatarBadge
                avatar={rerollState.triggeredByAvatar}
                size="xl"
                className="ring-4 ring-theme-accent"
              />
              <div className="text-center sm:text-left">
                <h2 className="font-display text-3xl font-black tracking-tight text-theme-primary md:text-5xl">
                  🚨 {rerollState.triggeredByPlayerName} WIL EEN ANDERE VRAAG!
                </h2>
                <p className="mt-1 text-lg font-semibold text-theme-accent">
                  Dat kost {diceLabel(rerollState.costPaid)}. Nu een onderwerp
                  kiezen op de telefoon...
                </p>
              </div>
            </div>
          </div>
        </MagicCard>
      </motion.div>

      {/* Category Cards */}
      <div className="grid w-full max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2">
        {rerollState.categories.map((cat, idx) => (
          <motion.div
            key={cat}
            initial={{
              opacity: 0,
              scale: prefersReducedMotion ? 1 : 0.9,
              y: prefersReducedMotion ? 0 : 16,
            }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: prefersReducedMotion ? 0 : 0.12 + idx * 0.08 }}
            className={`flex items-center justify-center gap-3 border px-6 py-5 ${categoryCardClass} ${
              isLightMode
                ? 'border-[#007AFF]/25 shadow-[0_10px_30px_rgba(0,113,227,0.10)]'
                : 'border-theme-reroll/45 shadow-rerollGlow'
            }`}
          >
            <Sparkles
              className={`h-6 w-6 shrink-0 text-theme-reroll ${
                prefersReducedMotion ? '' : 'animate-pulse'
              }`}
              aria-hidden="true"
            />
            <span className="font-display text-2xl font-extrabold text-theme-primary">
              {cat}
            </span>
          </motion.div>
        ))}
      </div>

      {/* 15s Countdown Bar */}
      <div className="w-full max-w-2xl space-y-2">
        <div className="flex justify-between text-sm font-bold text-theme-secondary">
          <span>Wachten op keuze van {rerollState.triggeredByPlayerName}...</span>
          <span className="tabular-nums text-theme-accent">{sec}s</span>
        </div>
        <div
          className={`h-3.5 w-full overflow-hidden rounded-full ring-1 ${
            isLightMode
              ? 'bg-black/[0.08] ring-black/[0.08]'
              : 'bg-theme-deep/90 ring-[var(--border-subtle)]'
          }`}
        >
          <div
            style={{ transform: `scaleX(${ratio})` }}
            className={`h-full w-full origin-left rounded-full transition-transform duration-100 ease-linear will-change-transform ${
              isLightMode
                ? 'bg-gradient-to-r from-[#0071E3] via-[#32ADE6] to-[#5AC8FA]'
                : 'bg-gradient-to-r from-theme-reroll via-sky-300 to-theme-accent'
            }`}
          />
        </div>
      </div>
    </motion.div>
  );
}
