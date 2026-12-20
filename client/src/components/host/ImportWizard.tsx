import { useId, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Dices,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  PlusCircle,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ImportPreviewResult,
  Question,
  QuizData,
  Round,
} from '@shared/types';
import { DEFAULT_QUIZ_SETTINGS } from '@shared/types';
import { aiImportPdf } from '../../lib/aiApi';
import { QUESTION_TYPE_SHORT_LABELS, pluralizeNl } from '../../lib/labels';

interface ImportWizardProps {
  activeQuiz: QuizData | null;
  onQuizzesChanged: (selectQuizId?: string) => Promise<void> | void;
  onDone?: () => void;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function ImportWizard({
  activeQuiz,
  onQuizzesChanged,
  onDone,
  onNotify,
}: ImportWizardProps) {
  const [uploadingKind, setUploadingKind] = useState<
    'excel' | 'pdf' | 'ai-pdf' | null
  >(null);
  const [savingMode, setSavingMode] = useState<'merge' | 'new' | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);

  const reactId = useId();
  const previewTitleId = `${reactId}-preview-title`;

  const handleUpload = async (
    kind: 'excel' | 'pdf' | 'ai-pdf',
    file: File | null
  ) => {
    if (!file) return;
    setUploadingKind(kind);
    try {
      if (kind === 'ai-pdf') {
        const res = await aiImportPdf(file, file.name.replace(/\.pdf$/i, ''));
        setPreview(res.preview);
        onNotify?.(
          `Gemini AI las ${res.preview.totalQuestions} ${pluralizeNl(res.preview.totalQuestions, 'quizvraag', 'quizvragen')} en ${res.preview.rerollQuestionsCount} ${pluralizeNl(res.preview.rerollQuestionsCount, 'reroll-vraag', 'reroll-vragen')} uit jouw PDF.`,
          'success'
        );
        return;
      }
      const form = new FormData();
      form.append('file', file);
      const endpoint =
        kind === 'excel' ? '/api/import/excel' : '/api/import/pdf';
      const resp = await fetch(endpoint, { method: 'POST', body: form });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Importeren mislukt.');
      }
      setPreview(data as ImportPreviewResult);
      onNotify?.(
        `Bestand ingelezen: ${data.totalQuestions} ${pluralizeNl(data.totalQuestions, 'quizvraag', 'quizvragen')} en ${data.rerollQuestionsCount} ${pluralizeNl(data.rerollQuestionsCount, 'reroll-vraag', 'reroll-vragen')} gevonden.`,
        'success'
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Fout bij importeren.',
        'error'
      );
    } finally {
      setUploadingKind(null);
    }
  };

  const updateRoundTitle = (roundIdx: number, title: string) => {
    if (!preview) return;
    const rounds = preview.rounds.map((r, i) =>
      i === roundIdx ? { ...r, title } : r
    );
    setPreview({ ...preview, rounds });
  };

  const updateQuestion = (
    roundIdx: number,
    qIdx: number,
    patch: Partial<Question>
  ) => {
    if (!preview) return;
    const rounds = preview.rounds.map((round, rI) => {
      if (rI !== roundIdx) return round;
      return {
        ...round,
        questions: round.questions.map((q, qI) =>
          qI === qIdx ? { ...q, ...patch } : q
        ),
      };
    });
    setPreview({ ...preview, rounds });
  };

  const removeQuestion = (roundIdx: number, qIdx: number) => {
    if (!preview) return;
    const rounds = preview.rounds
      .map((round, rI) => {
        if (rI !== roundIdx) return round;
        return {
          ...round,
          questions: round.questions.filter((_, qI) => qI !== qIdx),
        };
      })
      .filter((r) => r.questions.length > 0);
    const totalQuestions = rounds.reduce(
      (sum, r) => sum + r.questions.length,
      0
    );
    setPreview({ ...preview, rounds, totalQuestions });
  };

  const removeRerollQuestion = (category: string, qIdx: number) => {
    if (!preview) return;
    const nextPool = { ...preview.rerollPool };
    nextPool[category] = (nextPool[category] ?? []).filter(
      (_, i) => i !== qIdx
    );
    if (nextPool[category].length === 0) {
      delete nextPool[category];
    }
    const rerollQuestionsCount = Object.values(nextPool).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    setPreview({ ...preview, rerollPool: nextPool, rerollQuestionsCount });
  };

  const handleSaveAsNew = async () => {
    if (!preview) return;
    setSavingMode('new');
    try {
      const now = new Date().toISOString();
      const newQuiz: QuizData = {
        id: makeClientId('quiz'),
        title: preview.title.trim() || 'Geïmporteerde Quiz',
        description: 'Geïmporteerd via Excel/PDF Import Wizard',
        createdAt: now,
        updatedAt: now,
        settings: { ...DEFAULT_QUIZ_SETTINGS },
        rounds: preview.rounds,
        rerollPool: preview.rerollPool,
      };
      const resp = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newQuiz),
      });
      const created: QuizData & { error?: string } = await resp.json();
      if (!resp.ok) {
        throw new Error(created.error || 'Opslaan als nieuwe quiz mislukt.');
      }
      await fetch('/api/quizzes/active', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quizId: created.id }),
      });
      await onQuizzesChanged(created.id);
      setPreview(null);
      onNotify?.(
        `Nieuwe quiz "${created.title}" opgeslagen en geactiveerd.`,
        'success'
      );
      onDone?.();
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Opslaan mislukt.',
        'error'
      );
    } finally {
      setSavingMode(null);
    }
  };

  const handleMergeIntoActive = async () => {
    if (!preview || !activeQuiz) return;
    setSavingMode('merge');
    try {
      const mergedRounds: Round[] = [...activeQuiz.rounds, ...preview.rounds];
      const mergedPool: Record<string, Question[]> = {
        ...activeQuiz.rerollPool,
      };
      for (const [cat, questions] of Object.entries(preview.rerollPool)) {
        mergedPool[cat] = [...(mergedPool[cat] ?? []), ...questions];
      }

      const updatedQuiz: QuizData = {
        ...activeQuiz,
        updatedAt: new Date().toISOString(),
        rounds: mergedRounds,
        rerollPool: mergedPool,
      };

      const resp = await fetch(
        `/api/quizzes/${encodeURIComponent(activeQuiz.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedQuiz),
        }
      );
      const saved: QuizData & { error?: string } = await resp.json();
      if (!resp.ok) {
        throw new Error(saved.error || 'Samenvoegen mislukt.');
      }
      await onQuizzesChanged(saved.id);
      setPreview(null);
      onNotify?.(`Vragen toegevoegd aan "${saved.title}".`, 'success');
      onDone?.();
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Samenvoegen mislukt.',
        'error'
      );
    } finally {
      setSavingMode(null);
    }
  };

  const rerollCategoryCount = preview
    ? Object.keys(preview.rerollPool).length
    : 0;

  return (
    <div className="space-y-5">
      {/* Step 1: Download Template & Upload */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-gold)] bg-festive-card p-4 flex flex-col justify-between gap-4">
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-festive-gold/35 bg-festive-gold/15 text-festive-gold">
              <Download className="h-5 w-5" />
            </span>
            <h3 className="mt-3 font-sans text-base font-bold text-festive-champagne">
              Excel-sjabloon downloaden
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-festive-secondary">
              Bevat voorbeelden voor alle 10 vraagtypes én de 4 Reroll-categorieën in een tweede tabblad.
            </p>
          </div>
          <a
            href="/api/import/template"
            download="QuizLive-Template.xlsx"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-festive-gold px-4 py-2.5 text-xs sm:text-sm font-extrabold text-festive-canvas transition hover:brightness-105"
          >
            <Download className="h-4 w-4 shrink-0" />
            Download Sjabloon (.xlsx)
          </a>
        </div>

        <div className="rounded-2xl border border-emerald-400/30 bg-festive-card p-4 flex flex-col justify-between gap-4">
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <h3 className="mt-3 font-sans text-base font-bold text-festive-champagne">
              Excel of CSV importeren
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-festive-secondary">
              Upload een{' '}
              <span className="rounded bg-festive-sunken px-1.5 py-0.5 font-mono text-xs text-festive-champagne">
                .xlsx
              </span>
              ,{' '}
              <span className="rounded bg-festive-sunken px-1.5 py-0.5 font-mono text-xs text-festive-champagne">
                .xls
              </span>{' '}
              of{' '}
              <span className="rounded bg-festive-sunken px-1.5 py-0.5 font-mono text-xs text-festive-champagne">
                .csv
              </span>
              -bestand met vragen en/of reroll-pool.
            </p>
          </div>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-100 transition hover:bg-emerald-500/25">
            <Upload className="h-4 w-4 shrink-0" />
            {uploadingKind === 'excel'
              ? 'Inlezen...'
              : 'Kies Excel / CSV bestand'}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr-only"
              disabled={uploadingKind !== null}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.target.value = '';
                void handleUpload('excel', f);
              }}
            />
          </label>
        </div>

        <div className="rounded-2xl border border-festive-reroll/30 bg-festive-card p-4 flex flex-col justify-between gap-4">
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-festive-reroll/35 bg-festive-reroll/15 text-festive-reroll">
              <FileText className="h-5 w-5" />
            </span>
            <h3 className="mt-3 font-sans text-base font-bold text-festive-champagne">
              PDF Quiz importeren
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-festive-secondary">
              Herkent automatisch rondes, genummerde vragen, A/B/C/D opties en antwoorden uit een PDF.
            </p>
          </div>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-festive-reroll/45 bg-festive-reroll/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-sky-100 transition hover:bg-festive-reroll/25">
            <Upload className="h-4 w-4 shrink-0" />
            {uploadingKind === 'pdf' ? 'PDF verwerken...' : 'Kies PDF bestand'}
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              disabled={uploadingKind !== null}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.target.value = '';
                void handleUpload('pdf', f);
              }}
            />
          </label>
        </div>

        <div className="rounded-2xl border border-festive-power/35 bg-festive-card p-4 flex flex-col justify-between gap-4">
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-festive-power/40 bg-festive-power/15 text-purple-200">
              <Sparkles className="h-5 w-5" />
            </span>
            <h3 className="mt-3 font-sans text-base font-bold text-festive-champagne">
              Slimme AI-PDF Import
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-festive-secondary">
              Zet zelfs rommelige, gescande of complexe PDF&apos;s via Gemini om naar kant-en-klare quizvragen.
            </p>
          </div>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-festive-power/50 bg-festive-power/20 px-4 py-2.5 text-xs sm:text-sm font-bold text-purple-100 transition hover:bg-festive-power/30">
            <Sparkles className="h-4 w-4 shrink-0" />
            {uploadingKind === 'ai-pdf'
              ? 'AI leest PDF...'
              : 'Upload PDF voor Gemini'}
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              disabled={uploadingKind !== null}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.target.value = '';
                void handleUpload('ai-pdf', f);
              }}
            />
          </label>
        </div>
      </div>

      {/* Step 2: Inspect & Edit Preview */}
      {preview && (
        <div className="rounded-2xl border border-[var(--border-gold)] bg-festive-evergreen p-4 sm:p-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex-1 space-y-2">
              <label
                htmlFor={previewTitleId}
                className="block text-xs font-bold uppercase tracking-wider text-festive-gold"
              >
                Voorbeeldweergave — Quiztitel
              </label>
              <input
                id={previewTitleId}
                type="text"
                value={preview.title}
                onChange={(e) =>
                  setPreview({ ...preview, title: e.target.value })
                }
                className="w-full max-w-xl rounded-xl border border-[var(--border-strong)] bg-festive-sunken px-3.5 py-2 text-base font-bold text-festive-champagne focus:border-festive-gold focus:outline-none"
              />
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-200">
                  {preview.rounds.length}{' '}
                  {pluralizeNl(preview.rounds.length, 'ronde', 'rondes')}
                </span>
                <span className="rounded-full border border-festive-gold/40 bg-festive-gold/15 px-2.5 py-0.5 font-semibold text-festive-gold">
                  {preview.totalQuestions}{' '}
                  {pluralizeNl(preview.totalQuestions, 'quizvraag', 'quizvragen')}
                </span>
                <span className="rounded-full border border-festive-reroll/40 bg-festive-reroll/15 px-2.5 py-0.5 font-semibold text-sky-100">
                  {preview.rerollQuestionsCount}{' '}
                  {pluralizeNl(
                    preview.rerollQuestionsCount,
                    'reroll-vraag',
                    'reroll-vragen'
                  )}{' '}
                  ({rerollCategoryCount}{' '}
                  {pluralizeNl(rerollCategoryCount, 'categorie', 'categorieën')})
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
              {activeQuiz && (
                <button
                  type="button"
                  disabled={
                    savingMode !== null ||
                    (preview.totalQuestions === 0 &&
                      preview.rerollQuestionsCount === 0)
                  }
                  onClick={() => void handleMergeIntoActive()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-sm font-bold text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <Layers className="h-4 w-4" />
                  {savingMode === 'merge'
                    ? 'Samenvoegen...'
                    : 'Voeg toe aan actieve quiz'}
                </button>
              )}

              <button
                type="button"
                disabled={
                  savingMode !== null ||
                  (preview.totalQuestions === 0 &&
                    preview.rerollQuestionsCount === 0)
                }
                onClick={() => void handleSaveAsNew()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-festive-gold px-5 py-2.5 text-sm font-extrabold text-festive-canvas transition hover:brightness-105 disabled:opacity-50"
              >
                <PlusCircle className="h-4 w-4" />
                {savingMode === 'new'
                  ? 'Opslaan...'
                  : 'Opslaan als nieuwe quiz'}
              </button>
            </div>
          </div>

          {/* Warnings */}
          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-festive-amber/45 bg-amber-950/35 p-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-festive-gold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Controleer deze aandachtspunten ({preview.warnings.length})
              </div>
              <ul className="mt-2 list-disc list-inside space-y-1 text-xs text-festive-champagne max-h-40 overflow-y-auto">
                {preview.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Imported Rounds */}
          <div className="space-y-4">
            <h4 className="font-display text-base font-bold text-festive-champagne">
              Hoofdquiz Rondes & Vragen
            </h4>

            {preview.rounds.length === 0 ? (
              <p className="text-xs text-festive-muted">
                Geen hoofdquiz-vragen gevonden in dit bestand.
              </p>
            ) : (
              preview.rounds.map((round, rIdx) => (
                <div
                  key={round.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3.5 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg border border-festive-gold/30 bg-festive-gold/15 px-2.5 py-1 text-xs font-bold text-festive-gold">
                      Ronde {rIdx + 1}
                    </span>
                    <input
                      type="text"
                      aria-label={`Titel van ronde ${rIdx + 1}`}
                      value={round.title}
                      onChange={(e) => updateRoundTitle(rIdx, e.target.value)}
                      className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-evergreen px-3 py-1.5 text-sm font-bold text-festive-champagne focus:border-festive-gold focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    {round.questions.map((q, qIdx) => (
                      <div
                        key={q.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-festive-card p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-festive-gold">
                              #{qIdx + 1}
                            </span>
                            <span className="rounded-full border border-[var(--border-subtle)] bg-festive-evergreen px-2.5 py-0.5 font-semibold text-festive-champagne">
                              {QUESTION_TYPE_SHORT_LABELS[q.type] ?? q.type}
                            </span>
                            <span className="text-festive-muted tabular-nums">
                              {q.timeLimitSec}s • {q.basePoints} pt
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeQuestion(rIdx, qIdx)}
                            aria-label={`Verwijder vraag ${qIdx + 1} uit ${round.title}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Verwijder
                          </button>
                        </div>

                        <input
                          type="text"
                          aria-label={`Vraagtekst van vraag ${qIdx + 1} in ${round.title}`}
                          value={q.prompt}
                          onChange={(e) =>
                            updateQuestion(rIdx, qIdx, {
                              prompt: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-sunken px-3 py-1.5 text-sm text-festive-champagne focus:border-festive-gold focus:outline-none"
                        />

                        {q.options && q.options.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {q.options.map((opt) => {
                              const isCorrect = q.correctOptionIds?.includes(
                                opt.id
                              );
                              return (
                                <span
                                  key={opt.id}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs ${
                                    isCorrect
                                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-100 font-bold'
                                      : 'border border-[var(--border-subtle)] bg-festive-sunken text-festive-secondary'
                                  }`}
                                >
                                  {isCorrect && (
                                    <CheckCircle2 className="h-3 w-3 text-emerald-300" />
                                  )}
                                  {opt.text}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        {q.type === 'open_text' && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-emerald-300">
                              Antwoorden (komma):
                            </span>
                            <input
                              type="text"
                              aria-label={`Geaccepteerde antwoorden voor vraag ${qIdx + 1}`}
                              value={(q.acceptedAnswers ?? []).join(', ')}
                              onChange={(e) =>
                                updateQuestion(rIdx, qIdx, {
                                  acceptedAnswers: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder="bijv. Amsterdam, Mokum"
                              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-sunken px-2.5 py-1 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Imported Reroll Categories */}
          {Object.keys(preview.rerollPool).length > 0 && (
            <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
              <h4 className="inline-flex items-center gap-2 font-display text-base font-bold text-festive-reroll">
                <Dices className="h-4 w-4" />
                Geïmporteerde Reroll-Categorieën
              </h4>
              <div className="grid gap-3 md:grid-cols-2">
                {Object.entries(preview.rerollPool).map(([category, items]) => (
                  <div
                    key={category}
                    className="rounded-xl border border-festive-reroll/30 bg-festive-sunken/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-festive-champagne truncate">
                        {category}
                      </span>
                      <span className="rounded-full border border-festive-reroll/35 bg-festive-reroll/15 px-2.5 py-0.5 text-xs font-bold text-festive-reroll shrink-0">
                        {items.length}{' '}
                        {pluralizeNl(items.length, 'vraag', 'vragen')}
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {items.map((item, idx) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs text-festive-secondary"
                        >
                          <span className="truncate">{item.prompt}</span>
                          <button
                            type="button"
                            onClick={() => removeRerollQuestion(category, idx)}
                            aria-label={`Verwijder "${item.prompt}" uit ${category}`}
                            title="Verwijder uit import"
                            className="rounded p-1 text-rose-300 transition hover:bg-rose-500/20 hover:text-rose-200 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ImportWizard;
