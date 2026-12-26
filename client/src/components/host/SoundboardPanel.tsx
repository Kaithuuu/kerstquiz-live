import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  CheckCircle2,
  Disc3,
  Music,
  Play,
  Radio,
  RotateCcw,
  Sliders,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioCommand,
  CustomAudioMap,
  HostGameState,
  QuizData,
} from '@shared/types';
import { socket } from '../../socket';
import { buildThemeAudioSummary } from '../../audio/audioMetadata';
import { getThemeAudioPack } from '../../audio/themeAudioManifest';
import { useTheme } from '../../theme';
import { SakugaButton } from '../../vfx/sakuga';

interface SoundboardPanelProps {
  hostState: HostGameState;
  activeQuiz: QuizData | null;
  onQuizUpdated?: (quiz: QuizData) => void;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

const AUDIO_PHASES: Array<{
  key: keyof CustomAudioMap;
  label: string;
  hint: string;
}> = [
  { key: 'lobby', label: 'Lobby', hint: 'Sfeervolle ontvangst- & wachtmuziek' },
  { key: 'question', label: 'Vraag', hint: 'Ritme & spanning tijdens actieve vragen' },
  { key: 'leaderboard', label: 'Tussenstand', hint: 'Opzwepende scorebord-muziek' },
  { key: 'finale', label: 'Finale', hint: 'Ceremonie, awards & podium-finale' },
];

function formatDurationBadge(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const rem = Math.round(seconds % 60);
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  }
  return `${Math.round(seconds)}s`;
}

