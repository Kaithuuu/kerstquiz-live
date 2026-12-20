import { useId } from 'react';
import { Moon, Palette, Sparkles, Sun, Zap } from 'lucide-react';
import type {
  AppleColorMode,
  PowerUpDraftMode,
  QuizSettings,
  QuizThemeId,
} from '@shared/types';
import { pluralizeNl } from '../../lib/labels';
import {
  THEME_LIST,
  getThemePreviewSwatches,
  useOptionalTheme,
} from '../../theme';

export interface QuizSettingsFieldsProps {
  settings: QuizSettings;
  onChange: (patch: Partial<QuizSettings>) => void;
  mode: 'live' | 'default';
  idPrefix?: string;
}

export function QuizSettingsFields({
  settings,
  onChange,
  mode,
  idPrefix,
}: QuizSettingsFieldsProps) {
  const reactId = useId();
  const baseId = idPrefix ? `${idPrefix}-${reactId}` : reactId;
  const rerollsId = `${baseId}-rerolls`;
  const leaderboardId = `${baseId}-leaderboard`;
  const speedId = `${baseId}-speed-bonus`;
  const speedLabelId = `${baseId}-speed-bonus-label`;
  const powerId = `${baseId}-powerups`;
  const powerLabelId = `${baseId}-powerups-label`;

  const themeCtx = useOptionalTheme();
  const powerUpsEnabled = settings.powerUpsEnabled !== false;
  const draftMode: PowerUpDraftMode = settings.powerUpDraftMode ?? 'draft_3';
  const selectedTheme: QuizThemeId | undefined =
    settings.theme ?? (mode === 'live' ? themeCtx?.themeId : undefined);
  const selectedAppleMode: AppleColorMode =
    settings.appleColorMode ?? themeCtx?.appleColorMode ?? 'light';

  const handleThemePick = (nextTheme: QuizThemeId | undefined) => {
    if (!nextTheme) {
      onChange({ theme: undefined, appleColorMode: undefined });
      return;
    }
    if (mode === 'live') {
      themeCtx?.setThemeLocal(nextTheme, selectedAppleMode);
    }
    onChange({
      theme: nextTheme,
      ...(nextTheme === 'apple_studio'
        ? { appleColorMode: selectedAppleMode }
        : {}),
    });
  };

  const handleAppleModePick = (nextMode: AppleColorMode) => {
    if (mode === 'live') {
      themeCtx?.setThemeLocal('apple_studio', nextMode);
    }
    onChange({ theme: 'apple_studio', appleColorMode: nextMode });
  };

  return (
    <div className="space-y-5">
      <p className="text-xs text-festive-muted">
        {mode === 'live'
          ? 'Live-sessie: wijzigingen gelden direct voor alle verbonden spelers en schermen.'
          : 'Standaardinstellingen voor deze quiz wanneer een nieuwe speelsessie start.'}
      </p>

      {/* Compact Theme & Apple Light/Dark Picker */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/75 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-festive-champagne">
              <Palette className="h-4 w-4 text-festive-gold" aria-hidden="true" />
              {mode === 'live'
                ? 'Podiumthema (TV & Spelers)'
                : 'Voorkeursthema voor deze quiz'}
            </span>
            <p className="mt-0.5 text-xs text-festive-secondary">
              {mode === 'live'
                ? 'Past direct het uiterlijk, de Openverse-muziek en de effecten op TV en telefoons aan.'
                : 'Optioneel: activeert dit thema automatisch zodra deze quiz wordt geladen.'}
            </p>
          </div>

          {mode === 'default' && selectedTheme && (
            <button
              type="button"
              onClick={() => handleThemePick(undefined)}
              className="rounded-lg border border-[var(--border-subtle)] bg-festive-evergreen px-2.5 py-1 text-xs font-semibold text-festive-secondary transition hover:border-[var(--border-strong)] hover:text-festive-champagne"
            >
              Huidig thema behouden
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Kies thema"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
        >
          {THEME_LIST.map((cfg) => {
            const active = selectedTheme === cfg.id;
            const sw = getThemePreviewSwatches(
              cfg.id,
              cfg.id === 'apple_studio' ? selectedAppleMode : 'light'
            );
            return (
              <button
                key={cfg.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleThemePick(cfg.id)}
                className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                  active
                    ? 'bg-festive-card text-festive-champagne shadow-sm'
                    : 'border-[var(--border-subtle)] bg-festive-evergreen/70 text-festive-secondary hover:border-[var(--border-strong)] hover:text-festive-champagne'
                }`}
                style={
                  active
                    ? {
                        borderColor: `${sw.accent}AA`,
                        boxShadow: `0 0 0 1px ${sw.accent}44`,
                      }
                    : undefined
                }
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                  style={{ backgroundColor: sw.accent }}
                />
                <span aria-hidden="true" className="shrink-0">
                  {cfg.badgeEmoji}
                </span>
                <span className="truncate">{cfg.shortName}</span>
              </button>
            );
          })}
        </div>

        {selectedTheme === 'apple_studio' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            <span className="text-xs font-medium text-festive-muted">
              Apple Studio kleurmodus:
            </span>
            <div
              role="group"
              aria-label="Apple Studio kleurmodus"
              className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-festive-evergreen p-1 text-xs font-bold"
            >
              <button
                type="button"
                aria-pressed={selectedAppleMode === 'light'}
                onClick={() => handleAppleModePick('light')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                  selectedAppleMode === 'light'
                    ? 'bg-[#F5F5F7] text-[#1D1D1F] shadow-sm'
                    : 'text-festive-secondary hover:text-festive-champagne'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Porcelain Light</span>
              </button>
              <button
                type="button"
                aria-pressed={selectedAppleMode === 'dark'}
                onClick={() => handleAppleModePick('dark')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                  selectedAppleMode === 'dark'
                    ? 'bg-[#2997FF] text-slate-950 shadow-sm'
                    : 'text-festive-secondary hover:text-festive-champagne'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Obsidian Dark</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Standaard Rerolls */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/75 p-4">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor={rerollsId}
              className="text-sm font-semibold text-festive-champagne"
            >
              Standaard rerolls per speler
            </label>
            <span className="rounded-lg border border-festive-reroll/35 bg-festive-reroll/15 px-2.5 py-0.5 font-mono text-sm font-bold tabular-nums text-festive-reroll">
              {settings.defaultRerolls}
            </span>
          </div>
          <input
            id={rerollsId}
            type="range"
            min={0}
            max={10}
            step={1}
            value={settings.defaultRerolls}
            onChange={(e) =>
              onChange({ defaultRerolls: Number(e.target.value) })
            }
            className="festive-slider mt-2"
          />
          <div className="mt-1 flex justify-between text-xs text-festive-muted tabular-nums">
            <span>0 (uit)</span>
            <span>3 (standaard)</span>
            <span>10</span>
          </div>
        </div>

        {/* Tussenstand interval */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/75 p-4">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor={leaderboardId}
              className="text-sm font-semibold text-festive-champagne"
            >
              Tussenstand-interval
            </label>
            <span className="rounded-lg border border-[var(--border-gold)] bg-festive-gold/15 px-2.5 py-0.5 font-mono text-sm font-bold tabular-nums text-festive-gold">
              {settings.leaderboardInterval}
            </span>
          </div>
          <input
            id={leaderboardId}
            type="range"
            min={0}
            max={10}
            step={1}
            value={settings.leaderboardInterval}
            onChange={(e) =>
              onChange({ leaderboardInterval: Number(e.target.value) })
            }
            className="festive-slider mt-2"
          />
          <p className="mt-1 text-xs text-festive-secondary">
            {settings.leaderboardInterval === 0
              ? '0 = Alleen aan het einde van een ronde of handmatig'
              : `Automatisch na elke ${settings.leaderboardInterval} ${pluralizeNl(
                  settings.leaderboardInterval,
                  'vraag',
                  'vragen'
                )}`}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Snelheidsbonus */}
        <div className="flex items-start justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/75 p-4">
          <div>
            <label
              id={speedLabelId}
              htmlFor={speedId}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-festive-champagne"
            >
              <Zap className="h-4 w-4 text-festive-gold" />
              Snelheidsbonus
            </label>
            <p className="mt-1 text-xs leading-relaxed text-festive-secondary">
              Snellere goede antwoorden leveren tot +300 bonuspunten op.
            </p>
          </div>
          <button
            id={speedId}
            type="button"
            role="switch"
            aria-checked={settings.speedBonusEnabled}
            aria-labelledby={speedLabelId}
            onClick={() =>
              onChange({ speedBonusEnabled: !settings.speedBonusEnabled })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
              settings.speedBonusEnabled
                ? 'border-emerald-400/60 bg-emerald-500'
                : 'border-[var(--border-strong)] bg-festive-evergreen'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-festive-champagne shadow transition ${
                settings.speedBonusEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Power-ups */}
        <div className="rounded-xl border border-festive-power/30 bg-festive-sunken/75 p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <label
                id={powerLabelId}
                htmlFor={powerId}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-festive-champagne"
              >
                <Sparkles className="h-4 w-4 text-festive-power" />
                Strategische ronde power-ups
              </label>
              <p className="mt-1 text-xs leading-relaxed text-festive-secondary">
                Spelers kiezen bij elke ronde 1 geheime power-up.
              </p>
            </div>
            <button
              id={powerId}
              type="button"
              role="switch"
              aria-checked={powerUpsEnabled}
              aria-labelledby={powerLabelId}
              onClick={() => onChange({ powerUpsEnabled: !powerUpsEnabled })}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                powerUpsEnabled
                  ? 'border-festive-power/70 bg-festive-power'
                  : 'border-[var(--border-strong)] bg-festive-evergreen'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-festive-champagne shadow transition ${
                  powerUpsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {powerUpsEnabled && (
            <div className="mt-3 flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <span className="text-xs font-medium text-festive-muted">
                Keuzemodus:
              </span>
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-festive-evergreen p-1 text-xs font-semibold">
                <button
                  type="button"
                  aria-pressed={draftMode === 'draft_3'}
                  onClick={() => onChange({ powerUpDraftMode: 'draft_3' })}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    draftMode === 'draft_3'
                      ? 'bg-festive-power text-white'
                      : 'text-festive-secondary hover:text-festive-champagne'
                  }`}
                >
                  3 uit 7 + Willekeurig
                </button>
                <button
                  type="button"
                  aria-pressed={draftMode === 'all_7'}
                  onClick={() => onChange({ powerUpDraftMode: 'all_7' })}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    draftMode === 'all_7'
                      ? 'bg-festive-power text-white'
                      : 'text-festive-secondary hover:text-festive-champagne'
                  }`}
                >
                  Alle 7 vrij
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
