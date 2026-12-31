import { useEffect } from 'react';
import { motion, useReducedMotionConfig } from 'framer-motion';
import { Crown, Trophy, Sparkles } from 'lucide-react';
import type { PublicGameState } from '@shared/types';
import { useTheme } from '../../theme';
import { emitPixelFx, isPixelFxThemeVariant } from '../../vfx/pixelfx';
import { triggerSakuga } from '../../vfx/sakuga';
import {
  BlurFade,
  BorderBeam,
  MagicCard,
  Marquee,
  NumberTicker,
  SparklesText,
} from '../magic';
import { AvatarBadge } from '../festive/AvatarBadge';
import { ConfettiBurst } from '../festive/ConfettiBurst';
import { AnimatedLeaderboard } from './AnimatedLeaderboard';
import {
  getMagicCardGradientColor,
  getThemeBeamColors,
  getThemeSparkleColors,
  getTvCardClass,
  getTvCopy,
  getTvInsetClass,
  getTvTonePillClass,
} from './tvThemeStyles';

interface FinaleCeremonyProps {
  state: PublicGameState;
  ambientFxEnabled?: boolean;
}

export function FinaleCeremony({
  state,
  ambientFxEnabled = true,
}: FinaleCeremonyProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  const { themeId, appleColorMode, theme, isLightMode } = useTheme();
  const tvCopy = getTvCopy(themeId, theme);
  const beamColors = getThemeBeamColors(themeId, isLightMode);
  const sparkleColors = getThemeSparkleColors(themeId, isLightMode);
  const cardClass = getTvCardClass(themeId, isLightMode, 'default');
  const heroCardClass = getTvCardClass(themeId, isLightMode, 'hero');
  const insetClass = getTvInsetClass(themeId, isLightMode);

  // Fire coordinated PixelFX + Sakuga finale cues on Awards & Podium reveals
  useEffect(() => {
    if (!ambientFxEnabled) return;
    const isPub = isPixelFxThemeVariant(themeId);
    if (state.phase === 'FINALE_AWARDS') {
      if (isPub) emitPixelFx({ type: 'podium', surface: 'tv', intensity: 1.1 });
      triggerSakuga('podium', 'center', themeId, appleColorMode);
    } else if (state.phase === 'FINALE_PODIUM' && state.podiumStep >= 1) {
      const isWinnerStep = state.podiumStep >= 3;
      if (isPub) {
        emitPixelFx({
          type: isWinnerStep ? 'win' : 'podium',
          surface: 'tv',
          intensity: isWinnerStep ? 1.4 : 1.1,
        });
      }
      triggerSakuga('podium', 'center', themeId, appleColorMode, {
        scale: isWinnerStep ? 1.25 : 1,
      });
    }
  }, [ambientFxEnabled, state.phase, state.podiumStep, themeId, appleColorMode]);

  const sorted = [...state.players].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return b.score - a.score;
  });

  const first = sorted[0] ?? null;
  const second = sorted[1] ?? null;
  const third = sorted[2] ?? null;

  // Step 1: Awards Ceremony
  if (state.phase === 'FINALE_AWARDS') {
    const useAwardMarquee = state.awards.length > 6;

    const renderAwardCard = (award: (typeof state.awards)[number], idx: number, fixedWidth = false) => (
      <MagicCard
        key={award.id}
        gradientColor={getMagicCardGradientColor(themeId, isLightMode)}
        className={`relative flex flex-col justify-between gap-4 p-5 ${cardClass} ${
          fixedWidth ? 'w-80 shrink-0' : ''
        }`}
      >
        {idx === 0 && (
          <BorderBeam
            size={180}
            duration={11}
            colorFrom={beamColors.from}
            colorTo={beamColors.to}
          />
        )}
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-3xl" aria-hidden="true">
              {award.icon}
            </span>
            <h3 className="mt-1 font-display text-xl font-extrabold text-theme-accent">
              {award.title}
            </h3>
            <p className="text-xs sm:text-sm text-theme-secondary">
              {award.subtitle}
            </p>
          </div>
        </div>

        <div className={`flex items-center gap-3 p-3 ${insetClass}`}>
          <AvatarBadge avatar={award.winnerAvatar} size="md" />
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold text-theme-primary">
              {award.winnerName}
            </p>
            <p
              className={`text-xs sm:text-sm font-bold ${
                isLightMode ? 'text-emerald-700' : 'text-emerald-300'
              }`}
            >
              {award.statLabel}
            </p>
          </div>
        </div>
      </MagicCard>
    );

    return (
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col justify-center gap-5 overflow-y-auto px-6 py-4">
        {ambientFxEnabled && (
          <ConfettiBurst
            triggerKey="finale-awards"
            mode="award"
            themeId={themeId}
            appleColorMode={appleColorMode}
          />
        )}

        <BlurFade duration={0.4} className="text-center">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs sm:text-sm font-extrabold tracking-wide ${getTvTonePillClass(
              'accent',
              isLightMode
            )}`}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {theme.copy.finaleTitle}
          </span>
          <h2 className="mt-2 font-display text-4xl font-black text-theme-primary theme-text-glow md:text-5xl">
            {themeId === 'apple_studio' ? (
              `🏆 ${tvCopy.awardsHeading}`
            ) : (
              <SparklesText sparklesCount={7} colors={sparkleColors}>
                {`🏆 ${tvCopy.awardsHeading}`}
              </SparklesText>
            )}
          </h2>
          <p className="mt-1 text-lg text-theme-secondary">
            {tvCopy.awardsSubtitle}
          </p>
        </BlurFade>

        {state.awards.length === 0 ? (
          <div className={`p-10 text-center text-xl text-theme-secondary ${cardClass}`}>
            Op naar het erepodium!
          </div>
        ) : useAwardMarquee ? (
          <Marquee durationSec={36} pauseOnHover gap="1rem">
            {state.awards.map((award, idx) => renderAwardCard(award, idx, true))}
          </Marquee>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.awards.map((award, idx) => (
              <BlurFade key={award.id} delay={idx * 0.08} duration={0.42}>
                {renderAwardCard(award, idx, false)}
              </BlurFade>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Step 2: Step-by-step Podium
  if (state.phase === 'FINALE_PODIUM') {
    const step = state.podiumStep;
    const showThird = step >= 1 && Boolean(third);
    const showSecond = step >= 2 && Boolean(second);
    const showFirst = step >= 3 && Boolean(first);

    const silverPedestalClass = isLightMode
      ? 'border-slate-400/40 bg-gradient-to-b from-slate-200/90 to-white/92 text-slate-800 shadow-[0_14px_34px_rgba(15,23,42,0.10)]'
      : 'border-slate-300/40 bg-gradient-to-b from-slate-400/35 to-theme-card/85 text-slate-100 shadow-2xl';

    const goldPedestalClass = isLightMode
      ? 'border-[#0071E3]/45 bg-gradient-to-b from-amber-200/80 via-amber-100/70 to-white/95 text-[#1D1D1F] shadow-[0_18px_46px_rgba(0,113,227,0.16)]'
      : 'border-theme-accent/75 bg-gradient-to-b from-amber-400/35 via-yellow-700/35 to-theme-card/90 text-theme-accent shadow-glow';

    const bronzePedestalClass = isLightMode
      ? 'border-amber-600/35 bg-gradient-to-b from-orange-200/75 to-white/92 text-amber-950 shadow-[0_14px_34px_rgba(15,23,42,0.09)]'
      : 'border-amber-500/40 bg-gradient-to-b from-amber-700/40 to-theme-card/85 text-amber-200 shadow-2xl';

    const placeholderPedestalClass = isLightMode
      ? 'border-black/[0.08] bg-white/60 text-theme-muted backdrop-blur-md'
      : 'border-[var(--border-subtle)] bg-theme-card/60 text-theme-muted';

    return (
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col justify-between gap-4 overflow-y-auto px-6 py-4">
        {ambientFxEnabled && (
          <ConfettiBurst
            triggerKey={
              showFirst
                ? 'podium-1'
                : showSecond
                ? 'podium-2'
                : showThird
                ? 'podium-3'
                : false
            }
            mode={showFirst ? 'win' : 'podium'}
            themeId={themeId}
            appleColorMode={appleColorMode}
          />
        )}

        <BlurFade duration={0.4} className="text-center">
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs sm:text-sm font-extrabold tracking-wide ${getTvTonePillClass(
              'accent',
              isLightMode
            )}`}
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            Het Erepodium
          </div>
          <h2 className="mt-2 font-display text-3xl font-black text-theme-primary theme-text-glow md:text-5xl">
            {step === 0 ? (
              `🥁 ${tvCopy.podiumDrumroll}`
            ) : showFirst && first ? (
              <SparklesText
                sparklesCount={themeId === 'apple_studio' ? 4 : 9}
                colors={sparkleColors}
              >
                {`👑 ${first.name} ${tvCopy.championSuffix}`}
              </SparklesText>
            ) : (
              '✨ De Top 3 wordt onthuld!'
            )}
          </h2>
        </BlurFade>

        {/* 3 Pedestals: #2 Left, #1 Center, #3 Right */}
        <div className="grid flex-1 grid-cols-3 items-end gap-4 pt-4 md:gap-8">
          {/* 2nd Place (Left) */}
          <div className="flex flex-col items-center">
            {showSecond && second ? (
              <motion.div
                initial={{
                  opacity: 0,
                  y: prefersReducedMotion ? 0 : 60,
                  scale: prefersReducedMotion ? 1 : 0.85,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 18 }}
                className="flex w-full flex-col items-center"
              >
                <AvatarBadge
                  avatar={second.avatar}
                  size="lg"
                  className="mb-2 ring-4 ring-slate-300 md:mb-3 md:h-24 md:w-24 md:text-5xl"
                />
                <p className="max-w-full truncate text-lg font-extrabold text-theme-primary md:text-2xl">
                  {second.name}
                </p>
                <p className="mb-2 text-sm font-bold text-theme-secondary md:mb-3 md:text-base">
                  <NumberTicker value={second.score} suffix=" pt" />
                </p>
                <div
                  className={`flex h-28 w-full flex-col items-center justify-center rounded-t-3xl border md:h-40 ${silverPedestalClass}`}
                >
                  <span className="text-4xl md:text-5xl" aria-hidden="true">
                    🥈
                  </span>
                  <span className="mt-1 font-display text-xl font-black md:text-2xl">
                    2e Plaats
                  </span>
                </div>
              </motion.div>
            ) : (
              <div
                className={`flex h-28 w-full items-center justify-center rounded-t-3xl border text-4xl md:h-40 ${placeholderPedestalClass}`}
              >
                🥈
              </div>
            )}
          </div>

          {/* 1st Place (Center) */}
          <div className="flex flex-col items-center">
            {showFirst && first ? (
              <motion.div
                initial={{
                  opacity: 0,
                  y: prefersReducedMotion ? 0 : 80,
                  scale: prefersReducedMotion ? 1 : 0.8,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 190, damping: 16 }}
                className="flex w-full flex-col items-center"
              >
                <motion.div
                  animate={prefersReducedMotion ? undefined : { y: [0, -6, 0] }}
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : { duration: 1.8, repeat: Infinity }
                  }
                  className="mb-1"
                >
                  <Crown
                    className={`h-8 w-8 md:h-10 md:w-10 ${
                      isLightMode
                        ? 'fill-amber-400 text-amber-500 drop-shadow-[0_2px_10px_rgba(245,158,11,0.45)]'
                        : 'fill-theme-accent text-theme-accent drop-shadow-[0_0_16px_rgba(245,196,81,0.85)]'
                    }`}
                    aria-hidden="true"
                  />
                </motion.div>
                <AvatarBadge
                  avatar={first.avatar}
                  size="lg"
                  className="mb-2 ring-4 ring-theme-accent shadow-glow md:mb-3 md:h-24 md:w-24 md:text-5xl"
                />
                <p className="max-w-full truncate text-xl font-black text-theme-accent md:text-3xl">
                  {first.name}
                </p>
                <p className="mb-2 text-base font-extrabold text-theme-primary md:mb-3 md:text-lg">
                  <NumberTicker value={first.score} suffix=" pt" />
                </p>
                <div
                  className={`relative flex h-36 w-full flex-col items-center justify-center overflow-hidden rounded-t-3xl border-2 md:h-52 ${goldPedestalClass}`}
                >
                  <BorderBeam
                    size={220}
                    duration={7}
                    colorFrom={beamColors.from}
                    colorTo={beamColors.to}
                  />
                  <span className="text-5xl md:text-6xl" aria-hidden="true">
                    🥇
                  </span>
                  <span className="mt-1 font-display text-xl font-black md:text-3xl">
                    WINNAAR!
                  </span>
                </div>
              </motion.div>
            ) : (
              <div
                className={`flex h-36 w-full items-center justify-center rounded-t-3xl border text-5xl md:h-52 ${
                  isLightMode
                    ? 'border-[#0071E3]/25 bg-[#0071E3]/[0.06] text-[#0071E3]/50'
                    : 'border-theme-accent/25 bg-theme-accent/10 text-theme-accent/50'
                }`}
              >
                👑
              </div>
            )}
          </div>

          {/* 3rd Place (Right) */}
          <div className="flex flex-col items-center">
            {showThird && third ? (
              <motion.div
                initial={{
                  opacity: 0,
                  y: prefersReducedMotion ? 0 : 50,
                  scale: prefersReducedMotion ? 1 : 0.85,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 18 }}
                className="flex w-full flex-col items-center"
              >
                <AvatarBadge
                  avatar={third.avatar}
                  size="lg"
                  className="mb-2 ring-4 ring-amber-600 md:mb-3 md:h-24 md:w-24 md:text-5xl"
                />
                <p className="max-w-full truncate text-lg font-extrabold text-theme-primary md:text-2xl">
                  {third.name}
                </p>
                <p className="mb-2 text-sm font-bold text-theme-secondary md:mb-3 md:text-base">
                  <NumberTicker value={third.score} suffix=" pt" />
                </p>
                <div
                  className={`flex h-24 w-full flex-col items-center justify-center rounded-t-3xl border md:h-32 ${bronzePedestalClass}`}
                >
                  <span className="text-3xl md:text-4xl" aria-hidden="true">
                    🥉
                  </span>
                  <span className="mt-1 font-display text-lg font-black md:text-xl">
                    3e Plaats
                  </span>
                </div>
              </motion.div>
            ) : (
              <div
                className={`flex h-24 w-full items-center justify-center rounded-t-3xl border text-4xl md:h-32 ${placeholderPedestalClass}`}
              >
                🥉
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Step 3: FINALE_RESULTS -> De Grootste Verliezer Spotlight + Full Ranked Scoreboard
  const lantern = state.lastPlacePlayer;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col gap-5 overflow-y-auto px-6 py-3">
      {lantern && (
        <BlurFade duration={0.4}>
          <div
            className={`flex flex-col items-center justify-between gap-4 rounded-3xl border-2 px-6 py-4 sm:flex-row ${
              isLightMode
                ? `${heroCardClass} border-rose-500/35 bg-rose-50/80`
                : 'border-theme-highlight/65 bg-gradient-to-r from-rose-950/85 via-theme-surface/95 to-rose-950/85 shadow-crimsonGlow'
            }`}
          >
            <div className="flex items-center gap-4">
              <motion.span
                animate={
                  prefersReducedMotion ? undefined : { rotate: [-6, 6, -6] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                }
                className="text-5xl"
                aria-hidden="true"
              >
                🏮
              </motion.span>
              <div>
                <span
                  className={`inline-block rounded-full border px-3 py-0.5 text-xs sm:text-sm font-extrabold tracking-wide ${getTvTonePillClass(
                    'rose',
                    isLightMode
                  )}`}
                >
                  De Grootste Verliezer Spotlight
                </span>
                <h3 className="mt-1 font-display text-2xl font-black text-theme-primary">
                  De Grootste Verliezer is {lantern.name}!
                </h3>
                <p
                  className={`text-sm font-medium ${
                    isLightMode ? 'text-rose-800' : 'text-rose-200'
                  }`}
                >
                  {tvCopy.lanternQuip}
                </p>
              </div>
            </div>

            <div className={`flex items-center gap-3 px-4 py-2.5 ${insetClass}`}>
              <AvatarBadge avatar={lantern.avatar} size="md" />
              <div className="text-right">
                <p className="text-sm font-bold text-theme-primary">
                  {lantern.name}
                </p>
                <p
                  className={`text-base font-black tabular-nums ${
                    isLightMode ? 'text-rose-700' : 'text-rose-300'
                  }`}
                >
                  <NumberTicker value={lantern.score} suffix=" pt" />
                </p>
              </div>
            </div>
          </div>
        </BlurFade>
      )}

      <div className="flex-1 min-h-0">
        <AnimatedLeaderboard
          players={state.players}
          title={`${theme.badgeEmoji} ${
            state.quizTitle?.trim()
              ? `Eindstand ${state.quizTitle.trim()}`
              : tvCopy.finaleResultsTitle
          }`}
          subtitle={tvCopy.finaleResultsSubtitle}
          compact
          ambientFxEnabled={ambientFxEnabled}
        />
      </div>
    </div>
  );
}
