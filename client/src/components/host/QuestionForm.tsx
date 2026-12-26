import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Cloud,
  Crosshair,
  Eye,
  Globe,
  Home,
  Image as ImageIcon,
  Loader2,
  Music,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AiRewriteAction,
  Question,
  QuestionOption,
  QuestionType,
} from '@shared/types';
import { aiRewriteQuestion } from '../../lib/aiApi';
import { QUESTION_TYPE_LABELS } from '../../lib/labels';
import { resolveEmbedUrl } from '../../lib/mediaEmbed';
import { validateQuestion } from '../../lib/validation';
import { ModalDialog } from '../ui/ModalDialog';

interface QuestionFormProps {
  question: Question;
  onChange: (updated: Question) => void;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

const QUESTION_TYPE_OPTIONS = (
  Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]
).map((value) => ({
  value,
  label: QUESTION_TYPE_LABELS[value],
}));

function createOption(idx: number, text = ''): QuestionOption {
  return {
    id: `opt-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    text,
  };
}

export function normalizeQuestionForType(
  q: Question,
  nextType: QuestionType
): Question {
  const base: Question = { ...q, type: nextType };

  if (nextType === 'multiple_choice' || nextType === 'multi_select') {
    const options =
      base.options && base.options.length >= 2
        ? base.options
        : [
            createOption(1, 'Optie A'),
            createOption(2, 'Optie B'),
            createOption(3, 'Optie C'),
            createOption(4, 'Optie D'),
          ];
    const validIds = new Set(options.map((o) => o.id));
    let correctOptionIds = (base.correctOptionIds ?? []).filter((id) =>
      validIds.has(id)
    );
    if (correctOptionIds.length === 0) {
      correctOptionIds = [options[0].id];
    } else if (nextType === 'multiple_choice' && correctOptionIds.length > 1) {
      correctOptionIds = [correctOptionIds[0]];
    }
    return { ...base, options, correctOptionIds };
  }

  if (nextType === 'true_false') {
    const options: QuestionOption[] = [
      { id: 'true', text: 'Waar' },
      { id: 'false', text: 'Niet waar' },
    ];
    const current = base.correctOptionIds?.[0];
    const correctOptionIds = current === 'false' ? ['false'] : ['true'];
    return { ...base, options, correctOptionIds };
  }

  if (nextType === 'open_text') {
    const acceptedAnswers =
      base.acceptedAnswers && base.acceptedAnswers.length > 0
        ? base.acceptedAnswers
        : [''];
    return { ...base, acceptedAnswers };
  }

  if (nextType === 'slider') {
    const sliderConfig = base.sliderConfig ?? {
      min: 1900,
      max: 2025,
      step: 1,
      correctValue: 1984,
      tolerance: 5,
      unit: '',
    };
    return { ...base, sliderConfig };
  }

  if (nextType === 'ranking') {
    const rankingItems =
      base.rankingItems && base.rankingItems.length >= 2
        ? base.rankingItems
        : [
            createOption(1, 'Eerste item'),
            createOption(2, 'Tweede item'),
            createOption(3, 'Derde item'),
            createOption(4, 'Vierde item'),
          ];
    return {
      ...base,
      rankingItems,
      correctOptionIds: rankingItems.map((i) => i.id),
    };
  }

  if (nextType === 'pin_image') {
    const pinConfig = base.pinConfig ?? {
      targetX: 0.5,
      targetY: 0.5,
      radius: 0.09,
    };
    const media = {
      ...base.media,
      imageUrl: base.media?.imageUrl || '/assets/kerst-wereldkaart.svg',
    };
    return { ...base, pinConfig, media };
  }

  if (nextType === 'player_vote' || nextType === 'player_ranking') {
    const playerVoteConfig = base.playerVoteConfig ?? {
      scoringMode: 'consensus',
      allowSelfVote: false,
    };
    return { ...base, playerVoteConfig };
  }

  if (nextType === 'media_slide') {
    return { ...base, timeLimitSec: 0, basePoints: 0, media: base.media ?? {} };
  }

  return base;
}

export function QuestionForm({
  question,
  onChange,
  onNotify,
}: QuestionFormProps) {
  const [uploadingField, setUploadingField] = useState<
    'image' | 'audio' | 'video' | null
  >(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiCustomInstr, setAiCustomInstr] = useState('');
  const [aiTargetType, setAiTargetType] =
    useState<QuestionType>('multiple_choice');
  const [previousSnapshot, setPreviousSnapshot] = useState<Question | null>(
    null
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewVideoUrl = previewOpen ? question.media?.videoUrl : undefined;

  useEffect(() => {
    const el = previewVideoRef.current;
    return () => {
      if (!el) return;
      el.pause();
      el.removeAttribute('src');
      el.load();
    };
  }, [previewVideoUrl]);
  const imageRef = useRef<HTMLImageElement | null>(null);

  const baseId = useId();
  const typeId = `${baseId}-type`;
  const timeId = `${baseId}-time`;
  const pointsId = `${baseId}-points`;
  const promptId = `${baseId}-prompt`;
  const explanationId = `${baseId}-explanation`;
  const aiTargetTypeId = `${baseId}-ai-target-type`;
  const aiCustomId = `${baseId}-ai-custom`;
  const voteModeId = `${baseId}-vote-mode`;
  const selfVoteId = `${baseId}-self-vote`;
  const pinXId = `${baseId}-pin-x`;
  const pinYId = `${baseId}-pin-y`;
  const pinRadiusId = `${baseId}-pin-radius`;
  const imageUrlId = `${baseId}-image-url`;
  const blurRevealId = `${baseId}-blur-reveal`;
  const audioUrlId = `${baseId}-audio-url`;

  const validation = validateQuestion(question);
  const promptEmpty = !question.prompt || !question.prompt.trim();
  const sliderHasError =
    question.type === 'slider' &&
    (!question.sliderConfig ||
      question.sliderConfig.min >= question.sliderConfig.max ||
      question.sliderConfig.step <= 0 ||
      question.sliderConfig.correctValue < question.sliderConfig.min ||
      question.sliderConfig.correctValue > question.sliderConfig.max ||
      question.sliderConfig.tolerance < 0);
  const pinMissingImage =
    question.type === 'pin_image' && !question.media?.imageUrl?.trim();

  const handleAiRewrite = async (action: AiRewriteAction) => {
    setAiBusy(true);
    try {
      const snapshot = structuredClone(question);
      const res = await aiRewriteQuestion({
        question,
        action,
        targetType: action === 'change_type' ? aiTargetType : undefined,
        customInstruction: aiCustomInstr.trim() || undefined,
      });
      setPreviousSnapshot(snapshot);
      onChange(res.question);
      onNotify?.('Vraag verbeterd door Gemini AI.', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'AI herschrijven mislukt.',
        'error'
      );
    } finally {
      setAiBusy(false);
    }
  };

  const handleUploadMedia = async (
    field: 'image' | 'audio' | 'video',
    file: File | null
  ) => {
    if (!file) return;
    setUploadingField(field);
    try {
      const form = new FormData();
      form.append('file', file);
      const resp = await fetch('/api/uploads', { method: 'POST', body: form });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Upload mislukt.');
      }
      const mediaKey =
        field === 'image' ? 'imageUrl' : field === 'audio' ? 'audioUrl' : 'videoUrl';
      onChange({
        ...question,
        media: {
          ...question.media,
          [mediaKey]: data.url,
        },
      });
      onNotify?.(`Bestand geüpload: ${data.originalName}`, 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Upload mislukt.',
        'error'
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handlePinImageClick = (e: MouseEvent<HTMLImageElement>) => {
    const el = imageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rawX = (e.clientX - rect.left) / rect.width;
    const rawY = (e.clientY - rect.top) / rect.height;
    const targetX = Math.round(Math.max(0, Math.min(1, rawX)) * 1000) / 1000;
    const targetY = Math.round(Math.max(0, Math.min(1, rawY)) * 1000) / 1000;
    onChange({
      ...question,
      pinConfig: {
        targetX,
        targetY,
        radius: question.pinConfig?.radius ?? 0.09,
      },
    });
  };

  const isMediaSlide = question.type === 'media_slide';
  const resolvedEmbed = question.media?.embedUrl
    ? resolveEmbedUrl(question.media.embedUrl)
    : null;
  const options = question.options ?? [];
  const correctIds = question.correctOptionIds ?? [];
  const rankingItems = question.rankingItems ?? [];

  return (
    <div className="space-y-4">
      {/* Inline Validation Summary */}
      {(validation.errors.length > 0 || validation.warnings.length > 0) && (
        <div
          role="status"
          className={`rounded-xl border p-3 text-xs space-y-1.5 ${
            validation.errors.length > 0
              ? 'border-rose-400/50 bg-rose-950/45 text-rose-100'
              : 'border-festive-amber/50 bg-amber-950/35 text-festive-champagne'
          }`}
        >
          {validation.errors.map((err, i) => (
            <div key={`err-${i}`} className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-300" />
              <span>{err}</span>
            </div>
          ))}
          {validation.warnings.map((warn, i) => (
            <div key={`warn-${i}`} className="flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-festive-gold" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}

      {/* Type, Time, Points + Preview trigger */}
      <div className="grid gap-3 sm:grid-cols-12 items-end">
        <div className="sm:col-span-5">
          <label
            htmlFor={typeId}
            className="block text-xs font-bold uppercase tracking-wider text-festive-gold mb-1"
          >
            Vraagtype
          </label>
          <select
            id={typeId}
            value={question.type}
            onChange={(e) =>
              onChange(
                normalizeQuestionForType(
                  question,
                  e.target.value as QuestionType
                )
              )
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2.5 text-sm font-semibold text-festive-champagne focus:border-festive-gold focus:outline-none"
          >
            {QUESTION_TYPE_OPTIONS.map((t) => (
              <option key={t.value} value={t.value} className="bg-festive-night">
                {t.label}
              </option>
            ))}
          </select>
        </div>

        {!isMediaSlide && (
          <>
            <div className="sm:col-span-2">
              <label
                htmlFor={timeId}
                className="block text-xs font-bold uppercase tracking-wider text-festive-secondary mb-1"
              >
                Tijd (sec)
              </label>
              <input
                id={timeId}
                type="number"
                min={5}
                max={180}
                value={question.timeLimitSec}
                onChange={(e) =>
                  onChange({
                    ...question,
                    timeLimitSec: Math.max(
                      5,
                      Math.min(180, Number(e.target.value) || 25)
                    ),
                  })
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2.5 text-sm tabular-nums text-festive-champagne focus:border-festive-gold focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={pointsId}
                className="block text-xs font-bold uppercase tracking-wider text-festive-secondary mb-1"
              >
                Punten
              </label>
              <input
                id={pointsId}
                type="number"
                min={100}
                max={5000}
                step={50}
                value={question.basePoints}
                onChange={(e) =>
                  onChange({
                    ...question,
                    basePoints: Math.max(100, Number(e.target.value) || 1000),
                  })
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2.5 text-sm tabular-nums text-festive-champagne focus:border-festive-gold focus:outline-none"
              />
            </div>
          </>
        )}

        <div className="sm:col-span-3">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex w-full min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-festive-pine px-3 py-2 text-xs sm:text-sm font-bold text-festive-champagne transition hover:bg-festive-raised"
          >
            <Eye className="h-4 w-4 text-festive-gold" />
            Voorbeeld
          </button>
        </div>
      </div>

      {/* Prompt */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <label
            htmlFor={promptId}
            className="block text-xs font-bold uppercase tracking-wider text-festive-gold"
          >
            {isMediaSlide ? 'Slide-titel' : 'Vraagtekst'}
          </label>
          <div className="flex items-center gap-1.5">
            {previousSnapshot && previousSnapshot.id === question.id && (
              <button
                type="button"
                onClick={() => {
                  onChange(previousSnapshot);
                  setPreviousSnapshot(null);
                  onNotify?.('Vorige versie hersteld.', 'info');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-festive-pine px-2.5 py-1 text-xs font-bold text-festive-champagne transition hover:bg-festive-raised"
              >
                <RotateCcw className="h-3 w-3" /> Ongedaan maken
              </button>
            )}
            <button
              type="button"
              aria-expanded={aiOpen}
              onClick={() => setAiOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-festive-power/45 bg-festive-power/20 px-2.5 py-1 text-xs font-bold text-purple-100 transition hover:bg-festive-power/30"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Verbeteren
            </button>
          </div>
        </div>
        <textarea
          id={promptId}
          rows={2}
          value={question.prompt}
          aria-invalid={promptEmpty ? 'true' : undefined}
          onChange={(e) => onChange({ ...question, prompt: e.target.value })}
          placeholder="Typ hier de quizvraag..."
          className={`w-full rounded-xl border bg-festive-sunken px-3.5 py-2.5 text-sm sm:text-base text-festive-champagne placeholder:text-festive-muted focus:outline-none ${
            promptEmpty
              ? 'border-rose-400/70 focus:border-rose-400'
              : 'border-[var(--border-subtle)] focus:border-festive-gold'
          }`}
        />

        {aiOpen && (
          <div className="mt-2 rounded-xl border border-festive-power/40 bg-festive-sunken/90 p-3 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['funnier', 'Grappiger'],
                  ['easier', 'Makkelijker'],
                  ['harder', 'Pittiger'],
                  ['add_explanation', 'Schrijf uitleg'],
                ] as const
              ).map(([act, label]) => (
                <button
                  key={act}
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiRewrite(act)}
                  className="rounded-lg border border-festive-power/35 bg-festive-card px-2.5 py-1 text-xs font-bold text-purple-100 transition hover:bg-festive-power/25 disabled:opacity-50"
                >
                  {label}
                </button>
              ))}

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-festive-power/35 bg-festive-card px-2 py-1">
                <label htmlFor={aiTargetTypeId} className="sr-only">
                  Doeltype voor AI-omzetting
                </label>
                <select
                  id={aiTargetTypeId}
                  value={aiTargetType}
                  onChange={(e) =>
                    setAiTargetType(e.target.value as QuestionType)
                  }
                  className="bg-transparent text-xs font-semibold text-purple-100 focus:outline-none"
                >
                  {QUESTION_TYPE_OPTIONS.filter(
                    (t) => t.value !== 'pin_image'
                  ).map((t) => (
                    <option
                      key={t.value}
                      value={t.value}
                      className="bg-festive-night"
                    >
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiRewrite('change_type')}
                  className="rounded bg-festive-power/40 px-2 py-0.5 text-xs font-bold text-white transition hover:bg-festive-power/60 disabled:opacity-50"
                >
                  Omzetten
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <label htmlFor={aiCustomId} className="sr-only">
                Vrije instructie voor AI herschrijven
              </label>
              <input
                id={aiCustomId}
                type="text"
                value={aiCustomInstr}
                onChange={(e) => setAiCustomInstr(e.target.value)}
                placeholder="Vrije instructie (bijv. 'vervang optie C door iets uit 2026')..."
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-power focus:outline-none"
              />
              <button
                type="button"
                disabled={aiBusy || !aiCustomInstr.trim()}
                onClick={() => void handleAiRewrite('custom')}
                className="inline-flex items-center gap-1 rounded-lg bg-festive-power px-3 py-1.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-45 shrink-0"
              >
                {aiBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Pas toe
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Type-Specific Configuration */}
      {(question.type === 'multiple_choice' ||
        question.type === 'multi_select') && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              {question.type === 'multiple_choice'
                ? 'Antwoordopties (kies 1 goed antwoord)'
                : 'Antwoordopties (vink alle goede antwoorden aan)'}
            </span>
            {options.length < 6 && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...question,
                    options: [
                      ...options,
                      createOption(
                        options.length + 1,
                        `Optie ${options.length + 1}`
                      ),
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Plus className="h-3.5 w-3.5" /> Optie
              </button>
            )}
          </div>

          <div className="space-y-2">
            {options.map((opt, idx) => {
              const isChecked = correctIds.includes(opt.id);
              const letter = String.fromCharCode(65 + idx);
              return (
                <div key={opt.id} className="flex items-center gap-2">
                  <input
                    type={
                      question.type === 'multiple_choice' ? 'radio' : 'checkbox'
                    }
                    name={`correct-${question.id}`}
                    aria-label={`Markeer optie ${letter} als juist antwoord`}
                    checked={isChecked}
                    onChange={() => {
                      if (question.type === 'multiple_choice') {
                        onChange({ ...question, correctOptionIds: [opt.id] });
                      } else {
                        const nextIds = isChecked
                          ? correctIds.filter((id) => id !== opt.id)
                          : [...correctIds, opt.id];
                        onChange({ ...question, correctOptionIds: nextIds });
                      }
                    }}
                    className="h-4 w-4 accent-emerald-400 cursor-pointer shrink-0"
                  />
                  <span className="w-6 text-center text-xs font-bold text-festive-gold">
                    {letter}
                  </span>
                  <input
                    type="text"
                    aria-label={`Tekst voor optie ${letter}`}
                    aria-invalid={!opt.text.trim() ? 'true' : undefined}
                    value={opt.text}
                    onChange={(e) => {
                      const nextOpts = options.map((o) =>
                        o.id === opt.id ? { ...o, text: e.target.value } : o
                      );
                      onChange({ ...question, options: nextOpts });
                    }}
                    className={`flex-1 rounded-lg border px-3 py-1.5 text-sm text-festive-champagne focus:outline-none ${
                      isChecked
                        ? 'border-emerald-400/60 bg-emerald-950/35'
                        : 'border-[var(--border-subtle)] bg-festive-card focus:border-festive-gold'
                    }`}
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Verwijder optie ${letter}`}
                      onClick={() => {
                        const nextOpts = options.filter((o) => o.id !== opt.id);
                        const nextCorrect = correctIds.filter(
                          (id) => id !== opt.id
                        );
                        onChange({
                          ...question,
                          options: nextOpts,
                          correctOptionIds:
                            nextCorrect.length > 0
                              ? nextCorrect
                              : [nextOpts[0].id],
                        });
                      }}
                      className="rounded-lg p-1.5 text-rose-300 transition hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {question.type === 'true_false' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3.5">
          <span className="block text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2">
            Juiste antwoord
          </span>
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'true', label: 'Waar', icon: Check },
              { id: 'false', label: 'Niet waar', icon: X },
            ].map((choice) => {
              const active = correctIds[0] === choice.id;
              const Icon = choice.icon;
              return (
                <button
                  key={choice.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange({
                      ...question,
                      options: [
                        { id: 'true', text: 'Waar' },
                        { id: 'false', text: 'Niet waar' },
                      ],
                      correctOptionIds: [choice.id],
                    })
                  }
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-extrabold transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 ring-2 ring-emerald-400/40'
                      : 'border-[var(--border-subtle)] bg-festive-card text-festive-secondary hover:bg-festive-pine'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {choice.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {question.type === 'open_text' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Geaccepteerde antwoorden (voor auto-match)
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...question,
                  acceptedAnswers: [...(question.acceptedAnswers ?? []), ''],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Plus className="h-3.5 w-3.5" /> Variant
            </button>
          </div>

          <div className="space-y-2">
            {(question.acceptedAnswers ?? ['']).map((ans, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label={`Geaccepteerd antwoord ${idx + 1}`}
                  value={ans}
                  placeholder="Bijv. Home Alone"
                  onChange={(e) => {
                    const next = [...(question.acceptedAnswers ?? [])];
                    next[idx] = e.target.value;
                    onChange({ ...question, acceptedAnswers: next });
                  }}
                  className="flex-1 rounded-lg border border-emerald-400/40 bg-festive-card px-3 py-1.5 text-sm text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
                />
                {(question.acceptedAnswers ?? []).length > 1 && (
                  <button
                    type="button"
                    aria-label={`Verwijder antwoordvariant ${idx + 1}`}
                    onClick={() =>
                      onChange({
                        ...question,
                        acceptedAnswers: (question.acceptedAnswers ?? []).filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    className="rounded-lg p-1.5 text-rose-300 transition hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {question.type === 'slider' && question.sliderConfig && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3.5 space-y-3">
          <span className="block text-xs font-bold uppercase tracking-wider text-emerald-300">
            Slider-instellingen
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { key: 'min', label: 'Minimum' },
              { key: 'max', label: 'Maximum' },
              { key: 'step', label: 'Stapgrootte' },
              { key: 'correctValue', label: 'Juiste waarde' },
              { key: 'tolerance', label: 'Tolerantie (±)' },
            ].map((field) => {
              const cfg = question.sliderConfig!;
              const val = cfg[field.key as keyof typeof cfg] as number;
              const fieldId = `${baseId}-slider-${field.key}`;
              return (
                <div key={field.key}>
                  <label
                    htmlFor={fieldId}
                    className="block text-xs font-semibold text-festive-secondary mb-1"
                  >
                    {field.label}
                  </label>
                  <input
                    id={fieldId}
                    type="number"
                    value={val}
                    aria-invalid={sliderHasError ? 'true' : undefined}
                    onChange={(e) =>
                      onChange({
                        ...question,
                        sliderConfig: {
                          ...cfg,
                          [field.key]: Number(e.target.value),
                        },
                      })
                    }
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-sm tabular-nums text-festive-champagne focus:outline-none ${
                      field.key === 'correctValue'
                        ? 'border-emerald-400/60 bg-emerald-950/35 font-bold'
                        : 'border-[var(--border-subtle)] bg-festive-card focus:border-festive-gold'
                    }`}
                  />
                </div>
              );
            })}

            <div>
              <label
                htmlFor={`${baseId}-slider-unit`}
                className="block text-xs font-semibold text-festive-secondary mb-1"
              >
                Eenheid (optioneel)
              </label>
              <input
                id={`${baseId}-slider-unit`}
                type="text"
                value={question.sliderConfig.unit ?? ''}
                placeholder="bijv. km, jaar, °C"
                onChange={(e) =>
                  onChange({
                    ...question,
                    sliderConfig: {
                      ...question.sliderConfig!,
                      unit: e.target.value,
                    },
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-sm text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {question.type === 'ranking' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Juiste volgorde (van 1 naar {rankingItems.length})
            </span>
            {rankingItems.length < 6 && (
              <button
                type="button"
                onClick={() => {
                  const nextItems = [
                    ...rankingItems,
                    createOption(
                      rankingItems.length + 1,
                      `Item ${rankingItems.length + 1}`
                    ),
                  ];
                  onChange({
                    ...question,
                    rankingItems: nextItems,
                    correctOptionIds: nextItems.map((i) => i.id),
                  });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Plus className="h-3.5 w-3.5" /> Item
              </button>
            )}
          </div>

          <div className="space-y-2">
            {rankingItems.map((item, idx) => (
              <div key={item.id} className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-xs font-extrabold text-festive-canvas">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  aria-label={`Volgorde-item ${idx + 1}`}
                  aria-invalid={!item.text.trim() ? 'true' : undefined}
                  value={item.text}
                  onChange={(e) => {
                    const nextItems = rankingItems.map((it) =>
                      it.id === item.id ? { ...it, text: e.target.value } : it
                    );
                    onChange({
                      ...question,
                      rankingItems: nextItems,
                      correctOptionIds: nextItems.map((i) => i.id),
                    });
                  }}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-3 py-1.5 text-sm text-festive-champagne focus:border-festive-gold focus:outline-none"
                />
                <button
                  type="button"
                  disabled={idx === 0}
                  aria-label={`Verplaats item ${idx + 1} omhoog`}
                  onClick={() => {
                    const nextItems = [...rankingItems];
                    [nextItems[idx - 1], nextItems[idx]] = [
                      nextItems[idx],
                      nextItems[idx - 1],
                    ];
                    onChange({
                      ...question,
                      rankingItems: nextItems,
                      correctOptionIds: nextItems.map((i) => i.id),
                    });
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-festive-champagne transition hover:bg-festive-pine disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === rankingItems.length - 1}
                  aria-label={`Verplaats item ${idx + 1} omlaag`}
                  onClick={() => {
                    const nextItems = [...rankingItems];
                    [nextItems[idx + 1], nextItems[idx]] = [
                      nextItems[idx],
                      nextItems[idx + 1],
                    ];
                    onChange({
                      ...question,
                      rankingItems: nextItems,
                      correctOptionIds: nextItems.map((i) => i.id),
                    });
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-festive-champagne transition hover:bg-festive-pine disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                {rankingItems.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Verwijder item ${idx + 1}`}
                    onClick={() => {
                      const nextItems = rankingItems.filter(
                        (it) => it.id !== item.id
                      );
                      onChange({
                        ...question,
                        rankingItems: nextItems,
                        correctOptionIds: nextItems.map((i) => i.id),
                      });
                    }}
                    className="rounded-lg p-1.5 text-rose-300 transition hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {question.type === 'word_cloud' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-festive-reroll/35 bg-festive-sunken/70 p-3.5 text-xs sm:text-sm text-festive-secondary">
          <Cloud className="h-4 w-4 shrink-0 mt-0.5 text-festive-reroll" />
          <p>
            <strong className="text-festive-champagne">Woordwolk:</strong>{' '}
            Spelers sturen een kort woord of korte term in. Alle inzendingen
            verschijnen live als groeiende woordwolk op het TV-scherm.
          </p>
        </div>
      )}

      {(question.type === 'player_vote' ||
        question.type === 'player_ranking') && (
        <div className="rounded-xl border border-festive-gold/35 bg-festive-sunken/70 p-3.5 space-y-3">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-festive-gold">
            {question.type === 'player_vote' ? (
              <Users className="h-4 w-4" />
            ) : (
              <Trophy className="h-4 w-4" />
            )}
            {question.type === 'player_vote'
              ? 'Stem op 1 speler (2-koloms mobiele grid)'
              : 'Top-3 Speler-rangschikking (2-koloms mobiele grid)'}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={voteModeId}
                className="block text-xs font-semibold text-festive-secondary mb-1"
              >
                Puntentelling
              </label>
              <select
                id={voteModeId}
                value={question.playerVoteConfig?.scoringMode ?? 'consensus'}
                onChange={(e) =>
                  onChange({
                    ...question,
                    playerVoteConfig: {
                      scoringMode: e.target.value as
                        | 'consensus'
                        | 'fun_only'
                        | 'winner_gets_points',
                      allowSelfVote:
                        question.playerVoteConfig?.allowSelfVote ?? false,
                    },
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-card px-3 py-2 text-xs font-semibold text-festive-champagne focus:border-festive-gold focus:outline-none"
              >
                <option value="consensus" className="bg-festive-night">
                  Groepsconsensus (stemmers op winnaar/Top-3 scoren)
                </option>
                <option value="fun_only" className="bg-festive-night">
                  Alleen voor de lol (0 punten, streak blijft)
                </option>
                <option value="winner_gets_points" className="bg-festive-night">
                  Meest gestemde speler wint zelf punten
                </option>
              </select>
            </div>

            <label
              htmlFor={selfVoteId}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-festive-card px-3 py-2 text-xs font-semibold text-festive-champagne cursor-pointer self-end"
            >
              <input
                id={selfVoteId}
                type="checkbox"
                checked={question.playerVoteConfig?.allowSelfVote ?? false}
                onChange={(e) =>
                  onChange({
                    ...question,
                    playerVoteConfig: {
                      scoringMode:
                        question.playerVoteConfig?.scoringMode ?? 'consensus',
                      allowSelfVote: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-festive-gold"
              />
              Spelers mogen op zichzelf stemmen
            </label>
          </div>
        </div>
      )}

      {question.type === 'pin_image' && question.pinConfig && (
        <div className="rounded-xl border border-emerald-400/40 bg-festive-sunken/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <Crosshair className="h-4 w-4" />
              Klik op de afbeelding of voer X/Y-coördinaten in
            </span>
            <span className="font-mono text-xs font-bold tabular-nums text-emerald-200">
              X: {Math.round(question.pinConfig.targetX * 100)}% • Y:{' '}
              {Math.round(question.pinConfig.targetY * 100)}%
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...question,
                  media: {
                    ...question.media,
                    imageUrl: '/assets/kerst-wereldkaart.svg',
                  },
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs font-semibold text-festive-champagne transition hover:bg-festive-pine"
            >
              <Globe className="h-3.5 w-3.5 text-festive-reroll" />
              Gebruik Wereldkaart
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...question,
                  media: {
                    ...question.media,
                    imageUrl: '/assets/kerst-woonkamer.svg',
                  },
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs font-semibold text-festive-champagne transition hover:bg-festive-pine"
            >
              <Home className="h-3.5 w-3.5 text-festive-gold" />
              Gebruik Woonkamer
            </button>
          </div>

          {question.media?.imageUrl ? (
            <div className="relative inline-block max-w-full overflow-hidden rounded-xl border border-emerald-400/50 bg-festive-sunken">
              <img
                ref={imageRef}
                src={question.media.imageUrl}
                alt="Klik om doel te plaatsen"
                onClick={handlePinImageClick}
                className="block h-auto max-h-72 w-auto max-w-full cursor-crosshair select-none"
              />
              {/* Tolerance Circle */}
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400 bg-emerald-400/20"
                style={{
                  left: `${question.pinConfig.targetX * 100}%`,
                  top: `${question.pinConfig.targetY * 100}%`,
                  width: `${Math.max(6, question.pinConfig.radius * 200)}%`,
                  aspectRatio: '1 / 1',
                }}
              />
              {/* Center Target Pin */}
              <div
                className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-500 shadow-lg"
                style={{
                  left: `${question.pinConfig.targetX * 100}%`,
                  top: `${question.pinConfig.targetY * 100}%`,
                }}
              />
            </div>
          ) : (
            <p className="text-xs font-medium text-festive-gold">
              Upload hieronder eerst een afbeelding om het doelpunt te kunnen aanwijzen.
            </p>
          )}

          {/* Keyboard-accessible X/Y percentage controls */}
          <div className="grid grid-cols-2 gap-3 sm:max-w-xs">
            <div>
              <label
                htmlFor={pinXId}
                className="block text-xs font-semibold text-festive-secondary mb-1"
              >
                Positie X (%)
              </label>
              <input
                id={pinXId}
                type="number"
                min={0}
                max={100}
                step={1}
                value={Math.round(question.pinConfig.targetX * 100)}
                onChange={(e) => {
                  const pct = Math.max(
                    0,
                    Math.min(100, Number(e.target.value) || 0)
                  );
                  onChange({
                    ...question,
                    pinConfig: {
                      ...question.pinConfig!,
                      targetX: Math.round(pct * 10) / 1000,
                    },
                  });
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-sm tabular-nums text-festive-champagne focus:border-festive-gold focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor={pinYId}
                className="block text-xs font-semibold text-festive-secondary mb-1"
              >
                Positie Y (%)
              </label>
              <input
                id={pinYId}
                type="number"
                min={0}
                max={100}
                step={1}
                value={Math.round(question.pinConfig.targetY * 100)}
                onChange={(e) => {
                  const pct = Math.max(
                    0,
                    Math.min(100, Number(e.target.value) || 0)
                  );
                  onChange({
                    ...question,
                    pinConfig: {
                      ...question.pinConfig!,
                      targetY: Math.round(pct * 10) / 1000,
                    },
                  });
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-sm tabular-nums text-festive-champagne focus:border-festive-gold focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-festive-secondary mb-1">
              <label htmlFor={pinRadiusId} className="font-semibold">
                Tolerantie-straal voor volle punten
              </label>
              <span className="font-mono font-bold tabular-nums text-emerald-300">
                {Math.round(question.pinConfig.radius * 100)}%
              </span>
            </div>
            <input
              id={pinRadiusId}
              type="range"
              min={0.03}
              max={0.25}
              step={0.01}
              value={question.pinConfig.radius}
              onChange={(e) =>
                onChange({
                  ...question,
                  pinConfig: {
                    ...question.pinConfig!,
                    radius: Number(e.target.value),
                  },
                })
              }
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Media Uploads & Blur Reveal */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/70 p-3.5 space-y-3">
        <span className="block text-xs font-bold uppercase tracking-wider text-festive-gold">
          Media (Afbeelding & Audio)
        </span>

        <div className="grid gap-3 sm:grid-cols-2">
          {/* Image URL + Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-festive-secondary">
              <label
                htmlFor={imageUrlId}
                className="inline-flex items-center gap-1 font-semibold"
              >
                <ImageIcon className="h-3.5 w-3.5" /> Afbeelding
              </label>
              {question.media?.imageUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...question,
                      media: {
                        ...question.media,
                        imageUrl: undefined,
                        blurReveal: false,
                      },
                    })
                  }
                  className="text-rose-300 hover:underline"
                >
                  Wis afbeelding
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id={imageUrlId}
                type="text"
                aria-invalid={pinMissingImage ? 'true' : undefined}
                value={question.media?.imageUrl ?? ''}
                placeholder="/uploads/... of URL"
                onChange={(e) =>
                  onChange({
                    ...question,
                    media: {
                      ...question.media,
                      imageUrl: e.target.value || undefined,
                    },
                  })
                }
                className={`flex-1 rounded-lg border bg-festive-card px-2.5 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:outline-none ${
                  pinMissingImage
                    ? 'border-rose-400/70 focus:border-rose-400'
                    : 'border-[var(--border-subtle)] focus:border-festive-gold'
                }`}
              />
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-festive-gold/40 bg-festive-gold/15 px-3 py-1.5 text-xs font-bold text-festive-gold transition hover:bg-festive-gold/25 shrink-0">
                <Upload className="h-3.5 w-3.5" />
                {uploadingField === 'image' ? '...' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploadingField !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    void handleUploadMedia('image', f);
                  }}
                />
              </label>
            </div>
            <label
              htmlFor={blurRevealId}
              className="inline-flex items-center gap-2 text-xs text-festive-secondary cursor-pointer select-none"
            >
              <input
                id={blurRevealId}
                type="checkbox"
                checked={Boolean(question.media?.blurReveal)}
                onChange={(e) =>
                  onChange({
                    ...question,
                    media: {
                      ...question.media,
                      blurReveal: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 accent-festive-gold"
              />
              Blur-Reveal animatie (wordt langzaam scherp op TV)
            </label>
          </div>

          {/* Audio URL + Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-festive-secondary">
              <label
                htmlFor={audioUrlId}
                className="inline-flex items-center gap-1 font-semibold"
              >
                <Music className="h-3.5 w-3.5" /> Vraag-audio fragment
              </label>
              {question.media?.audioUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...question,
                      media: { ...question.media, audioUrl: undefined },
                    })
                  }
                  className="text-rose-300 hover:underline"
                >
                  Wis audio
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id={audioUrlId}
                type="text"
                value={question.media?.audioUrl ?? ''}
                placeholder="/uploads/... of URL"
                onChange={(e) =>
                  onChange({
                    ...question,
                    media: {
                      ...question.media,
                      audioUrl: e.target.value || undefined,
                    },
                  })
                }
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
              />
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-festive-gold/40 bg-festive-gold/15 px-3 py-1.5 text-xs font-bold text-festive-gold transition hover:bg-festive-gold/25 shrink-0">
                <Upload className="h-3.5 w-3.5" />
                {uploadingField === 'audio' ? '...' : 'Upload'}
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.ogg"
                  className="sr-only"
                  disabled={uploadingField !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    void handleUploadMedia('audio', f);
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {isMediaSlide && (
          <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-festive-secondary">
                <span className="font-semibold">Video (MP4 / WebM)</span>
                {question.media?.videoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...question,
                        media: { ...question.media, videoUrl: undefined },
                      })
                    }
                    className="text-rose-300 hover:underline"
                  >
                    Wis video
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={question.media?.videoUrl ?? ''}
                  placeholder="/uploads/... of video-URL"
                  onChange={(e) =>
                    onChange({
                      ...question,
                      media: {
                        ...question.media,
                        videoUrl: e.target.value || undefined,
                      },
                    })
                  }
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-festive-gold/40 bg-festive-gold/15 px-3 py-1.5 text-xs font-bold text-festive-gold transition hover:bg-festive-gold/25 shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingField === 'video' ? '...' : 'Upload'}
                  <input
                    type="file"
                    accept="video/*,.mp4,.webm,.mov"
                    className="sr-only"
                    disabled={uploadingField !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      void handleUploadMedia('video', f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-festive-secondary">
                <span className="font-semibold">Embed URL (YouTube / Vimeo / Spotify / iframe)</span>
                {question.media?.embedUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...question,
                        media: { ...question.media, embedUrl: undefined },
                      })
                    }
                    className="text-rose-300 hover:underline"
                  >
                    Wis embed
                  </button>
                )}
              </div>
              <input
                type="text"
                value={question.media?.embedUrl ?? ''}
                placeholder="https://www.youtube.com/watch?v=... of andere embed-URL"
                onChange={(e) =>
                  onChange({
                    ...question,
                    media: {
                      ...question.media,
                      embedUrl: e.target.value || undefined,
                    },
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-festive-card px-2.5 py-1.5 text-xs text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
              />
              {question.media?.embedUrl?.trim() && (
                <p className="text-[11px] text-festive-muted">
                  {resolvedEmbed
                    ? `✓ Herkend als ${resolvedEmbed.kind}-embed`
                    : '⚠️ Ongeldige URL (gebruik http:// of https://)'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Explanation */}
      <div>
        <label
          htmlFor={explanationId}
          className="block text-xs font-bold uppercase tracking-wider text-festive-secondary mb-1"
        >
          {isMediaSlide
            ? 'Ondertitel / Tekst op slide (optioneel)'
            : 'Uitleg / Weetje bij onthulling (optioneel)'}
        </label>
        <input
          id={explanationId}
          type="text"
          value={question.explanation ?? ''}
          onChange={(e) =>
            onChange({ ...question, explanation: e.target.value })
          }
          placeholder="Wordt getoond op TV én in het Spiekbriefje na de vraag..."
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3.5 py-2 text-sm text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
        />
      </div>

      {/* Read-Only Question Preview Modal */}
      <ModalDialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Vraagvoorbeeld (speler & TV)"
        variant="center"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-festive-gold/40 bg-festive-gold/15 px-2.5 py-0.5 font-bold text-festive-gold">
              {QUESTION_TYPE_LABELS[question.type]}
            </span>
            {!isMediaSlide && (
              <>
                <span className="rounded-full border border-[var(--border-subtle)] bg-festive-sunken px-2.5 py-0.5 font-semibold tabular-nums text-festive-secondary">
                  {question.timeLimitSec}s
                </span>
                <span className="rounded-full border border-[var(--border-subtle)] bg-festive-sunken px-2.5 py-0.5 font-semibold tabular-nums text-festive-secondary">
                  {question.basePoints} pt
                </span>
              </>
            )}
          </div>

          <p className="font-display text-lg sm:text-xl font-bold leading-snug text-festive-champagne">
            {question.prompt.trim() || '(Geen vraagtekst ingevuld)'}
          </p>

          {question.media?.imageUrl && (
            <div className="relative inline-block max-w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-festive-sunken">
              <img
                src={question.media.imageUrl}
                alt="Vraagafbeelding"
                className="max-h-56 w-auto block"
              />
              {question.type === 'pin_image' && question.pinConfig && (
                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400 bg-emerald-400/25"
                  style={{
                    left: `${question.pinConfig.targetX * 100}%`,
                    top: `${question.pinConfig.targetY * 100}%`,
                    width: `${Math.max(6, question.pinConfig.radius * 200)}%`,
                    aspectRatio: '1 / 1',
                  }}
                />
              )}
            </div>
          )}

          {question.media?.audioUrl && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2 text-xs text-festive-secondary">
              <Music className="h-4 w-4 text-festive-gold shrink-0" />
              <span className="truncate">Audiofragment: {question.media.audioUrl}</span>
            </div>
          )}

          {question.media?.videoUrl && (
            <video
              key={question.media.videoUrl}
              ref={previewVideoRef}
              controls
              src={question.media.videoUrl}
              className="max-h-56 w-full rounded-xl bg-black"
            />
          )}

          {resolvedEmbed && (
            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black">
              <iframe
                src={resolvedEmbed.url}
                title="Media embed voorbeeld"
                className={resolvedEmbed.kind === 'spotify' ? 'h-[152px] w-full' : 'aspect-video w-full'}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          )}

          {(question.type === 'multiple_choice' ||
            question.type === 'multi_select' ||
            question.type === 'true_false') && (
            <div className="grid gap-2 sm:grid-cols-2">
              {options.map((opt, idx) => {
                const isCorrect = correctIds.includes(opt.id);
                return (
                  <div
                    key={opt.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                      isCorrect
                        ? 'border-emerald-400/60 bg-emerald-500/20 font-bold text-emerald-100'
                        : 'border-[var(--border-subtle)] bg-festive-sunken text-festive-secondary'
                    }`}
                  >
                    <span className="truncate">
                      {question.type !== 'true_false' && (
                        <span className="mr-1.5 text-festive-gold font-bold">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                      )}
                      {opt.text || '(leeg)'}
                    </span>
                    {isCorrect && (
                      <Check className="h-4 w-4 shrink-0 text-emerald-300" />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {question.type === 'open_text' && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken p-3 text-xs space-y-1.5">
              <p className="font-bold text-festive-secondary">
                Geaccepteerde antwoorden:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(question.acceptedAnswers ?? []).filter((a) => a.trim())
                  .length > 0 ? (
                  (question.acceptedAnswers ?? [])
                    .filter((a) => a.trim())
                    .map((ans, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-100"
                      >
                        {ans}
                      </span>
                    ))
                ) : (
                  <span className="text-festive-muted">
                    Handmatig nakijken door de host.
                  </span>
                )}
              </div>
            </div>
          )}

          {question.type === 'slider' && question.sliderConfig && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken p-3 text-xs space-y-1 text-festive-secondary">
              <p>
                Bereik:{' '}
                <strong className="text-festive-champagne tabular-nums">
                  {question.sliderConfig.min} – {question.sliderConfig.max}
                  {question.sliderConfig.unit
                    ? ` ${question.sliderConfig.unit}`
                    : ''}
                </strong>{' '}
                (stap {question.sliderConfig.step})
              </p>
              <p>
                Juist antwoord:{' '}
                <strong className="text-emerald-300 tabular-nums">
                  {question.sliderConfig.correctValue}
                  {question.sliderConfig.unit
                    ? ` ${question.sliderConfig.unit}`
                    : ''}
                </strong>{' '}
                (±{question.sliderConfig.tolerance})
              </p>
            </div>
          )}

          {question.type === 'ranking' && (
            <ol className="space-y-1.5">
              {rankingItems.map((item, idx) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken px-3 py-2 text-xs font-semibold text-festive-champagne"
                >
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-xs font-extrabold text-festive-canvas">
                    {idx + 1}
                  </span>
                  <span>{item.text || '(leeg)'}</span>
                </li>
              ))}
            </ol>
          )}

          {question.type === 'word_cloud' && (
            <p className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken p-3 text-xs text-festive-secondary">
              Spelers sturen een woord of korte term in voor de live woordwolk op TV.
            </p>
          )}

          {(question.type === 'player_vote' ||
            question.type === 'player_ranking') && (
            <p className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken p-3 text-xs text-festive-secondary">
              Spelers kiezen uit de deelnemers in een 2-koloms grid (modus:{' '}
              <strong className="text-festive-champagne">
                {question.playerVoteConfig?.scoringMode ?? 'consensus'}
              </strong>
              ).
            </p>
          )}

          {question.explanation?.trim() && (
            <div className="rounded-xl border border-festive-gold/30 bg-festive-evergreen p-3 text-xs text-festive-champagne">
              <strong className="text-festive-gold">Uitleg bij onthulling:</strong>{' '}
              {question.explanation}
            </div>
          )}
        </div>
      </ModalDialog>
    </div>
  );
}

export default QuestionForm;
