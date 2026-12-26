import { memo, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Monitor,
  Moon,
  Palette,
  Radio,
  Sun,
} from 'lucide-react';
import type {
  AppleColorMode,
  QuizThemeId,
} from '@shared/types';
import { socket } from '../../socket';
import {
  THEME_LIST,
  getThemeConfig,
  getThemePreviewSwatches,
  useTheme,
} from '../../theme';
import { BorderBeam } from '../magic';
import { HuashuPreviewCanvas } from '../../vfx/huashu';
import { PixelFxShowcase } from '../../vfx/pixelfx';

interface ThemeSelectorBannerProps {
  isLobby: boolean;
  activeTheme: QuizThemeId;
  appleColorMode: AppleColorMode;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

interface ThemeCardMeta {
  vfxAudioBadge: string;
  vibeTag: string;
}

const THEME_CARD_META: Record<QuizThemeId, ThemeCardMeta> = {
  pub_tavern: {
    vfxAudioBadge: 'PixelFX • Jazz Pub',
    vibeTag: 'Mahonie, koper & haardgloed',
  },
  pub_arcade: {
    vfxAudioBadge: 'PixelFX • 16-Bit Chiptune',
    vibeTag: 'Neon CRT-show & boss-energie',
  },
  pub_chalkboard: {
    vfxAudioBadge: 'PixelFX • Kroeg',
    vibeTag: 'Leisteen krijtbord & kroeglicht',
  },
  christmas: {
    vfxAudioBadge: 'Huashu • Aquarel & Goud',
    vibeTag: 'Ghibli winternacht & bladgoud',
  },
  apple_studio: {
    vfxAudioBadge: 'Apple • Liquid Glass',
    vibeTag: 'Porcelain Light of Obsidian Dark',
  },
};

function AppleStudioPreviewTile({ mode }: { mode: AppleColorMode }) {
  const isDark = mode === 'dark';

  return (
    <div
      className="relative h-[104px] w-full overflow-hidden select-none"
      style={{
        background: isDark
          ? 'radial-gradient(circle at 20% 18%, rgba(41, 151, 255, 0.34), transparent 56%), radial-gradient(circle at 84% 82%, rgba(191, 90, 242, 0.24), transparent 52%), linear-gradient(155deg, #07070A 0%, #121218 55%, #0A0A0D 100%)'
          : 'radial-gradient(circle at 18% 16%, rgba(0, 113, 227, 0.2), transparent 54%), radial-gradient(circle at 86% 24%, rgba(90, 200, 250, 0.26), transparent 50%), radial-gradient(circle at 50% 100%, rgba(175, 82, 222, 0.12), transparent 55%), linear-gradient(160deg, #FFFFFF 0%, #F5F5F7 54%, #E8EBF2 100%)',
      }}
      aria-hidden="true"
    >
      {/* Subtle studio dot grid */}
      <div
        className="absolute inset-0 opacity-45"
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)'
            : 'radial-gradient(rgba(29,29,31,0.11) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
      />

      {/* Luminous glass orb behind preview card */}
      <div
        className="absolute -right-3 -top-3 h-16 w-16 rounded-full blur-xl"
        style={{
          background: isDark
            ? 'rgba(41, 151, 255, 0.35)'
            : 'rgba(0, 113, 227, 0.22)',
        }}
      />

      {/* Miniature Liquid Glass UI stage card */}
      <div className="relative z-10 flex h-full w-full items-end justify-center px-3 pt-7 pb-2">
        <div
          className="w-full max-w-[172px] rounded-xl p-2 backdrop-blur-md transition-colors duration-200"
          style={{
            background: isDark
              ? 'rgba(28, 28, 36, 0.76)'
              : 'rgba(255, 255, 255, 0.78)',
            border: isDark
              ? '1px solid rgba(255, 255, 255, 0.16)'
              : '1px solid rgba(255, 255, 255, 0.92)',
            boxShadow: isDark
              ? '0 10px 24px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.16)'
              : '0 8px 20px rgba(15, 23, 42, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.96)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF5F57]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#FEBC2E]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#28C840]" />
            </div>
            <span
              className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold tracking-tight leading-none"
              style={{
                background: isDark
                  ? 'rgba(41, 151, 255, 0.22)'
                  : 'rgba(0, 113, 227, 0.12)',
                color: isDark ? '#7CC4FF' : '#0071E3',
              }}
            >
              {isDark ? 'Obsidian' : 'Porcelain'}
            </span>
          </div>

          <div
            className="mt-1.5 h-1.5 w-3/4 rounded-full"
            style={{
              background: isDark
                ? 'rgba(245, 245, 247, 0.88)'
                : 'rgba(29, 29, 31, 0.85)',
            }}
          />
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <div
              className="h-3.5 rounded-md"
              style={{
                background: isDark
                  ? 'rgba(41, 151, 255, 0.28)'
                  : 'rgba(0, 113, 227, 0.14)',
                border: isDark
                  ? '1px solid rgba(41, 151, 255, 0.45)'
                  : '1px solid rgba(0, 113, 227, 0.28)',
              }}
            />
            <div
              className="h-3.5 rounded-md"
              style={{
                background: isDark
                  ? 'rgba(255, 255, 255, 0.08)'
                  : 'rgba(29, 29, 31, 0.06)',
                border: isDark
                  ? '1px solid rgba(255, 255, 255, 0.12)'
                  : '1px solid rgba(29, 29, 31, 0.09)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function ThemeLiveThumbnail({
  id,
  appleColorMode,
  isSelected,
}: {
  id: QuizThemeId;
  appleColorMode: AppleColorMode;
  isSelected: boolean;
}) {
  if (id === 'pub_tavern') {
    return (
      <div
        className="relative h-[104px] w-full overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 50% 85%, rgba(242, 184, 75, 0.24), transparent 58%), radial-gradient(circle at 20% 25%, rgba(217, 125, 43, 0.24), transparent 50%), linear-gradient(160deg, #140B08 0%, #2C1A12 58%, #160C09 100%)',
        }}
      >
        {isSelected ? (
          <PixelFxShowcase
            preset="pub_tavern"
            variant="pub_tavern"
            width="100%"
            height={104}
            className="h-full w-full"
            ariaLabel="Live PixelFX voorbeeld voor Pixel-Tavern Pub"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-3xl opacity-80" aria-hidden="true">
            🍺
          </div>
        )}
      </div>
    );
  }

  if (id === 'pub_arcade') {
    return (
      <div
        className="relative h-[104px] w-full overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 22% 20%, rgba(255, 59, 139, 0.28), transparent 52%), radial-gradient(circle at 80% 22%, rgba(0, 229, 255, 0.26), transparent 52%), linear-gradient(160deg, #070912 0%, #161E38 56%, #090B14 100%)',
        }}
      >
        {isSelected ? (
          <PixelFxShowcase
            preset="pub_arcade"
            variant="pub_arcade"
            width="100%"
            height={104}
            className="h-full w-full"
            ariaLabel="Live PixelFX voorbeeld voor 16-Bit Arcade Show"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-3xl opacity-80" aria-hidden="true">
            🕹️
          </div>
        )}
        <div className="theme-arcade-crt absolute inset-0" aria-hidden="true" />
      </div>
    );
  }

