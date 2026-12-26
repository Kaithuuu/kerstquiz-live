import type { CustomAudioMap, GamePhase, SoundboardSfxId } from '@shared/types';
import {
  DEFAULT_AUDIO_THEME_ID,
  getThemeAudioPack,
  getThemeCoreSfxAsset,
  getThemeMusicAsset,
  getThemeSoundboardAsset,
  normalizeAudioThemeId,
  type AudioAssetEntry,
  type AudioThemeId,
  type MusicPhaseKey,
} from './themeAudioManifest';

import {
  buildThemeAudioSummary,
  MUSIC_PHASES,
  SOUNDBOARD_IDS,
  type ActiveAudioInfo,
  type ActivePhaseAudioSummary,
  type ActiveSoundboardAssetSummary,
  type MusicKey,
  type MusicSourceKind,
} from './audioMetadata';

export type {
  ActiveAudioInfo,
  ActivePhaseAudioSummary,
  ActiveSoundboardAssetSummary,
};

export interface SyncOptions {
  remainingSec?: number | null;
  isPaused?: boolean;
  themeId?: string;
}

interface MusicChannel {
  audio: HTMLAudioElement;
  url: string;
  sourceKind: 'custom' | 'openverse';
  fadeFactor: number;
  fadeRaf: number | null;
  isClosing: boolean;
  onError: () => void;
}

const CROSSFADE_MS = 350;
const PAUSE_FADE_MS = 260;
const MUSIC_HTML_GAIN = 0.62;
const URGENT_PLAYBACK_RATE = 1.12;
const MAX_TRANSIENT_SFX_ELEMENTS = 10;

const NOTE_FREQ: Record<string, number> = {
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
};

