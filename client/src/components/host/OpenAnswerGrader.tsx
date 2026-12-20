import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { AiOpenAnswerJudgment, HostGameState } from '@shared/types';
import { socket } from '../../socket';
import { aiGradeOpenAnswers, fetchAiStatus } from '../../lib/aiApi';
import { AvatarBadge } from '../festive/AvatarBadge';
import { ConfirmDialog } from '../ui/ModalDialog';

interface OpenAnswerGraderProps {
  hostState: HostGameState;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

export function OpenAnswerGrader({ hostState, onNotify }: OpenAnswerGraderProps) {
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const [applyingAll, setApplyingAll] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [confirmUngradedOpen, setConfirmUngradedOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiJudgments, setAiJudgments] = useState<Record<string, AiOpenAnswerJudgment>>({});
  const autoCheckedQRef = useRef<string | null>(null);

  const answers = hostState.openAnswersToGrade ?? [];
  const acceptedAnswers = hostState.fullQuestion?.acceptedAnswers ?? [];
  const gradedCount = answers.filter((a) => a.isCorrect !== null).length;
  const ungradedCount = answers.filter((a) => a.isCorrect === null).length;

  const handleRequestAiAdvice = useCallback(async () => {
    if (!hostState.fullQuestion || answers.length === 0) return;
    setAiLoading(true);
    try {
      const res = await aiGradeOpenAnswers({
        questionPrompt: hostState.fullQuestion.prompt,
        acceptedAnswers,
        answers: answers.map((a) => ({
          playerId: a.playerId,
          playerName: a.playerName,
          text: a.payload.text?.trim() || '',
        })),
      });
      const map: Record<string, AiOpenAnswerJudgment> = {};
      for (const j of res.judgments) {
        map[j.playerId] = j;
      }
      setAiJudgments(map);
      onNotify?.(`AI-nakijkvoorstel ontvangen (${res.judgments.length} antwoorden).`, 'info');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Kon AI-nakijkvoorstel niet ophalen.',
        'error'
      );
    } finally {
      setAiLoading(false);
    }
  }, [hostState.fullQuestion, acceptedAnswers, answers, onNotify]);

  useEffect(() => {
    const qId = hostState.fullQuestion?.id ?? null;
    if (!qId || answers.length === 0 || autoCheckedQRef.current === qId) return;
    autoCheckedQRef.current = qId;
    setAiJudgments({});
    void fetchAiStatus()
      .then((status) => {
        if (status.configured && status.autoGradeOpenAnswers) {
          void handleRequestAiAdvice();
        }
      })
      .catch(() => {});
  }, [hostState.fullQuestion?.id, answers.length, handleRequestAiAdvice]);

  const handleApplyAllAi = async () => {
    const entries = Object.values(aiJudgments);
    if (entries.length === 0 || applyingAll) return;
    setApplyingAll(true);
    try {
      const results = await Promise.all(
        entries.map(
          (j) =>
            new Promise<{ ok: boolean; error?: string }>((resolve) => {
              socket.emit(
                'host:grade_open_answer',
                {
                  playerId: j.playerId,
                  isCorrect: j.recommendedCorrect,
                },
                (res) => resolve(res ?? { ok: false, error: 'Geen reactie van server.' })
              );
            })
        )
      );
      const failed = results.filter((r) => !r.ok);
      if (failed.length > 0) {
        onNotify?.(
          failed[0]?.error || `${failed.length} AI-voorstellen konden niet worden toegepast.`,
          'error'
        );
      } else {
        onNotify?.('Alle AI-voorstellen toegepast — je kunt nog handmatig aanpassen!', 'success');
      }
    } finally {
      setApplyingAll(false);
    }
  };

  const handleGrade = (playerId: string, isCorrect: boolean) => {
    setBusyPlayerId(playerId);
    socket.emit('host:grade_open_answer', { playerId, isCorrect }, (res) => {
      setBusyPlayerId(null);
      if (!res?.ok) {
        onNotify?.(res?.error || 'Kon antwoord niet beoordelen.', 'error');
      }
    });
  };

  const executeFinishGrading = () => {
    setFinishing(true);
    socket.emit('host:finish_grading', (res) => {
      setFinishing(false);
      setConfirmUngradedOpen(false);
      if (!res?.ok) {
        onNotify?.(res?.error || 'Kon beoordeling niet afronden.', 'error');
      }
    });
  };

  const handleFinishClick = () => {
    if (ungradedCount > 0) {
      setConfirmUngradedOpen(true);
      return;
    }
    executeFinishGrading();
  };

