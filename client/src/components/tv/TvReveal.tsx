import { memo, useEffect } from 'react';
import { motion, useReducedMotionConfig } from 'framer-motion';
import { CheckCircle2, XCircle, Lightbulb, Target } from 'lucide-react';
import type { GradedAnswerRecord, PublicGameState } from '@shared/types';
import { getThemedPowerUp, useTheme } from '../../theme';
import {
  PixelFxShowcase,
  emitPixelFx,
  isPixelFxThemeVariant,
} from '../../vfx/pixelfx';
import { triggerSakuga } from '../../vfx/sakuga';
import { BlurFade, BorderBeam, MagicCard, NumberTicker } from '../magic';
import { AvatarBadge } from '../festive/AvatarBadge';
import { WordCloudDisplay } from './WordCloudDisplay';
import {
  getMagicCardGradientColor,
  getThemeBeamColors,
  getTvCardClass,
  getTvInsetClass,
  getTvTonePillClass,
  resolvePowerUpPixelFx,
} from './tvThemeStyles';

interface TvRevealProps {
  state: PublicGameState;
  ambientFxEnabled?: boolean;
}

const SLIDER_LANE_STEM_CLASSES = [
  'h-2',
  'h-[3.5rem]',
  'h-[6.5rem]',
  'h-[9.5rem]',
] as const;

const SLIDER_SPACING_CLASSES = [
  'mt-20',
  'mt-32',
  'mt-44',
  'mt-56',
] as const;

interface SliderPinPlacement {
  ga: GradedAnswerRecord;
  val: number;
  clampedPct: number;
  lane: number;
}

