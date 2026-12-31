import { memo, useEffect, useMemo } from 'react';
import { motion, useReducedMotionConfig } from 'framer-motion';
import { Flame, Rocket } from 'lucide-react';
import type { Player } from '@shared/types';
import { useTheme } from '../../theme';
import { emitPixelFx, isPixelFxThemeVariant } from '../../vfx/pixelfx';
import { triggerSakuga } from '../../vfx/sakuga';
import {
  BlurFade,
  BorderBeam,
  MagicCard,
  NumberTicker,
  SparklesText,
} from '../magic';
import { AvatarBadge } from '../festive/AvatarBadge';
import {
  getMagicCardGradientColor,
  getThemeBeamColors,
  getThemeSparkleColors,
  getTvCardClass,
  getTvCopy,
  getTvTonePillClass,
} from './tvThemeStyles';

interface AnimatedLeaderboardProps {
  players: Player[];
  title?: string;
  subtitle?: string;
  compact?: boolean;
  ambientFxEnabled?: boolean;
}

export const AnimatedLeaderboard = memo(function AnimatedLeaderboard({
  players,
  title = '📊 Tussenstand',
  subtitle,
  compact = false,
  ambientFxEnabled = true,
}: AnimatedLeaderboardProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  const { themeId, appleColorMode, theme, isLightMode } = useTheme();
  const tvCopy = getTvCopy(themeId, theme);
  const resolvedSubtitle = subtitle ?? tvCopy.leaderboardDefaultSubtitle;
  const beamColors = getThemeBeamColors(themeId, isLightMode);
  const sparkleColors = getThemeSparkleColors(themeId, isLightMode);
  const rowCardClass = getTvCardClass(themeId, isLightMode, 'subtle');

  const { sorted, maxClimb, maxStreak } = useMemo(() => {
    const nextSorted = [...players].sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return b.score - a.score;
    });

    let climbMax = 0;
    let streakMax = 0;
    for (const p of nextSorted) {
      if (p.previousRank !== null) {
        const climb = p.previousRank - p.rank;
        if (climb > climbMax) climbMax = climb;
      }
      if (p.streak > streakMax) streakMax = p.streak;
    }
    return { sorted: nextSorted, maxClimb: climbMax, maxStreak: streakMax };
  }, [players]);

  // Fire streak VFX when any player on the leaderboard is on a 3+ hot streak
  useEffect(() => {
    if (!ambientFxEnabled || maxStreak < 3) return;
    if (isPixelFxThemeVariant(themeId)) {
      emitPixelFx({
        type: 'streak',
        surface: 'tv',
        intensity: Math.min(1.6, 1 + (maxStreak - 3) * 0.15),
      });
    }
    triggerSakuga('streak', 'center', themeId, appleColorMode);
  }, [ambientFxEnabled, maxStreak, themeId, appleColorMode]);

  const useTwoColumns = sorted.length > (compact ? 5 : 6);
  const useDenseRows = useTwoColumns || compact;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col justify-center gap-3 px-6 py-2">
      <BlurFade duration={0.35} className="text-center">
        <h2
          className={`font-display font-extrabold text-theme-primary theme-text-glow ${
            useDenseRows ? 'text-2xl md:text-4xl' : 'text-3xl md:text-5xl'
          }`}
        >
          {!compact && themeId !== 'apple_studio' && themeId !== 'pub_chalkboard' ? (
            <SparklesText sparklesCount={6} colors={sparkleColors}>
              {title}
            </SparklesText>
          ) : (
            title
          )}
        </h2>
        {resolvedSubtitle && (
          <p className="mt-0.5 text-sm md:text-base text-theme-secondary">
            {resolvedSubtitle}
          </p>
        )}
      </BlurFade>

      <div
        className={
          useTwoColumns
            ? `grid grid-cols-1 md:grid-cols-2 ${
                compact && sorted.length > 14 ? 'xl:grid-cols-3' : ''
              } gap-2 overflow-y-auto pr-1`
            : `flex flex-col gap-2.5 overflow-y-auto pr-1 ${
                compact ? 'max-h-[21.25rem]' : 'max-h-[32.5rem]'
              }`
        }
      >
        {sorted.map((player, idx) => {
          const rankDelta =
            player.previousRank !== null ? player.previousRank - player.rank : 0;
          const isBiggestClimber = maxClimb > 0 && rankDelta === maxClimb;
          const isTop3 = player.rank >= 1 && player.rank <= 3;

          const rankIcon =
            player.rank === 1
              ? '🥇'
              : player.rank === 2
              ? '🥈'
              : player.rank === 3
              ? '🥉'
              : `#${player.rank}`;

          const rowInner = (
            <div
              className={`flex items-center justify-between ${
                useDenseRows ? 'gap-2.5 px-3 py-1.5' : 'gap-4 px-4 py-3'
              }`}
            >
              <div
                className={`flex min-w-0 items-center ${
                  useDenseRows ? 'gap-2.5' : 'gap-3.5'
                }`}
              >
                {/* Rank & Delta */}
                <div
                  className={`flex shrink-0 flex-col items-center ${
                    useDenseRows ? 'w-11' : 'w-16'
                  }`}
                >
                  <span
                    className={`font-extrabold tabular-nums ${
                      isTop3
                        ? useDenseRows
                          ? 'text-xl'
                          : 'text-2xl'
                        : useDenseRows
                        ? 'text-sm text-theme-secondary'
                        : 'text-lg text-theme-secondary'
                    }`}
                  >
                    {rankIcon}
                  </span>
                  {player.previousRank !== null && rankDelta !== 0 && (
                    <span
                      className={`text-xs font-extrabold tabular-nums ${
                        rankDelta > 0
                          ? isLightMode
                            ? 'text-emerald-700'
                            : 'text-emerald-400'
                          : isLightMode
                          ? 'text-rose-700'
                          : 'text-rose-400'
                      }`}
                    >
                      {rankDelta > 0 ? `▲ +${rankDelta}` : `▼ ${rankDelta}`}
                    </span>
                  )}
                </div>

                <AvatarBadge
                  avatar={player.avatar}
                  size={useDenseRows ? 'sm' : 'md'}
                />

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`truncate font-extrabold text-theme-primary ${
                        useDenseRows ? 'text-base md:text-lg' : 'text-lg md:text-xl'
                      }`}
                    >
                      {player.name}
                    </span>

                    {player.streak >= 3 && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-extrabold ${getTvTonePillClass(
                          'orange',
                          isLightMode
                        )} ${prefersReducedMotion ? '' : 'animate-pulse'}`}
                      >
                        <Flame
                          className={`h-3 w-3 ${
                            isLightMode ? 'text-orange-600' : 'text-orange-400'
                          }`}
                          aria-hidden="true"
                        />
                        {useDenseRows ? `${player.streak}×` : `Op dreef (${player.streak})`}
                      </span>
                    )}

                    {isBiggestClimber && !useDenseRows && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs sm:text-sm font-extrabold ${getTvTonePillClass(
                          'sky',
                          isLightMode
                        )}`}
                      >
                        <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                        Grootste Stijger
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Rerolls + Score */}
              <div className="flex shrink-0 items-center gap-2">
                {!useDenseRows && (
                  <span
                    className={`hidden rounded-full border px-3 py-1 text-xs sm:text-sm font-bold tabular-nums sm:inline-flex ${getTvTonePillClass(
                      'sky',
                      isLightMode
                    )}`}
                  >
                    🎲 ×{player.rerollsLeft}
                  </span>
                )}
                <div className={`${useDenseRows ? 'min-w-[74px]' : 'min-w-[100px]'} text-right`}>
                  <NumberTicker
                    value={player.score}
                    className={`font-black text-theme-accent ${
                      useDenseRows ? 'text-lg md:text-xl' : 'text-xl md:text-2xl'
                    }`}
                  />
                  <span className="ml-1 text-xs font-semibold text-theme-muted">
                    pt
                  </span>
                </div>
              </div>
            </div>
          );

          if (player.rank === 1) {
            return (
              <motion.div
                key={player.id}
                layout={!prefersReducedMotion}
                layoutId={player.id}
                transition={{ type: 'spring', stiffness: 280, damping: 26 }}
              >
                <MagicCard
                  gradientColor={getMagicCardGradientColor(
                    themeId,
                    isLightMode
                  )}
                  className={`relative rounded-2xl border ${
                    isLightMode
                      ? 'apple-liquid-glass border-[#0071E3]/40 bg-white/92 shadow-[0_12px_32px_rgba(0,113,227,0.12)]'
                      : 'border-theme-accent/70 bg-gradient-to-r from-theme-accent/20 via-theme-card/95 to-theme-accent2/12 shadow-glow'
                  }`}
                >
                  <BorderBeam
                    size={160}
                    duration={10}
                    colorFrom={beamColors.from}
                    colorTo={beamColors.to}
                  />
                  {rowInner}
                </MagicCard>
              </motion.div>
            );
          }

          if (idx >= 10) {
            return (
              <div
                key={player.id}
                className={`${rowCardClass} ${
                  isTop3
                    ? isLightMode
                      ? 'border-black/[0.14] bg-white/85'
                      : 'border-[var(--border-strong)]'
                    : ''
                }`}
              >
                {rowInner}
              </div>
            );
          }

          return (
            <motion.div
              key={player.id}
              layout={!prefersReducedMotion}
              layoutId={player.id}
              transition={{ type: 'spring', stiffness: 280, damping: 26 }}
              className={`${rowCardClass} ${
                isTop3
                  ? isLightMode
                    ? 'border-black/[0.14] bg-white/85'
                    : 'border-[var(--border-strong)]'
                  : ''
              }`}
            >
              {rowInner}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
});
