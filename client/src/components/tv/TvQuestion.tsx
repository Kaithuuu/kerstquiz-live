import { memo, useEffect, useMemo, useRef } from 'react';
import { motion, useReducedMotionConfig } from 'framer-motion';
import {
  CheckCircle2,
  Flame,
  Volume2,
  PauseCircle,
  MapPin,
  ArrowUpDown,
  SlidersHorizontal,
  MessageSquare,
  Cloud,
} from 'lucide-react';
import type { PublicGameState } from '@shared/types';
import { QUESTION_TYPE_SHORT_LABELS } from '../../lib/labels';
import { resolveEmbedUrl } from '../../lib/mediaEmbed';
import { useTheme } from '../../theme';
import { BlurFade, BorderBeam, MagicCard, NumberTicker } from '../magic';
import { AvatarBadge } from '../festive/AvatarBadge';
import { TvTimer } from './TvTimer';
import { WordCloudDisplay } from './WordCloudDisplay';
import {
  getMagicCardGradientColor,
  getOptionCardStyles,
  getThemeBeamColors,
  getTvCardClass,
  getTvCopy,
  getTvInsetClass,
  getTvTonePillClass,
} from './tvThemeStyles';

interface TvQuestionProps {
  state: PublicGameState;
  totalMs?: number;
}

function BlurRevealImage({
  src,
  alt,
  blurReveal,
  questionStartedAt,
  questionEndsAt,
  isPaused,
  pausedRemainingMs,
  totalMs,
  className,
}: {
  src: string;
  alt: string;
  blurReveal?: boolean;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  totalMs: number;
  className: string;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const el = imgRef.current;
    if (!el) return;
    if (!blurReveal) {
      el.style.filter = '';
      return;
    }

    let lastPx = -1;
    const applyBlur = () => {
      let rem = 0;
      if (isPaused && typeof pausedRemainingMs === 'number') {
        rem = Math.max(0, pausedRemainingMs);
      } else if (typeof questionEndsAt === 'number') {
        rem = Math.max(0, questionEndsAt - Date.now());
      }
      const safeTotal = Math.max(1000, totalMs);
      const ratio = Math.max(0, Math.min(1, rem / safeTotal));
      const stepped = Math.round(Math.max(0, ratio * 24) * 2) / 2;
      if (stepped !== lastPx) {
        lastPx = stepped;
        el.style.filter = stepped > 0 ? `blur(${stepped}px)` : '';
      }
    };

    applyBlur();
    if (isPaused) {
      return;
    }

    const id = window.setInterval(applyBlur, 200);
    return () => {
      window.clearInterval(id);
    };
  }, [
    blurReveal,
    questionStartedAt,
    questionEndsAt,
    isPaused,
    pausedRemainingMs,
    totalMs,
  ]);

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      style={blurReveal ? { filter: 'blur(24px)' } : undefined}
      className={className}
    />
  );
}

