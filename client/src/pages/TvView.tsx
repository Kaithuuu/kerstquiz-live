import { pluralizeNl } from '../lib/labels';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotionConfig } from 'framer-motion';
import {
  Volume2,
  VolumeX,
  Sliders,
  Play,
  Square,
  SkipForward,
  BarChart3,
  RotateCcw,
  Pause,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { AudioCommand, PublicGameState } from '@shared/types';
import { socket } from '../socket';
import { readStoredHostPin } from '../lib/hostPin';
import { soundEngine } from '../audio/soundEngine';
import { createSlowFrameDetector } from '../lib/motion';
import { useTheme } from '../theme';
import { emitPixelFx, isPixelFxThemeVariant } from '../vfx/pixelfx';
import { clearAllEffects, triggerSakuga } from '../vfx/sakuga';
import { BlurFade, BorderBeam, MagicCard, NumberTicker, SparklesText } from '../components/magic';
import { clearFestiveConfetti } from '../components/festive/ConfettiBurst';
import { FairyLightsHeader } from '../components/festive/FairyLightsHeader';
import { FpsReadout } from '../components/tv/FpsReadout';
import { TvThemeBackdrop } from '../components/tv/TvThemeBackdrop';
import { TvLobby } from '../components/tv/TvLobby';
import { TvQuestion } from '../components/tv/TvQuestion';
import { TvReveal } from '../components/tv/TvReveal';
import { RerollOverlay } from '../components/tv/RerollOverlay';
import { AnimatedLeaderboard } from '../components/tv/AnimatedLeaderboard';
import { FinaleCeremony } from '../components/tv/FinaleCeremony';
import {
  getMagicCardGradientColor,
  getThemeBeamColors,
  getThemeSparkleColors,
  getTvCardClass,
  getTvCopy,
  getTvTonePillClass,
} from '../components/tv/tvThemeStyles';

// Second step matches the sharpness the background always had before it moved to WebGL
const BACKDROP_SCALES = [1, 0.75, 0.6];

export function TvView() {
  const prefersReducedMotion = useReducedMotionConfig();
  const {
    themeId,
    appleColorMode,
    theme,
    isLightMode,
    syncFromServerState,
  } = useTheme();
  const tvCopy = getTvCopy(themeId, theme);

  const [state, setState] = useState<PublicGameState | null>(null);
  const [connected, setConnected] = useState(socket.connected);
  const [audioUnlocked, setAudioUnlocked] = useState(() => soundEngine.isUnlocked());
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [ambientFxEnabled, setAmbientFxEnabled] = useState(true);
  const [fxStep, setFxStep] = useState(0);
  const [showControls, setShowControls] = useState(false);
  const [controlsIdle, setControlsIdle] = useState(false);
  const [hostJoined, setHostJoined] = useState(false);
  const hostJoinedRef = useRef(false);
  useEffect(() => {
    document.documentElement.classList.add('tv-scale');
    return () => document.documentElement.classList.remove('tv-scale');
  }, []);

  useEffect(() => {
    hostJoinedRef.current = hostJoined;
  }, [hostJoined]);
  const [controlFeedback, setControlFeedback] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [urgentSec, setUrgentSec] = useState<number | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const prevPlayerCountRef = useRef<number>(0);
  const prevPodiumStepRef = useRef<number>(0);
  const prevUrgentSecRef = useRef<number | null>(null);
  const powerUpAudioTimerRef = useRef<number | null>(null);
  const ambientFxRef = useRef(ambientFxEnabled);
  ambientFxRef.current = ambientFxEnabled;

  // Connect & listen to Socket.IO
  useEffect(() => {
    const joinDisplay = () => {
      setConnected(true);
      socket.emit('display:join', (res) => {
        if (res?.ok && res.data) {
          setState(res.data);
        }
      });
      if (hostJoinedRef.current) {
        const savedPin = readStoredHostPin() ?? undefined;
        socket.emit('host:join', savedPin ? { pin: savedPin } : {}, (res) => {
          if (!res?.ok) {
            setHostJoined(false);
            setControlFeedback(
              res?.error || 'Host-rechten niet beschikbaar vanaf dit apparaat.'
            );
          }
        });
      }
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onGameState = (nextState: PublicGameState) => {
      setState(nextState);
    };

    const onAudioCmd = (cmd: AudioCommand) => {
      if (cmd.theme) {
        soundEngine.setTheme(cmd.theme);
      }
      if (cmd.type === 'sfx' && cmd.sfxId) {
        soundEngine.playSfx(cmd.sfxId);
      } else if (cmd.type === 'music_toggle' && typeof cmd.muted === 'boolean') {
        soundEngine.setMuted(cmd.muted);
        setMuted(cmd.muted);
      } else if (cmd.type === 'volume' && typeof cmd.volume === 'number') {
        soundEngine.setVolume(cmd.volume);
      } else if (cmd.type === 'phase_preview' && cmd.phase) {
        soundEngine.unlock();
        setAudioUnlocked(soundEngine.isUnlocked());
        soundEngine.previewPhase(cmd.phase);
      }
    };

    const onRerollNotice = (data: {
      playerName: string;
      category: string;
      costPaid: number;
    }) => {
      setToast(`🎲 ${data.playerName} koos categorie: ${data.category}!`);
    };

    const onToast = (data: { message: string }) => {
      setToast(data.message);
    };

    socket.on('connect', joinDisplay);
    socket.on('disconnect', onDisconnect);
    socket.on('game:state', onGameState);
    socket.on('game:audio', onAudioCmd);
    socket.on('game:reroll_notice', onRerollNotice);
    socket.on('game:toast', onToast);

    if (socket.connected) {
      joinDisplay();
    }

    return () => {
      socket.off('connect', joinDisplay);
      socket.off('disconnect', onDisconnect);
      socket.off('game:state', onGameState);
      socket.off('game:audio', onAudioCmd);
      socket.off('game:reroll_notice', onRerollNotice);
      socket.off('game:toast', onToast);
      if (powerUpAudioTimerRef.current !== null) {
        window.clearTimeout(powerUpAudioTimerRef.current);
      }
      soundEngine.stopMusic();
      clearAllEffects();
      clearFestiveConfetti();
    };
  }, []);

  // Propagate Sfeer-effecten toggle to CSS root attribute and release active overlay canvases
  useEffect(() => {
    document.documentElement.dataset.ambientFx = ambientFxEnabled ? 'on' : 'off';
    if (!ambientFxEnabled) {
      clearAllEffects();
      clearFestiveConfetti();
    }
    return () => {
      delete document.documentElement.dataset.ambientFx;
    };
  }, [ambientFxEnabled]);

  // Render the background less sharp, one step at a time, while this device can't keep up.
  // shortcut: a browser that caps itself at 30fps (Energy Saver) also ends up at the lowest step,
  // tell the two apart if that softness ever bothers anyone
  useEffect(() => {
    if (!ambientFxEnabled || fxStep >= BACKDROP_SCALES.length - 1) return;
    const isSlow = createSlowFrameDetector();
    let rafId = 0;
    const tick = (now: number) => {
      if (isSlow(now)) {
        setFxStep(fxStep + 1);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [ambientFxEnabled, fxStep]);

  // Sync server theme & color mode into ThemeProvider and SoundEngine
  useEffect(() => {
    if (!state) return;
    if (state.activeTheme) {
      syncFromServerState(state.activeTheme, state.appleColorMode);
      soundEngine.setTheme(state.activeTheme);
    }
  }, [state?.activeTheme, state?.appleColorMode, syncFromServerState]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Only track the final 5..1 urgent seconds at TvView root (zero root re-renders for the rest of the question)
  useEffect(() => {
    if (!state || state.phase !== 'QUESTION_ACTIVE' || state.isPaused) {
      setUrgentSec((prev) => (prev === null ? prev : null));
      return;
    }

    const update = () => {
      const ms =
        typeof state.questionEndsAt === 'number'
          ? Math.max(0, state.questionEndsAt - Date.now())
          : 0;
      const sec = Math.ceil(ms / 1000);
      const nextUrgent = sec > 0 && sec <= 5 ? sec : null;
      setUrgentSec((prev) => (prev === nextUrgent ? prev : nextUrgent));
    };

    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [state?.phase, state?.isPaused, state?.questionEndsAt]);

  // Sync mute state when server broadcasts audioMuted changes
  useEffect(() => {
    if (state) {
      setMuted(state.audioMuted);
    }
  }, [state?.audioMuted]);

  const isUrgent = urgentSec !== null;

  // Fire PixelFX countdown urgency sparks on each final 5..1 second tick
  useEffect(() => {
    if (!isUrgent || urgentSec === null) {
      prevUrgentSecRef.current = null;
      return;
    }
    if (prevUrgentSecRef.current === urgentSec) return;
    prevUrgentSecRef.current = urgentSec;

    if (ambientFxEnabled && isPixelFxThemeVariant(themeId)) {
      emitPixelFx({
        type: 'countdown_urgent',
        surface: 'tv',
        intensity: urgentSec <= 2 ? 1.3 : 1,
      });
    }
  }, [isUrgent, urgentSec, ambientFxEnabled, themeId]);

  const activeTheme = state?.activeTheme ?? themeId;
  const customAudioKey = state?.settings.customAudio
    ? JSON.stringify(state.settings.customAudio)
    : '';

  // Sync soundEngine music, urgency & theme only when audio-relevant state changes
  useEffect(() => {
    if (!state) return;
    soundEngine.setTheme(activeTheme);
    soundEngine.setVolume(state.audioVolume);
    soundEngine.setMuted(muted);

    soundEngine.syncPhase(state.phase, state.settings.customAudio, {
      remainingSec: state.phase === 'QUESTION_ACTIVE' ? (urgentSec ?? 10) : null,
      isPaused: state.isPaused,
      themeId: activeTheme,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state?.phase,
    state?.isPaused,
    state?.audioVolume,
    customAudioKey,
    isUrgent,
    muted,
    activeTheme,
  ]);

  // Automatic phase SFX + lobby join VFX
  const playerCount = state?.players.length ?? 0;
  useEffect(() => {
    if (!state) return;

    const prevPhase = prevPhaseRef.current;
    if (state.phase === 'LOBBY' && playerCount > prevPlayerCountRef.current) {
      soundEngine.playJoinPop();
      if (ambientFxRef.current) {
        if (isPixelFxThemeVariant(activeTheme)) {
          emitPixelFx({ type: 'join', surface: 'tv' });
        }
        triggerSakuga('click', 'center', activeTheme, state.appleColorMode, {
          scale: 0.72,
        });
      }
    }
    prevPlayerCountRef.current = playerCount;

    if (prevPhase !== state.phase) {
      if (powerUpAudioTimerRef.current !== null) {
        window.clearTimeout(powerUpAudioTimerRef.current);
        powerUpAudioTimerRef.current = null;
      }

      if (state.phase === 'REROLL_PICKING') {
        soundEngine.playRerollScratch();
      } else if (state.phase === 'QUESTION_REVEAL') {
        const anyCorrect = Boolean(
          state.revealData?.gradedAnswers.some((g) => g.isCorrect)
        );
        soundEngine.playRevealChime(anyCorrect);

        const outcomes = state.revealData?.powerUpOutcomes;
        if (outcomes && outcomes.length > 0) {
          const anySucceeded = outcomes.some((o) => o.succeeded);
          powerUpAudioTimerRef.current = window.setTimeout(() => {
            soundEngine.playPowerUpCue(anySucceeded);
            powerUpAudioTimerRef.current = null;
          }, 340);
        }
      } else if (state.phase === 'FINALE_AWARDS') {
        soundEngine.playPodiumFanfare();
      }
    }

    if (
      state.phase === 'FINALE_PODIUM' &&
      state.podiumStep > prevPodiumStepRef.current &&
      state.podiumStep >= 1
    ) {
      soundEngine.playPodiumFanfare();
    }

    prevPhaseRef.current = state.phase;
    prevPodiumStepRef.current = state.podiumStep;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.phase, state?.podiumStep, playerCount, activeTheme, state?.appleColorMode]);

  // Auto-hide corner controls after 3.5s of inactivity outside LOBBY when drawer is closed
  useEffect(() => {
    if (!state || state.phase === 'LOBBY' || showControls) {
      setControlsIdle(false);
      return;
    }

    let idleTimer: number | undefined;
    const resetIdleTimer = () => {
      setControlsIdle(false);
      if (idleTimer !== undefined) {
        window.clearTimeout(idleTimer);
      }
      idleTimer = window.setTimeout(() => {
        setControlsIdle(true);
      }, 3500);
    };

    resetIdleTimer();
    window.addEventListener('pointermove', resetIdleTimer, { passive: true });
    window.addEventListener('keydown', resetIdleTimer);
    window.addEventListener('focusin', resetIdleTimer);

    return () => {
      if (idleTimer !== undefined) {
        window.clearTimeout(idleTimer);
      }
      window.removeEventListener('pointermove', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
      window.removeEventListener('focusin', resetIdleTimer);
    };
  }, [state?.phase, showControls]);

  const handleUnlockAudio = useCallback(() => {
    const ok = soundEngine.unlock();
    setAudioUnlocked(ok);
    if (state) {
      const nextTheme = state.activeTheme ?? themeId;
      soundEngine.setTheme(nextTheme);
      soundEngine.syncPhase(state.phase, state.settings.customAudio, {
        remainingSec: state.phase === 'QUESTION_ACTIVE' ? (urgentSec ?? 10) : null,
        isPaused: state.isPaused,
        themeId: nextTheme,
      });
    }
  }, [state, urgentSec, themeId]);

  const toggleMute = useCallback(() => {
    soundEngine.unlock();
    setAudioUnlocked(true);
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  // Lazy host join when opening 1-Scherm Bediening
  const toggleSingleScreenControls = () => {
    const next = !showControls;
    setShowControls(next);
    if (next && !hostJoined) {
      const savedPin = readStoredHostPin() ?? undefined;
      socket.emit('host:join', savedPin ? { pin: savedPin } : {}, (res) => {
        if (res?.ok) {
          setHostJoined(true);
          setControlFeedback(null);
        } else {
          setControlFeedback(
            res?.error || 'Host-rechten niet beschikbaar vanaf dit apparaat.'
          );
        }
      });
    }
  };

  const emitHostAction = useCallback(
    (
      event:
        | 'host:start_game'
        | 'host:start_question'
        | 'host:end_question'
        | 'host:toggle_pause'
        | 'host:next_step'
        | 'host:show_leaderboard'
        | 'host:reset_game'
    ) => {
      if (!hostJoined) {
        const savedPin = readStoredHostPin() ?? undefined;
        socket.emit('host:join', savedPin ? { pin: savedPin } : {}, (res) => {
          if (res?.ok) {
            setHostJoined(true);
            if (event === 'host:reset_game') {
              socket.emit('host:reset_game', { keepPlayers: true });
            } else {
              socket.emit(event);
            }
          } else {
            setControlFeedback(res?.error || 'Open /host om dit spel te bedienen.');
          }
        });
        return;
      }

      if (event === 'host:reset_game') {
        socket.emit('host:reset_game', { keepPlayers: true });
      } else {
        socket.emit(event);
      }
    },
    [hostJoined]
  );

  // 1-screen Host keyboard shortcuts when hostJoined
  useEffect(() => {
    if (!hostJoined || !state) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (state.phase === 'LOBBY') {
          e.preventDefault();
          emitHostAction('host:start_game');
        } else if (state.phase === 'ROUND_INTRO') {
          e.preventDefault();
          emitHostAction('host:start_question');
        } else if (
          state.phase === 'QUESTION_REVEAL' ||
          state.phase === 'LEADERBOARD' ||
          state.phase === 'FINALE_AWARDS' ||
          state.phase === 'FINALE_PODIUM'
        ) {
          e.preventDefault();
          emitHostAction('host:next_step');
        }
        return;
      }

      if ((e.key === 'p' || e.key === 'P') && state.phase === 'QUESTION_ACTIVE') {
        e.preventDefault();
        emitHostAction('host:toggle_pause');
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hostJoined, state?.phase, emitHostAction, toggleMute]);

  const isRerollActive = state?.phase === 'REROLL_PICKING';
  const totalQuestionMs = (state?.question?.timeLimitSec ?? 30) * 1000;
  const controlsHidden = Boolean(
    state && state.phase !== 'LOBBY' && !showControls && controlsIdle
  );
  const phaseKey = state
    ? `${state.phase}-${state.currentRoundIndex}`
    : 'LOADING';
  const beamColors = getThemeBeamColors(themeId, isLightMode);
  const sparkleColors = getThemeSparkleColors(themeId, isLightMode);
  const cardSurfaceHero = getTvCardClass(themeId, isLightMode, 'hero');
  const floatingChromeClass = isLightMode
    ? 'border-black/[0.10] bg-white/82 text-theme-primary shadow-[0_8px_24px_rgba(15,23,42,0.10)] backdrop-blur-xl hover:bg-white'
    : 'border-[var(--border-subtle)] bg-theme-card/88 text-theme-secondary shadow-lg backdrop-blur-xl hover:text-theme-primary';

  return (
    <MotionConfig reducedMotion={ambientFxEnabled ? 'never' : 'always'}>
    <div
      onClick={() => {
        if (!audioUnlocked) handleUnlockAudio();
      }}
      className="theme-tv-bg relative flex h-screen w-screen flex-col overflow-hidden text-theme-primary select-none"
    >
      {/* Theme-Bespoke Real-Time Stage Backdrop (PixelFX / Huashu / Apple Studio) */}
      <TvThemeBackdrop
        themeId={themeId}
        appleColorMode={appleColorMode}
        phase={state?.phase ?? 'LOBBY'}
        phaseKey={phaseKey}
        urgent={isUrgent}
        enabled={ambientFxEnabled}
        renderScale={BACKDROP_SCALES[fxStep]}
      />
      {new URLSearchParams(window.location.search).has('fps') && (
        <FpsReadout backdropScale={BACKDROP_SCALES[fxStep]} />
      )}

      {/* Theme-Adaptive Top Stage Trim / Lights */}
      <FairyLightsHeader
        urgent={isUrgent}
        rerollActive={isRerollActive}
        enabled={ambientFxEnabled}
      />

      {/* Connection warning if offline */}
      {!connected && (
        <div
          role="alert"
          className={`fixed left-4 top-8 z-40 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-bold shadow-lg backdrop-blur-md ${getTvTonePillClass(
            'rose',
            isLightMode
          )}`}
        >
          Verbinding verbroken — opnieuw verbinden...
        </div>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            className={`fixed right-6 top-10 z-40 rounded-2xl border px-5 py-3 text-sm font-bold shadow-2xl backdrop-blur-xl ${
              isLightMode
                ? 'border-[#0071E3]/25 bg-white/92 text-theme-primary'
                : 'border-theme-accent/45 bg-theme-card/95 text-theme-primary'
            }`}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Stage */}
      <main
        className={`relative z-20 flex-1 min-h-0 overflow-y-auto ${
          showControls ? 'pb-24' : 'pb-16'
        }`}
      >
        {!state ? (
          <div className="flex min-h-full flex-col items-center justify-center gap-3 text-center px-6">
            <span
              className={`text-5xl ${prefersReducedMotion ? '' : 'animate-bounce'}`}
              aria-hidden="true"
            >
              {theme.badgeEmoji}
            </span>
            <p className="font-display text-2xl font-bold text-theme-accent">
              {tvCopy.loadingLabel}
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {state.phase === 'LOBBY' && (
              <motion.div
                key="LOBBY"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="min-h-full h-full"
              >
                <TvLobby state={state} />
              </motion.div>
            )}

            {state.phase === 'ROUND_INTRO' && (
              <motion.div
                key={`ROUND_INTRO-${state.currentRoundIndex}`}
                initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.03 }}
                className="flex min-h-full flex-col items-center justify-center px-6 py-6 text-center"
              >
                <BlurFade duration={0.45} className="w-full max-w-4xl">
                  <MagicCard
                    gradientColor={getMagicCardGradientColor(themeId, isLightMode)}
                    className={`relative px-8 py-10 md:px-14 md:py-14 ${cardSurfaceHero}`}
                  >
                    <BorderBeam
                      size={260}
                      duration={10}
                      colorFrom={beamColors.from}
                      colorTo={beamColors.to}
                    />
                    <div className="flex flex-col items-center">
                      <span
                        className={`mb-4 inline-flex items-center gap-2 rounded-full border px-5 py-1.5 text-sm font-extrabold tracking-wide ${getTvTonePillClass(
                          'accent',
                          isLightMode
                        )}`}
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        {theme.copy.roundLabel} {state.currentRoundIndex + 1} van{' '}
                        {state.totalRounds}
                      </span>

                      <h1 className="font-display text-4xl font-black text-theme-primary theme-text-glow md:text-6xl lg:text-7xl">
                        {themeId === 'apple_studio' ? (
                          state.currentRoundTitle ||
                          `Ronde ${state.currentRoundIndex + 1}`
                        ) : (
                          <SparklesText
                            sparklesCount={6}
                            colors={sparkleColors}
                          >
                            {state.currentRoundTitle ||
                              `Ronde ${state.currentRoundIndex + 1}`}
                          </SparklesText>
                        )}
                      </h1>

                      {state.currentRoundSubtitle && (
                        <p className="mt-4 max-w-2xl text-xl text-theme-secondary md:text-2xl">
                          {state.currentRoundSubtitle}
                        </p>
                      )}

                      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                        <span
                          className={`rounded-full border px-5 py-2 text-sm font-semibold ${getTvTonePillClass(
                            'neutral',
                            isLightMode
                          )}`}
                        >
                          {state.totalQuestionsInRound}{' '}
                          {pluralizeNl(state.totalQuestionsInRound, 'vraag', 'vragen')} in
                          deze ronde — Maak je klaar!
                        </span>

                        {state.settings.powerUpsEnabled !== false &&
                          state.players.length > 0 && (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-5 py-2 text-sm font-bold ${getTvTonePillClass(
                                'power',
                                isLightMode
                              )}`}
                            >
                              <span aria-hidden="true">⚡</span>
                              <NumberTicker
                                value={
                                  state.players.filter(
                                    (p) => p.hasPickedRoundPowerUp
                                  ).length
                                }
                              />
                              <span>
                                / {state.players.length} spelers hebben hun{' '}
                                {theme.copy.powerUpTitle.toLowerCase()} gekozen
                              </span>
                            </span>
                          )}
                      </div>
                    </div>
                  </MagicCard>
                </BlurFade>
              </motion.div>
            )}

            {state.phase === 'QUESTION_ACTIVE' && (
              <motion.div
                key={`Q-${state.question?.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="min-h-full h-full"
              >
                <TvQuestion state={state} totalMs={totalQuestionMs} />
              </motion.div>
            )}

            {state.phase === 'REROLL_PICKING' && state.rerollState && (
              <motion.div
                key="REROLL"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="min-h-full h-full"
              >
                <RerollOverlay
                  rerollState={state.rerollState}
                  currentSlotRerollCount={state.currentSlotRerollCount}
                  ambientFxEnabled={ambientFxEnabled}
                />
              </motion.div>
            )}

            {state.phase === 'QUESTION_GRADING' && (
              <motion.div
                key="GRADING"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex min-h-full flex-col items-center justify-center px-6 py-6 text-center"
              >
                <BlurFade className="w-full max-w-3xl">
                  <div
                    className={`flex flex-col items-center gap-4 px-8 py-10 ${cardSurfaceHero}`}
                  >
                    <motion.div
                      animate={
                        prefersReducedMotion ? undefined : { rotate: [0, 10, -10, 0] }
                      }
                      transition={
                        prefersReducedMotion
                          ? undefined
                          : { duration: 1.6, repeat: Infinity }
                      }
                      className="text-6xl"
                      aria-hidden="true"
                    >
                      📝
                    </motion.div>
                    <h2 className="font-display text-3xl font-extrabold text-theme-primary md:text-5xl">
                      De quizmaster kijkt de open antwoorden na...
                    </h2>
                    <p className="text-lg text-theme-secondary">
                      Even geduld! Binnen enkele seconden zien we wie er gelijk had.
                    </p>
                  </div>
                </BlurFade>
              </motion.div>
            )}

            {state.phase === 'QUESTION_REVEAL' && (
              <motion.div
                key={`REVEAL-${state.question?.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="min-h-full h-full"
              >
                <TvReveal state={state} ambientFxEnabled={ambientFxEnabled} />
              </motion.div>
            )}

            {state.phase === 'LEADERBOARD' && (
              <motion.div
                key="LEADERBOARD"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="min-h-full h-full"
              >
                <AnimatedLeaderboard
                  players={state.players}
                  ambientFxEnabled={ambientFxEnabled}
                />
              </motion.div>
            )}

            {(state.phase === 'FINALE_AWARDS' ||
              state.phase === 'FINALE_PODIUM' ||
              state.phase === 'FINALE_RESULTS') && (
              <motion.div
                key={state.phase}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="min-h-full h-full"
              >
                <FinaleCeremony
                  state={state}
                  ambientFxEnabled={ambientFxEnabled}
                />
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* Discreet Corner Controls (Audio CTA + Sfeer-effecten + Mute + 1-Scherm Bediening, auto-fade after 3.5s) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2"
      >
        {!audioUnlocked && (
          <button
            type="button"
            onClick={handleUnlockAudio}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs sm:text-sm font-extrabold backdrop-blur-md transition hover:scale-105 ${
              isLightMode
                ? 'border-[#0071E3] bg-[#0071E3] text-white shadow-[0_8px_24px_rgba(0,113,227,0.32)]'
                : 'border-theme-accent/60 bg-theme-surface/95 text-theme-accent shadow-glow'
            }`}
          >
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Klik om TV-geluid te activeren
          </button>
        )}

        <div
          className={`flex items-center gap-2 transition-opacity duration-300 ${
            controlsHidden ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={() => setAmbientFxEnabled((v) => !v)}
            title={`Sfeer-effecten (${tvCopy.ambientToggleLabel})`}
            aria-label={
              ambientFxEnabled
                ? 'Sfeer-effecten uitschakelen'
                : 'Sfeer-effecten inschakelen'
            }
            aria-pressed={ambientFxEnabled}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs sm:text-sm font-bold backdrop-blur-md transition ${
              ambientFxEnabled
                ? getTvTonePillClass('accent', isLightMode)
                : floatingChromeClass
            }`}
          >
            <Wand2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xl:inline">Sfeer-effecten</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Geluid aan' : 'Geluid dempen'}
            aria-label={muted ? 'TV-geluid aanzetten' : 'TV-geluid dempen'}
            aria-pressed={muted}
            className={`rounded-full border px-3 py-2 text-xs sm:text-sm font-bold transition ${
              isLightMode
                ? 'border-black/[0.10] bg-white/85 text-[#0071E3] shadow-sm backdrop-blur-xl hover:bg-white'
                : 'border-[var(--border-subtle)] bg-theme-card/90 text-theme-accent backdrop-blur-md hover:border-theme-accent/50'
            }`}
          >
            {muted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleSingleScreenControls}
            aria-label="1-Scherm Bediening openen of sluiten"
            aria-pressed={showControls}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs sm:text-sm font-bold backdrop-blur-md transition ${
              showControls
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent shadow-md'
                : floatingChromeClass
            }`}
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            1-Scherm Bediening
          </button>
        </div>
      </div>

      {/* Floating Bottom 1-Scherm Bediening Bar (NEVER exposes answers!) */}
      <AnimatePresence>
        {showControls && state && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            onClick={(e) => e.stopPropagation()}
            className={`fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 shadow-2xl backdrop-blur-2xl ${
              isLightMode
                ? 'border-black/[0.12] bg-white/92 text-theme-primary'
                : 'border-[var(--border-strong)] bg-theme-surface/95 text-theme-primary'
            }`}
          >
            {state.phase === 'LOBBY' && (
              <button
                type="button"
                onClick={() => emitHostAction('host:start_game')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-extrabold text-white hover:bg-emerald-500"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Start
              </button>
            )}

            {state.phase === 'ROUND_INTRO' && (
              <button
                type="button"
                onClick={() => emitHostAction('host:start_question')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-extrabold text-white hover:bg-emerald-500"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Start Vraag
              </button>
            )}

            {state.phase === 'QUESTION_ACTIVE' && (
              <>
                <button
                  type="button"
                  onClick={() => emitHostAction('host:toggle_pause')}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-bold transition ${getTvTonePillClass(
                    'amber',
                    isLightMode
                  )}`}
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  {state.isPaused ? 'Hervat' : 'Pauze'}
                </button>
                <button
                  type="button"
                  onClick={() => emitHostAction('host:end_question')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-danger px-4 py-2 text-xs sm:text-sm font-extrabold text-white hover:opacity-90"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Sluit vraag
                </button>
              </>
            )}

            {(state.phase === 'QUESTION_REVEAL' ||
              state.phase === 'LEADERBOARD' ||
              state.phase === 'FINALE_AWARDS' ||
              state.phase === 'FINALE_PODIUM') && (
              <button
                type="button"
                onClick={() => emitHostAction('host:next_step')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs sm:text-sm font-extrabold text-theme-on-accent hover:opacity-90"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                Volgende
              </button>
            )}

            {state.phase !== 'LOBBY' && state.phase !== 'LEADERBOARD' && (
              <button
                type="button"
                onClick={() => emitHostAction('host:show_leaderboard')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-bold transition ${
                  isLightMode
                    ? 'border-black/10 bg-black/[0.04] text-theme-primary hover:bg-black/[0.08]'
                    : 'border-[var(--border-subtle)] bg-theme-raised/85 text-theme-primary hover:bg-theme-hover'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                Tussenstand
              </button>
            )}

            {state.phase === 'FINALE_RESULTS' && (
              <button
                type="button"
                onClick={() => emitHostAction('host:reset_game')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-extrabold text-white hover:bg-emerald-500"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Terug naar Lobby
              </button>
            )}

            <button
              type="button"
              onClick={toggleMute}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-bold transition ${
                isLightMode
                  ? 'border-black/10 bg-black/[0.04] text-[#0071E3] hover:bg-black/[0.08]'
                  : 'border-[var(--border-subtle)] bg-theme-raised/85 text-theme-accent hover:bg-theme-hover'
              }`}
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Geluid
            </button>

            {controlFeedback && (
              <span
                className={`px-2 text-xs font-semibold ${
                  isLightMode ? 'text-rose-700' : 'text-rose-300'
                }`}
              >
                {controlFeedback}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}

export default TvView;
