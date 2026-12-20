import { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Copy,
  Dices,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Question, QuizData, Round } from '@shared/types';
import { DEFAULT_QUIZ_SETTINGS } from '@shared/types';
import { aiSuggestQuestions } from '../../lib/aiApi';
import {
  QUESTION_TYPE_SHORT_LABELS,
  pluralizeNl,
} from '../../lib/labels';
import { countQuizErrors, validateQuestion } from '../../lib/validation';
import { ConfirmDialog } from '../ui/ModalDialog';
import { QuizSettingsFields } from '../ui/QuizSettingsFields';
import { AiStudioPanel, type AiStudioMode } from './AiStudioPanel';
import { ImportWizard } from './ImportWizard';
import { QuestionForm } from './QuestionForm';

interface QuizEditorProps {
  quizzes: QuizData[];
  activeQuiz: QuizData | null;
  onQuizzesChanged: (selectQuizId?: string) => Promise<void> | void;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

type EditorSubTab = 'rounds' | 'reroll' | 'import' | 'ai';

type PendingDiscardAction =
  | { type: 'select'; quizId: string }
  | { type: 'new' }
  | { type: 'duplicate' };

type DeletedQuestionSnapshot =
  | { kind: 'round'; roundIdx: number; index: number; question: Question }
  | { kind: 'reroll'; category: string; index: number; question: Question };

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createEmptyQuestion(category?: string): Question {
  const optA = makeId('opt');
  const optB = makeId('opt');
  const optC = makeId('opt');
  const optD = makeId('opt');
  return {
    id: makeId('q'),
    type: 'multiple_choice',
    prompt: 'Nieuwe quizvraag',
    category,
    options: [
      { id: optA, text: 'Optie A' },
      { id: optB, text: 'Optie B' },
      { id: optC, text: 'Optie C' },
      { id: optD, text: 'Optie D' },
    ],
    correctOptionIds: [optA],
    timeLimitSec: 25,
    basePoints: 1000,
    explanation: '',
  };
}

function createEmptyMediaSlide(): Question {
  return {
    id: makeId('slide'),
    type: 'media_slide',
    prompt: 'Nieuwe media-slide',
    timeLimitSec: 0,
    basePoints: 0,
    explanation: '',
    media: {},
  };
}

function createStarterQuiz(title: string): QuizData {
  const now = new Date().toISOString();
  return {
    id: makeId('quiz'),
    title,
    description: 'Zelf samengestelde QuizLive quiz',
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_QUIZ_SETTINGS },
    rounds: [
      {
        id: makeId('round'),
        title: 'Ronde 1: Algemene Kennis',
        subtitle: 'Warming-up voor iedereen',
        questions: [createEmptyQuestion()],
      },
    ],
    rerollPool: {
      'Films & Series': [createEmptyQuestion('Films & Series')],
      'Muziek & Hits': [createEmptyQuestion('Muziek & Hits')],
      'Eten & Drinken': [createEmptyQuestion('Eten & Drinken')],
      'Wereld & Trivia': [createEmptyQuestion('Wereld & Trivia')],
    },
  };
}

