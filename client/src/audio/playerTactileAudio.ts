/**
 * QuizLive — Player Phone Subtle Tactile Audio & Haptics (/play)
 *
 * Music & big show SFX live strictly on the TV screen (/tv).
 * On Player phones, this module provides an opt-in (default OFF) micro-tactile
 * feedback layer: ultra-short (25-90ms), low-volume, theme-tinted Web Audio
 * micro-clicks/chimes paired with guarded navigator.vibrate haptic pulses.
 */

export type PlayerTactileCue =
  | 'tap'
  | 'select'
  | 'submit'
  | 'powerup'
  | 'reroll'
  | 'correct'
  | 'wrong';

export const PLAYER_TACTILE_STORAGE_KEY = 'quizlive_player_tactile';

interface ThemeTactileProfile {
  oscType: OscillatorType;
  accentType: OscillatorType;
  filterHz: number;
  pitchScale: number;
  volumeScale: number;
}

const DEFAULT_PROFILE: ThemeTactileProfile = {
  oscType: 'triangle',
  accentType: 'sine',
  filterHz: 1800,
  pitchScale: 1,
  volumeScale: 1,
};

const THEME_PROFILES: Record<string, ThemeTactileProfile> = {
  pub_tavern: {
    oscType: 'triangle',
    accentType: 'sine',
    filterHz: 1450,
    pitchScale: 0.92,
    volumeScale: 1.0,
  },
  pub_arcade: {
    oscType: 'square',
    accentType: 'triangle',
    filterHz: 2200,
    pitchScale: 1.08,
    volumeScale: 0.72, // square waves are harmonically louder; keep ultra-subtle
  },
  pub_chalkboard: {
    oscType: 'triangle',
    accentType: 'sine',
    filterHz: 1650,
    pitchScale: 0.97,
    volumeScale: 0.95,
  },
  christmas: {
    oscType: 'sine',
    accentType: 'sine',
    filterHz: 3200,
    pitchScale: 1.12,
    volumeScale: 0.95,
  },
  apple_studio: {
    oscType: 'sine',
    accentType: 'sine',
    filterHz: 2600,
    pitchScale: 1.0,
    volumeScale: 0.85,
  },
};

const HAPTIC_PATTERNS: Record<PlayerTactileCue, number | number[]> = {
  tap: 8,
  select: 12,
  submit: [14, 24, 18],
  powerup: [12, 22, 16, 22, 24],
  reroll: [16, 26, 12, 24, 16],
  correct: [14, 26, 26],
  wrong: [32, 28, 18],
};

function readPersistedEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PLAYER_TACTILE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writePersistedEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PLAYER_TACTILE_STORAGE_KEY,
      enabled ? 'true' : 'false'
    );
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

class PlayerTactileAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled: boolean = readPersistedEnabled();
  private activeThemeId: string = 'pub_tavern';
  private lastCueAt = 0;
  private lastCueName: PlayerTactileCue | null = null;
  private listeners = new Set<(enabled: boolean) => void>();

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
      // Strictly quiet ceiling so phones never echo across the room
      this.masterGain.gain.setValueAtTime(0.32, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(on: boolean): void {
    const next = Boolean(on);
    const changed = next !== this.enabled;
    this.enabled = next;
    writePersistedEnabled(next);

    if (next) {
      this.unlock();
      if (changed) {
        // Gentle tactile confirmation when the player opts in
        this.trigger('tap');
      }
    }

    if (changed) {
      for (const cb of this.listeners) {
        try {
          cb(this.enabled);
        } catch {
          // Ignore listener exceptions
        }
      }
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  setTheme(themeId: string): void {
    if (themeId) {
      this.activeThemeId = themeId;
    }
  }

  getTheme(): string {
    return this.activeThemeId;
  }

  subscribe(listener: (enabled: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Triggers a subtle theme-tinted Web Audio micro-cue (25-90ms envelope)
   * plus a guarded haptic vibration pulse when opt-in mode is enabled.
   */
  trigger(cue: PlayerTactileCue, themeId?: string): void {
    if (!this.enabled) return;

    const nowMs = Date.now();
    // Prevent accidental double-triggers on rapid touch/click bursts
    if (cue === this.lastCueName && nowMs - this.lastCueAt < 28) {
      return;
    }
    this.lastCueAt = nowMs;
    this.lastCueName = cue;

    const resolvedTheme = themeId || this.activeThemeId;
    const profile = THEME_PROFILES[resolvedTheme] ?? DEFAULT_PROFILE;

    this.triggerHaptic(cue);
    this.triggerMicroAudio(cue, profile);
  }

  private triggerHaptic(cue: PlayerTactileCue): void {
    if (typeof navigator === 'undefined') return;
    if (typeof navigator.vibrate !== 'function') return;
    const ua = (
      navigator as Navigator & {
        userActivation?: { hasBeenActive?: boolean };
      }
    ).userActivation;
    if (ua && !ua.hasBeenActive) return;
    try {
      navigator.vibrate(HAPTIC_PATTERNS[cue]);
    } catch {
      // Safely ignore on unsupported browsers / iOS Safari / desktop
    }
  }

  private scheduleMicroTone(
    ctx: AudioContext,
    profile: ThemeTactileProfile,
    options: {
      freq: number;
      slideTo?: number;
      durationSec: number; // clamped to 0.022..0.090s
      delaySec?: number;
      gain: number;
      useAccent?: boolean;
    }
  ): void {
    if (!this.masterGain) return;

    const dur = Math.max(0.022, Math.min(0.09, options.durationSec));
    const start = ctx.currentTime + (options.delaySec ?? 0);
    const freq = Math.max(80, options.freq * profile.pitchScale);

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = options.useAccent ? profile.accentType : profile.oscType;
    osc.frequency.setValueAtTime(freq, start);
    if (options.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(60, options.slideTo * profile.pitchScale),
        start + dur
      );
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(profile.filterHz, start);

    const peak = Math.min(0.16, options.gain * profile.volumeScale);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  private triggerMicroAudio(
    cue: PlayerTactileCue,
    profile: ThemeTactileProfile
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    switch (cue) {
      case 'tap': {
        // Ultra-crisp 28ms soft tactile click
        this.scheduleMicroTone(ctx, profile, {
          freq: 520,
          slideTo: 310,
          durationSec: 0.028,
          gain: 0.09,
        });
        break;
      }

      case 'select': {
        // Clean rising tactile pop (38ms)
        this.scheduleMicroTone(ctx, profile, {
          freq: 460,
          slideTo: 690,
          durationSec: 0.038,
          gain: 0.11,
        });
        break;
      }

      case 'submit': {
        // Crisp 2-step confirmation micro-chime
        this.scheduleMicroTone(ctx, profile, {
          freq: 523.25,
          durationSec: 0.045,
          gain: 0.11,
        });
        this.scheduleMicroTone(ctx, profile, {
          freq: 783.99,
          durationSec: 0.068,
          delaySec: 0.042,
          gain: 0.12,
          useAccent: true,
        });
        break;
      }

      case 'powerup': {
        // Subtle 3-note ascending shimmer (each <= 65ms)
        const notes = [587.33, 783.99, 1046.5];
        notes.forEach((f, idx) => {
          this.scheduleMicroTone(ctx, profile, {
            freq: f,
            durationSec: 0.055 + idx * 0.012,
            delaySec: idx * 0.038,
            gain: 0.11,
            useAccent: idx > 0,
          });
        });
        break;
      }

      case 'reroll': {
        // Quick tactile spin tick + bright resolve
        this.scheduleMicroTone(ctx, profile, {
          freq: 640,
          slideTo: 340,
          durationSec: 0.042,
          gain: 0.1,
        });
        this.scheduleMicroTone(ctx, profile, {
          freq: 440,
          slideTo: 880,
          durationSec: 0.058,
          delaySec: 0.048,
          gain: 0.11,
          useAccent: true,
        });
        break;
      }

      case 'correct': {
        // Gentle positive micro-interval (C5 -> G5 -> C6)
        this.scheduleMicroTone(ctx, profile, {
          freq: 523.25,
          durationSec: 0.05,
          gain: 0.11,
        });
        this.scheduleMicroTone(ctx, profile, {
          freq: 783.99,
          durationSec: 0.06,
          delaySec: 0.045,
          gain: 0.12,
          useAccent: true,
        });
        this.scheduleMicroTone(ctx, profile, {
          freq: 1046.5,
          durationSec: 0.085,
          delaySec: 0.09,
          gain: 0.11,
          useAccent: true,
        });
        break;
      }

      case 'wrong': {
        // Soft low damped double-thud (never loud or embarrassing)
        this.scheduleMicroTone(ctx, profile, {
          freq: 290,
          slideTo: 220,
          durationSec: 0.065,
          gain: 0.11,
        });
        this.scheduleMicroTone(ctx, profile, {
          freq: 215,
          slideTo: 175,
          durationSec: 0.085,
          delaySec: 0.065,
          gain: 0.1,
          useAccent: true,
        });
        break;
      }
    }
  }
}

export const playerTactileAudio = new PlayerTactileAudio();
export default playerTactileAudio;