  if (id === 'pub_chalkboard') {
    return (
      <div
        className="relative h-[104px] w-full overflow-hidden"
        style={{
          backgroundColor: '#161D1B',
          backgroundImage:
            'radial-gradient(ellipse at 50% 0%, rgba(243, 201, 105, 0.24), transparent 60%), radial-gradient(rgba(247, 245, 238, 0.08) 1px, transparent 0)',
          backgroundSize: '100% 100%, 16px 16px',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-lg border border-dashed border-[#F7F5EE]/20"
        />
        {isSelected ? (
          <PixelFxShowcase
            preset="pub_chalkboard"
            variant="pub_chalkboard"
            width="100%"
            height={104}
            className="h-full w-full"
            ariaLabel="Live PixelFX voorbeeld voor Chalkboard Pub"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-3xl opacity-80" aria-hidden="true">
            🎯
          </div>
        )}
      </div>
    );
  }

  if (id === 'christmas') {
    return (
      <div
        className="relative h-[104px] w-full overflow-hidden bg-[#0B211B]"
        style={
          !isSelected
            ? {
                background:
                  'radial-gradient(circle at 50% 25%, rgba(245, 196, 81, 0.22), transparent 58%), linear-gradient(160deg, #071913 0%, #103226 60%, #091C16 100%)',
              }
            : undefined
        }
      >
        {isSelected ? (
          <HuashuPreviewCanvas
            width={240}
            height={104}
            className="h-[104px] w-full rounded-none object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-3xl opacity-85" aria-hidden="true">
            🎄
          </div>
        )}
      </div>
    );
  }

  return <AppleStudioPreviewTile mode={appleColorMode} />;
}

export const ThemeSelectorBanner = memo(function ThemeSelectorBanner({
  isLobby,
  activeTheme: serverActiveTheme,
  appleColorMode: serverAppleColorMode,
  onNotify,
}: ThemeSelectorBannerProps) {
  const {
    themeId,
    appleColorMode,
    theme,
    setThemeLocal,
    syncFromServerState,
  } = useTheme();

  const [expanded, setExpanded] = useState<boolean>(isLobby);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const prevIsLobbyRef = useRef<boolean>(isLobby);

  // Auto-expand when entering Lobby; auto-collapse to a compact bar once live gameplay starts
  useEffect(() => {
    if (prevIsLobbyRef.current !== isLobby) {
      setExpanded(isLobby);
      prevIsLobbyRef.current = isLobby;
    }
  }, [isLobby]);

  const activeThemeId = themeId;
  const activeAppleMode = appleColorMode;
  const activeSwatches = getThemePreviewSwatches(activeThemeId, activeAppleMode);
  const activeMeta = THEME_CARD_META[activeThemeId];

  const handleSelectTheme = (
    nextTheme: QuizThemeId,
    nextAppleMode: AppleColorMode = activeAppleMode
  ) => {
    const requestKey = `${nextTheme}:${nextAppleMode}`;
    const prevTheme = serverActiveTheme;
    const prevAppleMode = serverAppleColorMode;

    // Immediate optimistic local feedback so Host Studio accent & card selection react with 0ms delay
    setThemeLocal(nextTheme, nextAppleMode);
    setPendingKey(requestKey);

    socket.emit(
      'host:set_theme',
      { theme: nextTheme, appleColorMode: nextAppleMode },
      (res) => {
        setPendingKey((cur) => (cur === requestKey ? null : cur));
        if (!res?.ok) {
          syncFromServerState(prevTheme, prevAppleMode);
          onNotify?.(
            res?.error || 'Kon thema niet wijzigen op de server.',
            'error'
          );
          return;
        }
        if (res.data) {
          syncFromServerState(res.data.theme, res.data.appleColorMode);
        }
        const chosenCfg = getThemeConfig(nextTheme);
        if (nextTheme === 'apple_studio') {
          const modeLabel =
            nextAppleMode === 'light' ? 'Porcelain Light' : 'Obsidian Dark';
          onNotify?.(
            `Apple Studio (${modeLabel}) actief op TV & spelers!`,
            'success'
          );
        } else {
          onNotify?.(
            `Thema "${chosenCfg.name}" direct actief op TV & spelers!`,
            'success'
          );
        }
      }
    );
  };

  return (
    <section
      aria-label="Publiek & Spelers Thema-Studio"
      className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 shadow-glass backdrop-blur-md"
    >
      {/* Subtle top studio accent hairline reflecting active TV/Player theme */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full transition-colors duration-300"
        style={{
          background: `linear-gradient(90deg, transparent 0%, rgb(var(--theme-accent-rgb) / 0.75) 25%, rgb(var(--theme-accent-rgb) / 0.95) 50%, rgb(var(--theme-accent-rgb) / 0.75) 75%, transparent 100%)`,
        }}
      />

      {/* Header / Compact Active Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-base"
            style={{
              backgroundColor: 'rgb(var(--theme-accent-rgb) / 0.14)',
              borderColor: 'rgb(var(--theme-accent-rgb) / 0.4)',
              color: 'var(--theme-accent)',
            }}
          >
            <Palette className="h-4 w-4" aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold tracking-tight text-theme-primary">
                Podiumthema voor TV &amp; Spelers
              </h2>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'rgb(var(--theme-accent-rgb) / 0.14)',
                  borderColor: 'rgb(var(--theme-accent-rgb) / 0.42)',
                  color: 'var(--theme-accent)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full animate-pulse"
                  style={{ backgroundColor: activeSwatches.accent }}
                />
                <span>
                  {theme.badgeEmoji} {theme.name}
                  {activeThemeId === 'apple_studio'
                    ? ` · ${activeAppleMode === 'light' ? 'Porcelain Light' : 'Obsidian Dark'}`
                    : ''}
                </span>
              </span>
              {!expanded && (
                <span className="hidden lg:inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-theme-sunken/80 px-2.5 py-0.5 text-xs font-medium text-theme-secondary">
                  {activeMeta.vfxAudioBadge}
                </span>
              )}
            </div>
            {expanded ? (
              <p className="mt-0.5 text-xs text-theme-muted">
                Kies een thema om <code className="font-mono text-theme-secondary">/tv</code> en alle{' '}
                <code className="font-mono text-theme-secondary">/play</code> schermen direct live te transformeren.
                Het Host-paneel blijft rustig en donker.
              </p>
            ) : (
              <p className="mt-0.5 hidden sm:block text-xs text-theme-muted">
                Actief op TV &amp; Spelers — wissel op elk moment live zonder de quiz te onderbreken.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick inline Light/Dark toggle when collapsed on Apple Studio */}
          {!expanded && activeThemeId === 'apple_studio' && (
            <div
              role="group"
              aria-label="Apple Studio kleurmodus"
              className="hidden sm:inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-theme-sunken/85 p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                aria-pressed={activeAppleMode === 'light'}
                onClick={() => handleSelectTheme('apple_studio', 'light')}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition ${
                  activeAppleMode === 'light'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-theme-muted hover:text-theme-primary'
                }`}
              >
                <Sun className="h-3 w-3" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                aria-pressed={activeAppleMode === 'dark'}
                onClick={() => handleSelectTheme('apple_studio', 'dark')}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition ${
                  activeAppleMode === 'dark'
                    ? 'bg-[#2997FF] text-slate-950 shadow-sm'
                    : 'text-theme-muted hover:text-theme-primary'
                }`}
              >
                <Moon className="h-3 w-3" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          )}

          {/* Compact quick-swatch pills when collapsed during live gameplay */}
          {!expanded && (
            <div
              role="group"
              aria-label="Snel thema kiezen"
              className="hidden md:flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-theme-sunken/75 p-1"
            >
              {THEME_LIST.map((item) => {
                const isSelected = item.id === activeThemeId;
                const sw = getThemePreviewSwatches(item.id, activeAppleMode);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    title={`Schakel naar ${item.name}`}
                    aria-label={`Schakel naar ${item.name}`}
                    onClick={() => handleSelectTheme(item.id)}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border text-sm transition ${
                      isSelected
                        ? 'scale-105 bg-theme-elevated shadow-sm'
                        : 'border-transparent hover:bg-theme-card opacity-75 hover:opacity-100'
                    }`}
                    style={
                      isSelected
                        ? { borderColor: sw.accent }
                        : undefined
                    }
                  >
                    <span aria-hidden="true">{item.badgeEmoji}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-theme-card px-3 py-1.5 text-xs font-bold text-theme-primary transition hover:bg-theme-elevated"
          >
            {expanded ? (
              <>
                <span>Minimaliseer</span>
                <ChevronUp className="h-3.5 w-3.5 text-theme-muted" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>Thema&apos;s (5)</span>
                <ChevronDown className="h-3.5 w-3.5 text-theme-muted" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Expanded 5-Theme Live Preview Gallery */}
      {expanded && (
        <div className="border-t border-[var(--border-subtle)] px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {THEME_LIST.map((cfg) => {
              const isSelected = cfg.id === activeThemeId;
              const isApple = cfg.id === 'apple_studio';
              const meta = THEME_CARD_META[cfg.id];
              const swatches = getThemePreviewSwatches(
                cfg.id,
                isApple ? activeAppleMode : 'light'
              );
              const isPending = pendingKey?.startsWith(`${cfg.id}:`);

              return (
                <div
                  key={cfg.id}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border transition-all duration-200 ${
                    isSelected
                      ? 'bg-theme-elevated/95 shadow-lg'
                      : 'border-[var(--border-subtle)] bg-theme-card/85 hover:border-[var(--border-strong)] hover:bg-theme-elevated/70'
                  }`}
                  style={
                    isSelected
                      ? {
                          borderColor: `${swatches.accent}99`,
                          boxShadow: `0 12px 30px rgba(0, 0, 0, 0.42), 0 0 0 1px ${swatches.accent}55`,
                        }
                      : undefined
                  }
                >
                  {isSelected && (
                    <BorderBeam
                      size={130}
                      duration={9}
                      borderWidth={1.6}
                      colorFrom={swatches.accent}
                      colorTo={swatches.secondary}
                    />
                  )}

                  {/* Primary selectable theme button (valid HTML — never nests the Apple Light/Dark toggle) */}
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    disabled={Boolean(isPending)}
                    onClick={() => handleSelectTheme(cfg.id)}
                    className="flex flex-1 flex-col text-left focus-visible:outline-none"
                  >
                    {/* Live Visual Preview Thumbnail */}
                    <div className="relative w-full overflow-hidden border-b border-white/10">
                      <ThemeLiveThumbnail
                        id={cfg.id}
                        appleColorMode={activeAppleMode}
                        isSelected={isSelected}
                      />

                      {/* Floating top-left VFX & Audio Badge */}
                      <span className="pointer-events-none absolute left-2 top-2 z-20 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/75 px-2 py-0.5 text-[10px] font-bold tracking-tight text-white/95 backdrop-blur-sm">
                        {meta.vfxAudioBadge}
                      </span>

                      {/* Active Check Overlay Badge */}
                      {isSelected && (
                        <span
                          className="pointer-events-none absolute right-2 top-2 z-20 inline-flex h-6 w-6 items-center justify-center rounded-full shadow-md"
                          style={{
                            backgroundColor: swatches.accent,
                            color: '#0B0D11',
                          }}
                          aria-hidden="true"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    {/* Card Body: Title, Vibe Tag, Swatches & Active Status */}
                    <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-sm font-bold text-theme-primary">
                            <span aria-hidden="true" className="mr-1.5">
                              {cfg.badgeEmoji}
                            </span>
                            {cfg.name}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-snug text-theme-muted">
                          {meta.vibeTag}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        {/* Swatch Trio */}
                        <div className="flex items-center gap-1" aria-hidden="true">
                          {[swatches.bg, swatches.accent, swatches.secondary].map(
                            (hex, idx) => (
                              <span
                                key={`${cfg.id}-sw-${idx}`}
                                className="h-3 w-3 rounded-full border border-white/25"
                                style={{ backgroundColor: hex }}
                              />
                            )
                          )}
                        </div>

                        {isSelected ? (
                          <span
                            title="Actief op TV & Spelers"
                            aria-label="Actief op TV en Spelers"
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: `${swatches.accent}24`,
                              color: swatches.accent,
                            }}
                          >
                            <Radio className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            <span>Live actief</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-theme-muted transition group-hover:text-theme-primary">
                            Activeer
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Inline Porcelain Light / Obsidian Dark Sub-Toggle on Apple Studio Card */}
                  {isApple && (
                    <div className="border-t border-[var(--border-subtle)] bg-theme-sunken/70 px-2.5 py-2">
                      <div
                        role="group"
                        aria-label="Apple Studio kleurmodus"
                        className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-theme-canvas/80 p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={activeAppleMode === 'light'}
                          aria-label="Apple Studio Porcelain Light"
                          title="Porcelain Light"
                          onClick={() => handleSelectTheme('apple_studio', 'light')}
                          className={`inline-flex min-h-[30px] items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-bold transition ${
                            activeAppleMode === 'light'
                              ? 'bg-[#F5F5F7] text-[#1D1D1F] shadow-sm'
                              : 'text-theme-muted hover:text-theme-primary'
                          }`}
                        >
                          <Sun className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Porcelain</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={activeAppleMode === 'dark'}
                          aria-label="Apple Studio Obsidian Dark"
                          title="Obsidian Dark"
                          onClick={() => handleSelectTheme('apple_studio', 'dark')}
                          className={`inline-flex min-h-[30px] items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-bold transition ${
                            activeAppleMode === 'dark'
                              ? 'bg-[#2997FF] text-slate-950 shadow-sm'
                              : 'text-theme-muted hover:text-theme-primary'
                          }`}
                        >
                          <Moon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Obsidian</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-theme-muted">
            <span className="inline-flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5 text-theme-accent" aria-hidden="true" />
              <span>
                Keuze wordt direct opgeslagen op de server en gesynchroniseerd met alle schermen (inclusief themamuziek, VFX &amp; power-ups).
              </span>
            </span>
          </div>
        </div>
      )}
    </section>
  );
});

export default ThemeSelectorBanner;
