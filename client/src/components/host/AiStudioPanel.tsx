import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Dices,
  ExternalLink,
  Layers,
  Lightbulb,
  Loader2,
  PlusCircle,
  Search,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AiDifficulty,
  AiGroundingSource,
  AiModelId,
  AiStatusResponse,
  AiTokenUsage,
  ImportPreviewResult,
  Question,
  QuestionType,
  QuizData,
  Round,
} from '@shared/types';
import { DEFAULT_QUIZ_SETTINGS } from '@shared/types';
import {
  aiGenerateFullQuiz,
  aiGenerateRerollCategories,
  aiSuggestQuestions,
  fetchAiStatus,
} from '../../lib/aiApi';
import {
  AI_MODEL_LABELS,
  QUESTION_TYPE_SHORT_LABELS,
  pluralizeNl,
} from '../../lib/labels';
import { AiSettingsCard } from './AiSettingsCard';

export type AiStudioMode = 'full_quiz' | 'reroll_categories' | 'fill_target';

interface AiStudioPanelProps {
  activeQuiz: QuizData | null;
  initialMode?: AiStudioMode;
  onQuizzesChanged: (selectQuizId?: string) => Promise<void> | void;
  onDone?: (nextTab?: 'rounds' | 'reroll') => void;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

const QUESTION_TYPE_CHIPS: Array<{ id: QuestionType; label: string }> = [
  { id: 'multiple_choice', label: 'Meerkeuze' },
  { id: 'multi_select', label: 'Meerdere goed' },
  { id: 'true_false', label: 'Waar / Niet waar' },
  { id: 'open_text', label: 'Open vraag' },
  { id: 'slider', label: 'Schatvraag' },
  { id: 'ranking', label: 'Volgorde' },
  { id: 'word_cloud', label: 'Woordwolk' },
  { id: 'player_vote', label: 'Stem op speler' },
  { id: 'player_ranking', label: 'Top-3 Spelers' },
];

const QUICK_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Gezellige PubQuiz & 2026 trends',
    prompt:
      'Gezellige Nederlandse PubQuiz voor vrienden en familie met muziek, films, algemene kennis en actuele 2026 trends',
  },
  {
    label: 'Stemvragen & schattingen',
    prompt:
      'Hilarische groepseditie met veel stemvragen ("Wie aan tafel..."), scherpe schatvragen en verrassende trivia',
  },
  {
    label: 'Muziek, eten & wereldweetjes',
    prompt:
      'Popcultuur, Spotify-hits, eten & drinken en verrassende wereldtrivia voor jong en oud',
  },
  {
    label: 'Kerst & Winter-editie',
    prompt:
      'Gezellige Nederlandse Kerst- en winterquiz met kerstfilms, muziek, wintertradities en familiehumor',
  },
];