function setPreservesPitch(audio: HTMLAudioElement, preserve: boolean): void {
  const el = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  try {
    if ('preservesPitch' in el) el.preservesPitch = preserve;
    if ('mozPreservesPitch' in el) el.mozPreservesPitch = preserve;
    if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = preserve;
  } catch {
    // Ignore on browsers that disallow mutating pitch preservation
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private unlocked = false;
  private muted = false;
  private volume = 0.7;

  private activeThemeId: AudioThemeId = DEFAULT_AUDIO_THEME_ID;
  private activeMusicKey: MusicKey | null = null;
  private activePaused = false;
  private urgent = false;
  private customAudio: CustomAudioMap | undefined = undefined;

  // Crossfade music channels
  private activeChannel: MusicChannel | null = null;
  private fadingChannels = new Set<MusicChannel>();
  private activePlaybackSource: MusicSourceKind | 'idle' = 'idle';
  private failedMusicUrls = new Set<string>();

  // Web Audio synth fallback + urgency overlay tick
  private loopTimer: number | null = null;
  private urgencyTickTimer: number | null = null;
  private urgencyStep = 0;
  private stepIndex = 0;

  // Preloaded Web Audio AudioBuffer SFX pool + transient HTMLAudio fallback
  private sfxBufferCache = new Map<string, AudioBuffer>();
  private sfxInFlight = new Map<string, Promise<AudioBuffer | null>>();
  private sfxFailedUrls = new Set<string>();
  private transientSfxAudios = new Set<HTMLAudioElement>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyGainValues();
    }
    return this.ctx;
  }

  private applyChannelVolume(channel: MusicChannel): void {
    const base = this.muted ? 0 : this.volume * MUSIC_HTML_GAIN;
    channel.audio.volume = Math.max(0, Math.min(1, base * channel.fadeFactor));
  }

  private applyGainValues(): void {
    const targetMaster = this.muted ? 0 : this.volume;
    if (this.ctx && this.masterGain && this.musicGain && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.04);
      this.musicGain.gain.setTargetAtTime(0.32, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(0.92, now, 0.04);
    }
    if (this.activeChannel) {
      this.applyChannelVolume(this.activeChannel);
    }
    for (const ch of this.fadingChannels) {
      this.applyChannelVolume(ch);
    }
    for (const el of this.transientSfxAudios) {
      el.volume = this.muted ? 0 : Math.min(1, this.volume * 0.9);
    }
  }

  unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'running') {
      if (!this.unlocked) {
        this.unlocked = true;
        this.preloadTheme(this.activeThemeId);
        if (this.activeMusicKey && !this.activePaused) {
          this.restartMusicPlayback();
        }
      }
      return true;
    }

    try {
      // Play 1-sample silent buffer to satisfy strict browser autoplay policies
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);

      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          if (ctx.state !== 'running' || this.unlocked) return;
          this.unlocked = true;
          this.preloadTheme(this.activeThemeId);
          if (this.activeMusicKey && !this.activePaused) {
            this.restartMusicPlayback();
          }
        });
      }
      return false;
    } catch {
      return false;
    }
  }

  isUnlocked(): boolean {
    if (this.ctx && this.ctx.state === 'running') {
      this.unlocked = true;
    }
    return this.unlocked;
  }

  setVolume(vol: number): void {
    const next = Math.max(0, Math.min(1, vol));
    if (Math.abs(next - this.volume) < 0.0001) return;
    this.volume = next;
    this.applyGainValues();
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.muted = muted;
    this.applyGainValues();
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Switches the active audio theme pack immediately.
   * Crossfades active TV music (~350ms) when not overridden by a custom upload,
   * and preloads the new theme's Openverse SFX pack into the AudioBuffer pool.
   */
  setTheme(themeId: string): void {
    const normalized = normalizeAudioThemeId(themeId);
    if (normalized === this.activeThemeId) return;

    this.activeThemeId = normalized;

    if (this.unlocked) {
      this.preloadTheme(normalized);
    }

    if (this.activeMusicKey && !this.activePaused) {
      this.restartMusicPlayback();
    }
  }

  getTheme(): AudioThemeId {
    return this.activeThemeId;
  }

  /**
   * Preloads all Openverse SFX & soundboard audio buffers for a theme
   * so cues trigger with zero latency and unlimited overlap.
   */
  preloadTheme(themeId?: string): void {
    if (typeof window === 'undefined') return;
    const pack = getThemeAudioPack(themeId ?? this.activeThemeId);
    const urls = new Set<string>();
    for (const entry of Object.values(pack.sfx)) {
      urls.add(entry.url);
    }
    for (const entry of Object.values(pack.soundboard)) {
      urls.add(entry.url);
    }
    for (const url of urls) {
      void this.loadSfxBuffer(url);
    }
  }

  setUrgency(isUrgent: boolean): void {
    if (this.urgent === isUrgent) return;
    this.urgent = isUrgent;
    this.applyUrgencyEffect();
  }

  private applyUrgencyEffect(): void {
    const shouldBeUrgent =
      this.urgent && this.activeMusicKey === 'question' && !this.activePaused;

    if (this.activeChannel && !this.activeChannel.isClosing) {
      setPreservesPitch(this.activeChannel.audio, !shouldBeUrgent);
      this.activeChannel.audio.playbackRate = shouldBeUrgent
        ? URGENT_PLAYBACK_RATE
        : 1.0;

      if (shouldBeUrgent) {
        this.startUrgencyTickOverlay();
      } else {
        this.stopUrgencyTickOverlay();
      }
      return;
    }

    this.stopUrgencyTickOverlay();
    if (
      this.activeMusicKey === 'question' &&
      this.activePlaybackSource === 'synth' &&
      !this.activePaused
    ) {
      this.restartSynthLoop();
    }
  }

  private startUrgencyTickOverlay(): void {
    if (this.urgencyTickTimer !== null) return;
    if (!this.unlocked) return;

    this.urgencyStep = 0;
    const tick = () => {
      if (
        !this.urgent ||
        this.activeMusicKey !== 'question' ||
        this.activePaused ||
        this.muted
      ) {
        this.stopUrgencyTickOverlay();
        return;
      }
      const step = this.urgencyStep++;
      this.playTone(step % 2 === 0 ? 1140 : 940, 0.055, {
        type: 'triangle',
        gain: 0.095,
        target: 'music',
      });
      if (step % 2 === 1) {
        this.playNoiseBurst(0.025, {
          gain: 0.035,
          highpass: 5200,
          target: 'music',
        });
      }
    };

    tick();
    this.urgencyTickTimer = window.setInterval(tick, 250);
  }

  private stopUrgencyTickOverlay(): void {
    if (this.urgencyTickTimer !== null) {
      window.clearInterval(this.urgencyTickTimer);
      this.urgencyTickTimer = null;
    }
  }

  private mapGamePhaseToMusicKey(phase: GamePhase): MusicKey | null {
    switch (phase) {
      case 'LOBBY':
      case 'ROUND_INTRO':
        return 'lobby';
      case 'QUESTION_ACTIVE':
      case 'REROLL_PICKING':
        return 'question';
      case 'QUESTION_GRADING':
      case 'QUESTION_REVEAL':
        return null; // Let reveal chimes and discussion breathe
      case 'LEADERBOARD':
        return 'leaderboard';
      case 'FINALE_AWARDS':
      case 'FINALE_PODIUM':
      case 'FINALE_RESULTS':
        return 'finale';
      default:
        return null;
    }
  }

  syncPhase(
    phase: GamePhase,
    customAudio?: CustomAudioMap,
    options?: SyncOptions
  ): void {
    this.customAudio = customAudio;

    let themeChanged = false;
    if (options?.themeId) {
      const normalized = normalizeAudioThemeId(options.themeId);
      if (normalized !== this.activeThemeId) {
        this.activeThemeId = normalized;
        themeChanged = true;
        if (this.unlocked) {
          this.preloadTheme(normalized);
        }
      }
    }

    const nextKey = this.mapGamePhaseToMusicKey(phase);
    const nextPaused = Boolean(options?.isPaused);
    const nextUrgent =
      phase === 'QUESTION_ACTIVE' &&
      typeof options?.remainingSec === 'number' &&
      options.remainingSec <= 5 &&
      options.remainingSec > 0;

    const keyChanged = nextKey !== this.activeMusicKey;
    const pauseChanged = nextPaused !== this.activePaused;
    const urgencyChanged = nextUrgent !== this.urgent;

    this.activeMusicKey = nextKey;
    this.activePaused = nextPaused;
    this.urgent = nextUrgent;

    const desiredTarget = this.resolveMusicTarget(nextKey);
    const currentUrl = this.activeChannel?.url ?? null;
    const trackChanged = (desiredTarget?.url ?? null) !== currentUrl;

    if (keyChanged || pauseChanged || themeChanged || trackChanged) {
      this.restartMusicPlayback();
    } else if (urgencyChanged) {
      this.applyUrgencyEffect();
    }
  }

  previewPhase(phaseKey: MusicKey, customAudio?: CustomAudioMap): void {
    if (customAudio) {
      this.customAudio = customAudio;
    }
    this.activeMusicKey = phaseKey;
    this.activePaused = false;
    this.urgent = false;
    this.restartMusicPlayback();
  }

  stopMusic(): void {
    this.stopSynthLoop();
    this.stopUrgencyTickOverlay();
    this.fadeOutActiveChannel(PAUSE_FADE_MS);
    this.activePlaybackSource = 'idle';
  }

  /**
   * Returns metadata about the active theme's curated Openverse audio pack,
   * active phase source (custom vs Openverse vs synth), and soundboard entries
   * so the Host Soundboard UI can display pack details cleanly.
   */
  getActiveAudioInfo(
    themeOverride?: string,
    customAudioOverride?: CustomAudioMap
  ): ActiveAudioInfo {
    const summary = buildThemeAudioSummary(
      themeOverride ?? this.activeThemeId,
      customAudioOverride ?? this.customAudio,
      this.failedMusicUrls
    );
    const currentPhaseSummary = this.activeMusicKey
      ? summary.phases[this.activeMusicKey]
      : null;

    return {
      ...summary,
      activePhase: this.activeMusicKey,
      playbackSource: this.activePlaybackSource,
      nowPlayingTitle: currentPhaseSummary?.title ?? null,
      nowPlayingCreator: currentPhaseSummary?.creator ?? null,
      nowPlayingProvider: currentPhaseSummary?.provider ?? null,
      isPaused: this.activePaused,
      isUrgent: this.urgent,
      isMuted: this.muted,
      volume: this.volume,
      unlocked: this.isUnlocked(),
    };
  }

  // =========================================================================
  // Music resolution & smooth 350ms crossfade engine
  // Priority: 1. Host customAudio[phase] -> 2. Theme Openverse -> 3. Synth
  // =========================================================================

  private resolveMusicTarget(
    phaseKey: MusicKey | null
  ): { url: string; sourceKind: 'custom' | 'openverse'; asset?: AudioAssetEntry } | null {
    if (!phaseKey) return null;

    const customUrl = this.customAudio?.[phaseKey];
    if (customUrl && !this.failedMusicUrls.has(customUrl)) {
      return { url: customUrl, sourceKind: 'custom' };
    }

    const themeAsset = getThemeMusicAsset(this.activeThemeId, phaseKey);
    if (themeAsset?.url && !this.failedMusicUrls.has(themeAsset.url)) {
      return { url: themeAsset.url, sourceKind: 'openverse', asset: themeAsset };
    }

    return null;
  }

  private stopSynthLoop(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private disposeChannel(channel: MusicChannel | null | undefined): void {
    if (!channel) return;
    if (channel.fadeRaf !== null) {
      window.cancelAnimationFrame(channel.fadeRaf);
      channel.fadeRaf = null;
    }
    channel.isClosing = true;
    channel.audio.removeEventListener('error', channel.onError);
    try {
      channel.audio.pause();
      channel.audio.removeAttribute('src');
      channel.audio.load();
    } catch {
      // Ignore cleanup errors
    }
    this.fadingChannels.delete(channel);
    if (this.activeChannel === channel) {
      this.activeChannel = null;
    }
  }

  private fadeChannel(
    channel: MusicChannel,
    targetFactor: number,
    durationMs: number,
    onDone?: () => void
  ): void {
    if (channel.fadeRaf !== null) {
      window.cancelAnimationFrame(channel.fadeRaf);
      channel.fadeRaf = null;
    }

    const startFactor = channel.fadeFactor;
    if (durationMs <= 0 || typeof window === 'undefined' || !window.requestAnimationFrame) {
      channel.fadeFactor = targetFactor;
      this.applyChannelVolume(channel);
      onDone?.();
      return;
    }

    const startedAt = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      // Smooth ease-out curve for natural crossfades
      const eased = 1 - Math.pow(1 - progress, 2);
      channel.fadeFactor = startFactor + (targetFactor - startFactor) * eased;
      this.applyChannelVolume(channel);

      if (progress < 1) {
        channel.fadeRaf = window.requestAnimationFrame(tick);
      } else {
        channel.fadeRaf = null;
        channel.fadeFactor = targetFactor;
        this.applyChannelVolume(channel);
        onDone?.();
      }
    };

    channel.fadeRaf = window.requestAnimationFrame(tick);
  }

  private fadeOutActiveChannel(durationMs: number): void {
    const outgoing = this.activeChannel;
    if (!outgoing) return;
    this.activeChannel = null;
    outgoing.isClosing = true;
    this.fadingChannels.add(outgoing);
    this.fadeChannel(outgoing, 0, durationMs, () => {
      this.disposeChannel(outgoing);
    });
  }

  private restartMusicPlayback(): void {
    if (!this.activeMusicKey || this.activePaused) {
      this.stopSynthLoop();
      this.stopUrgencyTickOverlay();
      this.fadeOutActiveChannel(PAUSE_FADE_MS);
      this.activePlaybackSource = 'idle';
      return;
    }

    const target = this.resolveMusicTarget(this.activeMusicKey);
    if (target) {
      this.crossfadeToMusicTrack(target.url, target.sourceKind);
      return;
    }

    // Fallback to built-in Web Audio synth
    this.fadeOutActiveChannel(CROSSFADE_MS);
    this.stopUrgencyTickOverlay();
    this.restartSynthLoop();
  }

  private crossfadeToMusicTrack(
    url: string,
    sourceKind: 'custom' | 'openverse'
  ): void {
    // Already playing this exact track? Just ensure it's unpaused and faded to 1.0
    const existing = this.activeChannel;
    if (existing && !existing.isClosing && existing.url === url) {
      this.stopSynthLoop();
      this.activePlaybackSource = sourceKind;
      if (existing.audio.paused) {
        void existing.audio
          .play()
          .then(() => {
            if (!existing.isClosing && this.activeChannel === existing) {
              this.unlocked = true;
              this.fadeChannel(existing, 1, CROSSFADE_MS);
              this.applyUrgencyEffect();
            }
          })
          .catch((err) => {
            if (!existing.isClosing) {
              this.handleMusicPlayFailure(existing, err);
            }
          });
      } else {
        this.fadeChannel(existing, 1, CROSSFADE_MS);
        this.applyUrgencyEffect();
      }
      return;
    }

    // Fade out current channel (and stop synth fallback) while bringing in the new track
    this.stopSynthLoop();
    this.fadeOutActiveChannel(CROSSFADE_MS);

    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';

    const shouldBeUrgent = this.urgent && this.activeMusicKey === 'question';
    setPreservesPitch(audio, !shouldBeUrgent);
    audio.playbackRate = shouldBeUrgent ? URGENT_PLAYBACK_RATE : 1.0;

    const channel: MusicChannel = {
      audio,
      url,
      sourceKind,
      fadeFactor: 0,
      fadeRaf: null,
      isClosing: false,
      onError: () => {
        if (!channel.isClosing) {
          this.handleMusicPlayFailure(channel, new Error('Audio element error'));
        }
      },
    };

    audio.addEventListener('error', channel.onError);
    this.applyChannelVolume(channel);
    this.activeChannel = channel;
    this.activePlaybackSource = sourceKind;

    void audio
      .play()
      .then(() => {
        if (channel.isClosing || this.activeChannel !== channel) {
          this.disposeChannel(channel);
          return;
        }
        this.unlocked = true;
        this.fadeChannel(channel, 1, CROSSFADE_MS);
        this.applyUrgencyEffect();
      })
      .catch((err) => {
        if (!channel.isClosing) {
          this.handleMusicPlayFailure(channel, err);
        }
      });
  }

  private handleMusicPlayFailure(
    channel: MusicChannel | null | undefined,
    err: unknown
  ): void {
    if (!channel) return;

    const wasActive = this.activeChannel === channel;
    const errName =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name)
        : '';

    // Autoplay blocked before user gesture, or interrupted by a rapid track switch
    // — never blacklist the track URL and never clobber a newer active channel
    if (errName === 'NotAllowedError' || errName === 'AbortError' || !wasActive) {
      this.disposeChannel(channel);
      if (wasActive) {
        this.activePlaybackSource = 'idle';
      }
      return;
    }

    // Real load/decode failure -> blacklist this URL and cascade down priority chain
    this.failedMusicUrls.add(channel.url);
    this.disposeChannel(channel);

    if (!this.activeMusicKey || this.activePaused) {
      this.activePlaybackSource = 'idle';
      return;
    }

    // If custom failed, try Openverse theme track; otherwise fall back to synth
    const nextTarget = this.resolveMusicTarget(this.activeMusicKey);
    if (nextTarget && nextTarget.url !== channel.url) {
      this.crossfadeToMusicTrack(nextTarget.url, nextTarget.sourceKind);
      return;
    }

    this.stopUrgencyTickOverlay();
    this.restartSynthLoop();
  }

  // =========================================================================
  // Preloaded Web Audio AudioBuffer SFX Pool + Overlapping HTMLAudio Fallback
  // =========================================================================

  private async loadSfxBuffer(url: string): Promise<AudioBuffer | null> {
    if (this.sfxBufferCache.has(url)) {
      return this.sfxBufferCache.get(url) ?? null;
    }
    if (this.sfxFailedUrls.has(url)) return null;

    const existing = this.sfxInFlight.get(url);
    if (existing) return existing;

    const task = (async (): Promise<AudioBuffer | null> => {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.sfxBufferCache.set(url, decoded);
        return decoded;
      } catch {
        this.sfxFailedUrls.add(url);
        return null;
      } finally {
        this.sfxInFlight.delete(url);
      }
    })();

    this.sfxInFlight.set(url, task);
    return task;
  }

  private playAudioBufferSfx(
    buffer: AudioBuffer,
    options: { gain?: number; playbackRate?: number } = {}
  ): boolean {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return false;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      if (options.playbackRate && options.playbackRate !== 1) {
        src.playbackRate.setValueAtTime(options.playbackRate, ctx.currentTime);
      }

      const voiceGain = ctx.createGain();
      const targetGain = Math.max(0.01, Math.min(1.35, options.gain ?? 0.95));
      const now = ctx.currentTime;
      // Smooth 4ms attack eliminates click artifacts on rapid overlaps
      voiceGain.gain.setValueAtTime(0.001, now);
      voiceGain.gain.linearRampToValueAtTime(targetGain, now + 0.004);

      src.connect(voiceGain);
      voiceGain.connect(this.sfxGain);
      src.onended = () => {
        try {
          src.disconnect();
          voiceGain.disconnect();
        } catch {
          // Already disconnected
        }
      };
      src.start(now);
      return true;
    } catch {
      return false;
    }
  }

  private playTransientHtmlSfx(
    url: string,
    fallback: () => void,
    options: { gain?: number; playbackRate?: number } = {}
  ): void {
    // Evict oldest transient voice if pool is full
    if (this.transientSfxAudios.size >= MAX_TRANSIENT_SFX_ELEMENTS) {
      const oldest = this.transientSfxAudios.values().next().value;
      if (oldest) {
        oldest.onended = null;
        oldest.onerror = null;
        oldest.pause();
        oldest.removeAttribute('src');
        oldest.load();
        this.transientSfxAudios.delete(oldest);
      }
    }

    const audio = new Audio(url);
    audio.volume = this.muted
      ? 0
      : Math.max(0, Math.min(1, this.volume * (options.gain ?? 0.9)));
    if (options.playbackRate && options.playbackRate !== 1) {
      setPreservesPitch(audio, false);
      audio.playbackRate = options.playbackRate;
    }

    const cleanup = () => {
      if (!this.transientSfxAudios.has(audio)) return;
      this.transientSfxAudios.delete(audio);
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // Ignore cleanup errors
      }
    };

    audio.onended = cleanup;
    audio.onerror = () => {
      cleanup();
      this.sfxFailedUrls.add(url);
      fallback();
    };

    this.transientSfxAudios.add(audio);
    void audio.play().catch((err) => {
      cleanup();
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
      if (errName !== 'NotAllowedError') {
        this.sfxFailedUrls.add(url);
      }
      fallback();
    });
  }

  private playCuratedSfx(
    url: string | undefined,
    fallback: () => void,
    options: { gain?: number; playbackRate?: number } = {}
  ): void {
    if (this.muted) return;
    if (!url || this.sfxFailedUrls.has(url)) {
      fallback();
      return;
    }

    // Fast path: decoded Web Audio AudioBuffer (zero latency + unlimited polyphony)
    const cached = this.sfxBufferCache.get(url);
    if (cached) {
      const ok = this.playAudioBufferSfx(cached, options);
      if (ok) return;
    }

    // Warm up AudioBuffer for subsequent triggers & play immediately via HTMLAudio
    void this.loadSfxBuffer(url);
    this.playTransientHtmlSfx(url, fallback, options);
  }

  // =========================================================================
  // Built-in Web Audio Synth Fallback (guarantees audio NEVER breaks)
  // =========================================================================

  private restartSynthLoop(): void {
    this.stopSynthLoop();
    if (!this.activeMusicKey || this.activePaused || !this.unlocked) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    this.activePlaybackSource = 'synth';
    this.stepIndex = 0;

    let intervalMs = 480;
    if (this.activeMusicKey === 'question') {
      intervalMs = this.urgent ? 220 : 420;
    } else if (this.activeMusicKey === 'leaderboard') {
      intervalMs = 340;
    } else if (this.activeMusicKey === 'finale') {
      intervalMs = 420;
    }

    const runStep = () => {
      if (!this.activeMusicKey || this.activePaused || this.muted) return;
      this.triggerSynthStep(this.activeMusicKey, this.stepIndex++);
    };

    runStep();
    this.loopTimer = window.setInterval(runStep, intervalMs);
  }

  private playTone(
    freq: number,
    duration: number,
    options: {
      type?: OscillatorType;
      gain?: number;
      target?: 'music' | 'sfx';
      delay?: number;
      slideTo?: number;
      filterFreq?: number;
    } = {}
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || !this.sfxGain) return;

    const dest = options.target === 'sfx' ? this.sfxGain : this.musicGain;
    const start = ctx.currentTime + (options.delay ?? 0);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = options.type ?? 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    if (options.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, options.slideTo),
        start + duration
      );
    }

    const peak = options.gain ?? 0.16;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    let filter: BiquadFilterNode | null = null;
    if (options.filterFreq) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(options.filterFreq, start);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter?.disconnect();
        env.disconnect();
      } catch {
        // Already disconnected
      }
    };
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private playNoiseBurst(
    duration: number,
    options: {
      gain?: number;
      delay?: number;
      highpass?: number;
      bandpass?: number;
      target?: 'music' | 'sfx';
    } = {}
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || !this.sfxGain) return;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const env = ctx.createGain();
    const start = ctx.currentTime + (options.delay ?? 0);
    const peak = options.gain ?? 0.15;
    env.gain.setValueAtTime(0.001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    let lastNode: AudioNode = src;
    let hp: BiquadFilterNode | null = null;
    let bp: BiquadFilterNode | null = null;
    if (options.highpass) {
      hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(options.highpass, start);
      lastNode.connect(hp);
      lastNode = hp;
    }
    if (options.bandpass) {
      bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(options.bandpass, start);
      bp.Q.setValueAtTime(1.8, start);
      lastNode.connect(bp);
      lastNode = bp;
    }

    lastNode.connect(env);
    env.connect(options.target === 'music' ? this.musicGain : this.sfxGain);

    src.onended = () => {
      try {
        src.disconnect();
        hp?.disconnect();
        bp?.disconnect();
        env.disconnect();
      } catch {
        // Already disconnected
      }
    };
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  private triggerSynthStep(key: MusicKey, step: number): void {
    const isArcade = this.activeThemeId === 'pub_arcade';
    const leadOsc: OscillatorType = isArcade ? 'square' : 'sine';

    if (key === 'lobby') {
      const chords = [
        ['C4', 'E4', 'G4', 'B4'],
        ['A3', 'C4', 'E4', 'G4'],
        ['F3', 'A3', 'C4', 'E4'],
        ['G3', 'B3', 'D4', 'F4'],
      ];
      const chordIdx = Math.floor(step / 4) % chords.length;
      const noteName = chords[chordIdx][step % 4];
      const freq = NOTE_FREQ[noteName] || 261.63;

      if (step % 4 === 0) {
        this.playTone(freq * 0.5, 1.5, {
          type: 'sine',
          gain: 0.13,
          filterFreq: 700,
        });
      }
      this.playTone(freq * 2, 0.55, {
        type: leadOsc,
        gain: isArcade ? 0.045 : 0.075,
        filterFreq: isArcade ? 1800 : undefined,
      });
      return;
    }

    if (key === 'question') {
      const bassCycle = ['C3', 'C3', 'G3', 'A3', 'F3', 'F3', 'G3', 'G3'];
      const bassNote = bassCycle[step % bassCycle.length];
      const bassFreq = NOTE_FREQ[bassNote] || 130.81;

      this.playTone(
        this.urgent
          ? step % 2 === 0
            ? 1180
            : 980
          : step % 2 === 0
            ? 840
            : 680,
        0.06,
        {
          type: isArcade ? 'square' : 'triangle',
          gain: this.urgent ? 0.14 : 0.08,
          filterFreq: isArcade ? 2200 : undefined,
        }
      );

      if (step % 2 === 0 || this.urgent) {
        this.playTone(bassFreq, this.urgent ? 0.16 : 0.28, {
          type: 'triangle',
          gain: this.urgent ? 0.18 : 0.14,
          filterFreq: 550,
        });
      }

      if (this.urgent && step % 2 === 1) {
        this.playNoiseBurst(0.03, {
          gain: 0.05,
          highpass: 4500,
          target: 'music',
        });
      }
      return;
    }

    if (key === 'leaderboard') {
      const melody = ['G4', 'E5', 'D5', 'C5', 'D5', 'E5', 'G5', 'E5'];
      const bass = ['C3', 'G3', 'A3', 'E3', 'F3', 'C3', 'G3', 'G3'];
      const mFreq = NOTE_FREQ[melody[step % melody.length]];
      const bFreq = NOTE_FREQ[bass[step % bass.length]];

      this.playTone(bFreq, 0.28, {
        type: 'triangle',
        gain: 0.16,
        filterFreq: 600,
      });
      this.playTone(mFreq, 0.24, {
        type: leadOsc,
        gain: isArcade ? 0.07 : 0.12,
        filterFreq: isArcade ? 2000 : undefined,
      });
      if (step % 2 === 1) {
        this.playNoiseBurst(0.04, {
          gain: 0.045,
          highpass: 5500,
          target: 'music',
        });
      }
      return;
    }

    if (key === 'finale') {
      const pattern = [
        ['C4', 'E4', 'G4', 'C5'],
        ['G4', 'B4', 'D5', 'G5'],
        ['A4', 'C5', 'E5', 'A5'],
        ['F4', 'A4', 'C5', 'F5'],
      ];
      const chord = pattern[Math.floor(step / 2) % pattern.length];
      if (step % 2 === 0) {
        chord.forEach((n, idx) => {
          this.playTone(NOTE_FREQ[n], 0.72, {
            type: idx === 0 ? 'triangle' : leadOsc,
            gain: isArcade ? 0.05 : 0.08,
            delay: idx * 0.03,
            filterFreq: 1800,
          });
        });
      } else {
        this.playTone(NOTE_FREQ[chord[3]], 0.32, {
          type: leadOsc,
          gain: isArcade ? 0.06 : 0.1,
        });
      }
    }
  }

  // =========================================================================
  // Soundboard & Game SFX (Curated Openverse Audio + Web Audio Synth Fallback)
  // =========================================================================

  playSfx(sfxId: SoundboardSfxId): void {
    if (!this.isUnlocked() || this.muted) return;

    const asset = getThemeSoundboardAsset(this.activeThemeId, sfxId);
    this.playCuratedSfx(asset?.url, () => this.playSynthSoundboardSfx(sfxId), {
      gain: sfxId === 'airhorn' ? 0.85 : 0.95,
    });
  }

  playJoinPop(): void {
    if (!this.unlocked || this.muted) return;
    const asset = getThemeCoreSfxAsset(this.activeThemeId, 'join');
    this.playCuratedSfx(asset?.url, () => this.playSynthJoinPop(), {
      gain: 0.68,
    });
  }

  playRerollScratch(): void {
    if (!this.isUnlocked() || this.muted) return;
    const asset = getThemeCoreSfxAsset(this.activeThemeId, 'reroll');
    this.playCuratedSfx(asset?.url, () => this.playSynthRerollScratch(), {
      gain: 0.9,
    });
  }

  playRevealChime(correct: boolean): void {
    if (!this.unlocked || this.muted) return;
    const asset = getThemeCoreSfxAsset(
      this.activeThemeId,
      correct ? 'reveal_correct' : 'reveal_wrong'
    );
    this.playCuratedSfx(asset?.url, () => this.playSynthRevealChime(correct), {
      gain: correct ? 0.92 : 0.84,
    });
  }

  playPodiumFanfare(): void {
    if (!this.isUnlocked() || this.muted) return;
    const asset = getThemeCoreSfxAsset(this.activeThemeId, 'podium_fanfare');
    this.playCuratedSfx(asset?.url, () => this.playSynthPodiumFanfare(), {
      gain: 0.95,
    });
  }

  playPowerUpCue(succeeded?: boolean): void {
    if (!this.isUnlocked() || this.muted) return;

    const failed = succeeded === false;
    const asset = getThemeCoreSfxAsset(
      this.activeThemeId,
      failed ? 'reveal_wrong' : 'powerup'
    );
    this.playCuratedSfx(asset?.url, () => this.playSynthPowerUpCue(succeeded), {
      gain: failed ? 0.78 : 0.9,
      playbackRate: failed ? 0.9 : 1.0,
    });
  }

  // ---- Synth SFX Fallback Implementations ----

  private playSynthSoundboardSfx(sfxId: SoundboardSfxId): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;

    switch (sfxId) {
      case 'hohoho': {
        const pitches = [155, 145, 132];
        pitches.forEach((p, idx) => {
          const d = idx * 0.24;
          this.playTone(p, 0.19, {
            type: 'triangle',
            gain: 0.35,
            target: 'sfx',
            delay: d,
            slideTo: p * 0.86,
            filterFreq: 680,
          });
          this.playTone(p * 2.02, 0.16, {
            type: 'sine',
            gain: 0.18,
            target: 'sfx',
            delay: d,
            filterFreq: 900,
          });
        });
        this.playNoiseBurst(0.18, {
          gain: 0.08,
          highpass: 5000,
          delay: 0.62,
          target: 'sfx',
        });
        break;
      }

      case 'airhorn': {
        const bursts = [0, 0.16, 0.32];
        bursts.forEach((d, idx) => {
          const len = idx === 2 ? 0.52 : 0.12;
          [440, 554.37, 659.25].forEach((freq) => {
            this.playTone(freq, len, {
              type: 'sawtooth',
              gain: 0.14,
              target: 'sfx',
              delay: d,
              filterFreq: 2100,
            });
          });
        });
        break;
      }

      case 'sad_trombone': {
        const notes = [
          { freq: 311.13, dur: 0.32, delay: 0 },
          { freq: 293.66, dur: 0.32, delay: 0.35 },
          { freq: 277.18, dur: 0.32, delay: 0.7 },
          { freq: 261.63, dur: 0.88, delay: 1.05, slide: 218 },
        ];
        notes.forEach((n) => {
          this.playTone(n.freq, n.dur, {
            type: 'sawtooth',
            gain: 0.17,
            target: 'sfx',
            delay: n.delay,
            slideTo: n.slide,
            filterFreq: 950,
          });
        });
        break;
      }

      case 'drumroll': {
        for (let i = 0; i < 18; i++) {
          const d = i * 0.065;
          this.playNoiseBurst(0.055, {
            gain: 0.07 + i * 0.008,
            delay: d,
            bandpass: 1800,
            target: 'sfx',
          });
        }
        this.playNoiseBurst(0.75, {
          gain: 0.25,
          delay: 1.2,
          highpass: 2400,
          target: 'sfx',
        });
        this.playTone(130.81, 0.45, {
          type: 'sine',
          gain: 0.3,
          target: 'sfx',
          delay: 1.2,
          slideTo: 65,
        });
        break;
      }

      case 'vine_boom': {
        this.playTone(105, 0.75, {
          type: 'sine',
          gain: 0.55,
          target: 'sfx',
          slideTo: 32,
        });
        this.playTone(180, 0.18, {
          type: 'triangle',
          gain: 0.32,
          target: 'sfx',
          slideTo: 48,
        });
        this.playNoiseBurst(0.1, {
          gain: 0.2,
          bandpass: 300,
          target: 'sfx',
        });
        break;
      }

      case 'jingle_bell': {
        const bellFreqs = [1318.5, 1760, 2093, 2637];
        for (let shake = 0; shake < 4; shake++) {
          const d = shake * 0.12;
          bellFreqs.forEach((f) => {
            this.playTone(f, 0.22, {
              type: 'sine',
              gain: 0.09,
              target: 'sfx',
              delay: d,
            });
          });
          this.playNoiseBurst(0.06, {
            gain: 0.06,
            delay: d,
            highpass: 6500,
            target: 'sfx',
          });
        }
        break;
      }
    }
  }

  private playSynthJoinPop(): void {
    this.playTone(440, 0.1, {
      type: 'sine',
      gain: 0.18,
      target: 'sfx',
      slideTo: 660,
    });
    this.playTone(880, 0.14, {
      type: 'sine',
      gain: 0.14,
      target: 'sfx',
      delay: 0.07,
    });
  }

  private playSynthRerollScratch(): void {
    this.playNoiseBurst(0.22, { gain: 0.22, bandpass: 1400, target: 'sfx' });
    this.playTone(620, 0.16, {
      type: 'sawtooth',
      gain: 0.14,
      target: 'sfx',
      slideTo: 190,
      filterFreq: 1400,
    });
    this.playTone(523.25, 0.25, {
      type: 'sine',
      gain: 0.18,
      target: 'sfx',
      delay: 0.18,
      slideTo: 1046.5,
    });
  }

  private playSynthRevealChime(correct: boolean): void {
    if (correct) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        this.playTone(f, 0.34, {
          type: 'triangle',
          gain: 0.2,
          target: 'sfx',
          delay: idx * 0.07,
        });
      });
    } else {
      this.playTone(329.63, 0.25, {
        type: 'triangle',
        gain: 0.16,
        target: 'sfx',
      });
      this.playTone(261.63, 0.38, {
        type: 'triangle',
        gain: 0.16,
        target: 'sfx',
        delay: 0.15,
      });
    }
  }

  private playSynthPodiumFanfare(): void {
    const fanfare = [
      { f: 523.25, d: 0, dur: 0.15 },
      { f: 523.25, d: 0.16, dur: 0.15 },
      { f: 523.25, d: 0.32, dur: 0.15 },
      { f: 659.25, d: 0.48, dur: 0.45 },
      { f: 587.33, d: 0.94, dur: 0.18 },
      { f: 659.25, d: 1.14, dur: 0.7 },
      { f: 783.99, d: 1.14, dur: 0.7 },
      { f: 1046.5, d: 1.14, dur: 0.75 },
    ];
    fanfare.forEach((n) => {
      this.playTone(n.f, n.dur, {
        type: 'triangle',
        gain: 0.22,
        target: 'sfx',
        delay: n.d,
      });
    });
  }

  private playSynthPowerUpCue(succeeded?: boolean): void {
    if (succeeded === false) {
      this.playTone(392.0, 0.18, {
        type: 'triangle',
        gain: 0.2,
        target: 'sfx',
        slideTo: 293.66,
      });
      this.playTone(277.18, 0.32, {
        type: 'sawtooth',
        gain: 0.14,
        target: 'sfx',
        delay: 0.14,
        slideTo: 185.0,
        filterFreq: 900,
      });
      return;
    }

    const shimmer = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    shimmer.forEach((f, idx) => {
      this.playTone(f, 0.22, {
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        gain: 0.16,
        target: 'sfx',
        delay: idx * 0.055,
      });
    });
  }
}

export const soundEngine = new SoundEngine();
