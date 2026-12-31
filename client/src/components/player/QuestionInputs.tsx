import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import type {
  AnswerPayload,
  FiftyFiftyHint,
  Player,
  PublicQuestionView,
  QuestionOption,
} from '@shared/types';
import { PlayerGridPicker } from './PlayerGridPicker';
import { useTheme } from '../../theme';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { SakugaButton } from '../../vfx/sakuga';
import {
  getPlayerCardClass,
  getPlayerInputClass,
  getPlayerPrimaryCtaClass,
  getPlayerSecondaryBtnClass,
  getSemanticToneClass,
} from './playerThemeStyles';

interface QuestionInputsProps {
  question: PublicQuestionView;
  onSubmit: (payload: AnswerPayload) => void;
  disabled?: boolean;
  submittedPayload?: AnswerPayload | null;
  players?: Player[];
  currentPlayerId?: string;
  fiftyFiftyHint?: FiftyFiftyHint | null;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const DARK_OPTION_STYLES = [
  'from-rose-700/90 to-red-900/90 border-rose-400/50 hover:border-rose-300',
  'from-emerald-700/90 to-teal-900/90 border-emerald-400/50 hover:border-emerald-300',
  'from-amber-600/90 to-orange-800/90 border-amber-300/50 hover:border-amber-200',
  'from-sky-700/90 to-indigo-900/90 border-sky-400/50 hover:border-sky-300',
  'from-pink-800/90 to-rose-950/90 border-pink-400/50 hover:border-pink-300',
  'from-teal-700/90 to-cyan-900/90 border-teal-400/50 hover:border-teal-300',
];

const APPLE_OPTION_BADGES = [
  'bg-[#FF3B30] text-white',
  'bg-[#34C759] text-white',
  'bg-[#FF9500] text-white',
  'bg-[#007AFF] text-white',
  'bg-[#AF52DE] text-white',
  'bg-[#30B0C7] text-white',
];

function snapToStep(
  value: number,
  min: number,
  max: number,
  step: number
): number {
  const safeStep = step > 0 ? step : 1;
  const steps = Math.round((value - min) / safeStep);
  const snapped = min + steps * safeStep;
  const decimals = (safeStep.toString().split('.')[1] ?? '').length;
  const rounded = Number(snapped.toFixed(decimals));
  return Math.max(min, Math.min(max, rounded));
}

export function QuestionInputs({
  question,
  onSubmit,
  disabled = false,
  submittedPayload = null,
  players = [],
  currentPlayerId,
  fiftyFiftyHint = null,
}: QuestionInputsProps) {
  const { themeId, appleColorMode, isLightMode } = useTheme();
  const isAppleStudio = themeId === 'apple_studio';
  const baseId = useId();
  const openTextInputId = `${baseId}-open-text`;
  const wordCloudInputId = `${baseId}-word-cloud`;
  const sliderInputId = `${baseId}-slider`;

  const isLocked = disabled || submittedPayload !== null;
  const activeHint =
    fiftyFiftyHint && fiftyFiftyHint.questionId === question.id
      ? fiftyFiftyHint
      : null;

  // Multi-select state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Open text / word cloud state
  const [textValue, setTextValue] = useState('');

  // Slider state
  const sliderCfg = question.sliderConfig;
  const initialSliderVal = useMemo(() => {
    // Not the midpoint: that is often the right answer, so sending it untouched scored
    return sliderCfg?.min ?? 0;
  }, [sliderCfg]);
  const [sliderVal, setSliderVal] = useState<number>(initialSliderVal);

  // Ranking state
  const sourceRankingItems = useMemo<QuestionOption[]>(
    () => question.rankingItems ?? question.options ?? [],
    [question.rankingItems, question.options]
  );
  const [rankedItems, setRankedItems] =
    useState<QuestionOption[]>(sourceRankingItems);
  const [swapSelectedIndex, setSwapSelectedIndex] = useState<number | null>(
    null
  );

  // Pin image state
  const [pinCoords, setPinCoords] = useState<{ x: number; y: number } | null>(
    null
  );
  const [isDraggingPin, setIsDraggingPin] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Player vote / ranking state
  const [votedPlayerId, setVotedPlayerId] = useState<string | null>(null);
  const [rankedPlayerIds, setRankedPlayerIds] = useState<string[]>([]);

  // Reset local state when question.id changes; apply submittedPayload if it becomes non-null
  const prevQuestionIdRef = useRef<string | null>(null);
  useEffect(() => {
    const questionChanged = prevQuestionIdRef.current !== question.id;
    prevQuestionIdRef.current = question.id;

    if (!questionChanged && !submittedPayload) {
      return;
    }

    setSelectedIds(submittedPayload?.optionIds ?? []);
    setTextValue(submittedPayload?.text ?? '');
    setSliderVal(submittedPayload?.numberValue ?? initialSliderVal);
    if (submittedPayload?.orderedIds && sourceRankingItems.length > 0) {
      const byId = new Map(sourceRankingItems.map((it) => [it.id, it]));
      const restored = submittedPayload.orderedIds
        .map((id) => byId.get(id))
        .filter((it): it is QuestionOption => Boolean(it));
      setRankedItems(
        restored.length === sourceRankingItems.length
          ? restored
          : sourceRankingItems
      );
    } else {
      setRankedItems(sourceRankingItems);
    }
    setSwapSelectedIndex(null);
    setPinCoords(submittedPayload?.pin ?? null);
    setIsDraggingPin(false);
    setVotedPlayerId(submittedPayload?.votedPlayerId ?? null);
    setRankedPlayerIds(submittedPayload?.rankedPlayerIds ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id, submittedPayload]);

  const submitWithTactile = (payload: AnswerPayload) => {
    playerTactileAudio.trigger('submit', themeId);
    onSubmit(payload);
  };

  const primaryCtaCls = getPlayerPrimaryCtaClass(themeId, isLightMode);
  const disabledSubmitCls = isLightMode
    ? 'border border-black/15 bg-slate-200 text-slate-600 shadow-none'
    : 'border border-[var(--border-subtle)] bg-theme-surface text-theme-muted shadow-none';

  // 1. Multiple choice
  if (question.type === 'multiple_choice') {
    const options = question.options ?? [];
    const chosenId = submittedPayload?.optionId;
    const eliminatedSet = new Set(activeHint?.eliminatedOptionIds ?? []);
    const useCompactGrid =
      options.length <= 4 &&
      options.every(
        (opt) =>
          opt.text.length <= 24 &&
          // longer words would break mid-word in half a phone width
          opt.text.split(/\s+/).every((word) => word.length <= 11)
      );

    return (
      <div
        className={
          useCompactGrid ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-1 gap-3'
        }
      >
        {options.map((opt, idx) => {
          const isChosen = chosenId === opt.id;
          const isEliminated = eliminatedSet.has(opt.id);
          const dimmed = Boolean((chosenId && !isChosen) || isEliminated);
          const darkColorCls =
            DARK_OPTION_STYLES[idx % DARK_OPTION_STYLES.length];
          const appleBadgeCls =
            APPLE_OPTION_BADGES[idx % APPLE_OPTION_BADGES.length];

          const tileAppearanceCls = isAppleStudio
            ? isLightMode
              ? isChosen
                ? 'border-theme-accent bg-theme-accent/10 text-theme-primary ring-2 ring-theme-accent/45 shadow-md'
                : 'border-black/12 bg-white/92 text-theme-primary shadow-sm hover:border-theme-accent/45 hover:bg-white'
              : isChosen
              ? 'border-theme-accent bg-theme-accent/20 text-theme-primary ring-2 ring-theme-accent/55 shadow-lg'
              : 'border-white/14 bg-theme-card/88 text-theme-primary shadow-md hover:border-white/28'
            : `bg-gradient-to-br text-white shadow-lg ${darkColorCls} ${
                isChosen
                  ? 'ring-4 ring-theme-accent border-theme-accent scale-[1.01]'
                  : ''
              }`;

          return (
            <SakugaButton
              key={opt.id}
              type="button"
              sakugaPreset="lock_in"
              themeId={themeId}
              appleMode={appleColorMode}
              aria-pressed={isChosen}
              disabled={disabled || isEliminated}
              onClick={() => {
                if (!isChosen) submitWithTactile({ optionId: opt.id });
              }}
              className={`relative flex w-full min-w-0 items-center rounded-2xl border-2 text-left transition-colors ${
                useCompactGrid
                  ? 'min-h-[62px] gap-2.5 px-3 py-3'
                  : 'min-h-[72px] gap-3.5 px-4 py-3.5'
              } ${tileAppearanceCls} ${
                dimmed ? 'opacity-50' : ''
              } ${isEliminated ? 'line-through pointer-events-none' : ''}`}
            >
              <span
                className={`flex shrink-0 items-center justify-center rounded-xl font-display font-extrabold ${
                  isAppleStudio
                    ? appleBadgeCls
                    : 'border border-white/25 bg-black/30 text-white'
                } ${useCompactGrid ? 'h-8 w-8 text-base' : 'h-10 w-10 text-lg'}`}
              >
                {OPTION_LETTERS[idx] ?? idx + 1}
              </span>
              <span
                className={`min-w-0 flex-1 break-words font-bold leading-snug ${
                  useCompactGrid ? 'text-base' : 'text-base'
                }`}
              >
                {opt.text}
              </span>
              {isChosen && (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-theme-accent text-base font-black text-theme-on-accent shadow">
                  ✓
                </span>
              )}
            </SakugaButton>
          );
        })}
      </div>
    );
  }

  // 2. Multi-select
  if (question.type === 'multi_select') {
    const options = question.options ?? [];
    const activeIds = submittedPayload?.optionIds ?? selectedIds;
    const eliminatedSet = new Set(activeHint?.eliminatedOptionIds ?? []);

    const toggleOption = (id: string) => {
      if (isLocked || eliminatedSet.has(id)) return;
      playerTactileAudio.trigger('select', themeId);
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      );
    };

    return (
      <div className="space-y-3">
        <p className="text-center text-sm font-bold tracking-wide text-theme-accent">
          Meerdere antwoorden mogelijk — tik aan & verstuur
        </p>
        <div className="grid grid-cols-1 gap-2.5">
          {options.map((opt, idx) => {
            const checked = activeIds.includes(opt.id);
            const isEliminated = eliminatedSet.has(opt.id);
            return (
              <SakugaButton
                key={opt.id}
                type="button"
                sakugaPreset="select"
                themeId={themeId}
                appleMode={appleColorMode}
                fxScale={0.75}
                aria-pressed={checked}
                disabled={isLocked || isEliminated}
                onClick={() => toggleOption(opt.id)}
                className={`flex min-h-[62px] w-full min-w-0 items-center gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition-colors ${
                  checked
                    ? isLightMode
                      ? 'border-theme-accent bg-theme-accent/12 shadow-sm'
                      : 'border-theme-accent bg-theme-hover/90 shadow-glow'
                    : isLightMode
                    ? 'border-black/12 bg-white/90 hover:border-black/25'
                    : 'border-[var(--border-subtle)] bg-theme-card/85 hover:border-[var(--border-strong)]'
                } ${(isLocked && !checked) || isEliminated ? 'opacity-30' : ''} ${
                  isEliminated ? 'line-through pointer-events-none' : ''
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-base font-black transition ${
                    checked
                      ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                      : isLightMode
                      ? 'border-black/25 bg-white text-transparent'
                      : 'border-[var(--border-strong)] bg-theme-sunken/70 text-transparent'
                  }`}
                >
                  ✓
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                    isLightMode
                      ? 'bg-black/[0.06] text-theme-accent'
                      : 'bg-theme-elevated/80 text-theme-accent'
                  }`}
                >
                  {OPTION_LETTERS[idx] ?? idx + 1}
                </span>
                <span className="min-w-0 flex-1 break-words text-base font-semibold leading-snug text-theme-primary">
                  {opt.text}
                </span>
              </SakugaButton>
            );
          })}
        </div>

        {!submittedPayload && (
          <div
            className={
              selectedIds.length > 0 ? 'sticky bottom-2 z-20 pt-2' : 'pt-2'
            }
          >
            <SakugaButton
              type="button"
              sakugaPreset="submit"
              themeId={themeId}
              appleMode={appleColorMode}
              disabled={isLocked || selectedIds.length === 0}
              onClick={() => submitWithTactile({ optionIds: selectedIds })}
              className={`w-full min-h-[54px] rounded-2xl px-5 py-3.5 text-base font-extrabold transition disabled:cursor-not-allowed ${
                selectedIds.length > 0 ? primaryCtaCls : disabledSubmitCls
              }`}
            >
              {selectedIds.length > 0
                ? `Verstuur keuze (${selectedIds.length})`
                : 'Tik eerst je antwoorden aan'}
            </SakugaButton>
          </div>
        )}
      </div>
    );
  }

  // 3. True / False
  if (question.type === 'true_false') {
    const chosenBool = submittedPayload?.booleanValue;
    return (
      <div className="grid grid-cols-2 gap-3">
        <SakugaButton
          type="button"
          sakugaPreset="lock_in"
          themeId={themeId}
          appleMode={appleColorMode}
          aria-pressed={chosenBool === true}
          disabled={disabled}
          onClick={() => {
            if (chosenBool !== true) submitWithTactile({ booleanValue: true });
          }}
          className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl border-2 bg-gradient-to-br p-4 text-white shadow-lg transition-all ${
            isLightMode
              ? 'from-[#34C759] to-[#248A3D]'
              : 'from-emerald-600/95 to-emerald-900/95'
          } ${
            chosenBool === true
              ? 'border-theme-accent ring-4 ring-theme-accent scale-[1.02]'
              : 'border-emerald-400/55'
          } ${chosenBool === false ? 'opacity-55' : ''}`}
        >
          <span className="text-3xl">✅</span>
          <span className="font-display text-xl font-extrabold tracking-wide">
            WAAR
          </span>
        </SakugaButton>

        <SakugaButton
          type="button"
          sakugaPreset="lock_in"
          themeId={themeId}
          appleMode={appleColorMode}
          aria-pressed={chosenBool === false}
          disabled={disabled}
          onClick={() => {
            if (chosenBool !== false) submitWithTactile({ booleanValue: false });
          }}
          className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl border-2 bg-gradient-to-br p-4 text-white shadow-lg transition-all ${
            isLightMode
              ? 'from-[#FF3B30] to-[#D70015]'
              : 'from-rose-600/95 to-red-900/95'
          } ${
            chosenBool === false
              ? 'border-theme-accent ring-4 ring-theme-accent scale-[1.02]'
              : 'border-rose-400/55'
          } ${chosenBool === true ? 'opacity-55' : ''}`}
        >
          <span className="text-3xl">❌</span>
          <span className="font-display text-xl font-extrabold tracking-wide">
            NIET WAAR
          </span>
        </SakugaButton>
      </div>
    );
  }

  // 4. Open text
  if (question.type === 'open_text') {
    const handleOpenSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (isLocked) return;
      const trimmed = textValue.trim();
      if (!trimmed) return;
      submitWithTactile({ text: trimmed });
    };

    return (
      <form onSubmit={handleOpenSubmit} className="space-y-3">
        {activeHint?.openTextHint && (
          <div
            className={`rounded-2xl border px-3.5 py-2 text-center text-sm font-extrabold ${getSemanticToneClass(
              'power',
              isLightMode
            )}`}
          >
            ✂️ 50/50 Hint: {activeHint.openTextHint}
          </div>
        )}
        <label htmlFor={openTextInputId} className="sr-only">
          Jouw antwoord
        </label>
        <input
          id={openTextInputId}
          type="text"
          value={submittedPayload?.text ?? textValue}
          disabled={isLocked}
          onChange={(e) => setTextValue(e.target.value)}
          placeholder="Typ je antwoord..."
          maxLength={140}
          autoComplete="off"
          className={`w-full min-h-[56px] px-4 py-3 text-base font-semibold disabled:opacity-75 ${getPlayerInputClass(
            themeId,
            isLightMode
          )}`}
        />
        {!submittedPayload && (
          <SakugaButton
            type="submit"
            sakugaPreset="submit"
            themeId={themeId}
            appleMode={appleColorMode}
            disabled={isLocked || textValue.trim().length === 0}
            className={`w-full min-h-[54px] rounded-2xl px-5 py-3.5 text-base font-extrabold transition disabled:cursor-not-allowed disabled:opacity-70 ${primaryCtaCls}`}
          >
            {textValue.trim() ? 'Verstuur antwoord' : 'Typ eerst je antwoord'}
          </SakugaButton>
        )}
      </form>
    );
  }

  // 5. Slider
  if (question.type === 'slider') {
    const min = sliderCfg?.min ?? 0;
    const max = sliderCfg?.max ?? 100;
    const step = sliderCfg?.step && sliderCfg.step > 0 ? sliderCfg.step : 1;
    const unit = sliderCfg?.unit ? ` ${sliderCfg.unit}` : '';
    const displayVal = submittedPayload?.numberValue ?? sliderVal;

    const adjust = (delta: number) => {
      if (isLocked) return;
      playerTactileAudio.trigger('tap', themeId);
      setSliderVal((prev) => snapToStep(prev + delta, min, max, step));
    };

    const hintBand = (() => {
      if (!activeHint?.sliderRange) return null;
      const span = Math.max(1e-9, max - min);
      const leftPct = Math.max(
        0,
        Math.min(100, ((activeHint.sliderRange.min - min) / span) * 100)
      );
      const rightPct = Math.max(
        0,
        Math.min(100, ((activeHint.sliderRange.max - min) / span) * 100)
      );
      return {
        leftPct,
        widthPct: Math.max(2, rightPct - leftPct),
      };
    })();

    return (
      <div className="space-y-4">
        <div
          className={`space-y-4 p-4 ${getPlayerCardClass(
            themeId,
            isLightMode
          )}`}
        >
          {activeHint?.sliderRange && (
            <div
              className={`rounded-2xl border px-3.5 py-2 text-center text-sm font-extrabold ${getSemanticToneClass(
                'power',
                isLightMode
              )}`}
            >
              ✂️ 50/50 Hint: het ligt tussen {activeHint.sliderRange.min}
              {unit} en {activeHint.sliderRange.max}
              {unit}!
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={isLocked || displayVal <= min}
              onClick={() => adjust(-step)}
              aria-label="Minder"
              className={`flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl text-2xl font-bold transition disabled:opacity-35 ${getPlayerSecondaryBtnClass(
                isLightMode
              )}`}
            >
              −
            </button>

            <div className="min-w-0 flex-1 text-center">
              <div className="font-display text-4xl font-extrabold tabular-nums text-theme-accent theme-text-glow">
                {displayVal}
                {unit && (
                  <span className="ml-1 text-lg font-bold text-theme-secondary">
                    {sliderCfg?.unit}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={isLocked || displayVal >= max}
              onClick={() => adjust(step)}
              aria-label="Meer"
              className={`flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl text-2xl font-bold transition disabled:opacity-35 ${getPlayerSecondaryBtnClass(
                isLightMode
              )}`}
            >
              +
            </button>
          </div>

          <div className="px-1">
            <label htmlFor={sliderInputId} className="sr-only">
              Kies een waarde tussen {min}
              {unit} en {max}
              {unit}
            </label>
            <div className="relative flex items-center">
              {hintBand && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-3 -translate-y-1/2 rounded-full bg-purple-500/45 ring-1 ring-purple-400/75"
                  style={{
                    left: `${hintBand.leftPct}%`,
                    width: `${hintBand.widthPct}%`,
                  }}
                />
              )}
              <input
                id={sliderInputId}
                type="range"
                min={min}
                max={max}
                step={step}
                value={displayVal}
                disabled={isLocked}
                onChange={(e) =>
                  setSliderVal(
                    snapToStep(Number(e.target.value), min, max, step)
                  )
                }
                className="festive-slider relative z-10 disabled:cursor-default"
              />
            </div>
            <div className="mt-1.5 flex justify-between text-sm font-semibold text-theme-muted">
              <span>
                {min}
                {unit}
              </span>
              <span>
                {max}
                {unit}
              </span>
            </div>
          </div>
        </div>

        {!submittedPayload && (
          <div className="sticky bottom-2 z-20 pt-2">
            <SakugaButton
              type="button"
              sakugaPreset="lock_in"
              themeId={themeId}
              appleMode={appleColorMode}
              disabled={isLocked}
              onClick={() => submitWithTactile({ numberValue: sliderVal })}
              className={`w-full min-h-[54px] rounded-2xl px-5 py-3.5 text-base font-extrabold transition disabled:opacity-70 ${primaryCtaCls}`}
            >
              Verstuur antwoord
            </SakugaButton>
          </div>
        )}
      </div>
    );
  }

  // 6. Ranking
  if (question.type === 'ranking') {
    const moveItem = (index: number, direction: -1 | 1) => {
      if (isLocked) return;
      const target = index + direction;
      if (target < 0 || target >= rankedItems.length) return;
      playerTactileAudio.trigger('tap', themeId);
      setRankedItems((prev) => {
        const next = [...prev];
        const tmp = next[index];
        next[index] = next[target];
        next[target] = tmp;
        return next;
      });
      setSwapSelectedIndex(null);
    };

    const handleTapRow = (index: number) => {
      if (isLocked) return;
      playerTactileAudio.trigger('select', themeId);
      if (swapSelectedIndex === null) {
        setSwapSelectedIndex(index);
        return;
      }
      if (swapSelectedIndex === index) {
        setSwapSelectedIndex(null);
        return;
      }
      setRankedItems((prev) => {
        const next = [...prev];
        const tmp = next[swapSelectedIndex];
        next[swapSelectedIndex] = next[index];
        next[index] = tmp;
        return next;
      });
      setSwapSelectedIndex(null);
    };

    return (
      <div className="space-y-3">
        {activeHint?.revealedRankingFirstItem && (
          <div
            className={`rounded-2xl border px-3.5 py-2 text-center text-sm font-extrabold ${getSemanticToneClass(
              'power',
              isLightMode
            )}`}
          >
            ✂️ 50/50 Hint: #1 bovenaan is “
            {activeHint.revealedRankingFirstItem.text}”
          </div>
        )}
        <p className="text-center text-sm font-semibold text-theme-secondary">
          Zet in de juiste volgorde (1 = bovenaan). Gebruik omhoog/omlaag of tik
          twee kaarten aan om te wisselen.
        </p>

        <div className="space-y-2">
          {rankedItems.map((item, idx) => {
            const isSelected = swapSelectedIndex === idx;
            return (
              <div
                key={item.id}
                className={`flex min-h-[60px] items-center gap-2 rounded-2xl border-2 px-3 py-2 transition-all ${
                  isSelected
                    ? isLightMode
                      ? 'border-theme-accent bg-theme-accent/12 shadow-sm'
                      : 'border-theme-accent bg-theme-hover shadow-glow'
                    : isLightMode
                    ? 'border-black/12 bg-white/92 shadow-sm'
                    : 'border-[var(--border-subtle)] bg-theme-card/85'
                }`}
              >
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleTapRow(idx)}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border font-display text-base font-extrabold ${
                      isLightMode
                        ? 'border-theme-accent/35 bg-theme-accent/12 text-theme-accent'
                        : 'border-theme-accent/40 bg-theme-accent/20 text-theme-accent'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-base font-bold leading-snug text-theme-primary sm:text-base">
                    {item.text}
                  </span>
                </button>

                {!submittedPayload && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isLocked || idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      aria-label={`Zet ${item.text} omhoog`}
                      className={`flex h-11 w-11 items-center justify-center rounded-xl transition disabled:opacity-25 ${getPlayerSecondaryBtnClass(
                        isLightMode
                      )}`}
                    >
                      <ArrowUp aria-hidden="true" className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isLocked || idx === rankedItems.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      aria-label={`Zet ${item.text} omlaag`}
                      className={`flex h-11 w-11 items-center justify-center rounded-xl transition disabled:opacity-25 ${getPlayerSecondaryBtnClass(
                        isLightMode
                      )}`}
                    >
                      <ArrowDown aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!submittedPayload && (
          <div className="sticky bottom-2 z-20 pt-2">
            <SakugaButton
              type="button"
              sakugaPreset="submit"
              themeId={themeId}
              appleMode={appleColorMode}
              disabled={isLocked || rankedItems.length === 0}
              onClick={() =>
                submitWithTactile({
                  orderedIds: rankedItems.map((item) => item.id),
                })
              }
              className={`w-full min-h-[54px] rounded-2xl px-5 py-3.5 text-base font-extrabold transition ${
                rankedItems.length > 0 && !isLocked
                  ? primaryCtaCls
                  : disabledSubmitCls
              }`}
            >
              Verstuur volgorde
            </SakugaButton>
          </div>
        )}
      </div>
    );
  }

  // 7. Word cloud
  if (question.type === 'word_cloud') {
    const MAX_LEN = 24;
    const handleWordSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (isLocked) return;
      const trimmed = textValue.trim().slice(0, MAX_LEN);
      if (!trimmed) return;
      submitWithTactile({ text: trimmed });
    };

    const currentText = submittedPayload?.text ?? textValue;
    const wordPlaceholder =
      themeId === 'christmas' ? 'Typ één kerstwoord...' : 'Typ één woord...';

    return (
      <form onSubmit={handleWordSubmit} className="space-y-3">
        <div className="relative">
          <label htmlFor={wordCloudInputId} className="sr-only">
            {wordPlaceholder} (maximaal {MAX_LEN} tekens)
          </label>
          <input
            id={wordCloudInputId}
            type="text"
            value={currentText}
            disabled={isLocked}
            onChange={(e) => setTextValue(e.target.value.slice(0, MAX_LEN))}
            placeholder={wordPlaceholder}
            maxLength={MAX_LEN}
            autoComplete="off"
            className={`w-full min-h-[56px] px-4 py-3 pr-16 text-base font-bold disabled:opacity-75 ${getPlayerInputClass(
              themeId,
              isLightMode
            )}`}
          />
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-theme-muted">
            {currentText.length}/{MAX_LEN}
          </span>
        </div>

        {!submittedPayload && (
          <SakugaButton
            type="submit"
            sakugaPreset="submit"
            themeId={themeId}
            appleMode={appleColorMode}
            disabled={isLocked || textValue.trim().length === 0}
            className={`w-full min-h-[54px] rounded-2xl px-5 py-3.5 text-base font-extrabold transition disabled:cursor-not-allowed disabled:opacity-70 ${primaryCtaCls}`}
          >
            {textValue.trim() ? 'Verstuur woord' : 'Typ eerst een woord'}
          </SakugaButton>
        )}
      </form>
    );
  }

  // 8. Pin on image
  if (question.type === 'pin_image') {
    const activePin = submittedPayload?.pin ?? pinCoords;

    const updatePinFromPointer = (clientX: number, clientY: number) => {
      if (isLocked || !imgRef.current) return;
      const rect = imgRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      setPinCoords({
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
      });
    };

    const handlePinPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (isLocked || !question.media?.imageUrl) return;
      e.preventDefault();
      playerTactileAudio.trigger('select', themeId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
      setIsDraggingPin(true);
      updatePinFromPointer(e.clientX, e.clientY);
    };

    const handlePinPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingPin || isLocked) return;
      e.preventDefault();
      updatePinFromPointer(e.clientX, e.clientY);
    };

    const finishPinDrag = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingPin) return;
      setIsDraggingPin(false);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if capture was already released
      }
    };

    const nudgePin = (dx: number, dy: number) => {
      if (isLocked || !question.media?.imageUrl) return;
      playerTactileAudio.trigger('tap', themeId);
      const base = pinCoords ?? { x: 0.5, y: 0.5 };
      setPinCoords({
        x: Number(Math.max(0, Math.min(1, base.x + dx)).toFixed(4)),
        y: Number(Math.max(0, Math.min(1, base.y + dy)).toFixed(4)),
      });
    };

    return (
      <div className="space-y-3">
        <p className="text-center text-sm font-semibold text-theme-accent">
          {activePin
            ? '📍 Pin geplaatst! Sleep of tik ergens anders om hem te verplaatsen.'
            : '🎯 Tik of sleep op de afbeelding om je pin te plaatsen'}
        </p>

        <div
          onPointerDown={handlePinPointerDown}
          onPointerMove={handlePinPointerMove}
          onPointerUp={finishPinDrag}
          onPointerCancel={finishPinDrag}
          onLostPointerCapture={finishPinDrag}
          style={{ touchAction: 'none' }}
          className={`relative w-full overflow-hidden rounded-2xl border-2 border-theme-accent/45 select-none ${
            isLightMode ? 'bg-black/[0.04]' : 'bg-theme-deep/80'
          } ${isLocked ? 'cursor-default' : 'cursor-crosshair'}`}
        >
          {question.media?.imageUrl ? (
            <img
              ref={imgRef}
              src={question.media.imageUrl}
              alt="Afbeelding voor pin-vraag"
              draggable={false}
              className="block h-auto w-full select-none object-contain"
            />
          ) : (
            <div className="flex h-48 items-center justify-center text-base text-theme-muted">
              Geen afbeelding beschikbaar
            </div>
          )}

          {activePin && (
            <div
              style={{
                left: `${activePin.x * 100}%`,
                top: `${activePin.y * 100}%`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            >
              <span className="block h-2.5 w-2.5 rounded-full border border-theme-canvas bg-theme-accent shadow" />
              <span
                className={`absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white bg-theme-highlight text-sm shadow-glow transition-transform ${
                  isDraggingPin
                    ? '-translate-y-8 scale-110'
                    : '-translate-y-1/2'
                }`}
              >
                📍
              </span>
            </div>
          )}
        </div>

        {/* Keyboard & fine-tune nudge controls */}
        {!submittedPayload && question.media?.imageUrl && (
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => nudgePin(-0.02, 0)}
              aria-label="Pin naar links"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition disabled:opacity-40 ${getPlayerSecondaryBtnClass(
                isLightMode
              )}`}
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => nudgePin(0, -0.02)}
              aria-label="Pin omhoog"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition disabled:opacity-40 ${getPlayerSecondaryBtnClass(
                isLightMode
              )}`}
            >
              <ArrowUp aria-hidden="true" className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => nudgePin(0, 0.02)}
              aria-label="Pin omlaag"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition disabled:opacity-40 ${getPlayerSecondaryBtnClass(
                isLightMode
              )}`}
            >
              <ArrowDown aria-hidden="true" className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => nudgePin(0.02, 0)}
              aria-label="Pin naar rechts"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition disabled:opacity-40 ${getPlayerSecondaryBtnClass(
                isLightMode
              )}`}
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        )}

        {!submittedPayload && (
          <div className={pinCoords ? 'sticky bottom-2 z-20 pt-2' : 'pt-2'}>
            <SakugaButton
              type="button"
              sakugaPreset="lock_in"
              themeId={themeId}
              appleMode={appleColorMode}
              disabled={isLocked || !pinCoords}
              onClick={() => pinCoords && submitWithTactile({ pin: pinCoords })}
              className={`w-full min-h-[54px] rounded-2xl px-5 py-3.5 text-base font-extrabold transition disabled:cursor-not-allowed ${
                pinCoords ? primaryCtaCls : disabledSubmitCls
              }`}
            >
              {pinCoords ? 'Verstuur pin' : 'Tik eerst op de afbeelding'}
            </SakugaButton>
          </div>
        )}
      </div>
    );
  }

  // 9. Player vote (compact 2-col grid)
  if (question.type === 'player_vote') {
    const allowSelf = Boolean(question.playerVoteConfig?.allowSelfVote);
    const activeTargetId = submittedPayload?.votedPlayerId ?? votedPlayerId;
    const chosenName = players.find((p) => p.id === activeTargetId)?.name;
    const targetNoun = themeId === 'christmas' ? 'familielid' : 'speler';

    return (
      <div className="space-y-3">
        <p className="text-center text-sm font-semibold text-theme-accent">
          Kies 1 {targetNoun}{' '}
          {allowSelf ? '(mag ook jezelf zijn!)' : '(behalve jezelf)'}
        </p>

        <PlayerGridPicker
          players={players}
          excludePlayerId={allowSelf ? undefined : currentPlayerId}
          mode="single"
          selectedId={activeTargetId}
          disabled={isLocked}
          onSelectSingle={(pid) => setVotedPlayerId(pid)}
        />

        {!submittedPayload && (
          <div className={votedPlayerId ? 'sticky bottom-2 z-20 pt-2' : 'pt-2'}>
            <SakugaButton
              type="button"
              sakugaPreset="submit"
              themeId={themeId}
              appleMode={appleColorMode}
              disabled={isLocked || !votedPlayerId}
              onClick={() =>
                votedPlayerId && submitWithTactile({ votedPlayerId })
              }
              className={`w-full min-h-[52px] rounded-2xl px-5 py-3 text-base font-extrabold transition disabled:cursor-not-allowed ${
                votedPlayerId ? primaryCtaCls : disabledSubmitCls
              }`}
            >
              {chosenName
                ? `✅ Stem op ${chosenName}`
                : 'Tik eerst iemand aan'}
            </SakugaButton>
          </div>
        )}
      </div>
    );
  }

  // 10. Player ranking Top 3 (compact 2-col grid)
  if (question.type === 'player_ranking') {
    const allowSelf = Boolean(question.playerVoteConfig?.allowSelfVote);
    const excludeId = allowSelf ? undefined : currentPlayerId;
    const eligibleCount = players.filter((p) => p.id !== excludeId).length;
    const needed = Math.min(3, eligibleCount);
    const activeRankedIds =
      submittedPayload?.rankedPlayerIds ?? rankedPlayerIds;

    return (
      <div className="space-y-3">
        <p className="text-center text-sm font-semibold text-theme-accent">
          Tik eerst je nummer 1 aan, dan 2 en dan 3
        </p>

        <PlayerGridPicker
          players={players}
          excludePlayerId={excludeId}
          mode="top3"
          selectedIds={activeRankedIds}
          disabled={isLocked}
          onChangeTop3={(ids) => setRankedPlayerIds(ids)}
        />

        {!submittedPayload && (
          <div
            className={
              rankedPlayerIds.length >= needed
                ? 'sticky bottom-2 z-20 pt-2'
                : 'pt-2'
            }
          >
            <SakugaButton
              type="button"
              sakugaPreset="submit"
              themeId={themeId}
              appleMode={appleColorMode}
              disabled={isLocked || rankedPlayerIds.length < needed}
              onClick={() => submitWithTactile({ rankedPlayerIds })}
              className={`w-full min-h-[52px] rounded-2xl px-5 py-3 text-base font-extrabold transition disabled:cursor-not-allowed ${
                rankedPlayerIds.length >= needed
                  ? primaryCtaCls
                  : disabledSubmitCls
              }`}
            >
              {rankedPlayerIds.length >= needed
                ? '✅ Verstuur top 3'
                : `Kies nog ${needed - rankedPlayerIds.length} speler${
                    needed - rankedPlayerIds.length === 1 ? '' : 's'
                  }`}
            </SakugaButton>
          </div>
        )}
      </div>
    );
  }

  return null;
}