function summarizeAnswer(q: Question): string {
  if (q.type === 'multiple_choice' || q.type === 'multi_select') {
    const ids = new Set(q.correctOptionIds ?? []);
    const matched = (q.options ?? [])
      .filter((o) => ids.has(o.id))
      .map((o) => o.text);
    return matched.length > 0 ? matched.join(', ') : '—';
  }
  if (q.type === 'true_false') {
    return q.correctOptionIds?.[0] === 'false' ? 'Niet waar' : 'Waar';
  }
  if (q.type === 'open_text') {
    return (q.acceptedAnswers ?? []).join(' | ') || '—';
  }
  if (q.type === 'slider' && q.sliderConfig) {
    return `${q.sliderConfig.correctValue}${q.sliderConfig.unit ? ` ${q.sliderConfig.unit}` : ''} (${q.sliderConfig.min}–${q.sliderConfig.max})`;
  }
  if (q.type === 'ranking' && q.rankingItems) {
    return q.rankingItems
      .map((it, idx) => `${idx + 1}. ${it.text}`)
      .join(' → ');
  }
  if (q.type === 'player_vote' || q.type === 'player_ranking') {
    return `Groepsstemming (${q.playerVoteConfig?.scoringMode ?? 'consensus'})`;
  }
  return 'Woordwolk';
}

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function AiStudioPanel({
  activeQuiz,
  initialMode = 'full_quiz',
  onQuizzesChanged,
  onDone,
  onNotify,
}: AiStudioPanelProps) {
  const [aiStatus, setAiStatus] = useState<AiStatusResponse | null>(null);
  const [mode, setMode] = useState<AiStudioMode>(initialMode);

  // Shared prompt controls
  const [prompt, setPrompt] = useState('');
  const [audience, setAudience] = useState(
    'Vriendengroep, collega’s of familie (mix van leeftijden)'
  );
  const [difficulty, setDifficulty] = useState<AiDifficulty>('gemiddeld');
  const [modelOverride, setModelOverride] =
    useState<AiModelId>('gemini-4-hydrogen');
  const [useSearch, setUseSearch] = useState(false);
  const [allowedTypes, setAllowedTypes] = useState<QuestionType[]>([
    'multiple_choice',
    'multi_select',
    'true_false',
    'open_text',
    'slider',
    'ranking',
    'player_vote',
  ]);

  // Mode-specific controls
  const [roundCount, setRoundCount] = useState(3);
  const [questionsPerRound, setQuestionsPerRound] = useState(4);
  const [includeRerollPool, setIncludeRerollPool] = useState(true);
  const [rerollCategoryCount, setRerollCategoryCount] = useState(4);
  const [rerollQuestionsPerCat, setRerollQuestionsPerCat] = useState(4);
  const [fillTarget, setFillTarget] = useState<string>('round:0');
  const [fillNewCategory, setFillNewCategory] = useState('');
  const [fillCount, setFillCount] = useState(4);

  // Generation & Staging state
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [interactionId, setInteractionId] = useState<string>('');
  const [stagedPreview, setStagedPreview] =
    useState<ImportPreviewResult | null>(null);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(
    new Set()
  );
  const [sources, setSources] = useState<AiGroundingSource[]>([]);
  const [usage, setUsage] = useState<AiTokenUsage>({});
  const [modelUsed, setModelUsed] = useState<string>('');
  const [refineInput, setRefineInput] = useState('');

  const baseId = useId();
  const promptId = `${baseId}-prompt`;
  const difficultyId = `${baseId}-difficulty`;
  const roundCountId = `${baseId}-round-count`;
  const questionsPerRoundId = `${baseId}-questions-per-round`;
  const rerollCatCountId = `${baseId}-reroll-cat-count`;
  const rerollQPerCatId = `${baseId}-reroll-q-per-cat`;
  const fillTargetId = `${baseId}-fill-target`;
  const fillNewCatId = `${baseId}-fill-new-cat`;
  const fillCountId = `${baseId}-fill-count`;
  const audienceId = `${baseId}-audience`;
  const modelId = `${baseId}-model`;
  const searchId = `${baseId}-search`;
  const includeRerollId = `${baseId}-include-reroll`;
  const advRerollCatId = `${baseId}-adv-reroll-cat`;
  const stagedTitleId = `${baseId}-staged-title`;
  const refineId = `${baseId}-refine`;

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    void fetchAiStatus()
      .then((s) => {
        setAiStatus(s);
        setModelOverride(s.defaultModel);
        setUseSearch(s.defaultUseSearchGrounding);
      })
      .catch(() => {});
  }, []);

  const existingPrompts = useMemo(() => {
    if (!activeQuiz) return [];
    const main = activeQuiz.rounds.flatMap((r) =>
      r.questions.map((q) => q.prompt)
    );
    const rr = Object.values(activeQuiz.rerollPool).flatMap((qs) =>
      qs.map((q) => q.prompt)
    );
    return [...main, ...rr];
  }, [activeQuiz]);

  const toggleType = (id: QuestionType) => {
    setAllowedTypes((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((t) => t !== id)
          : prev
        : [...prev, id]
    );
  };

  const selectAllStaged = (preview: ImportPreviewResult) => {
    const ids = new Set<string>();
    preview.rounds.forEach((r) => r.questions.forEach((q) => ids.add(q.id)));
    Object.values(preview.rerollPool).forEach((qs) =>
      qs.forEach((q) => ids.add(q.id))
    );
    setSelectedQuestionIds(ids);
  };

  const toggleStagedQuestion = (qId: string) => {
    setSelectedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const handleGenerate = async (isRefine = false) => {
    if (!isRefine && !prompt.trim()) {
      setErrorMsg(
        'Typ eerst een prompt of kies een van de inspiratie-voorbeelden.'
      );
      return;
    }
    if (isRefine && !refineInput.trim()) return;

    setGenerating(true);
    setErrorMsg(null);

    try {
      if (mode === 'full_quiz') {
        const res = await aiGenerateFullQuiz({
          prompt: prompt.trim() || 'QuizLive PubQuiz',
          audience,
          difficulty,
          roundCount,
          questionsPerRound,
          includeRerollPool,
          rerollCategoryCount,
          rerollQuestionsPerCategory: rerollQuestionsPerCat,
          allowedTypes,
          model: modelOverride,
          useSearchGrounding: useSearch,
          previousInteractionId: isRefine ? interactionId : undefined,
          refineInstruction: isRefine ? refineInput.trim() : undefined,
        });
        setInteractionId(res.interactionId);
        setStagedPreview(res.preview);
        selectAllStaged(res.preview);
        setSources(res.sources);
        setUsage(res.usage);
        setModelUsed(res.modelUsed);
        if (isRefine) setRefineInput('');
        onNotify?.(
          `${res.preview.totalQuestions} ${pluralizeNl(res.preview.totalQuestions, 'quizvraag', 'quizvragen')} en ${res.preview.rerollQuestionsCount} ${pluralizeNl(res.preview.rerollQuestionsCount, 'reroll-vraag', 'reroll-vragen')} gegenereerd.`,
          'success'
        );
      } else if (mode === 'reroll_categories') {
        const res = await aiGenerateRerollCategories({
          prompt: prompt.trim() || 'Leuke verrassende quizcategorieën',
          categoryCount: rerollCategoryCount,
          questionsPerCategory: rerollQuestionsPerCat,
          existingCategories: activeQuiz
            ? Object.keys(activeQuiz.rerollPool)
            : [],
          existingPrompts,
          allowedTypes,
          difficulty,
          audience,
          model: modelOverride,
          useSearchGrounding: useSearch,
          previousInteractionId: isRefine ? interactionId : undefined,
          refineInstruction: isRefine ? refineInput.trim() : undefined,
        });
        const rrCount = Object.values(res.categories).reduce(
          (s, a) => s + a.length,
          0
        );
        const preview: ImportPreviewResult = {
          title: 'Nieuwe AI Reroll-Categorieën',
          rounds: [],
          rerollPool: res.categories,
          warnings: res.warnings,
          totalQuestions: 0,
          rerollQuestionsCount: rrCount,
        };
        setInteractionId(res.interactionId);
        setStagedPreview(preview);
        selectAllStaged(preview);
        setSources(res.sources);
        setUsage(res.usage);
        setModelUsed(res.modelUsed);
        if (isRefine) setRefineInput('');
        const catCount = Object.keys(res.categories).length;
        onNotify?.(
          `${catCount} nieuwe ${pluralizeNl(catCount, 'Reroll-categorie', 'Reroll-categorieën')} klaar voor review.`,
          'success'
        );
      } else {
        // fill_target
        const isReroll =
          fillTarget.startsWith('reroll:') || fillTarget === 'new_reroll';
        let targetTitle = 'Nieuwe Categorie';
        if (fillTarget === 'new_reroll') {
          targetTitle = fillNewCategory.trim() || 'AI Categorie';
        } else if (fillTarget.startsWith('reroll:')) {
          targetTitle = fillTarget.slice('reroll:'.length);
        } else if (fillTarget.startsWith('round:') && activeQuiz) {
          const idx = Number(fillTarget.slice('round:'.length));
          targetTitle = activeQuiz.rounds[idx]?.title || `Ronde ${idx + 1}`;
        }

        const res = await aiSuggestQuestions({
          prompt: prompt.trim() || targetTitle,
          count: fillCount,
          targetTitle,
          targetKind: isReroll ? 'reroll' : 'round',
          existingPrompts,
          allowedTypes,
          difficulty,
          audience,
          model: modelOverride,
          useSearchGrounding: useSearch,
          previousInteractionId: isRefine ? interactionId : undefined,
          refineInstruction: isRefine ? refineInput.trim() : undefined,
        });

        const preview: ImportPreviewResult = isReroll
          ? {
              title: `Aanvulling: ${targetTitle}`,
              rounds: [],
              rerollPool: { [targetTitle]: res.questions },
              warnings: res.warnings,
              totalQuestions: 0,
              rerollQuestionsCount: res.questions.length,
            }
          : {
              title: `Aanvulling: ${targetTitle}`,
              rounds: [
                {
                  id: makeClientId('ai-round'),
                  title: targetTitle,
                  questions: res.questions,
                },
              ],
              rerollPool: {},
              warnings: res.warnings,
              totalQuestions: res.questions.length,
              rerollQuestionsCount: 0,
            };

        setInteractionId(res.interactionId);
        setStagedPreview(preview);
        selectAllStaged(preview);
        setSources(res.sources);
        setUsage(res.usage);
        setModelUsed(res.modelUsed);
        if (isRefine) setRefineInput('');
        onNotify?.(
          `${res.questions.length} nieuwe ${pluralizeNl(res.questions.length, 'vraag', 'vragen')} klaar om toe te voegen.`,
          'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI-generatie mislukt.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const getFilteredPreview = (): ImportPreviewResult | null => {
    if (!stagedPreview) return null;
    const rounds = stagedPreview.rounds
      .map((r) => ({
        ...r,
        questions: r.questions.filter((q) => selectedQuestionIds.has(q.id)),
      }))
      .filter((r) => r.questions.length > 0);
    const rerollPool: Record<string, Question[]> = {};
    for (const [cat, qs] of Object.entries(stagedPreview.rerollPool)) {
      const kept = qs.filter((q) => selectedQuestionIds.has(q.id));
      if (kept.length > 0) rerollPool[cat] = kept;
    }
    return {
      ...stagedPreview,
      rounds,
      rerollPool,
      totalQuestions: rounds.reduce((s, r) => s + r.questions.length, 0),
      rerollQuestionsCount: Object.values(rerollPool).reduce(
        (s, a) => s + a.length,
        0
      ),
    };
  };

  const handleSaveAsNewQuiz = async () => {
    const filtered = getFilteredPreview();
    if (!filtered || filtered.totalQuestions === 0) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const newQuiz: QuizData = {
        id: makeClientId('quiz'),
        title: filtered.title,
        description: `Gegenereerd met Gemini AI (${modelUsed || modelOverride})`,
        createdAt: now,
        updatedAt: now,
        settings: { ...DEFAULT_QUIZ_SETTINGS },
        rounds: filtered.rounds,
        rerollPool: filtered.rerollPool,
      };
      const resp = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newQuiz, activate: true }),
      });
      const created = await resp.json();
      if (!resp.ok) throw new Error(created?.error || 'Opslaan mislukt.');
      await onQuizzesChanged(created.id);
      setStagedPreview(null);
      onNotify?.(
        `Nieuwe AI-quiz "${created.title}" opgeslagen en geactiveerd.`,
        'success'
      );
      onDone?.('rounds');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Opslaan mislukt.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleMergeIntoActive = async () => {
    const filtered = getFilteredPreview();
    if (!filtered || !activeQuiz) return;
    setSaving(true);
    try {
      let mergedRounds: Round[] = [...activeQuiz.rounds];
      if (mode === 'fill_target' && fillTarget.startsWith('round:')) {
        const targetIdx = Number(fillTarget.slice('round:'.length));
        const newQs = filtered.rounds.flatMap((r) => r.questions);
        mergedRounds = mergedRounds.map((r, idx) =>
          idx === targetIdx ? { ...r, questions: [...r.questions, ...newQs] } : r
        );
      } else {
        mergedRounds = [...mergedRounds, ...filtered.rounds];
      }

      const mergedPool: Record<string, Question[]> = {
        ...activeQuiz.rerollPool,
      };
      for (const [cat, qs] of Object.entries(filtered.rerollPool)) {
        mergedPool[cat] = [...(mergedPool[cat] ?? []), ...qs];
      }

      const resp = await fetch(
        `/api/quizzes/${encodeURIComponent(activeQuiz.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...activeQuiz,
            updatedAt: new Date().toISOString(),
            rounds: mergedRounds,
            rerollPool: mergedPool,
          }),
        }
      );
      const saved = await resp.json();
      if (!resp.ok) throw new Error(saved?.error || 'Samenvoegen mislukt.');
      await onQuizzesChanged(saved.id);
      setStagedPreview(null);
      onNotify?.(`AI-vragen toegevoegd aan "${saved.title}".`, 'success');
      const isRerollTarget =
        mode === 'reroll_categories' ||
        (mode === 'fill_target' &&
          (fillTarget.startsWith('reroll:') || fillTarget === 'new_reroll'));
      onDone?.(isRerollTarget ? 'reroll' : 'rounds');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Toevoegen mislukt.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = selectedQuestionIds.size;
  const advancedSummary = `${AI_MODEL_LABELS[modelOverride].title} • ${useSearch ? 'Feitencheck aan' : 'Feitencheck uit'} • ${allowedTypes.length} types`;

  return (
    <div className="space-y-4">
      <AiSettingsCard
        status={aiStatus}
        onStatusChange={(s) => {
          setAiStatus(s);
          setModelOverride(s.defaultModel);
          setUseSearch(s.defaultUseSearchGrounding);
        }}
        onNotify={onNotify}
      />

      {/* Generator Card */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-festive-card p-4 sm:p-5 space-y-4">
        {/* Unified Gold Mode Tabs */}
        <div
          role="tablist"
          aria-label="AI Studio modus"
          className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)] pb-2"
        >
          {(
            [
              {
                id: 'full_quiz' as const,
                label: 'Volledige Quiz maken',
                icon: Wand2,
              },
              {
                id: 'reroll_categories' as const,
                label: 'Reroll-Categorieën verzinnen',
                icon: Dices,
              },
              {
                id: 'fill_target' as const,
                label: 'Ronde / Categorie aanvullen',
                icon: PlusCircle,
              },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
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
                    className="absolute inset-x-2 -bottom-2 h-0.5 rounded-full bg-festive-gold"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Target selector for fill_target */}
        {mode === 'fill_target' && activeQuiz && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/75 p-3 space-y-2">
            <label
              htmlFor={fillTargetId}
              className="block text-xs font-bold uppercase tracking-wider text-festive-gold"
            >
              Waaraan toevoegen?
            </label>
            <select
              id={fillTargetId}
              value={fillTarget}
              onChange={(e) => setFillTarget(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-evergreen px-3 py-2 text-xs sm:text-sm text-festive-champagne focus:border-festive-gold focus:outline-none"
            >
              {activeQuiz.rounds.map((r, i) => (
                <option
                  key={r.id}
                  value={`round:${i}`}
                  className="bg-festive-night"
                >
                  Ronde {i + 1}: {r.title} ({r.questions.length}{' '}
                  {pluralizeNl(r.questions.length, 'vraag', 'vragen')})
                </option>
              ))}
              {Object.keys(activeQuiz.rerollPool).map((cat) => {
                const count = activeQuiz.rerollPool[cat]?.length ?? 0;
                return (
                  <option
                    key={cat}
                    value={`reroll:${cat}`}
                    className="bg-festive-night"
                  >
                    Reroll-categorie: {cat} ({count}{' '}
                    {pluralizeNl(count, 'vraag', 'vragen')})
                  </option>
                );
              })}
              <option value="new_reroll" className="bg-festive-night">
                + Nieuwe Reroll-categorie aanmaken...
              </option>
            </select>
            {fillTarget === 'new_reroll' && (
              <div>
                <label htmlFor={fillNewCatId} className="sr-only">
                  Naam nieuwe Reroll-categorie
                </label>
                <input
                  id={fillNewCatId}
                  type="text"
                  value={fillNewCategory}
                  onChange={(e) => setFillNewCategory(e.target.value)}
                  placeholder="Naam nieuwe Reroll-categorie (bijv. Top 2000 & Hits)"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-evergreen px-3 py-2 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        {/* Prompt input + 3 concise quick chips */}
        <div className="space-y-2">
          <label
            htmlFor={promptId}
            className="block text-xs font-bold uppercase tracking-wider text-festive-gold"
          >
            Jouw AI-Prompt
          </label>
          <textarea
            id={promptId}
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              mode === 'full_quiz'
                ? 'Bijv: Maak een hilarische en verrassende PubQuiz voor 10 personen, met een mix van muziek, films, schatvragen en stemvragen!'
                : mode === 'reroll_categories'
                  ? 'Bijv: Bedenk 4 verrassende reroll-categorieën rond Nederlandse muziek, eten & drinken, 2026 trends en filmklassiekers!'
                  : 'Bijv: Verzin grappige vragen over Nederlandse tv-momenten en sport...'
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3.5 py-2.5 text-sm text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => setPrompt(qp.prompt)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-festive-evergreen px-3 py-1 text-xs font-medium text-festive-secondary transition hover:border-festive-gold/45 hover:bg-festive-pine hover:text-festive-champagne"
              >
                <Sparkles className="h-3 w-3 text-festive-gold" />
                {qp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Core Row: Niveau + Rondes / Aantal vragen */}
        <div className="grid gap-3 sm:grid-cols-3 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/75 p-3">
          <div>
            <label
              htmlFor={difficultyId}
              className="block text-xs font-semibold text-festive-secondary mb-1"
            >
              Niveau
            </label>
            <select
              id={difficultyId}
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as AiDifficulty)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-evergreen px-2.5 py-2 text-xs sm:text-sm text-festive-champagne focus:border-festive-gold focus:outline-none"
            >
              <option value="makkelijk" className="bg-festive-night">
                Makkelijk (voor iedereen)
              </option>
              <option value="gemiddeld" className="bg-festive-night">
                Gemiddeld (leuke mix)
              </option>
              <option value="pittig" className="bg-festive-night">
                Pittig (echte uitdaging)
              </option>
            </select>
          </div>

          {mode === 'full_quiz' && (
            <>
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-festive-secondary mb-1">
                  <label htmlFor={roundCountId}>Rondes</label>
                  <span className="font-mono font-bold tabular-nums text-festive-gold">
                    {roundCount}
                  </span>
                </div>
                <input
                  id={roundCountId}
                  type="range"
                  min={1}
                  max={5}
                  value={roundCount}
                  onChange={(e) => setRoundCount(Number(e.target.value))}
                  className="festive-slider"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-festive-secondary mb-1">
                  <label htmlFor={questionsPerRoundId}>Vragen / ronde</label>
                  <span className="font-mono font-bold tabular-nums text-festive-gold">
                    {questionsPerRound}
                  </span>
                </div>
                <input
                  id={questionsPerRoundId}
                  type="range"
                  min={2}
                  max={8}
                  value={questionsPerRound}
                  onChange={(e) => setQuestionsPerRound(Number(e.target.value))}
                  className="festive-slider"
                />
              </div>
            </>
          )}

          {mode === 'reroll_categories' && (
            <>
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-festive-secondary mb-1">
                  <label htmlFor={rerollCatCountId}>Nieuwe categorieën</label>
                  <span className="font-mono font-bold tabular-nums text-festive-reroll">
                    {rerollCategoryCount}
                  </span>
                </div>
                <input
                  id={rerollCatCountId}
                  type="range"
                  min={1}
                  max={6}
                  value={rerollCategoryCount}
                  onChange={(e) =>
                    setRerollCategoryCount(Number(e.target.value))
                  }
                  className="festive-slider"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-festive-secondary mb-1">
                  <label htmlFor={rerollQPerCatId}>Vragen / categorie</label>
                  <span className="font-mono font-bold tabular-nums text-festive-reroll">
                    {rerollQuestionsPerCat}
                  </span>
                </div>
                <input
                  id={rerollQPerCatId}
                  type="range"
                  min={2}
                  max={6}
                  value={rerollQuestionsPerCat}
                  onChange={(e) =>
                    setRerollQuestionsPerCat(Number(e.target.value))
                  }
                  className="festive-slider"
                />
              </div>
            </>
          )}

          {mode === 'fill_target' && (
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between text-xs font-semibold text-festive-secondary mb-1">
                <label htmlFor={fillCountId}>Aantal vragen</label>
                <span className="font-mono font-bold tabular-nums text-festive-gold">
                  {fillCount}
                </span>
              </div>
              <input
                id={fillCountId}
                type="range"
                min={1}
                max={8}
                value={fillCount}
                onChange={(e) => setFillCount(Number(e.target.value))}
                className="festive-slider"
              />
            </div>
          )}
        </div>

        {/* Progressive Disclosure: Geavanceerde opties */}
        <details className="group rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/60 p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs sm:text-sm font-bold text-festive-champagne select-none">
            <span className="inline-flex items-center gap-1.5">
              <ChevronDown className="h-4 w-4 text-festive-gold transition-transform group-open:rotate-180" />
              Geavanceerde opties
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-festive-card px-2.5 py-0.5 text-xs font-medium text-festive-secondary">
              {advancedSummary}
            </span>
          </summary>

          <div className="mt-4 space-y-4 border-t border-[var(--border-subtle)] pt-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor={audienceId}
                  className="block text-xs font-semibold text-festive-secondary mb-1"
                >
                  Doelgroep
                </label>
                <input
                  id={audienceId}
                  type="text"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-evergreen px-2.5 py-2 text-xs text-festive-champagne focus:border-festive-gold focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={modelId}
                  className="block text-xs font-semibold text-festive-secondary mb-1"
                >
                  Model
                </label>
                <select
                  id={modelId}
                  value={modelOverride}
                  onChange={(e) => setModelOverride(e.target.value as AiModelId)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-evergreen px-2.5 py-2 text-xs text-festive-champagne focus:border-festive-gold focus:outline-none"
                >
                  <option value="gemini-4-hydrogen" className="bg-festive-night">
                    {AI_MODEL_LABELS['gemini-4-hydrogen'].title} —{' '}
                    {AI_MODEL_LABELS['gemini-4-hydrogen'].subtitle}
                  </option>
                  <option value="gemini-4-neon" className="bg-festive-night">
                    {AI_MODEL_LABELS['gemini-4-neon'].title} —{' '}
                    {AI_MODEL_LABELS['gemini-4-neon'].subtitle}
                  </option>
                </select>
              </div>

              <label
                htmlFor={searchId}
                className="flex items-center gap-2 rounded-lg border border-festive-reroll/30 bg-festive-evergreen px-3 py-2 text-xs font-semibold text-festive-champagne cursor-pointer self-end"
              >
                <input
                  id={searchId}
                  type="checkbox"
                  checked={useSearch}
                  onChange={(e) => setUseSearch(e.target.checked)}
                  className="h-4 w-4 accent-sky-400 shrink-0"
                />
                <Search className="h-3.5 w-3.5 text-festive-reroll shrink-0" />
                Google Search Feitencheck (betaalde API)
              </label>
            </div>

            {mode === 'full_quiz' && (
              <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-festive-reroll/25 bg-festive-evergreen/70 p-3">
                <label
                  htmlFor={includeRerollId}
                  className="flex items-center gap-2 text-xs font-semibold text-festive-reroll cursor-pointer"
                >
                  <input
                    id={includeRerollId}
                    type="checkbox"
                    checked={includeRerollPool}
                    onChange={(e) => setIncludeRerollPool(e.target.checked)}
                    className="h-4 w-4 accent-sky-400"
                  />
                  Inclusief Reroll-categorieën genereren
                </label>
                {includeRerollPool && (
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-festive-secondary mb-1">
                      <label htmlFor={advRerollCatId}>
                        Reroll-categorieën (× {rerollQuestionsPerCat} vragen)
                      </label>
                      <span className="font-mono font-bold tabular-nums text-festive-reroll">
                        {rerollCategoryCount}
                      </span>
                    </div>
                    <input
                      id={advRerollCatId}
                      type="range"
                      min={2}
                      max={6}
                      value={rerollCategoryCount}
                      onChange={(e) =>
                        setRerollCategoryCount(Number(e.target.value))
                      }
                      className="festive-slider"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Allowed Question Types */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-festive-secondary">
                Gewenste vraagtypes (mix):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUESTION_TYPE_CHIPS.map((t) => {
                  const active = allowedTypes.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleType(t.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        active
                          ? 'border-festive-gold bg-festive-gold/20 text-festive-gold'
                          : 'border-[var(--border-subtle)] bg-festive-card text-festive-muted hover:text-festive-champagne'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </details>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-100"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerate(false)}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-festive-gold px-6 py-3.5 text-sm sm:text-base font-extrabold text-festive-canvas shadow-lg transition hover:brightness-105 disabled:opacity-55"
        >
          {generating ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Gemini denkt na
              {useSearch ? ' & checkt feiten via Google Search...' : '...'}
            </>
          ) : (
            <>
              <Sparkles className="h-5 w-5" />
              {mode === 'full_quiz'
                ? 'Genereer Complete AI Quiz'
                : mode === 'reroll_categories'
                  ? 'Bedenk Nieuwe Reroll-Categorieën'
                  : 'Genereer Aanvullende Vragen'}
            </>
          )}
        </button>
      </div>

      {/* Interactive Non-Destructive Preview & Refine */}
      {stagedPreview && (
        <div className="rounded-2xl border border-[var(--border-gold)] bg-festive-evergreen p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-festive-gold/40 bg-festive-gold/15 px-2.5 py-0.5 text-xs font-bold text-festive-gold">
                  <Sparkles className="h-3 w-3" />
                  AI Voorstel (nog niet opgeslagen)
                </span>
                {modelUsed && (
                  <span className="rounded-full border border-[var(--border-subtle)] bg-festive-sunken px-2.5 py-0.5 text-xs font-mono text-festive-secondary">
                    {modelUsed}
                  </span>
                )}
                {typeof usage.totalTokens === 'number' && (
                  <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-mono text-emerald-200 tabular-nums">
                    {usage.totalTokens.toLocaleString('nl-NL')} tokens
                  </span>
                )}
              </div>
              <div>
                <label htmlFor={stagedTitleId} className="sr-only">
                  Titel van AI-voorstel
                </label>
                <input
                  id={stagedTitleId}
                  type="text"
                  value={stagedPreview.title}
                  onChange={(e) =>
                    setStagedPreview({
                      ...stagedPreview,
                      title: e.target.value,
                    })
                  }
                  className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-1.5 text-base font-extrabold text-festive-champagne focus:border-festive-gold focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setStagedPreview(null);
                  setInteractionId('');
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2 text-xs font-bold text-festive-secondary transition hover:bg-festive-pine hover:text-festive-champagne"
              >
                <X className="h-3.5 w-3.5" /> Annuleer
              </button>
              {activeQuiz && (
                <button
                  type="button"
                  disabled={saving || selectedCount === 0}
                  onClick={() => void handleMergeIntoActive()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-2 text-xs sm:text-sm font-bold text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-45"
                >
                  <Layers className="h-4 w-4" />
                  Toevoegen aan actieve quiz ({selectedCount})
                </button>
              )}
              {mode === 'full_quiz' && (
                <button
                  type="button"
                  disabled={saving || selectedCount === 0}
                  onClick={() => void handleSaveAsNewQuiz()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-festive-gold px-4 py-2 text-xs sm:text-sm font-extrabold text-festive-canvas transition hover:brightness-105 disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Opslaan als nieuwe quiz
                </button>
              )}
            </div>
          </div>

          {stagedPreview.warnings.length > 0 && (
            <div className="rounded-xl border border-festive-amber/40 bg-amber-950/35 p-3 space-y-1 text-xs text-festive-champagne">
              <div className="flex items-center gap-1.5 font-bold text-festive-gold">
                <AlertTriangle className="h-3.5 w-3.5" />
                Automatische controles ({stagedPreview.warnings.length})
              </div>
              {stagedPreview.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {/* Grounding Sources */}
          {sources.length > 0 && (
            <div className="rounded-xl border border-festive-reroll/30 bg-festive-sunken/70 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-festive-reroll">
                <Search className="h-3.5 w-3.5" />
                Gecontroleerde bronnen (Google Search)
              </div>
              <div className="flex flex-wrap gap-2">
                {sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-festive-reroll/30 bg-festive-card px-2.5 py-1 text-xs text-sky-100 transition hover:bg-festive-reroll/20"
                  >
                    <ExternalLink className="h-3 w-3" />
                    {src.title}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Stateful Follow-up Refinement */}
          {interactionId && (
            <div className="flex flex-col sm:flex-row gap-2 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/80 p-3">
              <label htmlFor={refineId} className="sr-only">
                Verfijn dit AI-voorstel
              </label>
              <input
                id={refineId}
                type="text"
                value={refineInput}
                onChange={(e) => setRefineInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !generating && refineInput.trim()) {
                    void handleGenerate(true);
                  }
                }}
                placeholder="Verfijn dit voorstel (bijv: 'Maak ronde 2 makkelijker en vervang vraag 1 door een schatvraag')"
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-3 py-2 text-xs sm:text-sm text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
              />
              <button
                type="button"
                disabled={generating || !refineInput.trim()}
                onClick={() => void handleGenerate(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-festive-gold px-4 py-2 text-xs font-extrabold text-festive-canvas transition hover:brightness-105 disabled:opacity-45 shrink-0"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Verfijn
              </button>
            </div>
          )}

          {/* Staged Rounds */}
          {stagedPreview.rounds.map((r) => (
            <div
              key={r.id}
              className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3"
            >
              <h4 className="font-display text-sm sm:text-base font-bold text-festive-gold">
                {r.title}
                {r.subtitle && (
                  <span className="ml-2 text-xs font-sans font-normal text-festive-secondary">
                    — {r.subtitle}
                  </span>
                )}
              </h4>
              <div className="space-y-1.5">
                {r.questions.map((q) => {
                  const checked = selectedQuestionIds.has(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`flex items-start gap-3 rounded-xl border p-2.5 cursor-pointer transition ${
                        checked
                          ? 'border-emerald-400/40 bg-emerald-950/25'
                          : 'border-[var(--border-subtle)] bg-festive-card/50 opacity-60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStagedQuestion(q.id)}
                        className="mt-1 h-4 w-4 accent-emerald-400 shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="rounded border border-[var(--border-subtle)] bg-festive-card px-2 py-0.5 text-xs font-bold text-festive-gold">
                            {QUESTION_TYPE_SHORT_LABELS[q.type] ?? q.type}
                          </span>
                          <span className="text-xs text-festive-muted tabular-nums">
                            {q.timeLimitSec}s • {q.basePoints} pt
                          </span>
                        </div>
                        <p className="font-bold text-festive-champagne text-sm">
                          {q.prompt}
                        </p>
                        <p className="mt-0.5 text-emerald-300">
                          Antwoord: {summarizeAnswer(q)}
                        </p>
                        {q.explanation && (
                          <p className="mt-0.5 inline-flex items-start gap-1 text-festive-secondary">
                            <Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5 text-festive-gold" />
                            <span>{q.explanation}</span>
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Staged Reroll Categories */}
          {Object.entries(stagedPreview.rerollPool).map(([cat, qs]) => (
            <div
              key={cat}
              className="space-y-2 rounded-xl border border-festive-reroll/30 bg-festive-sunken/70 p-3"
            >
              <h4 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-festive-reroll">
                <Dices className="h-4 w-4" />
                {cat} ({qs.length})
              </h4>
              <div className="space-y-1.5">
                {qs.map((q) => {
                  const checked = selectedQuestionIds.has(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`flex items-start gap-3 rounded-xl border p-2.5 cursor-pointer transition ${
                        checked
                          ? 'border-festive-reroll/45 bg-festive-card'
                          : 'border-[var(--border-subtle)] bg-festive-card/50 opacity-60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStagedQuestion(q.id)}
                        className="mt-1 h-4 w-4 accent-sky-400 shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <span className="inline-block rounded border border-festive-reroll/35 bg-festive-reroll/15 px-2 py-0.5 text-xs font-bold text-festive-reroll mb-1">
                          {QUESTION_TYPE_SHORT_LABELS[q.type] ?? q.type}
                        </span>
                        <p className="font-bold text-festive-champagne text-sm">
                          {q.prompt}
                        </p>
                        <p className="mt-0.5 text-emerald-300">
                          Antwoord: {summarizeAnswer(q)}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