export const TvQuestion = memo(function TvQuestion({ state, totalMs }: TvQuestionProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  const { themeId, theme, isLightMode } = useTheme();
  const tvCopy = getTvCopy(themeId, theme);
  const beamColors = getThemeBeamColors(themeId, isLightMode);
  const heroCardClass = getTvCardClass(themeId, isLightMode, 'hero');
  const panelCardClass = getTvCardClass(themeId, isLightMode, 'default');
  const insetClass = getTvInsetClass(themeId, isLightMode);
  const optionStyles = getOptionCardStyles(themeId, isLightMode);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const q = state.question;
  const audioUrl = q?.media?.audioUrl;
  const videoUrl = q?.type === 'media_slide' ? q.media?.videoUrl : undefined;
  const resolvedEmbed = q?.media?.embedUrl
    ? resolveEmbedUrl(q.media.embedUrl)
    : null;
  const embedUrl = q?.type === 'media_slide' ? resolvedEmbed?.url : undefined;

  // Release HTMLMediaElement decoder pipelines & iframe embeds explicitly on switch/unmount
  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (!el) return;
      el.pause();
      el.removeAttribute('src');
      el.load();
    };
  }, [q?.id, audioUrl]);

  useEffect(() => {
    const el = videoRef.current;
    return () => {
      if (!el) return;
      el.pause();
      el.removeAttribute('src');
      el.load();
    };
  }, [q?.id, videoUrl]);

  useEffect(() => {
    const el = iframeRef.current;
    return () => {
      if (el) el.src = 'about:blank';
    };
  }, [q?.id, embedUrl]);

  const answeredSet = useMemo(
    () => new Set(state.answeredPlayerIds),
    [state.answeredPlayerIds]
  );

  if (!q) return null;

  const isMediaSlide = q.type === 'media_slide';
  const resolvedTotalMs = totalMs ?? q.timeLimitSec * 1000;
  const connectedCount = state.players.reduce(
    (acc, p) => (p.connected ? acc + 1 : acc),
    0
  );
  const totalTarget = connectedCount || state.players.length;
  const answeredCount = state.answeredPlayerIds.length;
  const liveWords = state.liveWordCloudCounts;
  const pillBlurClass = themeId === 'apple_studio' ? 'backdrop-blur-md' : '';

  const statusLeft = (
    <>
      <span
        className={`rounded-full border px-4 py-1.5 text-sm font-bold ${pillBlurClass} ${getTvTonePillClass(
          'neutral',
          isLightMode
        )}`}
      >
        Ronde {state.currentRoundIndex + 1}/{state.totalRounds} • Vraag{' '}
        {state.currentQuestionIndex + 1}/{state.totalQuestionsInRound}
      </span>
      {q.category && (
        <span
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${getTvTonePillClass(
            'accent',
            isLightMode
          )}`}
        >
          {q.category}
        </span>
      )}
      <span
        className={`rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-bold tracking-wide ${getTvTonePillClass(
          'neutral',
          isLightMode
        )}`}
      >
        {QUESTION_TYPE_SHORT_LABELS[q.type] ?? q.type}
      </span>
      {state.currentSlotRerollCount > 0 && (
        <motion.span
          initial={prefersReducedMotion ? false : { scale: 0.85 }}
          animate={{ scale: 1 }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-rerollGlow ${getTvTonePillClass(
            'sky',
            isLightMode
          )}`}
        >
          <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
          {state.currentSlotRerollCount}× andere vraag • Nog eens kost{' '}
          {state.nextRerollCost} 🎲
        </motion.span>
      )}
    </>
  );

  const statusRight = (
    <>
      {state.isPaused && (
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-extrabold ${getTvTonePillClass(
            'amber',
            isLightMode
          )} ${prefersReducedMotion ? '' : 'animate-pulse'}`}
        >
          <PauseCircle className="h-4 w-4" aria-hidden="true" />
          GEPAUZEERD
        </div>
      )}

      <div
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-base font-bold ${getTvTonePillClass(
          'emerald',
          isLightMode
        )}`}
      >
        <CheckCircle2
          className={`h-5 w-5 ${
            isLightMode ? 'text-emerald-600' : 'text-emerald-400'
          }`}
          aria-hidden="true"
        />
        <span className="tabular-nums">
          <NumberTicker value={answeredCount} /> / {totalTarget}
        </span>
        <span className="text-sm font-medium opacity-85">geantwoord</span>
      </div>
    </>
  );

  // One line per player, otherwise 25 names run off the bottom of the screen
  const manyPlayers = state.players.length > 15;
  const hasPhoto = Boolean(q.media?.imageUrl) && !isMediaSlide;
  // Wide answer grids need the full width; the other types leave room beside them
  const photoBeside =
    hasPhoto &&
    ['open_text', 'word_cloud', 'slider', 'ranking', 'true_false'].includes(q.type);

  // Picture beside the answers: a TV can't scroll, so stacking them cuts answers off
  const hasSidePicture =
    !isMediaSlide && Boolean(q.media?.imageUrl) && q.type !== 'pin_image';
  const isPlayerVote = q.type === 'player_vote' || q.type === 'player_ranking';

  return (
    <div className="mx-auto flex h-full w-full max-w-7xl flex-col justify-between gap-4 overflow-y-auto px-6 py-3 lg:px-10">
      {/* Timer + Status Row + Single GPU scaleX Progress Bar */}
      {isMediaSlide ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span
            className={`rounded-full border px-4 py-1.5 text-sm font-bold ${pillBlurClass} ${getTvTonePillClass(
              'neutral',
              isLightMode
            )}`}
          >
            Ronde {state.currentRoundIndex + 1}/{state.totalRounds} • Media-slide
          </span>
          {q.category && (
            <span
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${getTvTonePillClass(
                'accent',
                isLightMode
              )}`}
            >
              {q.category}
            </span>
          )}
        </div>
      ) : (
        <TvTimer
          questionStartedAt={state.questionStartedAt}
          questionEndsAt={state.questionEndsAt}
          isPaused={state.isPaused}
          pausedRemainingMs={state.pausedRemainingMs}
          totalMs={resolvedTotalMs}
          statusLeft={statusLeft}
          statusRight={statusRight}
        />
      )}

      {/* Main Prompt Card */}
      <BlurFade key={q.id} duration={0.38}>
        <MagicCard
          gradientColor={getMagicCardGradientColor(themeId, isLightMode)}
          className={`relative px-6 py-4 text-center md:px-8 md:py-5 ${heroCardClass}`}
        >
          {themeId !== 'pub_chalkboard' && (
            <BorderBeam
              size={220}
              duration={14}
              colorFrom={beamColors.from}
              colorTo={beamColors.to}
            />
          )}

          <h2 className={`font-display text-2xl font-extrabold leading-tight text-theme-primary md:text-4xl ${
              hasPhoto && q.prompt.length > 60 ? '' : 'lg:text-5xl'
            }`}>
            {q.prompt}
          </h2>

          {isMediaSlide && q.explanation?.trim() && (
            <p className="mx-auto mt-2 max-w-3xl text-base text-theme-secondary md:text-xl">
              {q.explanation}
            </p>
          )}

          {q.media?.audioUrl && (
            <div
              className={`mx-auto mt-4 flex max-w-md items-center gap-3 px-4 py-2.5 ${insetClass}`}
            >
              <Volume2
                className="h-5 w-5 shrink-0 text-theme-accent"
                aria-hidden="true"
              />
              <audio
                key={`${q.id}-${q.media.audioUrl}`}
                ref={audioRef}
                controls
                autoPlay
                src={q.media.audioUrl}
                className="h-9 w-full"
              />
            </div>
          )}
        </MagicCard>
      </BlurFade>

      {/* Content Area: Optional Media + Type-specific Live Display */}
      <div className={`flex flex-1 flex-col items-center justify-center gap-5 ${photoBeside ? 'md:flex-row' : ''}`}>
        {isMediaSlide && resolvedEmbed && (
          <div className={`w-full overflow-hidden p-2 shadow-2xl ${panelCardClass} ${resolvedEmbed.kind === 'spotify' ? 'max-w-xl' : 'relative min-h-[14rem] max-h-[33rem] max-w-4xl flex-1'}`}>
            <iframe
              key={`${q.id}-${resolvedEmbed.url}`}
              ref={iframeRef}
              src={resolvedEmbed.url}
              title={q.prompt}
              className={
                resolvedEmbed.kind === 'spotify'
                  ? 'h-[352px] w-full rounded-xl'
                  : 'absolute inset-0 h-full w-full rounded-xl bg-black p-2'
              }
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}

        {isMediaSlide && q.media?.videoUrl && (
          <div className={`w-full max-w-4xl overflow-hidden p-2 shadow-2xl ${panelCardClass}`}>
            <video
              key={`${q.id}-${q.media.videoUrl}`}
              ref={videoRef}
              controls
              autoPlay
              playsInline
              src={q.media.videoUrl}
              className="max-h-[55vh] w-full rounded-xl bg-black"
            />
          </div>
        )}

        {/* Non-pin_image Question Image (with optional stepped Blur-Reveal) */}
        {q.media?.imageUrl && q.type !== 'pin_image' && (
          <div
            className={`relative flex items-center justify-center overflow-hidden ${
              isMediaSlide
                ? 'max-h-[55vh] max-w-4xl'
                : `min-h-[6rem] flex-1 ${photoBeside ? 'self-stretch md:min-w-[45%]' : 'max-h-[24rem] max-w-4xl'}`
            } ${panelCardClass}`}
          >
            <BlurRevealImage
              src={q.media.imageUrl}
              alt="Vraag afbeelding"
              blurReveal={q.media.blurReveal}
              questionStartedAt={state.questionStartedAt}
              questionEndsAt={state.questionEndsAt}
              isPaused={state.isPaused}
              pausedRemainingMs={state.pausedRemainingMs}
              totalMs={resolvedTotalMs}
              className={`object-contain transition-[filter] duration-150 ease-linear ${
                isMediaSlide
                  ? 'max-h-[52vh] w-auto rounded-2xl'
                  : 'absolute inset-0 h-full w-full p-2'
              }`}
            />
            {q.media.blurReveal && (
              <span
                className={`absolute bottom-3 right-3 rounded-full border px-3 py-1 text-xs sm:text-sm font-bold ${pillBlurClass} ${getTvTonePillClass(
                  'accent',
                  isLightMode
                )}`}
              >
                🔍 Langzaam scherp...
              </span>
            )}
          </div>
        )}

        {/* Type-specific Display */}
        {(q.type === 'multiple_choice' || q.type === 'multi_select') &&
          q.options && (
            <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2">
              {q.options.map((opt, idx) => {
                const style = optionStyles[idx % optionStyles.length];
                return (
                  <motion.div
                    key={opt.id}
                    initial={{
                      opacity: 0,
                      y: prefersReducedMotion ? 0 : 12,
                    }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: prefersReducedMotion ? 0 : idx * 0.06,
                    }}
                    className={`flex items-center gap-4 rounded-2xl border ${hasPhoto ? 'px-4 py-2 md:px-5' : 'p-4 md:p-5'} ${style.card}`}
                  >
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl font-black ${style.badge}`}
                    >
                      {style.letter}
                    </span>
                    <span
                      className={`text-xl font-bold md:text-2xl ${style.text}`}
                    >
                      {opt.text}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          )}

        {q.type === 'true_false' && (
          <div className="grid w-full max-w-4xl grid-cols-2 gap-6">
            <div
              className={`flex flex-col items-center justify-center gap-2 rounded-3xl border p-6 text-center shadow-2xl md:p-8 ${
                isLightMode
                  ? 'apple-liquid-glass border-emerald-500/35 bg-white/85 text-emerald-800'
                  : 'border-emerald-400/50 bg-gradient-to-br from-emerald-600/80 to-teal-900/85 text-white'
              }`}
            >
              <span className="text-5xl" aria-hidden="true">
                ✅
              </span>
              <span className="font-display text-3xl font-extrabold">WAAR</span>
            </div>
            <div
              className={`flex flex-col items-center justify-center gap-2 rounded-3xl border p-6 text-center shadow-2xl md:p-8 ${
                isLightMode
                  ? 'apple-liquid-glass border-rose-500/35 bg-white/85 text-rose-800'
                  : 'border-rose-400/50 bg-gradient-to-br from-rose-600/80 to-red-900/85 text-white'
              }`}
            >
              <span className="text-5xl" aria-hidden="true">
                ❌
              </span>
              <span className="font-display text-3xl font-extrabold">
                NIET WAAR
              </span>
            </div>
          </div>
        )}

        {q.type === 'open_text' && (
          <div
            className={`flex w-full max-w-3xl flex-col items-center gap-4 p-6 text-center md:p-8 ${panelCardClass}`}
          >
            <MessageSquare
              className="h-12 w-12 text-theme-accent"
              aria-hidden="true"
            />
            <p className="text-2xl font-bold text-theme-primary">
              Typ je antwoord op je telefoon!
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {state.players
                .filter((p) => answeredSet.has(p.id))
                .map((p) => (
                  <motion.div
                    key={p.id}
                    initial={prefersReducedMotion ? false : { scale: 0 }}
                    animate={{ scale: 1 }}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1 ${getTvTonePillClass(
                      'emerald',
                      isLightMode
                    )}`}
                  >
                    <AvatarBadge avatar={p.avatar} size="xs" />
                    <span className="text-xs sm:text-sm font-semibold">
                      {p.name}
                    </span>
                  </motion.div>
                ))}
            </div>
          </div>
        )}

        {q.type === 'word_cloud' && (
          <div
            className={`flex w-full max-w-4xl flex-col items-center gap-4 p-6 text-center md:p-8 ${panelCardClass}`}
          >
            <Cloud
              className={`h-12 w-12 ${
                isLightMode ? 'text-[#0071E3]' : 'text-theme-reroll'
              }`}
              aria-hidden="true"
            />
            <p className="text-2xl font-bold text-theme-primary">
              {tvCopy.wordCloudPrompt}
            </p>
            {liveWords && liveWords.length > 0 ? (
              <WordCloudDisplay
                entries={liveWords}
                isLightMode={isLightMode}
                prefersReducedMotion={Boolean(prefersReducedMotion)}
                compact
              />
            ) : (
              <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                {state.players
                  .filter((p) => answeredSet.has(p.id))
                  .map((p) => (
                    <motion.div
                      key={p.id}
                      initial={
                        prefersReducedMotion ? false : { scale: 0, y: 12 }
                      }
                      animate={{ scale: 1, y: 0 }}
                      className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 ${getTvTonePillClass(
                        'sky',
                        isLightMode
                      )}`}
                    >
                      <AvatarBadge avatar={p.avatar} size="xs" />
                      <span className="text-sm font-bold">{p.name} 💬</span>
                    </motion.div>
                  ))}
              </div>
            )}
          </div>
        )}

        {q.type === 'slider' && q.sliderConfig && (
          <div className={`w-full max-w-4xl p-6 md:p-8 ${panelCardClass}`}>
            <div className="mb-4 flex items-center justify-center gap-2 text-theme-accent">
              <SlidersHorizontal className="h-6 w-6" aria-hidden="true" />
              <span className="text-lg font-bold">
                Schuif naar het juiste getal
                {q.sliderConfig.unit ? ` (${q.sliderConfig.unit})` : ''}
              </span>
            </div>
            <div
              className={`relative mx-auto mt-6 h-5 w-full rounded-full ring-1 ${
                isLightMode
                  ? 'bg-gradient-to-r from-sky-400/40 via-[#0071E3]/40 to-rose-400/40 ring-black/10'
                  : 'bg-gradient-to-r from-sky-500/40 via-theme-accent/50 to-rose-500/40 ring-[var(--border-strong)]'
              }`}
            >
              <div className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-theme-primary/40" />
            </div>
            <div className="mt-3 flex justify-between text-xl font-extrabold text-theme-primary tabular-nums">
              <span>
                {q.sliderConfig.min}
                {q.sliderConfig.unit ? ` ${q.sliderConfig.unit}` : ''}
              </span>
              <span className="text-sm font-medium text-theme-secondary">
                Marge: ± {q.sliderConfig.tolerance}
                {q.sliderConfig.unit ? ` ${q.sliderConfig.unit}` : ''}
              </span>
              <span>
                {q.sliderConfig.max}
                {q.sliderConfig.unit ? ` ${q.sliderConfig.unit}` : ''}
              </span>
            </div>
          </div>
        )}

        {q.type === 'ranking' && q.rankingItems && (
          <div className={`w-full max-w-3xl p-6 ${panelCardClass}`}>
            <div className="mb-4 flex items-center justify-center gap-2 text-theme-accent">
              <ArrowUpDown className="h-5 w-5" aria-hidden="true" />
              <span className="text-base font-bold tracking-wide">
                Zet deze {q.rankingItems.length} items van boven naar beneden in
                de juiste volgorde
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {q.rankingItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-3 px-4 py-3.5 ${insetClass}`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base font-bold ${getTvTonePillClass(
                      'accent',
                      isLightMode
                    )}`}
                  >
                    ↕
                  </span>
                  <span className="text-lg font-bold text-theme-primary">
                    {item.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {q.type === 'pin_image' && (
          <div className="flex w-full max-w-4xl flex-col items-center gap-3">
            {q.media?.imageUrl ? (
              <div
                className={`relative overflow-hidden rounded-3xl border-2 shadow-2xl ${
                  isLightMode
                    ? 'border-[#0071E3]/30 bg-white/90'
                    : 'border-theme-accent/40 bg-theme-deep/80'
                }`}
              >
                <BlurRevealImage
                  src={q.media.imageUrl}
                  alt="Prik afbeelding"
                  blurReveal={q.media.blurReveal}
                  questionStartedAt={state.questionStartedAt}
                  questionEndsAt={state.questionEndsAt}
                  isPaused={state.isPaused}
                  pausedRemainingMs={state.pausedRemainingMs}
                  totalMs={resolvedTotalMs}
                  className="block h-auto max-h-[16.25rem] w-auto max-w-full transition-[filter] duration-150 ease-linear md:max-h-[19rem]"
                />
                <div
                  className={`absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border px-4 py-1.5 text-xs sm:text-sm font-bold ${pillBlurClass} ${getTvTonePillClass(
                    'neutral',
                    isLightMode
                  )}`}
                >
                  <MapPin
                    className="h-4 w-4 text-rose-500"
                    aria-hidden="true"
                  />
                  Tik op de juiste plek op je telefoon!
                </div>
              </div>
            ) : (
              <p className="text-theme-secondary">Geen afbeelding beschikbaar</p>
            )}
          </div>
        )}

        {isPlayerVote && (
          <div className={`w-full max-w-5xl ${manyPlayers ? 'p-3' : 'p-5 md:p-6'} ${panelCardClass}`}>
            <p className="mb-4 text-center text-lg font-bold text-theme-accent">
              {q.type === 'player_vote'
                ? '🗳️ Stem op jouw verdachte op je telefoon!'
                : '🏆 Kies jouw 🥇 #1, 🥈 #2 en 🥉 #3 op je telefoon!'}
            </p>
            <div
              className={`grid grid-cols-2 sm:grid-cols-3 ${
                manyPlayers ? 'gap-1.5 md:grid-cols-6' : 'gap-3 md:grid-cols-5'
              }`}
            >
              {state.players.map((p) => {
                const hasVoted = answeredSet.has(p.id);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-2.5 rounded-2xl border px-3 ${manyPlayers ? 'py-1' : 'py-2.5'} transition ${
                      hasVoted
                        ? getTvTonePillClass('emerald', isLightMode)
                        : insetClass
                    }`}
                  >
                    <AvatarBadge avatar={p.avatar} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-theme-primary">
                        {manyPlayers && hasVoted && '✓ '}
                        {p.name}
                      </p>
                      {!manyPlayers && (
                        <p className="text-xs sm:text-sm font-semibold opacity-80">
                          {hasVoted ? '✓ Gestemd' : 'Kiest...'}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