export function QuizEditor({
  quizzes,
  activeQuiz,
  onQuizzesChanged,
  onNotify,
}: QuizEditorProps) {
  const [subTab, setSubTab] = useState<EditorSubTab>('rounds');
  const [draft, setDraft] = useState<QuizData | null>(activeQuiz);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedRoundIdx, setSelectedRoundIdx] = useState(0);
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState(0);
  const [selectedRerollCat, setSelectedRerollCat] = useState<string>('');
  const [selectedRerollQIdx, setSelectedRerollQIdx] = useState(0);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Safeguard dialogs & undo snapshot
  const [confirmDeleteQuiz, setConfirmDeleteQuiz] = useState(false);
  const [deletingQuiz, setDeletingQuiz] = useState(false);
  const [pendingDeleteRoundIdx, setPendingDeleteRoundIdx] = useState<
    number | null
  >(null);
  const [pendingDeleteRerollCat, setPendingDeleteRerollCat] = useState<
    string | null
  >(null);
  const [pendingDiscard, setPendingDiscard] =
    useState<PendingDiscardAction | null>(null);
  const [deletedSnapshot, setDeletedSnapshot] =
    useState<DeletedQuestionSnapshot | null>(null);

  // AI Studio & Inline AI Suggestions state
  const [aiInitialMode, setAiInitialMode] = useState<AiStudioMode>('full_quiz');
  const [inlineAiTarget, setInlineAiTarget] = useState<
    'round' | 'reroll' | null
  >(null);
  const [inlineAiPrompt, setInlineAiPrompt] = useState('');
  const [inlineAiLoading, setInlineAiLoading] = useState(false);
  const [inlineAiSuggestions, setInlineAiSuggestions] = useState<Question[]>(
    []
  );

  const baseId = useId();
  const activeQuizSelectId = `${baseId}-active-quiz`;
  const quizTitleId = `${baseId}-quiz-title`;
  const roundTitleId = `${baseId}-round-title`;
  const roundSubtitleId = `${baseId}-round-subtitle`;
  const inlineAiRoundId = `${baseId}-inline-ai-round`;
  const newCategoryId = `${baseId}-new-reroll-cat`;
  const inlineAiRerollId = `${baseId}-inline-ai-reroll`;

  // Warn before leaving page with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  // Sync draft when activeQuiz changes from server (unless currently editing unsaved changes to same ID)
  useEffect(() => {
    if (!activeQuiz) return;
    if (!draft || draft.id !== activeQuiz.id || !dirty) {
      setDraft(structuredClone(activeQuiz));
      setDirty(false);
      setDeletedSnapshot(null);
      setSelectedRoundIdx(0);
      setSelectedQuestionIdx(0);
      const firstCat = Object.keys(activeQuiz.rerollPool)[0] ?? '';
      setSelectedRerollCat(firstCat);
      setSelectedRerollQIdx(0);
    }
  }, [activeQuiz]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateDraft = (updater: (prev: QuizData) => QuizData) => {
    setDraft((prev) => {
      if (!prev) return prev;
      setDirty(true);
      return updater(prev);
    });
  };

  const executeSelectActiveQuiz = async (quizId: string) => {
    try {
      const resp = await fetch('/api/quizzes/active', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quizId }),
      });
      if (!resp.ok) throw new Error('Kon actieve quiz niet wisselen.');
      setDirty(false);
      setDeletedSnapshot(null);
      await onQuizzesChanged(quizId);
      onNotify?.('Actieve quiz gewisseld.', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Fout bij wisselen quiz.',
        'error'
      );
    }
  };

  const executeCreateNewQuiz = async () => {
    try {
      const createdPayload = createStarterQuiz(
        `Quiz ${quizzes.length + 1}`
      );
      const resp = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createdPayload),
      });
      const created: QuizData = await resp.json();
      if (!resp.ok) throw new Error('Kon nieuwe quiz niet aanmaken.');
      await executeSelectActiveQuiz(created.id);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Aanmaken mislukt.',
        'error'
      );
    }
  };

  const executeDuplicateQuiz = async () => {
    const source = activeQuiz ?? draft;
    if (!source) return;
    try {
      const now = new Date().toISOString();
      const copyPayload: QuizData = {
        ...structuredClone(source),
        id: makeId('quiz'),
        title: `${source.title} (kopie)`,
        createdAt: now,
        updatedAt: now,
      };
      const resp = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(copyPayload),
      });
      const created: QuizData = await resp.json();
      if (!resp.ok) throw new Error('Dupliceren mislukt.');
      await executeSelectActiveQuiz(created.id);
      onNotify?.(`Kopie "${created.title}" aangemaakt.`, 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Dupliceren mislukt.',
        'error'
      );
    }
  };

  const handleSelectActiveQuiz = (quizId: string) => {
    if (quizId === (activeQuiz?.id ?? draft?.id)) return;
    if (dirty) {
      setPendingDiscard({ type: 'select', quizId });
      return;
    }
    void executeSelectActiveQuiz(quizId);
  };

  const handleCreateNewQuiz = () => {
    if (dirty) {
      setPendingDiscard({ type: 'new' });
      return;
    }
    void executeCreateNewQuiz();
  };

  const handleDuplicateQuiz = () => {
    if (dirty) {
      setPendingDiscard({ type: 'duplicate' });
      return;
    }
    void executeDuplicateQuiz();
  };

  const handleConfirmDiscard = async () => {
    const action = pendingDiscard;
    setPendingDiscard(null);
    if (!action) return;
    if (action.type === 'select') {
      await executeSelectActiveQuiz(action.quizId);
    } else if (action.type === 'new') {
      await executeCreateNewQuiz();
    } else {
      await executeDuplicateQuiz();
    }
  };

  const handleSaveQuiz = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const payload: QuizData = {
        ...draft,
        updatedAt: new Date().toISOString(),
      };
      const resp = await fetch(
        `/api/quizzes/${encodeURIComponent(draft.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const saved = await resp.json();
      if (!resp.ok) throw new Error(saved?.error || 'Opslaan mislukt.');
      setDraft(structuredClone(saved));
      setDirty(false);
      await onQuizzesChanged(saved.id);
      onNotify?.(`Quiz "${saved.title}" opgeslagen.`, 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Opslaan mislukt.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuiz = async () => {
    if (!draft || quizzes.length <= 1) return;
    setDeletingQuiz(true);
    try {
      const resp = await fetch(
        `/api/quizzes/${encodeURIComponent(draft.id)}`,
        {
          method: 'DELETE',
        }
      );
      if (!resp.ok) throw new Error('Verwijderen mislukt.');
      setConfirmDeleteQuiz(false);
      setDirty(false);
      setDeletedSnapshot(null);
      await onQuizzesChanged();
      onNotify?.('Quiz verwijderd.', 'info');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Verwijderen mislukt.',
        'error'
      );
    } finally {
      setDeletingQuiz(false);
    }
  };

  const handleConfirmDeleteRound = () => {
    if (pendingDeleteRoundIdx === null || !draft || draft.rounds.length <= 1) {
      setPendingDeleteRoundIdx(null);
      return;
    }
    const targetIdx = pendingDeleteRoundIdx;
    setPendingDeleteRoundIdx(null);
    updateDraft((p) => ({
      ...p,
      rounds: p.rounds.filter((_, idx) => idx !== targetIdx),
    }));
    setDeletedSnapshot(null);
    setSelectedRoundIdx((prev) =>
      prev >= targetIdx ? Math.max(0, prev - 1) : prev
    );
    setSelectedQuestionIdx(0);
  };

  const handleConfirmDeleteRerollCat = () => {
    if (!pendingDeleteRerollCat || !draft) {
      setPendingDeleteRerollCat(null);
      return;
    }
    const targetCat = pendingDeleteRerollCat;
    setPendingDeleteRerollCat(null);
    updateDraft((p) => {
      const nextPool = { ...p.rerollPool };
      delete nextPool[targetCat];
      return { ...p, rerollPool: nextPool };
    });
    setDeletedSnapshot(null);
    setSelectedRerollCat('');
    setSelectedRerollQIdx(0);
  };

  const handleUndoDeleteQuestion = () => {
    if (!deletedSnapshot) return;
    const snap = deletedSnapshot;
    setDeletedSnapshot(null);

    if (snap.kind === 'round') {
      updateDraft((p) => ({
        ...p,
        rounds: p.rounds.map((r, idx) => {
          if (idx !== snap.roundIdx) return r;
          const next = [...r.questions];
          const insertAt = Math.min(snap.index, next.length);
          next.splice(insertAt, 0, snap.question);
          return { ...r, questions: next };
        }),
      }));
      setSubTab('rounds');
      setSelectedRoundIdx(snap.roundIdx);
      setSelectedQuestionIdx(snap.index);
    } else {
      updateDraft((p) => {
        const existing = p.rerollPool[snap.category] ?? [];
        const next = [...existing];
        const insertAt = Math.min(snap.index, next.length);
        next.splice(insertAt, 0, snap.question);
        return {
          ...p,
          rerollPool: {
            ...p.rerollPool,
            [snap.category]: next,
          },
        };
      });
      setSubTab('reroll');
      setSelectedRerollCat(snap.category);
      setSelectedRerollQIdx(snap.index);
    }
  };

  if (!draft) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-festive-card p-8 text-center text-sm text-festive-secondary">
        Quizgegevens laden...
      </div>
    );
  }

  const rounds = draft.rounds;
  const safeRoundIdx = Math.min(
    selectedRoundIdx,
    Math.max(0, rounds.length - 1)
  );
  const currentRound = rounds[safeRoundIdx] ?? null;
  const roundQuestions = currentRound?.questions ?? [];
  const safeQuestionIdx = Math.min(
    selectedQuestionIdx,
    Math.max(0, roundQuestions.length - 1)
  );
  const currentQuestion = roundQuestions[safeQuestionIdx] ?? null;

  const rerollCategories = Object.keys(draft.rerollPool);
  const safeRerollCat = rerollCategories.includes(selectedRerollCat)
    ? selectedRerollCat
    : rerollCategories[0] ?? '';
  const rerollQuestions = safeRerollCat
    ? draft.rerollPool[safeRerollCat] ?? []
    : [];
  const safeRerollQIdx = Math.min(
    selectedRerollQIdx,
    Math.max(0, rerollQuestions.length - 1)
  );
  const currentRerollQuestion = rerollQuestions[safeRerollQIdx] ?? null;

  const totalRoundQuestions = draft.rounds.reduce(
    (s, r) => s + r.questions.length,
    0
  );
  const totalRerollQuestions = Object.values(draft.rerollPool).reduce(
    (s, arr) => s + arr.length,
    0
  );
  const quizErrorCount = countQuizErrors(draft);

  const allDraftPrompts = [
    ...draft.rounds.flatMap((r) => r.questions.map((q) => q.prompt)),
    ...Object.values(draft.rerollPool).flatMap((qs) =>
      qs.map((q) => q.prompt)
    ),
  ];

  const handleRunInlineSuggest = async (kind: 'round' | 'reroll') => {
    const title =
      kind === 'round'
        ? currentRound?.title || 'Ronde'
        : safeRerollCat || 'Categorie';
    const promptToSend =
      inlineAiPrompt.trim() || `Leuke nieuwe quizvragen passend bij "${title}"`;
    setInlineAiLoading(true);
    try {
      const res = await aiSuggestQuestions({
        prompt: promptToSend,
        count: 3,
        targetTitle: title,
        targetKind: kind,
        existingPrompts: allDraftPrompts,
      });
      setInlineAiSuggestions(res.questions);
      if (res.questions.length === 0) {
        onNotify?.(
          'Geen nieuwe unieke vragen gevonden — probeer een specifiekere prompt.',
          'info'
        );
      } else {
        onNotify?.(
          `${res.questions.length} AI-${pluralizeNl(res.questions.length, 'vraag', 'vragen')} klaar.`,
          'success'
        );
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'AI-suggestie mislukt.',
        'error'
      );
    } finally {
      setInlineAiLoading(false);
    }
  };

  const pendingRoundTitle =
    pendingDeleteRoundIdx !== null
      ? draft.rounds[pendingDeleteRoundIdx]?.title ?? 'deze ronde'
      : '';
  const pendingRoundQuestionCount =
    pendingDeleteRoundIdx !== null
      ? draft.rounds[pendingDeleteRoundIdx]?.questions.length ?? 0
      : 0;
  const pendingRerollCount = pendingDeleteRerollCat
    ? (draft.rerollPool[pendingDeleteRerollCat] ?? []).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Top Quiz Selector & CRUD Bar */}
      <div className="rounded-2xl border border-[var(--border-gold)] bg-festive-evergreen p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <label
              htmlFor={activeQuizSelectId}
              className="text-xs font-bold uppercase tracking-wider text-festive-gold shrink-0"
            >
              Actieve Quiz:
            </label>
            <select
              id={activeQuizSelectId}
              value={activeQuiz?.id ?? draft.id}
              onChange={(e) => handleSelectActiveQuiz(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2 text-sm font-bold text-festive-champagne focus:border-festive-gold focus:outline-none"
            >
              {quizzes.map((q) => {
                const count = q.rounds.reduce(
                  (s, r) => s + r.questions.length,
                  0
                );
                return (
                  <option key={q.id} value={q.id} className="bg-festive-night">
                    {q.title} ({count} {pluralizeNl(count, 'vraag', 'vragen')})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateNewQuiz}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Plus className="h-3.5 w-3.5" /> Nieuw
            </button>
            <button
              type="button"
              onClick={handleDuplicateQuiz}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-festive-card px-3 py-2 text-xs font-bold text-festive-champagne transition hover:bg-festive-pine"
            >
              <Copy className="h-3.5 w-3.5" /> Dupliceer
            </button>

            {quizzes.length > 1 && (
              <button
                type="button"
                onClick={() => setConfirmDeleteQuiz(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" /> Verwijder
              </button>
            )}

            {quizErrorCount > 0 && (
              <span
                title={`${quizErrorCount} ${pluralizeNl(quizErrorCount, 'validatiefout', 'validatiefouten')} in deze quiz`}
                className="inline-flex items-center gap-1 rounded-full border border-festive-amber/50 bg-festive-amber/15 px-2.5 py-1 text-xs font-bold text-festive-gold tabular-nums"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {quizErrorCount} {pluralizeNl(quizErrorCount, 'fout', 'fouten')}
              </span>
            )}

            <button
              type="button"
              disabled={saving || !dirty}
              onClick={() => void handleSaveQuiz()}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
                dirty
                  ? 'bg-festive-gold text-festive-canvas hover:brightness-105'
                  : 'border border-[var(--border-subtle)] bg-festive-sunken text-festive-muted'
              }`}
            >
              <Save className="h-4 w-4" />
              {saving
                ? 'Opslaan...'
                : dirty
                  ? 'Wijzigingen opslaan'
                  : 'Opgeslagen'}
            </button>
          </div>
        </div>

        {/* Unified Sub-navigation */}
        <div
          role="tablist"
          aria-label="Quizbeheer onderdelen"
          className="flex flex-wrap gap-1 border-t border-[var(--border-subtle)] pt-3"
        >
          {(
            [
              {
                id: 'rounds' as const,
                label: `Rondes & Vragen (${totalRoundQuestions})`,
                icon: Pencil,
              },
              {
                id: 'reroll' as const,
                label: `Reroll-Pool (${totalRerollQuestions})`,
                icon: Dices,
              },
              {
                id: 'import' as const,
                label: 'Import Wizard',
                icon: FileSpreadsheet,
              },
              {
                id: 'ai' as const,
                label: 'AI Studio',
                icon: Sparkles,
              },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (tab.id === 'ai') {
                    setAiInitialMode('full_quiz');
                  }
                  setSubTab(tab.id);
                }}
                className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold transition ${
                  active
                    ? 'bg-festive-gold/15 text-festive-gold'
                    : 'text-festive-secondary hover:bg-festive-pine/70 hover:text-festive-champagne'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-festive-gold"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Single-Question Undo Banner */}
      {deletedSnapshot && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-festive-amber/50 bg-festive-card px-4 py-2.5 text-xs sm:text-sm"
        >
          <span className="text-festive-champagne">
            Vraag verwijderd:{' '}
            <strong className="text-festive-gold">
              {deletedSnapshot.question.prompt || '(lege vraag)'}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndoDeleteQuestion}
              className="inline-flex items-center gap-1.5 rounded-lg bg-festive-gold px-3 py-1.5 text-xs font-extrabold text-festive-canvas transition hover:brightness-105"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ongedaan maken
            </button>
            <button
              type="button"
              aria-label="Sluit melding"
              onClick={() => setDeletedSnapshot(null)}
              className="rounded-lg p-1 text-festive-muted transition hover:bg-festive-pine hover:text-festive-champagne"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Import Wizard */}
      {subTab === 'import' && (
        <ImportWizard
          activeQuiz={draft}
          onQuizzesChanged={onQuizzesChanged}
          onDone={() => setSubTab('rounds')}
          onNotify={onNotify}
        />
      )}

      {/* Sub-Tab 4: Gemini AI Studio */}
      {subTab === 'ai' && (
        <AiStudioPanel
          activeQuiz={draft}
          initialMode={aiInitialMode}
          onQuizzesChanged={onQuizzesChanged}
          onDone={(nextTab?: 'rounds' | 'reroll') =>
            setSubTab(nextTab ?? 'rounds')
          }
          onNotify={onNotify}
        />
      )}

      {/* Sub-Tab 1: Rounds & Questions + Quiz Settings */}
      {subTab === 'rounds' && (
        <div className="space-y-4">
          {/* Quiz Title & Default Settings */}
          <details className="rounded-2xl border border-[var(--border-subtle)] bg-festive-card p-4">
            <summary className="cursor-pointer select-none flex items-center gap-2 text-sm font-bold text-festive-gold">
              <Settings className="h-4 w-4" />
              Quiztitel & standaard instellingen ({draft.title})
            </summary>

            <div className="mt-4 space-y-5">
              <div>
                <label
                  htmlFor={quizTitleId}
                  className="block text-xs font-bold uppercase tracking-wider text-festive-secondary mb-1"
                >
                  Quiztitel
                </label>
                <input
                  id={quizTitleId}
                  type="text"
                  value={draft.title}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full max-w-xl rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2 text-sm font-bold text-festive-champagne focus:border-festive-gold focus:outline-none"
                />
              </div>

              <QuizSettingsFields
                settings={draft.settings}
                onChange={(patch) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, ...patch },
                  }))
                }
                mode="default"
                idPrefix="editor"
              />
            </div>
          </details>

          {/* Rounds & Questions 2-Column Split */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left Sidebar: Rounds & Questions List */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-festive-evergreen p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-festive-gold">
                    Rondes
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const newRound: Round = {
                        id: makeId('round'),
                        title: `Ronde ${rounds.length + 1}`,
                        subtitle: '',
                        questions: [createEmptyQuestion()],
                      };
                      updateDraft((p) => ({
                        ...p,
                        rounds: [...p.rounds, newRound],
                      }));
                      setSelectedRoundIdx(rounds.length);
                      setSelectedQuestionIdx(0);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-festive-gold/40 bg-festive-gold/15 px-2.5 py-1 text-xs font-bold text-festive-gold transition hover:bg-festive-gold/25"
                  >
                    <Plus className="h-3.5 w-3.5" /> Ronde
                  </button>
                </div>

                <div className="space-y-1.5">
                  {rounds.map((r, rIdx) => {
                    const active = rIdx === safeRoundIdx;
                    const roundErrorCount = r.questions.reduce(
                      (acc, q) => acc + validateQuestion(q).errors.length,
                      0
                    );
                    const roundWarningCount = r.questions.reduce(
                      (acc, q) => acc + validateQuestion(q).warnings.length,
                      0
                    );
                    return (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 transition ${
                          active
                            ? 'border-festive-gold bg-festive-gold/15 text-festive-champagne'
                            : 'border-[var(--border-subtle)] bg-festive-sunken/70 text-festive-secondary hover:bg-festive-pine/70'
                        }`}
                      >
                        <button
                          type="button"
                          aria-current={active ? 'true' : undefined}
                          onClick={() => {
                            setSelectedRoundIdx(rIdx);
                            setSelectedQuestionIdx(0);
                          }}
                          className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left focus:outline-none"
                        >
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-festive-champagne">
                              {r.title}
                            </p>
                            {(roundErrorCount > 0 || roundWarningCount > 0) && (
                              <span
                                title={
                                  roundErrorCount > 0
                                    ? `${roundErrorCount} ${pluralizeNl(roundErrorCount, 'fout', 'fouten')}`
                                    : `${roundWarningCount} ${pluralizeNl(roundWarningCount, 'waarschuwing', 'waarschuwingen')}`
                                }
                                className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold ${
                                  roundErrorCount > 0
                                    ? 'bg-rose-500/20 text-rose-200'
                                    : 'bg-festive-amber/20 text-festive-gold'
                                }`}
                              >
                                <AlertTriangle className="h-3 w-3" />
                                {roundErrorCount > 0 && roundErrorCount}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-festive-muted tabular-nums">
                            {r.questions.length}{' '}
                            {pluralizeNl(r.questions.length, 'vraag', 'vragen')}
                          </p>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={rIdx === 0}
                            aria-label={`Verplaats ${r.title} omhoog`}
                            onClick={() => {
                              updateDraft((p) => {
                                const next = [...p.rounds];
                                [next[rIdx - 1], next[rIdx]] = [
                                  next[rIdx],
                                  next[rIdx - 1],
                                ];
                                return { ...p, rounds: next };
                              });
                              setSelectedRoundIdx(Math.max(0, rIdx - 1));
                            }}
                            className="rounded p-1.5 text-festive-secondary transition hover:bg-festive-pine hover:text-festive-champagne disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={rIdx === rounds.length - 1}
                            aria-label={`Verplaats ${r.title} omlaag`}
                            onClick={() => {
                              updateDraft((p) => {
                                const next = [...p.rounds];
                                [next[rIdx + 1], next[rIdx]] = [
                                  next[rIdx],
                                  next[rIdx + 1],
                                ];
                                return { ...p, rounds: next };
                              });
                              setSelectedRoundIdx(
                                Math.min(rounds.length - 1, rIdx + 1)
                              );
                            }}
                            className="rounded p-1.5 text-festive-secondary transition hover:bg-festive-pine hover:text-festive-champagne disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          {rounds.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Verwijder ${r.title}`}
                              onClick={() => setPendingDeleteRoundIdx(rIdx)}
                              className="rounded p-1.5 text-rose-300 transition hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected Round Metadata & Question List */}
              {currentRound && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-festive-card p-3.5 space-y-3">
                  <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
                    <div>
                      <label htmlFor={roundTitleId} className="sr-only">
                        Rondetitel
                      </label>
                      <input
                        id={roundTitleId}
                        type="text"
                        value={currentRound.title}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            rounds: p.rounds.map((r, i) =>
                              i === safeRoundIdx
                                ? { ...r, title: e.target.value }
                                : r
                            ),
                          }))
                        }
                        placeholder="Rondetitel"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-sunken px-3 py-1.5 text-sm font-bold text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor={roundSubtitleId} className="sr-only">
                        Ondertitel ronde
                      </label>
                      <input
                        id={roundSubtitleId}
                        type="text"
                        value={currentRound.subtitle ?? ''}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            rounds: p.rounds.map((r, i) =>
                              i === safeRoundIdx
                                ? { ...r, subtitle: e.target.value }
                                : r
                            ),
                          }))
                        }
                        placeholder="Ondertitel (optioneel)"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-sunken px-3 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-festive-secondary">
                      Vragen in deze ronde ({roundQuestions.length})
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-expanded={inlineAiTarget === 'round'}
                        onClick={() => {
                          setInlineAiSuggestions([]);
                          setInlineAiTarget((prev) =>
                            prev === 'round' ? null : 'round'
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-festive-power/45 bg-festive-power/20 px-2.5 py-1 text-xs font-bold text-purple-100 transition hover:bg-festive-power/30"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> AI Suggesties
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const newQ = createEmptyQuestion();
                          updateDraft((p) => ({
                            ...p,
                            rounds: p.rounds.map((r, i) =>
                              i === safeRoundIdx
                                ? { ...r, questions: [...r.questions, newQ] }
                                : r
                            ),
                          }));
                          setSelectedQuestionIdx(roundQuestions.length);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                      >
                        <Plus className="h-3.5 w-3.5" /> Vraag
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const newSlide = createEmptyMediaSlide();
                          updateDraft((p) => ({
                            ...p,
                            rounds: p.rounds.map((r, i) =>
                              i === safeRoundIdx
                                ? { ...r, questions: [...r.questions, newSlide] }
                                : r
                            ),
                          }));
                          setSelectedQuestionIdx(roundQuestions.length);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25"
                      >
                        <Plus className="h-3.5 w-3.5" /> Media-slide
                      </button>
                    </div>
                  </div>

                  {inlineAiTarget === 'round' && (
                    <div className="rounded-xl border border-festive-power/40 bg-festive-sunken/85 p-3 space-y-2.5">
                      <div className="flex gap-2">
                        <label htmlFor={inlineAiRoundId} className="sr-only">
                          Optioneel thema voor AI-suggesties
                        </label>
                        <input
                          id={inlineAiRoundId}
                          type="text"
                          value={inlineAiPrompt}
                          onChange={(e) => setInlineAiPrompt(e.target.value)}
                          placeholder="Optioneel thema (bijv. 'Nederlandse hits & popcultuur')"
                          className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-power focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={inlineAiLoading}
                          onClick={() => void handleRunInlineSuggest('round')}
                          className="inline-flex items-center gap-1 rounded-lg bg-festive-power px-3 py-1.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50 shrink-0"
                        >
                          {inlineAiLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          Stel 3 voor
                        </button>
                      </div>
                      {inlineAiSuggestions.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                updateDraft((p) => ({
                                  ...p,
                                  rounds: p.rounds.map((r, i) =>
                                    i === safeRoundIdx
                                      ? {
                                          ...r,
                                          questions: [
                                            ...r.questions,
                                            ...inlineAiSuggestions,
                                          ],
                                        }
                                      : r
                                  ),
                                }));
                                setInlineAiSuggestions([]);
                                setInlineAiTarget(null);
                                onNotify?.(
                                  'Alle AI-vragen toegevoegd (vergeet niet op Opslaan te klikken).',
                                  'success'
                                );
                              }}
                              className="text-xs font-bold text-emerald-300 hover:underline"
                            >
                              + Alles toevoegen ({inlineAiSuggestions.length})
                            </button>
                          </div>
                          {inlineAiSuggestions.map((sq) => (
                            <div
                              key={sq.id}
                              className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-festive-card p-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-festive-gold">
                                  {QUESTION_TYPE_SHORT_LABELS[sq.type] ??
                                    sq.type}
                                </span>
                                <p className="font-semibold text-festive-champagne">
                                  {sq.prompt}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraft((p) => ({
                                    ...p,
                                    rounds: p.rounds.map((r, i) =>
                                      i === safeRoundIdx
                                        ? {
                                            ...r,
                                            questions: [...r.questions, sq],
                                          }
                                        : r
                                    ),
                                  }));
                                  setInlineAiSuggestions((prev) =>
                                    prev.filter((x) => x.id !== sq.id)
                                  );
                                }}
                                className="shrink-0 rounded border border-emerald-400/40 bg-emerald-500/20 px-2 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/35"
                              >
                                + Voeg toe
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                    {roundQuestions.map((q, qIdx) => {
                      const active = qIdx === safeQuestionIdx;
                      const v = validateQuestion(q);
                      const hasErr = v.errors.length > 0;
                      const hasWarn = v.warnings.length > 0;
                      return (
                        <div
                          key={q.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 transition ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/20 text-festive-champagne'
                              : 'border-[var(--border-subtle)] bg-festive-sunken/70 text-festive-secondary hover:bg-festive-pine/70'
                          }`}
                        >
                          <button
                            type="button"
                            aria-current={active ? 'true' : undefined}
                            onClick={() => setSelectedQuestionIdx(qIdx)}
                            className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left focus:outline-none"
                          >
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-xs sm:text-sm font-semibold text-festive-champagne">
                                <span className="text-festive-gold mr-1.5 tabular-nums">
                                  {qIdx + 1}.
                                </span>
                                {q.prompt || '(lege vraag)'}
                              </p>
                              {(hasErr || hasWarn) && (
                                <AlertTriangle
                                  aria-label={
                                    hasErr
                                      ? v.errors[0]
                                      : v.warnings[0]
                                  }
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    hasErr
                                      ? 'text-rose-300'
                                      : 'text-festive-gold'
                                  }`}
                                />
                              )}
                            </div>
                            <p className="text-xs text-festive-muted tabular-nums">
                              {QUESTION_TYPE_SHORT_LABELS[q.type] ?? q.type} •{' '}
                              {q.timeLimitSec}s
                            </p>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={qIdx === 0}
                              aria-label={`Verplaats vraag ${qIdx + 1} omhoog`}
                              onClick={() => {
                                updateDraft((p) => ({
                                  ...p,
                                  rounds: p.rounds.map((r, i) => {
                                    if (i !== safeRoundIdx) return r;
                                    const next = [...r.questions];
                                    [next[qIdx - 1], next[qIdx]] = [
                                      next[qIdx],
                                      next[qIdx - 1],
                                    ];
                                    return { ...r, questions: next };
                                  }),
                                }));
                                setSelectedQuestionIdx(Math.max(0, qIdx - 1));
                              }}
                              className="rounded p-1.5 text-festive-secondary transition hover:bg-festive-pine hover:text-festive-champagne disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={qIdx === roundQuestions.length - 1}
                              aria-label={`Verplaats vraag ${qIdx + 1} omlaag`}
                              onClick={() => {
                                updateDraft((p) => ({
                                  ...p,
                                  rounds: p.rounds.map((r, i) => {
                                    if (i !== safeRoundIdx) return r;
                                    const next = [...r.questions];
                                    [next[qIdx + 1], next[qIdx]] = [
                                      next[qIdx],
                                      next[qIdx + 1],
                                    ];
                                    return { ...r, questions: next };
                                  }),
                                }));
                                setSelectedQuestionIdx(
                                  Math.min(roundQuestions.length - 1, qIdx + 1)
                                );
                              }}
                              className="rounded p-1.5 text-festive-secondary transition hover:bg-festive-pine hover:text-festive-champagne disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Verwijder vraag ${qIdx + 1}`}
                              onClick={() => {
                                setDeletedSnapshot({
                                  kind: 'round',
                                  roundIdx: safeRoundIdx,
                                  index: qIdx,
                                  question: structuredClone(q),
                                });
                                updateDraft((p) => ({
                                  ...p,
                                  rounds: p.rounds.map((r, i) =>
                                    i === safeRoundIdx
                                      ? {
                                          ...r,
                                          questions: r.questions.filter(
                                            (_, idx) => idx !== qIdx
                                          ),
                                        }
                                      : r
                                  ),
                                }));
                                setSelectedQuestionIdx(Math.max(0, qIdx - 1));
                              }}
                              className="rounded p-1.5 text-rose-300 transition hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Editor Pane */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-festive-evergreen p-4 sm:p-5">
                {currentQuestion ? (
                  <QuestionForm
                    question={currentQuestion}
                    onNotify={onNotify}
                    onChange={(updatedQ) =>
                      updateDraft((p) => ({
                        ...p,
                        rounds: p.rounds.map((r, rI) =>
                          rI === safeRoundIdx
                            ? {
                                ...r,
                                questions: r.questions.map((q, qI) =>
                                  qI === safeQuestionIdx ? updatedQ : q
                                ),
                              }
                            : r
                        ),
                      }))
                    }
                  />
                ) : (
                  <p className="text-center text-sm text-festive-muted py-10">
                    Selecteer of voeg een vraag toe om deze te bewerken.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Reroll-Pool Editor (Ice Cyan festive-reroll accents) */}
      {subTab === 'reroll' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-2xl border border-festive-reroll/30 bg-festive-evergreen p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-2 font-display text-base font-bold text-festive-reroll">
                  <Dices className="h-4 w-4" />
                  Reroll-Categorieën
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setAiInitialMode('reroll_categories');
                    setSubTab('ai');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-festive-reroll/40 bg-festive-reroll/15 px-2.5 py-1 text-xs font-bold text-sky-100 transition hover:bg-festive-reroll/25"
                >
                  <Sparkles className="h-3.5 w-3.5 text-festive-reroll" />
                  AI Categorieën verzinnen
                </button>
              </div>

              <div className="flex gap-2">
                <label htmlFor={newCategoryId} className="sr-only">
                  Nieuwe reroll-categorie naam
                </label>
                <input
                  id={newCategoryId}
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Nieuwe categorie (bijv. Muziek & Hits)"
                  className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2 text-xs sm:text-sm text-festive-champagne placeholder:text-festive-muted focus:border-festive-reroll focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newCategoryName.trim();
                    if (!trimmed) return;
                    if (draft.rerollPool[trimmed]) {
                      onNotify?.('Deze categorie bestaat al.', 'error');
                      return;
                    }
                    updateDraft((p) => ({
                      ...p,
                      rerollPool: {
                        ...p.rerollPool,
                        [trimmed]: [createEmptyQuestion(trimmed)],
                      },
                    }));
                    setSelectedRerollCat(trimmed);
                    setSelectedRerollQIdx(0);
                    setNewCategoryName('');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-festive-reroll px-3 py-2 text-xs font-extrabold text-festive-canvas transition hover:brightness-105 shrink-0"
                >
                  <FolderPlus className="h-4 w-4" />
                  Toevoegen
                </button>
              </div>

              <div className="space-y-1.5">
                {rerollCategories.map((cat) => {
                  const items = draft.rerollPool[cat] ?? [];
                  const count = items.length;
                  const active = cat === safeRerollCat;
                  const errCount = items.reduce(
                    (acc, q) => acc + validateQuestion(q).errors.length,
                    0
                  );
                  return (
                    <div
                      key={cat}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 transition ${
                        active
                          ? 'border-festive-reroll bg-festive-reroll/15 text-festive-champagne'
                          : 'border-[var(--border-subtle)] bg-festive-sunken/70 text-festive-secondary hover:bg-festive-pine/70'
                      }`}
                    >
                      <button
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        onClick={() => {
                          setSelectedRerollCat(cat);
                          setSelectedRerollQIdx(0);
                        }}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left focus:outline-none"
                      >
                        <span className="truncate text-sm font-semibold text-festive-champagne">
                          {cat}
                        </span>
                        <span className="inline-flex items-center gap-1.5 shrink-0">
                          {errCount > 0 && (
                            <AlertTriangle
                              aria-label={`${errCount} ${pluralizeNl(errCount, 'fout', 'fouten')}`}
                              className="h-3.5 w-3.5 text-festive-gold"
                            />
                          )}
                          <span className="rounded-full border border-festive-reroll/35 bg-festive-reroll/15 px-2 py-0.5 text-xs font-bold tabular-nums text-festive-reroll">
                            {count}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Verwijder categorie ${cat}`}
                        onClick={() => setPendingDeleteRerollCat(cat)}
                        className="rounded p-1.5 text-rose-300 transition hover:bg-rose-500/20 shrink-0"
                        title="Verwijder categorie"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {safeRerollCat && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-festive-card p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-festive-reroll truncate">
                    Reservevragen in {safeRerollCat}
                  </h4>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-expanded={inlineAiTarget === 'reroll'}
                      onClick={() => {
                        setInlineAiSuggestions([]);
                        setInlineAiTarget((prev) =>
                          prev === 'reroll' ? null : 'reroll'
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-festive-reroll/40 bg-festive-reroll/15 px-2.5 py-1 text-xs font-bold text-sky-100 transition hover:bg-festive-reroll/25"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-festive-reroll" />{' '}
                      Vul met AI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const newQ = createEmptyQuestion(safeRerollCat);
                        updateDraft((p) => ({
                          ...p,
                          rerollPool: {
                            ...p.rerollPool,
                            [safeRerollCat]: [
                              ...(p.rerollPool[safeRerollCat] ?? []),
                              newQ,
                            ],
                          },
                        }));
                        setSelectedRerollQIdx(rerollQuestions.length);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                    >
                      <Plus className="h-3.5 w-3.5" /> Vraag
                    </button>
                  </div>
                </div>

                {inlineAiTarget === 'reroll' && (
                  <div className="rounded-xl border border-festive-reroll/35 bg-festive-sunken/85 p-3 space-y-2.5">
                    <div className="flex gap-2">
                      <label htmlFor={inlineAiRerollId} className="sr-only">
                        Extra aanwijzing voor AI reservevragen
                      </label>
                      <input
                        id={inlineAiRerollId}
                        type="text"
                        value={inlineAiPrompt}
                        onChange={(e) => setInlineAiPrompt(e.target.value)}
                        placeholder={`Extra aanwijzing voor ${safeRerollCat}...`}
                        className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-reroll focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={inlineAiLoading}
                        onClick={() => void handleRunInlineSuggest('reroll')}
                        className="inline-flex items-center gap-1 rounded-lg bg-festive-reroll px-3 py-1.5 text-xs font-extrabold text-festive-canvas transition hover:brightness-105 disabled:opacity-50 shrink-0"
                      >
                        {inlineAiLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        +3 Vragen
                      </button>
                    </div>
                    {inlineAiSuggestions.length > 0 && (
                      <div className="space-y-1.5">
                        {inlineAiSuggestions.map((sq) => (
                          <div
                            key={sq.id}
                            className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-festive-card p-2 text-xs"
                          >
                            <p className="font-semibold text-festive-champagne min-w-0 flex-1">
                              {sq.prompt}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                updateDraft((p) => ({
                                  ...p,
                                  rerollPool: {
                                    ...p.rerollPool,
                                    [safeRerollCat]: [
                                      ...(p.rerollPool[safeRerollCat] ?? []),
                                      sq,
                                    ],
                                  },
                                }));
                                setInlineAiSuggestions((prev) =>
                                  prev.filter((x) => x.id !== sq.id)
                                );
                              }}
                              className="shrink-0 rounded border border-festive-reroll/40 bg-festive-reroll/20 px-2 py-1 text-xs font-bold text-sky-100 transition hover:bg-festive-reroll/30"
                            >
                              + Voeg toe
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {rerollQuestions.map((q, idx) => {
                    const active = idx === safeRerollQIdx;
                    const v = validateQuestion(q);
                    const hasIssue = v.errors.length > 0 || v.warnings.length > 0;
                    return (
                      <div
                        key={q.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 transition ${
                          active
                            ? 'border-festive-reroll bg-festive-reroll/15 text-festive-champagne'
                            : 'border-[var(--border-subtle)] bg-festive-sunken/70 text-festive-secondary hover:bg-festive-pine/70'
                        }`}
                      >
                        <button
                          type="button"
                          aria-current={active ? 'true' : undefined}
                          onClick={() => setSelectedRerollQIdx(idx)}
                          className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left focus:outline-none"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs sm:text-sm font-medium text-festive-champagne">
                              <span className="text-festive-reroll mr-1.5 tabular-nums">
                                {idx + 1}.
                              </span>
                              {q.prompt || '(lege vraag)'}
                            </span>
                            {hasIssue && (
                              <AlertTriangle
                                aria-label={
                                  v.errors[0] ?? v.warnings[0]
                                }
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  v.errors.length > 0
                                    ? 'text-rose-300'
                                    : 'text-festive-gold'
                                }`}
                              />
                            )}
                          </div>
                          <span className="block text-xs text-festive-muted tabular-nums">
                            {QUESTION_TYPE_SHORT_LABELS[q.type] ?? q.type} •{' '}
                            {q.timeLimitSec}s
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Verwijder reservevraag ${idx + 1}`}
                          onClick={() => {
                            setDeletedSnapshot({
                              kind: 'reroll',
                              category: safeRerollCat,
                              index: idx,
                              question: structuredClone(q),
                            });
                            updateDraft((p) => ({
                              ...p,
                              rerollPool: {
                                ...p.rerollPool,
                                [safeRerollCat]: (
                                  p.rerollPool[safeRerollCat] ?? []
                                ).filter((_, i) => i !== idx),
                              },
                            }));
                            setSelectedRerollQIdx(Math.max(0, idx - 1));
                          }}
                          className="rounded p-1.5 text-rose-300 transition hover:bg-rose-500/20 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-festive-evergreen p-4 sm:p-5">
              {currentRerollQuestion && safeRerollCat ? (
                <QuestionForm
                  question={currentRerollQuestion}
                  onNotify={onNotify}
                  onChange={(updatedQ) =>
                    updateDraft((p) => ({
                      ...p,
                      rerollPool: {
                        ...p.rerollPool,
                        [safeRerollCat]: (
                          p.rerollPool[safeRerollCat] ?? []
                        ).map((q, i) => (i === safeRerollQIdx ? updatedQ : q)),
                      },
                    }))
                  }
                />
              ) : (
                <p className="text-center text-sm text-festive-muted py-10">
                  Kies een categorie of voeg een reservevraag toe.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={pendingDiscard !== null}
        onClose={() => setPendingDiscard(null)}
        onConfirm={() => void handleConfirmDiscard()}
        title="Onopgeslagen wijzigingen verwerpen?"
        description={`Je hebt niet-opgeslagen wijzigingen in "${draft.title}". Als je doorgaat zonder op te slaan, gaan deze wijzigingen verloren.`}
        confirmLabel="Wijzigingen verwerpen"
        tone="warning"
      />

      <ConfirmDialog
        open={confirmDeleteQuiz}
        onClose={() => setConfirmDeleteQuiz(false)}
        onConfirm={() => void handleDeleteQuiz()}
        title="Quiz verwijderen?"
        description={`Weet je zeker dat je "${draft.title}" definitief wilt verwijderen? Dit kan niet ongedaan worden gemaakt.`}
        confirmLabel="Verwijder quiz"
        tone="danger"
        busy={deletingQuiz}
      />

      <ConfirmDialog
        open={pendingDeleteRoundIdx !== null}
        onClose={() => setPendingDeleteRoundIdx(null)}
        onConfirm={handleConfirmDeleteRound}
        title="Ronde verwijderen?"
        description={`Weet je zeker dat je "${pendingRoundTitle}" (${pendingRoundQuestionCount} ${pluralizeNl(pendingRoundQuestionCount, 'vraag', 'vragen')}) wilt verwijderen?`}
        confirmLabel="Verwijder ronde"
        tone="danger"
      />

      <ConfirmDialog
        open={pendingDeleteRerollCat !== null}
        onClose={() => setPendingDeleteRerollCat(null)}
        onConfirm={handleConfirmDeleteRerollCat}
        title="Reroll-categorie verwijderen?"
        description={`Weet je zeker dat je categorie "${pendingDeleteRerollCat ?? ''}" (${pendingRerollCount} ${pluralizeNl(pendingRerollCount, 'vraag', 'vragen')}) wilt verwijderen?`}
        confirmLabel="Verwijder categorie"
        tone="danger"
      />
    </div>
  );
}

export default QuizEditor;