  return (
    <div className="rounded-2xl border border-amber-400/40 bg-festive-evergreen/90 p-4 sm:p-5 shadow-glow">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h3 className="inline-flex items-center gap-2 font-display text-lg sm:text-xl font-bold text-festive-gold">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            <span>Open antwoorden nakijken</span>
          </h3>
          <p className="mt-0.5 text-xs sm:text-sm text-festive-secondary tabular-nums">
            Beoordeel per speler met Goed of Fout ({gradedCount}/{answers.length} beoordeeld)
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          {answers.length > 0 && (
            <button
              type="button"
              onClick={() => void handleRequestAiAdvice()}
              disabled={aiLoading || applyingAll}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-purple-400/50 bg-purple-500/20 hover:bg-purple-500/35 disabled:opacity-60 px-4 py-2.5 text-xs sm:text-sm font-bold text-purple-100 transition"
            >
              {aiLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Bot className="h-4 w-4" aria-hidden="true" />
              )}
              <span>AI Nakijkvoorstel</span>
            </button>
          )}
          {Object.keys(aiJudgments).length > 0 && (
            <button
              type="button"
              onClick={() => void handleApplyAllAi()}
              disabled={applyingAll || finishing}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-festive-gold/50 bg-festive-gold/20 hover:bg-festive-gold/30 disabled:opacity-60 px-4 py-2.5 text-xs sm:text-sm font-bold text-festive-gold transition"
            >
              {applyingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{applyingAll ? 'Toepassen...' : 'Neem voorstellen over'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleFinishClick}
            disabled={finishing || applyingAll}
            className={`w-full sm:w-auto inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl active:scale-[0.98] disabled:opacity-60 px-5 py-2.5 text-sm sm:text-base font-bold shadow-lg transition ${
              ungradedCount > 0
                ? 'bg-festive-amber hover:brightness-105 text-festive-canvas'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>
              {finishing
                ? 'Bezig met onthullen...'
                : ungradedCount > 0
                  ? `Bevestig & Onthul (${ungradedCount} onbeoordeeld)`
                  : 'Bevestig & Onthul Antwoord'}
            </span>
          </button>
        </div>
      </div>

      {acceptedAnswers.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            Geaccepteerde antwoorden:
          </span>
          {acceptedAnswers.map((ans, idx) => (
            <span
              key={`${ans}-${idx}`}
              className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-xs font-semibold text-emerald-200"
            >
              {ans}
            </span>
          ))}
        </div>
      )}

      {answers.length === 0 ? (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/25 p-4 text-center text-sm text-festive-secondary">
          Geen open antwoorden ontvangen voor deze vraag. Klik op bevestigen om door te gaan.
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          {answers.map((entry) => {
            const submittedText = entry.payload.text?.trim() || '(leeg antwoord)';
            const isBusy = busyPlayerId === entry.playerId || applyingAll;

            return (
              <div
                key={entry.playerId}
                className={`rounded-xl border p-3.5 transition ${
                  entry.isCorrect === true
                    ? 'border-emerald-400/60 bg-emerald-950/35'
                    : entry.isCorrect === false
                      ? 'border-rose-400/50 bg-rose-950/30'
                      : 'border-white/15 bg-black/30'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AvatarBadge avatar={entry.avatar} size="sm" />
                      <span className="font-semibold text-festive-champagne">
                        {entry.playerName}
                      </span>
                      {entry.autoMatched && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-xs font-semibold text-emerald-200">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Auto-match
                        </span>
                      )}
                      {entry.isCorrect === true && (
                        <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-xs font-bold text-emerald-200">
                          Goed gekeurd
                        </span>
                      )}
                      {entry.isCorrect === false && (
                        <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-xs font-bold text-rose-200">
                          Fout gerekend
                        </span>
                      )}
                    </div>

                    <p className="mt-2 rounded-lg bg-black/35 px-3 py-2 text-base sm:text-lg font-bold text-white break-words">
                      “{submittedText}”
                    </p>
                    {aiJudgments[entry.playerId] && (
                      <div
                        className={`mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                          aiJudgments[entry.playerId].recommendedCorrect
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                        }`}
                      >
                        <Bot className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="font-extrabold">
                          AI: {aiJudgments[entry.playerId].recommendedCorrect ? 'Goed' : 'Fout'} (
                          {aiJudgments[entry.playerId].confidence}%)
                        </span>
                        <span>— {aiJudgments[entry.playerId].reason}</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:w-56 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={entry.isCorrect === true}
                      aria-label={`Keur antwoord van ${entry.playerName} goed`}
                      onClick={() => handleGrade(entry.playerId, true)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-sm sm:text-base font-bold transition min-h-[48px] ${
                        entry.isCorrect === true
                          ? 'bg-emerald-500 text-slate-950 shadow-lg ring-2 ring-emerald-300'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 hover:bg-emerald-500/35'
                      }`}
                    >
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                      <span>Goed</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={entry.isCorrect === false}
                      aria-label={`Reken antwoord van ${entry.playerName} fout`}
                      onClick={() => handleGrade(entry.playerId, false)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-sm sm:text-base font-bold transition min-h-[48px] ${
                        entry.isCorrect === false
                          ? 'bg-rose-500 text-white shadow-lg ring-2 ring-rose-300'
                          : 'bg-rose-500/20 text-rose-200 border border-rose-400/40 hover:bg-rose-500/35'
                      }`}
                    >
                      <XCircle className="h-5 w-5" aria-hidden="true" />
                      <span>Fout</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmUngradedOpen}
        onClose={() => setConfirmUngradedOpen(false)}
        onConfirm={executeFinishGrading}
        title="Onbeoordeelde antwoorden afronden?"
        description={`Er ${
          ungradedCount === 1
            ? 'is nog 1 antwoord niet beoordeeld'
            : `zijn nog ${ungradedCount} antwoorden niet beoordeeld`
        }. Niet-beoordeelde antwoorden tellen bij onthulling mee als 0 punten (fout).`}
        confirmLabel="Ja, rond af & onthul"
        cancelLabel="Terug naar nakijken"
        tone="warning"
        busy={finishing}
      />
    </div>
  );
}

export default OpenAnswerGrader;