export function SoundboardPanel({
  hostState,
  activeQuiz,
  onQuizUpdated,
  onNotify,
}: SoundboardPanelProps) {
  const { themeId, appleColorMode, theme, soundboardItems } = useTheme();
  const [uploadingPhase, setUploadingPhase] = useState<
    keyof CustomAudioMap | null
  >(null);
  const [savingAudio, setSavingAudio] = useState(false);
  const [lastTriggeredSfx, setLastTriggeredSfx] = useState<string | null>(null);
  const lastSfxTimerRef = useRef<number | null>(null);
  const volumeSliderId = useId();

  useEffect(() => {
    return () => {
      if (lastSfxTimerRef.current !== null) {
        window.clearTimeout(lastSfxTimerRef.current);
      }
    };
  }, []);

  const activeThemeId = hostState.activeTheme ?? themeId;
  const customAudioMap: CustomAudioMap = useMemo(
    () =>
      activeQuiz?.settings.customAudio ??
      hostState.hostSettings.customAudio ??
      {},
    [activeQuiz?.settings.customAudio, hostState.hostSettings.customAudio]
  );

  const audioInfo = useMemo(
    () => buildThemeAudioSummary(activeThemeId, customAudioMap),
    [activeThemeId, customAudioMap]
  );

  const bundledThemePack = useMemo(
    () => getThemeAudioPack(activeThemeId),
    [activeThemeId]
  );

  const customOverrideCount = AUDIO_PHASES.filter(
    (p) => audioInfo.phases[p.key].source === 'custom'
  ).length;

  const sendAudioCommand = (cmd: AudioCommand) => {
    socket.emit('host:audio_command', { ...cmd, theme: activeThemeId }, (res) => {
      if (!res?.ok) {
        onNotify?.(res?.error || 'Audio-opdracht mislukt.', 'error');
      }
    });
  };

  const persistCustomAudio = async (nextCustomAudio: CustomAudioMap) => {
    setSavingAudio(true);
    try {
      // Update active live session settings
      socket.emit('host:update_settings', { customAudio: nextCustomAudio });

      // Persist onto active quiz on disk if available
      if (activeQuiz) {
        const updatedQuiz: QuizData = {
          ...activeQuiz,
          updatedAt: new Date().toISOString(),
          settings: {
            ...activeQuiz.settings,
            customAudio: nextCustomAudio,
          },
        };
        const resp = await fetch(
          `/api/quizzes/${encodeURIComponent(activeQuiz.id)}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedQuiz),
          }
        );
        if (!resp.ok) {
          throw new Error('Opslaan naar quiz mislukt');
        }
        const saved: QuizData = await resp.json();
        onQuizUpdated?.(saved);
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Kon audio-instelling niet opslaan.',
        'error'
      );
    } finally {
      setSavingAudio(false);
    }
  };

  const handleUploadPhaseAudio = async (
    phase: keyof CustomAudioMap,
    file: File | null
  ) => {
    if (!file) return;
    setUploadingPhase(phase);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/uploads', {
        method: 'POST',
        body: form,
      });
      if (!res.ok) {
        throw new Error('Upload mislukt');
      }
      const data: { url: string; originalName: string } = await res.json();
      const nextMap: CustomAudioMap = {
        ...customAudioMap,
        [phase]: data.url,
      };
      await persistCustomAudio(nextMap);
      onNotify?.(
        `Eigen muziek opgeslagen voor ${phase}: ${data.originalName}`,
        'success'
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Audio upload mislukt.',
        'error'
      );
    } finally {
      setUploadingPhase(null);
    }
  };

  const handleResetPhaseAudio = async (phase: keyof CustomAudioMap) => {
    const currentMap = { ...customAudioMap };
    delete currentMap[phase];
    await persistCustomAudio(currentMap);
    onNotify?.(
      `Fase "${phase}" teruggezet naar het Openverse ${audioInfo.packName}-pakket.`,
      'info'
    );
  };

  const handleResetAllAudio = async () => {
    await persistCustomAudio({});
    onNotify?.(
      `Alle fasen teruggezet naar het Openverse ${audioInfo.packName}-audiopakket.`,
      'info'
    );
  };

  const volumePct = Math.round((hostState.audioVolume ?? 0.8) * 100);

  return (
    <div className="space-y-5">
      {/* Volume & Mute + Phase Previews */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 p-4 sm:p-5 shadow-glass">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              aria-pressed={hostState.audioMuted}
              onClick={() =>
                sendAudioCommand({
                  type: 'music_toggle',
                  muted: !hostState.audioMuted,
                })
              }
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                hostState.audioMuted
                  ? 'bg-rose-600 text-white shadow'
                  : 'bg-emerald-500 text-slate-950 shadow'
              }`}
            >
              {hostState.audioMuted ? (
                <>
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                  <span>Gedempt (Mute)</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>TV Audio Aan</span>
                </>
              )}
            </button>
            <span className="text-xs text-theme-secondary">
              Bedient het geluid op het publieksscherm (<code className="font-mono text-theme-primary">/tv</code>)
            </span>
          </div>

          <div className="flex items-center gap-3 sm:w-80">
            <label
              htmlFor={volumeSliderId}
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-theme-secondary"
            >
              <Volume2 className="h-4 w-4 text-theme-accent" aria-hidden="true" />
              <span>TV-volume</span>
            </label>
            <input
              id={volumeSliderId}
              type="range"
              min={0}
              max={100}
              step={5}
              value={volumePct}
              aria-label="TV-volume"
              onChange={(e) =>
                sendAudioCommand({
                  type: 'volume',
                  volume: Number(e.target.value) / 100,
                })
              }
              className="festive-slider"
            />
            <span className="w-11 text-right font-mono text-xs font-bold tabular-nums text-theme-accent">
              {volumePct}%
            </span>
          </div>
        </div>

        <div className="mt-4">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-theme-secondary mb-2.5">
            <Music className="h-3.5 w-3.5 text-theme-accent" aria-hidden="true" />
            <span>Test / Preview fasemuziek op TV</span>
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {AUDIO_PHASES.map((p) => {
              const phaseInfo = audioInfo.phases[p.key];
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() =>
                    sendAudioCommand({ type: 'phase_preview', phase: p.key })
                  }
                  className="group flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-[var(--border-subtle)] bg-theme-sunken/75 px-3 py-2 text-left transition hover:border-[var(--border-gold)] hover:bg-theme-card"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-theme-primary">
                    <Play
                      className="h-3.5 w-3.5 fill-current text-theme-accent transition-transform group-hover:scale-110"
                      aria-hidden="true"
                    />
                    <span>{p.label}</span>
                  </span>
                  <span className="mt-0.5 w-full truncate text-[11px] text-theme-muted">
                    {phaseInfo.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6 Grote Thema-Soundboard Pads met Sakuga VFX */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-theme-card/90 p-4 sm:p-5 shadow-glass">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="inline-flex items-center gap-2 text-lg sm:text-xl font-bold tracking-tight text-theme-primary">
              <Sliders className="h-5 w-5 text-theme-accent" aria-hidden="true" />
              <span>Live Soundboard (SFX)</span>
            </h2>
            <p className="mt-0.5 text-xs text-theme-secondary">
              Thema-aangepaste SFX-pads voor{' '}
              <strong className="text-theme-primary">
                {theme.badgeEmoji} {theme.name}
              </strong>{' '}
              — tik om direct op <code className="font-mono">/tv</code> af te spelen.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-gold)] bg-theme-accent/10 px-3 py-1 text-xs font-semibold text-theme-accent">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Openverse SFX-pack actief</span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {soundboardItems.map((btn) => {
            const sfxAsset = audioInfo.soundboard[btn.id];
            const isRecent = lastTriggeredSfx === btn.id;
            return (
              <SakugaButton
                key={btn.id}
                sakugaPreset="soundboard"
                themeId={activeThemeId}
                appleMode={appleColorMode}
                onClick={() => {
                  setLastTriggeredSfx(btn.id);
                  sendAudioCommand({ type: 'sfx', sfxId: btn.id });
                  if (lastSfxTimerRef.current !== null) {
                    window.clearTimeout(lastSfxTimerRef.current);
                  }
                  lastSfxTimerRef.current = window.setTimeout(() => {
                    lastSfxTimerRef.current = null;
                    setLastTriggeredSfx((prev) => (prev === btn.id ? null : prev));
                  }, 900);
                }}
                className={`group flex flex-col items-center justify-center gap-1.5 rounded-2xl border bg-gradient-to-br ${btn.style} p-4 sm:p-5 text-center shadow-lg hover:brightness-110 transition min-h-[116px] ${
                  isRecent ? 'ring-2 ring-white/70' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className="text-3xl sm:text-4xl transition-transform group-hover:scale-110"
                >
                  {btn.emoji}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                  {btn.label}
                </span>
                {sfxAsset && (
                  <span className="max-w-full truncate rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-medium text-white/85">
                    {sfxAsset.title} · {sfxAsset.creator}
                  </span>
                )}
              </SakugaButton>
            );
          })}
        </div>
      </section>

      {/* Openverse Thema-Audiopakket & Eigen Achtergrondmuziek */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 p-4 sm:p-5 shadow-glass">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="inline-flex items-center gap-2 text-lg sm:text-xl font-bold tracking-tight text-theme-primary">
                <AudioLines
                  className="h-5 w-5 text-theme-accent"
                  aria-hidden="true"
                />
                <span>Openverse Thema-Audiopakket</span>
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-gold)] bg-theme-accent/15 px-2.5 py-0.5 text-xs font-bold text-theme-accent">
                <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {theme.badgeEmoji} {audioInfo.packName}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>
                  {customOverrideCount === 0
                    ? '4/4 Openverse tracks actief'
                    : `${customOverrideCount} eigen upload • ${4 - customOverrideCount} Openverse`}
                </span>
              </span>
            </div>
            <p className="text-xs text-theme-secondary">
              {audioInfo.vibe}. Gebundelde rechtenvrije Openverse-muziek speelt automatisch per fase op{' '}
              <code className="font-mono text-theme-primary">/tv</code> — of overschrijf losse fasen met een eigen{' '}
              <span className="font-mono">.mp3 / .wav</span>.
            </p>
          </div>

          <button
            type="button"
            disabled={savingAudio || customOverrideCount === 0}
            onClick={() => void handleResetAllAudio()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-theme-card hover:bg-theme-elevated disabled:opacity-45 px-3 py-2 text-xs font-bold text-theme-primary transition"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Alles naar Openverse pakket</span>
          </button>
        </div>

        {/* 4 Phase Music Tracks (Openverse + Custom Override Controls) */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {AUDIO_PHASES.map((phase) => {
            const phaseSummary = audioInfo.phases[phase.key];
            const bundledTrack = bundledThemePack.music[phase.key];
            const currentUrl = customAudioMap[phase.key];
            const isCustom = phaseSummary.source === 'custom' && Boolean(currentUrl);
            const isUploading = uploadingPhase === phase.key;
            const durationLabel = formatDurationBadge(
              phaseSummary.durationSec ??
                Math.round((bundledTrack.durationMs / 1000) * 10) / 10
            );

            return (
              <div
                key={phase.key}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                  isCustom
                    ? 'border-emerald-400/40 bg-emerald-950/20'
                    : 'border-[var(--border-subtle)] bg-theme-sunken/70'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-sm text-theme-primary">
                      {phase.label}
                    </span>
                    {isCustom ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                        <Radio className="h-3 w-3" aria-hidden="true" />
                        Eigen MP3/WAV actief
                      </span>
                    ) : phaseSummary.source === 'openverse' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-gold)] bg-theme-accent/15 px-2.5 py-0.5 text-[11px] font-bold text-theme-accent">
                        Openverse ({phaseSummary.provider ?? bundledTrack.source})
                      </span>
                    ) : (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-theme-muted">
                        Web Audio Synth fallback
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-theme-muted mt-0.5">{phase.hint}</p>

                  {/* Active Track Metadata */}
                  <div className="mt-2.5 rounded-lg border border-[var(--border-subtle)] bg-theme-card/85 px-3 py-2 text-xs">
                    {isCustom ? (
                      <>
                        <p className="truncate font-mono font-bold text-emerald-300">
                          {phaseSummary.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-theme-muted">
                          Overschrijft Openverse: {bundledTrack.title} — {bundledTrack.creator}
                        </p>
                      </>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-theme-primary">
                            {phaseSummary.title}
                          </p>
                          <p className="truncate text-[11px] text-theme-secondary">
                            Door {phaseSummary.creator ?? bundledTrack.creator}
                            {bundledTrack.license
                              ? ` · CC ${bundledTrack.license.toUpperCase()}`
                              : ''}
                          </p>
                        </div>
                        {durationLabel && (
                          <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-theme-sunken px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-theme-secondary">
                            {durationLabel}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      sendAudioCommand({ type: 'phase_preview', phase: phase.key })
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-theme-card hover:bg-theme-elevated px-3 py-1.5 text-xs font-bold text-theme-primary transition"
                  >
                    <Play className="h-3.5 w-3.5 text-theme-accent" aria-hidden="true" />
                    <span>Preview</span>
                  </button>

                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-gold)] bg-theme-accent/15 hover:bg-theme-accent/25 px-3 py-1.5 text-xs font-bold text-theme-accent transition">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isUploading ? 'Uploaden...' : 'Eigen MP3/WAV'}</span>
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg"
                      className="sr-only"
                      disabled={isUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        void handleUploadPhaseAudio(phase.key, file);
                      }}
                    />
                  </label>

                  {currentUrl && (
                    <button
                      type="button"
                      disabled={savingAudio}
                      onClick={() => void handleResetPhaseAudio(phase.key)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-theme-card hover:bg-theme-elevated px-3 py-1.5 text-xs font-semibold text-theme-secondary transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Herstel Openverse</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bundled Openverse Soundboard SFX Credits Strip */}
        <details className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-theme-sunken/60 p-3">
          <summary className="cursor-pointer select-none text-xs font-semibold text-theme-secondary hover:text-theme-primary">
            Bekijk gebundelde Openverse SFX-tracks voor {audioInfo.packName} (6 pads)
          </summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {soundboardItems.map((item) => {
              const sfx = audioInfo.soundboard[item.id];
              return (
                <div
                  key={`credit-${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-theme-card/80 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-theme-primary">
                      <span aria-hidden="true" className="mr-1">
                        {item.emoji}
                      </span>
                      {item.label}
                    </p>
                    <p className="truncate text-[11px] text-theme-muted">
                      {sfx.title} — {sfx.creator} ({sfx.provider})
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-theme-secondary">
                    {sfx.durationSec}s
                  </span>
                </div>
              );
            })}
          </div>
        </details>
      </section>
    </div>
  );
}

export default SoundboardPanel;