function layoutSliderPins(
  gradedAnswers: GradedAnswerRecord[],
  toPct: (v: number) => number
): { pins: SliderPinPlacement[]; maxLane: number } {
  const raw = gradedAnswers
    .map((ga) => {
      const val = ga.payload.numberValue;
      if (typeof val !== 'number') return null;
      const clampedPct = Math.max(4, Math.min(96, toPct(val)));
      return { ga, val, clampedPct };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort(
      (a, b) =>
        a.clampedPct - b.clampedPct ||
        a.ga.playerId.localeCompare(b.ga.playerId)
    );

  const laneLastPct = [-Infinity, -Infinity, -Infinity, -Infinity];
  let maxLane = 0;

  const pins: SliderPinPlacement[] = raw.map((item) => {
    let chosenLane = laneLastPct.findIndex((last) => item.clampedPct - last >= 12);
    if (chosenLane === -1) {
      chosenLane = 0;
      for (let r = 1; r < 4; r++) {
        if (laneLastPct[r] < laneLastPct[chosenLane]) {
          chosenLane = r;
        }
      }
    }
    laneLastPct[chosenLane] = item.clampedPct;
    if (chosenLane > maxLane) maxLane = chosenLane;
    return { ...item, lane: chosenLane };
  });

  return { pins, maxLane };
}

export const TvReveal = memo(function TvReveal({ state, ambientFxEnabled = true }: TvRevealProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  const { themeId, appleColorMode, theme, isLightMode } = useTheme();
  const q = state.question;
  const reveal = state.revealData;

  const questionId = q?.id ?? '';
  const hasPowerUps = Boolean(reveal?.powerUpOutcomes?.length);
  const anyCorrect = Boolean(reveal?.gradedAnswers.some((g) => g.isCorrect));
  const hasAnyAnswers = Boolean(reveal?.gradedAnswers.length);

  // Coordinated PixelFX & Sakuga VFX on Question Reveal & Power-Up Duels
  useEffect(() => {
    if (!questionId || !reveal || !ambientFxEnabled) return;

    const isPub = isPixelFxThemeVariant(themeId);
    if (anyCorrect) {
      if (isPub) emitPixelFx({ type: 'correct', surface: 'tv' });
      triggerSakuga('correct', 'center', themeId, appleColorMode);
    } else if (hasAnyAnswers) {
      if (isPub) emitPixelFx({ type: 'wrong', surface: 'tv' });
      triggerSakuga('wrong', 'center', themeId, appleColorMode);
    }

    if (!hasPowerUps || !reveal.powerUpOutcomes) return;

    const firstOutcome = reveal.powerUpOutcomes[0];
    const puFx = resolvePowerUpPixelFx(
      firstOutcome.powerUpId,
      firstOutcome.succeeded
    );

    const timer = window.setTimeout(() => {
      if (isPub) {
        emitPixelFx({
          type: puFx.eventType,
          style: puFx.style,
          surface: 'tv',
          intensity: 1.2,
        });
      }
      triggerSakuga('powerup', 'center', themeId, appleColorMode);
    }, 360);

    return () => window.clearTimeout(timer);
    // Fire once per question reveal & theme
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionId, themeId, appleColorMode, ambientFxEnabled]);

  if (!q || !reveal) return null;

  const isPubTheme = isPixelFxThemeVariant(themeId);
  const panelCardClass = getTvCardClass(themeId, isLightMode, 'default');
  const insetClass = getTvInsetClass(themeId, isLightMode);
  const beamColors = getThemeBeamColors(themeId, isLightMode);

  const totalVotes = Math.max(1, reveal.gradedAnswers.length);
  const powerUpCount = reveal.powerUpOutcomes?.length ?? 0;
  const powerUpGridClass =
    powerUpCount === 1
      ? 'max-w-xl mx-auto grid-cols-1'
      : powerUpCount === 2
      ? 'max-w-4xl mx-auto grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col justify-between gap-4 overflow-y-auto px-6 py-3 lg:px-10">
      {/* Header */}
      <BlurFade duration={0.35} className="text-center">
        <span
          className={`inline-block rounded-full border px-4 py-1 text-xs sm:text-sm font-extrabold tracking-wide ${getTvTonePillClass(
            'emerald',
            isLightMode
          )}`}
        >
          ✨ Het Antwoord
        </span>
        <h2 className="mt-2 font-display text-2xl font-extrabold text-theme-primary md:text-4xl">
          {q.prompt}
        </h2>
      </BlurFade>

      {/* Main Reveal Content per QuestionType */}
      <div className="flex flex-1 flex-col items-center justify-center gap-4 min-h-0">
        {/* 1. Multiple Choice / Multi Select / True False -> Mentimeter Bar Chart */}
        {(reveal.type === 'multiple_choice' ||
          reveal.type === 'multi_select' ||
          reveal.type === 'true_false') && (
          <BlurFade duration={0.4} className="w-full max-w-4xl">
            <div className={`space-y-3 p-5 md:p-6 ${panelCardClass}`}>
              {(reveal.type === 'true_false'
                ? [
                    { id: 'true', text: '✅ WAAR' },
                    { id: 'false', text: '❌ NIET WAAR' },
                  ]
                : q.options ?? []
              ).map((opt, idx) => {
                const count = reveal.optionCounts?.[opt.id] ?? 0;
                const pct = Math.round((count / totalVotes) * 100);
                const isCorrect =
                  reveal.correctOptionIds?.includes(opt.id) ?? false;

                const rowClass = isCorrect
                  ? isLightMode
                    ? 'border-emerald-500/60 bg-emerald-50/90 shadow-[0_6px_24px_rgba(16,185,129,0.16)]'
                    : 'border-emerald-400 bg-emerald-950/55 shadow-[0_0_25px_rgba(16,185,129,0.28)]'
                  : isLightMode
                  ? 'border-black/[0.08] bg-white/75 opacity-90'
                  : 'border-[var(--border-subtle)] bg-theme-surface/75 opacity-85';

                const fillClass = isCorrect
                  ? isLightMode
                    ? 'bg-emerald-500/20'
                    : 'bg-emerald-500/30'
                  : isLightMode
                  ? 'bg-black/[0.05]'
                  : 'bg-theme-raised/60';

                return (
                  <div
                    key={opt.id}
                    className={`relative overflow-hidden rounded-2xl border p-4 transition-all ${rowClass}`}
                  >
                    {/* GPU-composited scaleX percentage fill */}
                    <motion.div
                      initial={{
                        scaleX: prefersReducedMotion
                          ? Math.max(0.04, pct / 100)
                          : 0,
                      }}
                      animate={{ scaleX: Math.max(0.04, pct / 100) }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.7,
                        delay: prefersReducedMotion ? 0 : idx * 0.08,
                        ease: 'easeOut',
                      }}
                      className={`absolute inset-y-0 left-0 w-full origin-left ${fillClass}`}
                    />
                    <div className="relative z-10 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {isCorrect ? (
                          <CheckCircle2
                            className={`h-7 w-7 shrink-0 ${
                              isLightMode
                                ? 'text-emerald-600'
                                : 'text-emerald-400'
                            }`}
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            className="h-6 w-6 shrink-0 text-theme-muted"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`text-xl font-bold md:text-2xl ${
                            isCorrect
                              ? isLightMode
                                ? 'text-emerald-950'
                                : 'text-emerald-200'
                              : 'text-theme-secondary'
                          }`}
                        >
                          {opt.text}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-lg font-extrabold text-theme-accent">
                          {count}×
                        </span>
                        <span className="w-12 text-right text-sm font-semibold text-theme-secondary">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </BlurFade>
        )}

        {/* 2. Open Text */}
        {reveal.type === 'open_text' && (
          <div className="w-full max-w-5xl space-y-4">
            {reveal.acceptedAnswers && reveal.acceptedAnswers.length > 0 && (
              <div
                className={`flex flex-wrap items-center justify-center gap-2 rounded-2xl border px-5 py-3 ${getTvTonePillClass(
                  'emerald',
                  isLightMode
                )}`}
              >
                <span className="text-sm font-bold tracking-wide">
                  Juiste antwoord:
                </span>
                {reveal.acceptedAnswers.map((ans) => (
                  <span
                    key={ans}
                    className={`rounded-xl px-3.5 py-1 text-lg font-extrabold ${
                      isLightMode
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-500/25 text-emerald-100'
                    }`}
                  >
                    {ans}
                  </span>
                ))}
              </div>
            )}

            <div className="grid max-h-[18.75rem] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {reveal.gradedAnswers.map((ga, idx) => (
                <motion.div
                  key={ga.playerId}
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: prefersReducedMotion ? 0 : idx * 0.05 }}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                    ga.isCorrect
                      ? isLightMode
                        ? 'border-emerald-500/45 bg-emerald-50/90'
                        : 'border-emerald-400/60 bg-emerald-950/50'
                      : isLightMode
                      ? 'border-rose-500/35 bg-rose-50/85'
                      : 'border-rose-400/35 bg-rose-950/35'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarBadge avatar={ga.avatar} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs sm:text-sm font-semibold text-theme-secondary">
                        {ga.playerName}
                      </p>
                      <p className="truncate text-base font-bold text-theme-primary">
                        “{ga.payload.text || '—'}”
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    {ga.isCorrect ? (
                      <span
                        className={`rounded-full border px-2.5 py-1 text-xs sm:text-sm font-extrabold ${getTvTonePillClass(
                          'emerald',
                          isLightMode
                        )}`}
                      >
                        ✅ +{ga.pointsAwarded}
                      </span>
                    ) : (
                      <span
                        className={`rounded-full border px-2.5 py-1 text-xs sm:text-sm font-bold ${getTvTonePillClass(
                          'rose',
                          isLightMode
                        )}`}
                      >
                        ❌ 0
                      </span>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* 3. Slider Scale with 4-Lane Collision-Free Player Pins & Target */}
        {reveal.type === 'slider' &&
          q.sliderConfig &&
          typeof reveal.sliderCorrectValue === 'number' && (
            <div className={`w-full max-w-5xl p-6 md:p-8 ${panelCardClass}`}>
              <div className="mb-8 flex flex-wrap items-center justify-center gap-3">
                <Target
                  className={`h-7 w-7 ${
                    isLightMode ? 'text-emerald-600' : 'text-emerald-400'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`text-2xl font-extrabold ${
                    isLightMode ? 'text-emerald-800' : 'text-emerald-300'
                  }`}
                >
                  Juiste waarde: {reveal.sliderCorrectValue}
                  {q.sliderConfig.unit ? ` ${q.sliderConfig.unit}` : ''}
                </span>
                <span
                  className={`rounded-full border px-3 py-1 text-xs sm:text-sm font-semibold ${getTvTonePillClass(
                    'neutral',
                    isLightMode
                  )}`}
                >
                  Tolerantie ±{reveal.sliderTolerance ?? q.sliderConfig.tolerance}
                </span>
              </div>

              {(() => {
                const min = q.sliderConfig.min;
                const max = q.sliderConfig.max;
                const span = Math.max(1e-6, max - min);
                const toPct = (v: number) =>
                  Math.max(0, Math.min(100, ((v - min) / span) * 100));
                const targetPct = Math.max(
                  4,
                  Math.min(96, toPct(reveal.sliderCorrectValue))
                );
                const tol = reveal.sliderTolerance ?? q.sliderConfig.tolerance;
                const leftTolPct = toPct(reveal.sliderCorrectValue - tol);
                const rightTolPct = toPct(reveal.sliderCorrectValue + tol);
                const { pins, maxLane } = layoutSliderPins(
                  reveal.gradedAnswers,
                  toPct
                );

                return (
                  <div className="relative mx-4 mt-10 mb-2">
                    {/* Track */}
                    <div
                      className={`relative h-5 w-full rounded-full ${
                        isLightMode ? 'bg-black/[0.09]' : 'bg-theme-raised/75'
                      }`}
                    >
                      {/* Tolerance band */}
                      <div
                        style={{
                          left: `${leftTolPct}%`,
                          width: `${Math.max(2, rightTolPct - leftTolPct)}%`,
                        }}
                        className={`absolute inset-y-0 rounded-full ring-1 ${
                          isLightMode
                            ? 'bg-emerald-500/30 ring-emerald-600/60'
                            : 'bg-emerald-500/40 ring-emerald-400'
                        }`}
                      />
                    </div>

                    {/* Correct Target Marker */}
                    <motion.div
                      initial={{ scale: prefersReducedMotion ? 1 : 0 }}
                      animate={{ scale: 1 }}
                      style={{ left: `${targetPct}%` }}
                      className="absolute -top-9 flex -translate-x-1/2 flex-col items-center"
                    >
                      <span className="whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-0.5 text-sm font-black text-white shadow-lg">
                        🎯 {reveal.sliderCorrectValue}
                      </span>
                      <div className="h-8 w-1 bg-emerald-500" />
                    </motion.div>

                    {/* Staggered 4-Lane Player Pins */}
                    {pins.map((pin, idx) => (
                      <motion.div
                        key={pin.ga.playerId}
                        initial={{
                          opacity: 0,
                          y: prefersReducedMotion ? 0 : -8,
                        }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: prefersReducedMotion ? 0 : 0.08 + idx * 0.04,
                        }}
                        style={{ left: `${pin.clampedPct}%` }}
                        className="absolute top-5 flex -translate-x-1/2 flex-col items-center"
                      >
                        <div
                          aria-hidden="true"
                          className={`w-0.5 bg-theme-accent/60 ${SLIDER_LANE_STEM_CLASSES[pin.lane]}`}
                        />
                        <AvatarBadge avatar={pin.ga.avatar} size="xs" />
                        <span
                          className={`mt-0.5 whitespace-nowrap rounded border px-2 py-0.5 text-xs sm:text-sm font-bold shadow ${
                            isLightMode
                              ? 'border-black/10 bg-white/95 text-[#1D1D1F]'
                              : 'border-[var(--border-subtle)] bg-theme-deep/92 text-theme-accent'
                          }`}
                        >
                          {pin.ga.playerName}: {pin.val}
                        </span>
                      </motion.div>
                    ))}

                    <div
                      className={`${SLIDER_SPACING_CLASSES[maxLane]} flex justify-between text-sm font-bold text-theme-secondary tabular-nums`}
                    >
                      <span>{min}</span>
                      <span>{max}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

        {/* 4. Ranking */}
        {reveal.type === 'ranking' && reveal.correctRankingOrder && (
          <div className={`w-full max-w-3xl space-y-2.5 p-5 md:p-6 ${panelCardClass}`}>
            <p
              className={`mb-3 text-center text-sm font-bold tracking-wide ${
                isLightMode ? 'text-emerald-700' : 'text-emerald-300'
              }`}
            >
              Juiste Volgorde
            </p>
            {reveal.correctRankingOrder.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: prefersReducedMotion ? 0 : -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: prefersReducedMotion ? 0 : idx * 0.1 }}
                className={`flex items-center gap-4 rounded-2xl border px-5 py-3.5 ${
                  isLightMode
                    ? 'border-emerald-500/35 bg-emerald-50/85'
                    : 'border-emerald-400/40 bg-emerald-950/45'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-theme-accent text-lg font-black text-theme-on-accent tabular-nums">
                  {idx + 1}
                </span>
                <span className="text-xl font-bold text-theme-primary">
                  {item.text}
                </span>
              </motion.div>
            ))}
          </div>
        )}

        {/* 5. Word Cloud */}
        {reveal.type === 'word_cloud' && (
          <div
            className={`flex w-full max-w-5xl flex-col items-center justify-center p-5 md:p-7 ${panelCardClass}`}
          >
            {reveal.wordCloudCounts && reveal.wordCloudCounts.length > 0 ? (
              <WordCloudDisplay
                entries={reveal.wordCloudCounts}
                isLightMode={isLightMode}
                prefersReducedMotion={Boolean(prefersReducedMotion)}
              />
            ) : (
              <p className="text-lg text-theme-secondary">
                Geen woorden ingestuurd.
              </p>
            )}
          </div>
        )}

        {/* 6. Pin Image */}
        {reveal.type === 'pin_image' && q.media?.imageUrl && (
          <div
            className={`relative inline-block max-w-full overflow-hidden rounded-3xl border-2 shadow-2xl ${
              isLightMode
                ? 'border-emerald-500/55 bg-white/90'
                : 'border-emerald-400/60 bg-theme-deep/80'
            }`}
          >
            <img
              src={q.media.imageUrl}
              alt="Pin resultaat"
              className="block h-auto max-h-[17.5rem] w-auto max-w-full select-none md:max-h-[23.75rem]"
            />
            {reveal.pinTarget && (
              <>
                {/* Target Circle */}
                <div
                  style={{
                    left: `${reveal.pinTarget.x * 100}%`,
                    top: `${reveal.pinTarget.y * 100}%`,
                    width: `${reveal.pinTarget.radius * 200}%`,
                    aspectRatio: '1 / 1',
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                >
                  <motion.div
                    initial={
                      prefersReducedMotion ? false : { scale: 0, opacity: 0 }
                    }
                    animate={{ scale: 1, opacity: 1 }}
                    className="h-full w-full rounded-full border-4 border-emerald-400 bg-emerald-400/20 shadow-[0_0_25px_rgba(16,185,129,0.8)]"
                  />
                </div>
                {/* Exact Center Target Dot */}
                <div
                  style={{
                    left: `${reveal.pinTarget.x * 100}%`,
                    top: `${reveal.pinTarget.y * 100}%`,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-2xl drop-shadow"
                  aria-hidden="true"
                >
                  🎯
                </div>
              </>
            )}

            {/* Clamped & Edge-Aware Player Pins (label only closest 3 to prevent overlap) */}
            {(() => {
              const pinned = reveal.gradedAnswers.filter((ga) => Boolean(ga.payload.pin));
              const topPinIds = new Set(
                [...pinned]
                  .sort((a, b) => b.pointsAwarded - a.pointsAwarded)
                  .slice(0, 3)
                  .map((ga) => ga.playerId)
              );

              return pinned.map((ga, idx) => {
                if (!ga.payload.pin) return null;
                const showLabel = topPinIds.has(ga.playerId);
                const rawX = ga.payload.pin.x;
                const rawY = ga.payload.pin.y;
                const clampedX = Math.max(0.05, Math.min(0.95, rawX));
                const clampedY = Math.max(0.06, Math.min(0.92, rawY));
                const nearLeft = clampedX < 0.14;
                const nearRight = clampedX > 0.86;
                const nearBottom = clampedY > 0.82;

                const labelXClass = nearLeft
                  ? 'left-0'
                  : nearRight
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2';
                const labelYClass = nearBottom
                  ? 'bottom-full mb-1'
                  : 'top-full mt-1';

                return (
                  <div
                    key={ga.playerId}
                    style={{
                      left: `${clampedX * 100}%`,
                      top: `${clampedY * 100}%`,
                    }}
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${
                      showLabel ? 'z-10' : ''
                    }`}
                  >
                    <motion.div
                      initial={
                        prefersReducedMotion ? false : { scale: 0, y: -12 }
                      }
                      animate={{ scale: 1, y: 0 }}
                      transition={{
                        delay: prefersReducedMotion ? 0 : 0.12 + idx * 0.06,
                        type: 'spring',
                      }}
                      // Own layer: 25 springing pins would otherwise repaint the photo every frame
                      style={{ willChange: 'transform' }}
                      className="relative flex items-center justify-center"
                    >
                      <AvatarBadge
                        avatar={ga.avatar}
                        size="xs"
                        className={
                          ga.isCorrect ? 'ring-emerald-400' : 'ring-rose-400'
                        }
                      />
                      {showLabel && (
                        <span
                          className={`absolute whitespace-nowrap rounded border px-1.5 py-0.5 text-xs sm:text-sm font-bold shadow ${labelXClass} ${labelYClass} ${
                            isLightMode
                              ? 'border-black/10 bg-white/95 text-[#1D1D1F]'
                              : 'border-[var(--border-subtle)] bg-theme-deep/92 text-theme-primary'
                          }`}
                        >
                          {ga.playerName} (+{ga.pointsAwarded})
                        </span>
                      )}
                    </motion.div>
                  </div>
                );
              });
            })()}
          </div>
        )}

        {/* 7. Player Vote */}
        {reveal.type === 'player_vote' && reveal.playerVoteRanking && (
          <div
            className={`max-h-[23.75rem] w-full max-w-4xl space-y-2.5 overflow-y-auto p-5 ${panelCardClass}`}
          >
            {(() => {
              const totalCast = Math.max(
                1,
                reveal.playerVoteRanking.reduce((s, r) => s + r.points, 0)
              );
              const winnerSet = new Set(reveal.playerVoteWinnerIds ?? []);
              const playerById = new Map(state.players.map((p) => [p.id, p]));
              return reveal.playerVoteRanking
                .filter((r) => r.points > 0)
                .map((entry, idx) => {
                  const pct = Math.round((entry.points / totalCast) * 100);
                  const isWinner = winnerSet.has(entry.playerId);
                  return (
                    <div
                      key={entry.playerId}
                      className={`relative overflow-hidden rounded-2xl border p-3 ${
                        isWinner
                          ? isLightMode
                            ? 'border-[#0071E3]/55 bg-[#0071E3]/[0.08] shadow-md'
                            : 'border-theme-accent bg-theme-accent/15 shadow-glow'
                          : insetClass
                      }`}
                    >
                      <motion.div
                        initial={{
                          scaleX: prefersReducedMotion
                            ? Math.max(0.04, pct / 100)
                            : 0,
                        }}
                        animate={{ scaleX: Math.max(0.04, pct / 100) }}
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.7,
                          delay: prefersReducedMotion ? 0 : idx * 0.07,
                          ease: 'easeOut',
                        }}
                        className={`absolute inset-y-0 left-0 w-full origin-left ${
                          isWinner
                            ? isLightMode
                              ? 'bg-[#0071E3]/15'
                              : 'bg-theme-accent/25'
                            : isLightMode
                            ? 'bg-black/[0.05]'
                            : 'bg-theme-raised/60'
                        }`}
                      />
                      <div className="relative z-10 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="text-xl font-bold text-theme-primary">
                            {isWinner ? '👑' : `#${idx + 1}`}
                          </span>
                          <AvatarBadge avatar={entry.avatar} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-lg font-extrabold text-theme-primary">
                              {entry.playerName}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {entry.voterIds.map((vid) => {
                                const voter = playerById.get(vid);
                                if (!voter) return null;
                                return (
                                  <span
                                    key={vid}
                                    title={`Gestemd door ${voter.name}`}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${getTvTonePillClass(
                                      'neutral',
                                      isLightMode
                                    )}`}
                                  >
                                    {voter.name}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <span className="text-xl font-black text-theme-accent">
                            {entry.points}×
                          </span>
                          <span className="ml-2 text-xs sm:text-sm font-bold text-theme-secondary">
                            ({pct}%)
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                });
            })()}
          </div>
        )}

        {/* 8. Player Ranking (Top 3 + rest) */}
        {reveal.type === 'player_ranking' && reveal.playerVoteRanking && (
          <div className={`w-full max-w-5xl space-y-3 p-5 ${panelCardClass}`}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {reveal.playerVoteRanking.slice(0, 3).map((entry, idx) => {
                const medals = ['🥇', '🥈', '🥉'];
                return (
                  <motion.div
                    key={entry.playerId}
                    initial={{
                      opacity: 0,
                      y: prefersReducedMotion ? 0 : 16,
                    }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: prefersReducedMotion ? 0 : idx * 0.12,
                    }}
                    className={`relative flex flex-col items-center overflow-hidden rounded-2xl border p-4 text-center ${
                      idx === 0
                        ? isLightMode
                          ? 'border-[#0071E3]/45 bg-[#0071E3]/[0.08] shadow-md'
                          : 'border-theme-accent bg-gradient-to-b from-theme-accent/25 to-theme-surface/80 shadow-glow'
                        : insetClass
                    }`}
                  >
                    {idx === 0 && (
                      <BorderBeam
                        size={140}
                        duration={9}
                        colorFrom={beamColors.from}
                        colorTo={beamColors.to}
                      />
                    )}
                    <span className="text-3xl" aria-hidden="true">
                      {medals[idx]}
                    </span>
                    <div className="mt-1">
                      <AvatarBadge avatar={entry.avatar} size="md" />
                    </div>
                    <p className="mt-2 text-lg font-extrabold text-theme-primary">
                      {entry.playerName}
                    </p>
                    <p className="text-sm sm:text-base font-black text-theme-accent tabular-nums">
                      {entry.points} stem-pt
                    </p>
                    <p className="mt-0.5 text-xs sm:text-sm text-theme-secondary tabular-nums">
                      🥇{entry.firstPlaceVotes} • 🥈{entry.secondPlaceVotes} •
                      🥉{entry.thirdPlaceVotes}
                    </p>
                  </motion.div>
                );
              })}
            </div>

            {reveal.playerVoteRanking.length > 3 && (
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                {reveal.playerVoteRanking.slice(3, 10).map((entry, i) => (
                  <div
                    key={entry.playerId}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm ${insetClass}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-bold text-theme-muted tabular-nums">
                        #{i + 4}
                      </span>
                      <AvatarBadge avatar={entry.avatar} size="xs" />
                      <span className="truncate font-bold text-theme-primary">
                        {entry.playerName}
                      </span>
                    </div>
                    <span className="font-extrabold text-theme-accent tabular-nums">
                      {entry.points}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Dramatic Power-Up Duel Outcomes (with themed Dutch names/icons & live PixelFX duel badges on Pub themes!) */}
        {reveal.powerUpOutcomes && reveal.powerUpOutcomes.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: prefersReducedMotion ? 0 : 0.22 }}
            className="w-full max-w-5xl"
          >
            <MagicCard
              gradientColor={getMagicCardGradientColor(themeId, isLightMode)}
              className={`relative rounded-2xl border px-4 py-3.5 shadow-xl backdrop-blur-xl ${
                isLightMode
                  ? 'apple-liquid-glass border-purple-500/30 bg-white/85'
                  : themeId === 'apple_studio'
                  ? 'apple-liquid-glass border-theme-power/45 bg-theme-card/85'
                  : 'border-theme-power/55 bg-purple-950/60'
              }`}
            >
              <BorderBeam
                size={200}
                duration={8}
                colorFrom={isLightMode ? '#8944AB' : '#D672EB'}
                colorTo={beamColors.from}
              />

              <div
                className={`mb-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-extrabold tracking-wide ${
                  isLightMode ? 'text-purple-800' : 'text-purple-200'
                }`}
              >
                <span aria-hidden="true">⚡</span>
                <span>{theme.copy.powerUpTitle} — Acties!</span>
              </div>

              <div className={`grid gap-2.5 ${powerUpGridClass}`}>
                {reveal.powerUpOutcomes.map((po, idx) => {
                  const themedPu = getThemedPowerUp(po.powerUpId, themeId);
                  const puFx = resolvePowerUpPixelFx(
                    po.powerUpId,
                    po.succeeded
                  );
                  const cardToneClass = po.succeeded
                    ? isLightMode
                      ? 'border-emerald-500/40 bg-emerald-50/90 text-emerald-950'
                      : 'border-emerald-400/50 bg-emerald-950/55 text-emerald-100'
                    : isLightMode
                    ? 'border-rose-500/35 bg-rose-50/90 text-rose-950'
                    : 'border-rose-400/40 bg-rose-950/45 text-rose-100';

                  return (
                    <div
                      key={`${po.powerUpId}-${po.playerId}-${idx}`}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${cardToneClass}`}
                    >
                      {isPubTheme && ambientFxEnabled ? (
                        <div className="relative shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black/45">
                          <PixelFxShowcase
                            preset={puFx.showcasePreset}
                            variant={themeId}
                            width={76}
                            height={48}
                            loop={false}
                            showTarget={puFx.eventType === 'powerup_attack'}
                            replayKey={`${q.id}-${idx}`}
                          />
                        </div>
                      ) : (
                        <span
                          className="text-2xl shrink-0"
                          aria-hidden="true"
                        >
                          {themedPu.icon}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold">
                            {themedPu.icon} {themedPu.name}
                          </span>
                          {po.playerDelta !== 0 && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-black tabular-nums ${
                                po.playerDelta > 0
                                  ? isLightMode
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-500/30 text-emerald-200'
                                  : isLightMode
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-rose-500/30 text-rose-200'
                              }`}
                            >
                              {po.playerDelta > 0
                                ? `+${po.playerDelta}`
                                : po.playerDelta}{' '}
                              pt
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-medium leading-snug opacity-90">
                          {po.summaryText}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </MagicCard>
          </motion.div>
        )}
      </div>

      {/* Bottom Explanation + Top Point Earners */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {reveal.explanation ? (
          <div
            className={`flex flex-1 items-center gap-3 rounded-2xl border px-5 py-3 ${getTvTonePillClass(
              'accent',
              isLightMode
            )}`}
          >
            <Lightbulb
              className="h-6 w-6 shrink-0 text-theme-accent"
              aria-hidden="true"
            />
            <p className="text-base font-medium text-theme-primary md:text-lg">
              {reveal.explanation}
            </p>
          </div>
        ) : (
          <div />
        )}

        {reveal.gradedAnswers.some((g) => g.pointsAwarded > 0) && (
          <div
            className={`flex flex-wrap items-center gap-2 rounded-2xl border px-4 py-2.5 ${getTvCardClass(
              themeId,
              isLightMode,
              'subtle'
            )}`}
          >
            <span
              className={`text-xs sm:text-sm font-bold tracking-wide ${
                isLightMode ? 'text-emerald-700' : 'text-emerald-300'
              }`}
            >
              Topscore:
            </span>
            {[...reveal.gradedAnswers]
              .filter((g) => g.pointsAwarded > 0)
              .sort((a, b) => b.pointsAwarded - a.pointsAwarded)
              .slice(0, 3)
              .map((g) => (
                <div
                  key={g.playerId}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:text-sm font-bold ${getTvTonePillClass(
                    'emerald',
                    isLightMode
                  )}`}
                >
                  <AvatarBadge avatar={g.avatar} size="xs" />
                  <span>{g.playerName}</span>
                  <NumberTicker
                    value={g.pointsAwarded}
                    prefix="+"
                    className="font-black text-theme-accent"
                  />
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
});
