import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Dices,
  EyeOff,
  FastForward,
  Flame,
  Lightbulb,
  MapPin,
  Music,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Square,
  Star,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Vote,
  Zap,
} from 'lucide-react';
import type {
  AudioCommand,
  GamePhase,
  HostGameState,
  Question,
  QuizData,
} from '@shared/types';
import { socket } from '../../socket';
import { QUESTION_TYPE_LABELS } from '../../lib/labels';
import { useTheme } from '../../theme';
import { BorderBeam, NumberTicker } from '../magic';
import { SakugaButton } from '../../vfx/sakuga';
import { AvatarBadge } from '../festive/AvatarBadge';
import { ConfirmDialog } from '../ui/ModalDialog';
import { OpenAnswerGrader } from './OpenAnswerGrader';

interface LiveControlsProps {
  hostState: HostGameState;
  activeQuiz: QuizData | null;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

const PHASE_META: Record<GamePhase, { label: string; badgeClass: string }> = {
  LOBBY: {
    label: 'Lobby',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  },
  ROUND_INTRO: {
    label: 'Ronde-intro',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
  QUESTION_ACTIVE: {
    label: 'Vraag Actief',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  },
  REROLL_PICKING: {
    label: 'Reroll — Categorie kiezen',
    badgeClass: 'bg-sky-500/20 text-sky-100 border-festive-reroll/50',
  },
  QUESTION_GRADING: {
    label: 'Open antwoorden nakijken',
    badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
  },
  QUESTION_REVEAL: {
    label: 'Antwoord Onthuld',
    badgeClass: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
  },
  LEADERBOARD: {
    label: 'Tussenstand',
    badgeClass: 'bg-festive-gold/25 text-festive-gold border-festive-gold/50',
  },
  FINALE_AWARDS: {
    label: 'Finale — Awards',
    badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-400/50',
  },
  FINALE_PODIUM: {
    label: 'Finale — Podium',
    badgeClass: 'bg-festive-gold/25 text-festive-gold border-festive-gold/50',
  },
  FINALE_RESULTS: {
    label: 'Finale — Einduitslag',
    badgeClass: 'bg-purple-500/25 text-purple-200 border-purple-400/50',
  },
};

const KBD_CLASS =
  'hidden lg:inline-block rounded-md border border-current/25 bg-black/25 px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none opacity-85';

function getTrueFalseCorrectLabel(question: Question): 'WAAR' | 'NIET WAAR' | null {
  const correctIds = question.correctOptionIds ?? [];
  if (correctIds.length === 0) return null;
  const first = correctIds[0].toLowerCase();
  if (first === 'true' || first === 'waar' || first === 'a') return 'WAAR';
  if (first === 'false' || first === 'niet_waar' || first === 'b') return 'NIET WAAR';
  const matchedOption = question.options?.find((opt) => correctIds.includes(opt.id));
  if (matchedOption) {
    return matchedOption.text.toLowerCase().includes('niet') ? 'NIET WAAR' : 'WAAR';
  }
  return null;
}

export function LiveControls({ hostState, activeQuiz, onNotify }: LiveControlsProps) {
  const { themeId, appleColorMode, theme, soundboardItems, powerUps } = useTheme();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [jumpTarget, setJumpTarget] = useState<string>('0:0');
  const [confirmAction, setConfirmAction] = useState<
    'keep_players' | 'clear_players' | 'skip_question' | 'trigger_finale' | null
  >(null);
  const [sfxOpen, setSfxOpen] = useState(true);
  const lobbyJumpSelectId = useId();
  const quickJumpSelectId = useId();
  const actionTimersRef = useRef<Set<number>>(new Set());

  const isMediaSlide =
    hostState.phase === 'QUESTION_ACTIVE' &&
    hostState.question?.type === 'media_slide';

  const roundsSummaryKey = activeQuiz
    ? ''
    : hostState.roundsSummary
        .map((r) => `${r.id}:${r.title}:${r.questionCount}`)
        .join('|');

  // Build quick jump options from activeQuiz (with question titles) or fallback to roundsSummary
  const jumpOptions = useMemo(() => {
    const items: Array<{ key: string; roundIndex: number; questionIndex: number; label: string }> =
      [];

    if (activeQuiz && activeQuiz.rounds.length > 0) {
      activeQuiz.rounds.forEach((round, rIdx) => {
        round.questions.forEach((q, qIdx) => {
          const shortPrompt = q.prompt.length > 42 ? `${q.prompt.slice(0, 42)}…` : q.prompt;
          items.push({
            key: `${rIdx}:${qIdx}`,
            roundIndex: rIdx,
            questionIndex: qIdx,
            label: `R${rIdx + 1} V${qIdx + 1}: ${shortPrompt}`,
          });
        });
      });
    } else {
      hostState.roundsSummary.forEach((round, rIdx) => {
        for (let qIdx = 0; qIdx < round.questionCount; qIdx += 1) {
          items.push({
            key: `${rIdx}:${qIdx}`,
            roundIndex: rIdx,
            questionIndex: qIdx,
            label: `R${rIdx + 1} (${round.title}) — Vraag ${qIdx + 1}`,
          });
        }
      });
    }

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuiz, roundsSummaryKey]);

  useEffect(() => {
    if (jumpOptions.length > 0 && !jumpOptions.some((o) => o.key === jumpTarget)) {
      setJumpTarget(jumpOptions[0].key);
    }
  }, [jumpOptions, jumpTarget]);

  // Live timer countdown display for the quizmaster
  useEffect(() => {
    const isActiveTimer =
      (hostState.phase === 'QUESTION_ACTIVE' &&
        !hostState.isPaused &&
        Boolean(hostState.questionEndsAt)) ||
      (hostState.phase === 'REROLL_PICKING' &&
        Boolean(hostState.rerollState?.expiresAt));

    const update = () => {
      if (hostState.isPaused && hostState.pausedRemainingMs !== null) {
        setRemainingSec(Math.max(0, Math.ceil(hostState.pausedRemainingMs / 1000)));
        return;
      }
      if (hostState.questionEndsAt) {
        setRemainingSec(Math.max(0, Math.ceil((hostState.questionEndsAt - Date.now()) / 1000)));
        return;
      }
      if (hostState.rerollState?.expiresAt && hostState.phase === 'REROLL_PICKING') {
        setRemainingSec(
          Math.max(0, Math.ceil((hostState.rerollState.expiresAt - Date.now()) / 1000))
        );
        return;
      }
      setRemainingSec(null);
    };

    update();
    if (!isActiveTimer) return;
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [
    hostState.isPaused,
    hostState.pausedRemainingMs,
    hostState.questionEndsAt,
    hostState.rerollState?.expiresAt,
    hostState.phase,
  ]);

  useEffect(() => {
    const onDisconnect = () => setBusyAction(null);
    const timers = actionTimersRef.current;
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('disconnect', onDisconnect);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
    };
  }, []);

  const emitAction = useCallback(
    (
      actionKey: string,
      emitFn: (cb: (res?: { ok: boolean; error?: string }) => void) => void,
      successMsg?: string
    ) => {
      setBusyAction(actionKey);
      let settled = false;
      const timer = window.setTimeout(() => {
        actionTimersRef.current.delete(timer);
        if (settled) return;
        settled = true;
        setBusyAction(null);
        onNotify?.('Geen reactie van de server (timeout).', 'error');
      }, 5000);
      actionTimersRef.current.add(timer);

      emitFn((res) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        actionTimersRef.current.delete(timer);
        setBusyAction(null);
        if (!res?.ok) {
          onNotify?.(res?.error || 'Actie mislukt.', 'error');
        } else if (successMsg) {
          onNotify?.(successMsg, 'success');
        }
      });
    },
    [onNotify]
  );

  const sendAudioCommand = (cmd: AudioCommand) => {
    socket.emit('host:audio_command', { ...cmd, theme: hostState.activeTheme ?? themeId }, (res) => {
      if (!res?.ok) {
        onNotify?.(res?.error || 'Audio-opdracht mislukt.', 'error');
      }
    });
  };

  // The leaderboard deletes the answers of a running question, so a stray L must not open it
  const leaderboardKeyAllowed =
    hostState.phase === 'QUESTION_REVEAL' || hostState.phase === 'ROUND_INTRO';

  // Keyboard shortcuts for fast live hosting
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (busyAction !== null) return;

      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.isContentEditable ||
          Boolean(target.closest('dialog[open]')))
      ) {
        return;
      }
      if (document.querySelector('dialog[open]')) {
        return;
      }

      const isSpace = e.code === 'Space' || e.key === ' ';
      const isArrowRight = e.key === 'ArrowRight';

      if (isSpace || isArrowRight) {
        if (isSpace && target instanceof HTMLElement && target.closest('button, a, summary')) {
          return;
        }
        const phase = hostState.phase;
        if (phase === 'LOBBY') {
          e.preventDefault();
          emitAction('start_game', (cb) => socket.emit('host:start_game', cb));
        } else if (phase === 'ROUND_INTRO') {
          e.preventDefault();
          emitAction('start_question', (cb) => socket.emit('host:start_question', cb));
        } else if (
          (phase === 'QUESTION_ACTIVE' && hostState.question?.type === 'media_slide') ||
          phase === 'QUESTION_REVEAL' ||
          phase === 'LEADERBOARD' ||
          phase === 'FINALE_AWARDS' ||
          phase === 'FINALE_PODIUM'
        ) {
          e.preventDefault();
          emitAction('next_step', (cb) => socket.emit('host:next_step', cb));
        }
        return;
      }

      if ((e.key === 'p' || e.key === 'P') && hostState.phase === 'QUESTION_ACTIVE' && hostState.question?.type !== 'media_slide') {
        e.preventDefault();
        emitAction('toggle_pause', (cb) => socket.emit('host:toggle_pause', cb));
        return;
      }

      if ((e.key === '+' || e.key === '=') && hostState.phase === 'QUESTION_ACTIVE' && hostState.question?.type !== 'media_slide') {
        e.preventDefault();
        emitAction('extend_timer', (cb) =>
          socket.emit('host:extend_timer', { extraSec: 15 }, cb)
        );
        return;
      }

      if (
        (e.key === 'l' || e.key === 'L') &&
        leaderboardKeyAllowed
      ) {
        e.preventDefault();
        emitAction('show_leaderboard', (cb) => socket.emit('host:show_leaderboard', cb));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busyAction, emitAction, hostState.phase, hostState.question?.type, leaderboardKeyAllowed]);

  const phaseInfo = isMediaSlide
    ? {
        label: 'Media-slide',
        badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
      }
    : PHASE_META[hostState.phase];
  const interval = hostState.hostSettings.leaderboardInterval;
  const questionsSince = hostState.questionsSinceLeaderboard;
  const remainingUntilLb = interval > 0 ? Math.max(0, interval - questionsSince) : null;

  const leaderboardCountdownText = useMemo(() => {
    if (interval === 0) return 'Tussenstand: Alleen einde ronde / handmatig';
    if (hostState.nextIsLeaderboard || remainingUntilLb === 0) {
      return 'Volgende stap is Tussenstand';
    }
    return `Tussenstand over ${remainingUntilLb} ${remainingUntilLb === 1 ? 'vraag' : 'vragen'}`;
  }, [interval, hostState.nextIsLeaderboard, remainingUntilLb]);

  const isLastQuestionOfQuiz =
    hostState.totalRounds > 0 &&
    hostState.currentRoundIndex >= hostState.totalRounds - 1 &&
    hostState.currentQuestionIndex >= Math.max(0, hostState.totalQuestionsInRound - 1);

  const revealNextLabel = hostState.nextIsLeaderboard
    ? 'Volgende: Tussenstand'
    : isLastQuestionOfQuiz
      ? 'Volgende: Finale!'
      : 'Volgende Vraag';

  const podiumButtonLabel =
    hostState.phase === 'FINALE_AWARDS'
      ? 'Naar Podium'
      : hostState.podiumStep === 0
        ? 'Onthul #3'
        : hostState.podiumStep === 1
          ? 'Onthul #2'
          : hostState.podiumStep === 2
            ? 'Onthul #1 Winnaar!'
            : 'Toon Grootste Verliezer & Uitslag';

  const onlinePlayersCount = hostState.players.filter((p) => p.connected).length;
  const totalPlayersCount = hostState.players.length;
  const answeredCount = hostState.answeredPlayerIds.length;
  const answerProgressPct =
    totalPlayersCount > 0 ? Math.min(100, Math.round((answeredCount / totalPlayersCount) * 100)) : 0;

  const fullQ = hostState.fullQuestion;

  const handleJump = () => {
    const [rStr, qStr] = jumpTarget.split(':');
    const roundIndex = Number(rStr);
    const questionIndex = Number(qStr);
    if (Number.isNaN(roundIndex) || Number.isNaN(questionIndex)) return;
    emitAction(
      'jump',
      (cb) => socket.emit('host:jump_to_question', { roundIndex, questionIndex }, cb),
      `Gesprongen naar Ronde ${roundIndex + 1}, Vraag ${questionIndex + 1}.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Status & Progress Bar */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 p-4 shadow-glass backdrop-blur">
        {hostState.phase !== 'LOBBY' && (
          <BorderBeam
            size={180}
            duration={14}
            borderWidth={1.4}
            colorFrom="var(--theme-accent)"
            colorTo="rgb(var(--theme-accent-rgb) / 0.25)"
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${phaseInfo.badgeClass}`}
            >
              {phaseInfo.label}
            </span>

            <span className="rounded-full border border-[var(--border-subtle)] bg-theme-sunken/80 px-3 py-1 text-xs font-semibold text-theme-primary">
              Ronde {Math.min(hostState.currentRoundIndex + 1, Math.max(1, hostState.totalRounds))}/
              {Math.max(1, hostState.totalRounds)} • Vraag{' '}
              {Math.min(
                hostState.currentQuestionIndex + 1,
                Math.max(1, hostState.totalQuestionsInRound)
              )}
              /{Math.max(1, hostState.totalQuestionsInRound)}
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200">
              {(hostState.nextIsLeaderboard || remainingUntilLb === 0) && interval > 0 && (
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {leaderboardCountdownText}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs sm:text-sm">
            {remainingSec !== null && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono font-bold tabular-nums ${
                  hostState.isPaused
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : remainingSec <= 5
                      ? 'border-rose-400/60 bg-rose-500/25 text-rose-200 animate-pulse'
                      : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                }`}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {hostState.isPaused ? `GEPAUZEERD (${remainingSec}s)` : `${remainingSec}s`}
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-theme-sunken/80 px-3 py-1 text-theme-primary tabular-nums">
              <Users className="h-3.5 w-3.5 text-theme-accent" aria-hidden="true" />
              <NumberTicker value={onlinePlayersCount} className="font-bold" />
              <span>/</span>
              <NumberTicker value={totalPlayersCount} className="font-bold" />
              <span>online</span>
            </span>
          </div>
        </div>

        {/* Answer Progress Meter */}
        {(hostState.phase === 'QUESTION_ACTIVE' ||
          hostState.phase === 'QUESTION_GRADING' ||
          hostState.phase === 'QUESTION_REVEAL') && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-theme-secondary mb-1">
              <span>Antwoorden binnen</span>
              <span className="font-bold text-theme-accent tabular-nums">
                <NumberTicker value={answeredCount} /> / {totalPlayersCount} spelers
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-theme-sunken">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-theme-accent transition-all duration-300"
                style={{ width: `${answerProgressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Reroll Active Alert */}
      {hostState.phase === 'REROLL_PICKING' && hostState.rerollState && (
        <div className="rounded-2xl border border-festive-reroll/50 bg-sky-950/50 p-4 text-sky-100 shadow-rerollGlow">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AvatarBadge avatar={hostState.rerollState.triggeredByAvatar} size="md" />
              <div>
                <p className="inline-flex items-center gap-1.5 text-sm font-bold text-sky-100">
                  <Dices className="h-4 w-4 text-festive-reroll" aria-hidden="true" />
                  {hostState.rerollState.triggeredByPlayerName} heeft een Reroll ingezet!
                </p>
                <p className="text-xs text-sky-200">
                  Wachten tot speler een nieuwe categorie kiest (automatische keuze als timer afloopt).
                </p>
              </div>
            </div>
            {remainingSec !== null && (
              <span className="rounded-full border border-festive-reroll/45 bg-festive-reroll/20 px-3 py-1 font-mono text-sm font-bold tabular-nums text-sky-100">
                {remainingSec}s
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {hostState.rerollState.categories.map((cat) => (
              <span
                key={cat}
                className="rounded-lg border border-festive-reroll/35 bg-festive-sunken/70 px-2.5 py-1 text-xs font-medium text-sky-100"
              >
                {cat}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Primary Action Flow Controls */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-theme-card/90 p-4 sm:p-5 shadow-glass">
        {hostState.phase === 'LOBBY' && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => emitAction('start_game', (cb) => socket.emit('host:start_game', cb))}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-festive-crimson via-festive-holly to-festive-crimson hover:brightness-110 active:scale-[0.99] disabled:opacity-60 px-6 py-4 text-lg sm:text-xl font-extrabold text-white shadow-crimsonGlow transition"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Start Quiz!</span>
              <kbd className={KBD_CLASS}>Spatie / →</kbd>
            </button>

            {totalPlayersCount === 0 && (
              <p className="text-center text-xs text-amber-200">
                Tip: Je kunt al starten om te testen, of wacht tot spelers via /play of de TV-QR-code zijn binnengekomen.
              </p>
            )}

            {jumpOptions.length > 0 && (
              <div className="pt-2 border-t border-white/10">
                <label
                  htmlFor={lobbyJumpSelectId}
                  className="mb-1.5 block text-xs font-semibold text-festive-secondary"
                >
                  Direct starten bij specifieke vraag
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    id={lobbyJumpSelectId}
                    value={jumpTarget}
                    onChange={(e) => setJumpTarget(e.target.value)}
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-sm text-festive-champagne focus:border-festive-gold focus:outline-none"
                  >
                    {jumpOptions.map((opt) => (
                      <option key={opt.key} value={opt.key} className="bg-festive-night">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleJump}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-festive-gold/40 bg-festive-gold/15 hover:bg-festive-gold/25 px-4 py-2.5 text-sm font-bold text-festive-gold transition"
                  >
                    <FastForward className="h-4 w-4" aria-hidden="true" />
                    Spring naar vraag
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {hostState.phase === 'ROUND_INTRO' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-festive-gold/30 bg-black/30 p-3">
              <p className="text-xs uppercase tracking-wider text-festive-gold font-bold">
                Komende ronde
              </p>
              <p className="font-display text-xl font-bold text-white">
                {hostState.currentRoundTitle || `Ronde ${hostState.currentRoundIndex + 1}`}
              </p>
              {hostState.currentRoundSubtitle && (
                <p className="text-sm text-festive-secondary">{hostState.currentRoundSubtitle}</p>
              )}
              {hostState.hostSettings.powerUpsEnabled !== false && (
                <div className="mt-2.5 space-y-2">
                  {totalPlayersCount > 0 && (
                    <p className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/40 bg-purple-500/20 px-3 py-0.5 text-xs font-bold text-purple-200 tabular-nums">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                      {hostState.players.filter((p) => p.hasPickedRoundPowerUp).length} /{' '}
                      {totalPlayersCount} spelers kozen hun {theme.copy.powerUpTitle}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {powerUps.map((pu) => (
                      <span
                        key={pu.id}
                        title={pu.description}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-theme-surface/80 px-2 py-0.5 text-[11px] font-semibold text-theme-secondary"
                      >
                        <span aria-hidden="true">{pu.icon}</span>
                        <span>{pu.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                emitAction('start_question', (cb) => socket.emit('host:start_question', cb))
              }
              className="w-full rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-60 px-6 py-4 text-lg sm:text-xl font-extrabold text-slate-950 shadow-lg transition flex items-center justify-center gap-2.5"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Start Vraag 1</span>
              <kbd className={KBD_CLASS}>Spatie / →</kbd>
            </button>
          </div>
        )}

        {hostState.phase === 'QUESTION_ACTIVE' && isMediaSlide && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => emitAction('next_step', (cb) => socket.emit('host:next_step', cb))}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-festive-gold to-amber-400 hover:brightness-105 active:scale-[0.99] px-6 py-4 text-base sm:text-lg font-extrabold text-slate-950 shadow-glow transition"
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
            <span>Volgende</span>
            <kbd className={KBD_CLASS}>Spatie / →</kbd>
          </button>
        )}

        {hostState.phase === 'QUESTION_ACTIVE' && !isMediaSlide && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                emitAction('end_question', (cb) => socket.emit('host:end_question', cb))
              }
              className="col-span-2 sm:col-span-2 flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] px-4 py-3.5 text-base font-extrabold text-white shadow-lg transition min-h-[52px]"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Sluit Vraag Nu</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                emitAction('toggle_pause', (cb) => socket.emit('host:toggle_pause', cb))
              }
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3.5 text-sm sm:text-base font-bold transition min-h-[52px] ${
                hostState.isPaused
                  ? 'border-emerald-400/50 bg-emerald-500 text-slate-950'
                  : 'border-amber-400/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
              }`}
            >
              {hostState.isPaused ? (
                <Play className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Pause className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{hostState.isPaused ? 'Hervat' : 'Pauze'}</span>
              <kbd className={KBD_CLASS}>P</kbd>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  emitAction('extend_timer', (cb) =>
                    socket.emit('host:extend_timer', { extraSec: 15 }, cb)
                  )
                }
                className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 px-2 py-3.5 text-sm font-bold text-sky-200 transition min-h-[52px]"
              >
                <span>+15s</span>
                <kbd className={KBD_CLASS}>+</kbd>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmAction('skip_question')}
                title="Sla deze vraag over"
                className="flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-2 py-3.5 text-sm font-bold text-festive-champagne transition min-h-[52px]"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                <span>Sla over</span>
              </button>
            </div>
          </div>
        )}

        {hostState.phase === 'QUESTION_REVEAL' && (
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => emitAction('next_step', (cb) => socket.emit('host:next_step', cb))}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-festive-gold to-amber-400 hover:brightness-105 active:scale-[0.99] px-6 py-4 text-base sm:text-lg font-extrabold text-slate-950 shadow-glow transition"
            >
              {hostState.nextIsLeaderboard ? (
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              ) : isLastQuestionOfQuiz ? (
                <Trophy className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              )}
              <span>{revealNextLabel}</span>
              <kbd className={KBD_CLASS}>Spatie / →</kbd>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                emitAction('show_leaderboard', (cb) => socket.emit('host:show_leaderboard', cb))
              }
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-festive-gold/50 bg-festive-gold/15 hover:bg-festive-gold/25 px-5 py-4 text-sm sm:text-base font-bold text-festive-gold transition"
            >
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
              <span>Nu Tussenstand tonen</span>
              <kbd className={KBD_CLASS}>L</kbd>
            </button>
          </div>
        )}

        {hostState.phase === 'LEADERBOARD' && (
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => emitAction('next_step', (cb) => socket.emit('host:next_step', cb))}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] px-6 py-4 text-base sm:text-lg font-extrabold text-slate-950 shadow-lg transition"
            >
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
              <span>Volgende Vraag / Ronde</span>
              <kbd className={KBD_CLASS}>Spatie / →</kbd>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmAction('trigger_finale')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-5 py-4 text-sm font-bold text-amber-200 transition"
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              Direct naar Finale
            </button>
          </div>
        )}

        {(hostState.phase === 'FINALE_AWARDS' || hostState.phase === 'FINALE_PODIUM') && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => emitAction('next_step', (cb) => socket.emit('host:next_step', cb))}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-festive-gold via-amber-400 to-festive-gold hover:brightness-105 active:scale-[0.99] px-6 py-4 text-lg sm:text-xl font-extrabold text-slate-950 shadow-glow transition"
          >
            {hostState.phase === 'FINALE_AWARDS' ? (
              <Trophy className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Award className="h-5 w-5" aria-hidden="true" />
            )}
            <span>{podiumButtonLabel}</span>
            <kbd className={KBD_CLASS}>Spatie / →</kbd>
          </button>
        )}

        {hostState.phase === 'FINALE_RESULTS' && (
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                emitAction(
                  'reset_keep',
                  (cb) => socket.emit('host:reset_game', { keepPlayers: true }, cb),
                  'Teruggekeerd naar Lobby met huidige spelers.'
                )
              }
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-6 py-4 text-base sm:text-lg font-extrabold text-slate-950 shadow-lg transition"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <span>Terug naar Lobby (met spelers)</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmAction('clear_players')}
              className="rounded-2xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 px-5 py-4 text-sm font-bold text-rose-200 transition"
            >
              Nieuwe sessie (wis spelers)
            </button>
          </div>
        )}
      </div>

      {/* Open Answer Grader when in QUESTION_GRADING */}
      {hostState.phase === 'QUESTION_GRADING' && (
        <OpenAnswerGrader hostState={hostState} onNotify={onNotify} />
      )}

      {/* SPIEKBRIEFJE / CHEAT SHEET */}
      {fullQ ? (
        <div className="rounded-2xl border-2 border-emerald-400/45 bg-gradient-to-br from-emerald-950/75 via-festive-evergreen/95 to-black/80 p-4 sm:p-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/20 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                Spiekbriefje (alleen Host)
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-festive-champagne">
                {QUESTION_TYPE_LABELS[fullQ.type]}
              </span>
              {fullQ.category && (
                <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-xs font-semibold text-purple-200">
                  {fullQ.category}
                </span>
              )}
            </div>

            <div className="inline-flex items-center gap-2 text-xs font-medium text-festive-secondary tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-festive-gold" aria-hidden="true" />
                {fullQ.timeLimitSec}s
              </span>
              <span aria-hidden="true">•</span>
              <span className="inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 text-festive-gold" aria-hidden="true" />
                {fullQ.basePoints} pt
              </span>
            </div>
          </div>

          <h3 className="mt-3 font-display text-lg sm:text-xl font-bold text-white leading-snug">
            {fullQ.prompt}
          </h3>

          {/* Type-specific Cheat Sheet Answer Highlights */}
          <div className="mt-4 space-y-2.5">
            {(fullQ.type === 'multiple_choice' || fullQ.type === 'multi_select') &&
              fullQ.options && (
                <div className="grid sm:grid-cols-2 gap-2">
                  {fullQ.options.map((opt, idx) => {
                    const isCorrect = fullQ.correctOptionIds?.includes(opt.id);
                    const letter = String.fromCharCode(65 + idx);
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                          isCorrect
                            ? 'border-emerald-400 bg-emerald-500/25 font-bold text-emerald-100 shadow-sm'
                            : 'border-white/10 bg-black/30 text-festive-champagne/70'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                              isCorrect ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-white'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="truncate">{opt.text}</span>
                        </span>
                        {isCorrect && <Check className="h-5 w-5 shrink-0 text-emerald-300" />}
                      </div>
                    );
                  })}
                </div>
              )}

            {fullQ.type === 'true_false' && (
              <div className="grid grid-cols-2 gap-2">
                {(['WAAR', 'NIET WAAR'] as const).map((label) => {
                  const correctLabel = getTrueFalseCorrectLabel(fullQ);
                  const isCorrect = correctLabel === label;
                  return (
                    <div
                      key={label}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-bold ${
                        isCorrect
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                          : 'border-white/10 bg-black/30 text-festive-champagne/60'
                      }`}
                    >
                      <span>{label}</span>
                      {isCorrect && <Check className="h-5 w-5 text-emerald-300" />}
                    </div>
                  );
                })}
              </div>
            )}

            {fullQ.type === 'open_text' && (
              <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2">
                  Geaccepteerde antwoorden
                </p>
                <div className="flex flex-wrap gap-2">
                  {(fullQ.acceptedAnswers ?? []).length > 0 ? (
                    fullQ.acceptedAnswers!.map((ans, i) => (
                      <span
                        key={`${ans}-${i}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/30 border border-emerald-300/50 px-3 py-1 text-sm font-bold text-emerald-100"
                      >
                        <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                        {ans}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-emerald-200/80">
                      Vrij open antwoord (handmatig beoordelen)
                    </span>
                  )}
                </div>
              </div>
            )}

            {fullQ.type === 'slider' && fullQ.sliderConfig && (
              <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Exact antwoord:
                    </span>
                    <span className="ml-2 text-2xl font-extrabold text-emerald-200">
                      {fullQ.sliderConfig.correctValue}
                      {fullQ.sliderConfig.unit ? ` ${fullQ.sliderConfig.unit}` : ''}
                    </span>
                  </div>
                  <span className="text-xs text-emerald-100/80">
                    Bereik: {fullQ.sliderConfig.min} – {fullQ.sliderConfig.max} (stap{' '}
                    {fullQ.sliderConfig.step}, tolerantie ±{fullQ.sliderConfig.tolerance})
                  </span>
                </div>
              </div>
            )}

            {fullQ.type === 'ranking' && fullQ.rankingItems && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-1">
                  Juiste volgorde (1 → {fullQ.rankingItems.length})
                </p>
                {fullQ.rankingItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/30 px-3 py-1.5 text-sm font-semibold text-emerald-100"
                  >
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-xs font-extrabold text-slate-950">
                      {idx + 1}
                    </span>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            )}

            {fullQ.type === 'word_cloud' && (
              <div className="space-y-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-sm text-emerald-100">
                <div className="flex items-center gap-2">
                  <Cloud className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>
                    <strong>Woordwolk:</strong> Alle ingezonden woorden tellen mee (+
                    {hostState.hostSettings.wordCloudBonusPoints ?? 250} deelnamepunten).
                  </span>
                </div>
                {(() => {
                  const hostWords =
                    hostState.revealData?.wordCloudCounts ?? hostState.liveWordCloudCounts;
                  if (!hostWords || hostWords.length === 0) return null;
                  return (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {hostWords.map((wc) => (
                        <span
                          key={wc.text.toLowerCase()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/35 bg-black/30 px-2.5 py-1 text-xs font-semibold text-emerald-100"
                        >
                          <span className="font-bold">
                            {wc.text}
                            {wc.count > 1 ? ` ×${wc.count}` : ''}
                          </span>
                          {wc.playerNames.length > 0 && (
                            <span className="text-emerald-200/80">
                              ({wc.playerNames.join(', ')})
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {(fullQ.type === 'player_vote' || fullQ.type === 'player_ranking') && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-sm text-emerald-100 space-y-1">
                <p className="inline-flex items-center gap-1.5">
                  {fullQ.type === 'player_vote' ? (
                    <>
                      <Vote className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                      <span>Stem op 1 speler — de groep bepaalt de winnaar!</span>
                    </>
                  ) : (
                    <>
                      <Trophy className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                      <span>Top-3 Speler-rangschikking (#1=3 pt, #2=2 pt, #3=1 pt).</span>
                    </>
                  )}
                </p>
                <p className="text-xs text-emerald-100">
                  Puntenmodus:{' '}
                  <strong>
                    {fullQ.playerVoteConfig?.scoringMode === 'fun_only'
                      ? 'Alleen voor de lol'
                      : fullQ.playerVoteConfig?.scoringMode === 'winner_gets_points'
                        ? 'Meest gestemde speler wint punten'
                        : 'Groepsconsensus (stemmers op winnaar scoren)'}
                  </strong>{' '}
                  • Op jezelf stemmen:{' '}
                  <strong>{fullQ.playerVoteConfig?.allowSelfVote ? 'Ja' : 'Nee'}</strong>
                </p>
              </div>
            )}

            {fullQ.type === 'pin_image' && (
              <div className="rounded-xl border border-emerald-400/45 bg-emerald-500/15 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200">
                  <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Doelpunt op afbeelding
                  </span>
                  {fullQ.pinConfig && (
                    <span className="font-mono font-bold">
                      X: {Math.round(fullQ.pinConfig.targetX * 100)}% • Y:{' '}
                      {Math.round(fullQ.pinConfig.targetY * 100)}% • Straal:{' '}
                      {Math.round(fullQ.pinConfig.radius * 100)}%
                    </span>
                  )}
                </div>
                {fullQ.media?.imageUrl && (
                  <div className="relative inline-block max-w-full overflow-hidden rounded-xl border border-emerald-400/40 bg-black/40">
                    <img
                      src={fullQ.media.imageUrl}
                      alt="Pin voorbeeld"
                      className="block h-auto max-h-56 w-auto max-w-full select-none"
                    />
                    {fullQ.pinConfig && (
                      <>
                        <div
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400 bg-emerald-400/20"
                          style={{
                            left: `${fullQ.pinConfig.targetX * 100}%`,
                            top: `${fullQ.pinConfig.targetY * 100}%`,
                            width: `${Math.max(8, fullQ.pinConfig.radius * 200)}%`,
                            aspectRatio: '1 / 1',
                          }}
                        />
                        <div
                          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-400 shadow"
                          style={{
                            left: `${fullQ.pinConfig.targetX * 100}%`,
                            top: `${fullQ.pinConfig.targetY * 100}%`,
                          }}
                        />
                      </>
                    )}
                    {hostState.phase === 'QUESTION_REVEAL' &&
                      hostState.revealData?.type === 'pin_image' &&
                      hostState.revealData.gradedAnswers.map((ga) => {
                        if (!ga.payload.pin) return null;
                        const clampedX = Math.max(0.06, Math.min(0.94, ga.payload.pin.x));
                        const clampedY = Math.max(0.06, Math.min(0.94, ga.payload.pin.y));
                        return (
                          <div
                            key={ga.playerId}
                            style={{
                              left: `${clampedX * 100}%`,
                              top: `${clampedY * 100}%`,
                            }}
                            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                          >
                            <div className="relative flex items-center justify-center">
                              <AvatarBadge
                                avatar={ga.avatar}
                                size="xs"
                                className={ga.isCorrect ? 'ring-emerald-400' : 'ring-rose-400'}
                              />
                              <span
                                className={`absolute top-full mt-0.5 whitespace-nowrap rounded border border-white/15 bg-black/85 px-1.5 py-0.5 text-[10px] font-bold text-white shadow ${
                                  clampedX < 0.16
                                    ? 'left-0'
                                    : clampedX > 0.84
                                      ? 'right-0'
                                      : 'left-1/2 -translate-x-1/2'
                                }`}
                              >
                                {ga.playerName} (+{ga.pointsAwarded})
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {fullQ.media?.imageUrl && fullQ.type !== 'pin_image' && (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 p-2.5">
                <img
                  src={fullQ.media.imageUrl}
                  alt="Vraag afbeelding"
                  className="h-16 w-24 rounded-lg object-cover border border-white/15"
                />
                <div className="text-xs text-festive-secondary">
                  <p className="font-semibold">Afbeelding gekoppeld</p>
                  {fullQ.media.blurReveal && (
                    <p className="inline-flex items-center gap-1 text-amber-300">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Blur-Reveal actief op TV
                    </p>
                  )}
                </div>
              </div>
            )}

            {fullQ.explanation && (
              <div className="rounded-xl border border-festive-gold/30 bg-festive-gold/10 px-3.5 py-2.5 text-sm text-festive-champagne">
                <span className="inline-flex items-center gap-1.5 font-bold text-festive-gold mr-1">
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                  Weetje / Uitleg:
                </span>
                {fullQ.explanation}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-black/25 p-4 text-center text-sm text-festive-muted">
          Nog geen actieve vraag geselecteerd — het Spiekbriefje verschijnt zodra er een ronde of vraag loopt.
        </div>
      )}

      {/* Quick-SFX Strip */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 px-4 py-3 shadow-glass">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={sfxOpen}
            onClick={() => setSfxOpen((prev) => !prev)}
            className="inline-flex min-h-[36px] items-center gap-2 text-xs sm:text-sm font-bold text-theme-accent hover:text-theme-primary transition"
          >
            <Music className="h-4 w-4" aria-hidden="true" />
            <span>Snelle Soundboard</span>
            <span className="hidden sm:inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-theme-card px-2 py-0.5 text-[11px] font-semibold text-theme-secondary">
              {theme.badgeEmoji} {theme.shortName}
            </span>
            {sfxOpen ? (
              <ChevronUp className="h-4 w-4 text-theme-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-theme-muted" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            aria-pressed={hostState.audioMuted}
            onClick={() =>
              sendAudioCommand({ type: 'music_toggle', muted: !hostState.audioMuted })
            }
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              hostState.audioMuted
                ? 'border-rose-400/50 bg-rose-600/85 text-white'
                : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
            }`}
          >
            {hostState.audioMuted ? (
              <>
                <VolumeX className="h-4 w-4" aria-hidden="true" />
                <span>TV Audio Gedempt</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>TV Audio Aan</span>
              </>
            )}
          </button>
        </div>

        {sfxOpen && (
          <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {soundboardItems.map((item) => (
              <SakugaButton
                key={item.id}
                sakugaPreset="soundboard"
                themeId={hostState.activeTheme ?? themeId}
                appleMode={appleColorMode}
                onClick={() => sendAudioCommand({ type: 'sfx', sfxId: item.id })}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border bg-gradient-to-br ${item.style} px-2.5 py-2 text-xs font-bold text-white shadow-sm hover:brightness-110 transition`}
              >
                <span aria-hidden="true">{item.emoji}</span>
                <span className="truncate">{item.label}</span>
              </SakugaButton>
            ))}
          </div>
        )}
      </section>

      {/* Quick Regie / Jump / Finale Escape Hatch (for non-lobby phases) */}
      {hostState.phase !== 'LOBBY' && (
        <details className="rounded-2xl border border-white/10 bg-black/25 p-3.5">
          <summary className="inline-flex cursor-pointer select-none items-center gap-1.5 text-xs sm:text-sm font-semibold text-festive-secondary hover:text-festive-gold">
            <Zap className="h-4 w-4 text-festive-gold" aria-hidden="true" />
            <span>Snelle regie (Spring naar andere vraag, Finale of Reset)</span>
          </summary>

          <div className="mt-3 space-y-3 pt-3 border-t border-white/10">
            {jumpOptions.length > 0 && (
              <div>
                <label
                  htmlFor={quickJumpSelectId}
                  className="mb-1.5 block text-xs font-semibold text-festive-secondary"
                >
                  Spring naar vraag
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    id={quickJumpSelectId}
                    value={jumpTarget}
                    onChange={(e) => setJumpTarget(e.target.value)}
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-festive-champagne focus:border-festive-gold focus:outline-none"
                  >
                    {jumpOptions.map((opt) => (
                      <option key={opt.key} value={opt.key} className="bg-festive-night">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleJump}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-festive-gold/40 bg-festive-gold/15 hover:bg-festive-gold/25 px-4 py-2 text-sm font-bold text-festive-gold"
                  >
                    <FastForward className="h-4 w-4" aria-hidden="true" />
                    Spring
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {hostState.phase !== 'LEADERBOARD' && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    emitAction('show_leaderboard', (cb) => socket.emit('host:show_leaderboard', cb))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-festive-champagne"
                >
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tussenstand</span>
                  {leaderboardKeyAllowed && <kbd className={KBD_CLASS}>L</kbd>}
                </button>
              )}

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmAction('trigger_finale')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-bold text-amber-200"
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Naar Finale
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmAction('keep_players')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-2 text-xs font-bold text-rose-200"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset naar Lobby
              </button>
            </div>
          </div>
        </details>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          if (action === 'clear_players') {
            emitAction(
              'reset_all',
              (cb) => socket.emit('host:reset_game', { keepPlayers: false }, cb),
              'Quiz volledig gereset.'
            );
          } else if (action === 'keep_players') {
            emitAction(
              'reset_keep',
              (cb) => socket.emit('host:reset_game', { keepPlayers: true }, cb),
              'Terug naar Lobby.'
            );
          } else if (action === 'skip_question') {
            emitAction('skip_question', (cb) => socket.emit('host:skip_question', cb));
          } else if (action === 'trigger_finale') {
            emitAction('trigger_finale', (cb) => socket.emit('host:trigger_finale', cb));
          }
        }}
        title={
          confirmAction === 'clear_players'
            ? 'Nieuwe sessie starten?'
            : confirmAction === 'skip_question'
            ? 'Deze vraag overslaan?'
            : confirmAction === 'trigger_finale'
            ? 'Direct naar de finale?'
            : 'Spel terugzetten naar de Lobby?'
        }
        description={
          confirmAction === 'clear_players'
            ? 'Alle scores, antwoorden en verbonden spelers worden gewist. Spelers moeten opnieuw deelnemen via /play.'
            : confirmAction === 'skip_question'
            ? 'Alle antwoorden die spelers op deze vraag hebben gegeven vervallen en je gaat meteen door.'
            : confirmAction === 'trigger_finale'
            ? 'De overige vragen worden overgeslagen en de quiz gaat meteen door naar de Awards en het Podium.'
            : 'De huidige ronde en scores worden teruggezet naar de Lobby. Deelnemende spelers blijven gekoppeld.'
        }
        confirmLabel={
          confirmAction === 'clear_players'
            ? 'Wis alles & nieuwe sessie'
            : confirmAction === 'skip_question'
            ? 'Ja, sla vraag over'
            : confirmAction === 'trigger_finale'
            ? 'Ja, start finale'
            : 'Ja, reset naar Lobby'
        }
        tone="danger"
        busy={
          busyAction === 'reset_keep' ||
          busyAction === 'reset_all' ||
          busyAction === 'skip_question' ||
          busyAction === 'trigger_finale'
        }
      />
    </div>
  );
}

export default LiveControls;
