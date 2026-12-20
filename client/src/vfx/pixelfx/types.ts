import type { PixelFxEffectId } from './engine/registry.js';

export type PixelFxThemeVariant = 'pub_tavern' | 'pub_arcade' | 'pub_chalkboard';

export type PixelFxEventType =
  | 'correct'
  | 'wrong'
  | 'streak'
  | 'powerup_attack'
  | 'powerup_shield'
  | 'reroll'
  | 'join'
  | 'podium'
  | 'win'
  | 'countdown_urgent';

export type PixelFxSurface = 'tv' | 'mobile';

export type PixelFxAttackStyle = 'slash' | 'dash' | 'lightning';
export type PixelFxShieldStyle = 'shield' | 'divine';

export type PixelFxEventStyle =
  | PixelFxAttackStyle
  | PixelFxShieldStyle
  | 'jackpot'
  | 'coins'
  | 'fireworks'
  | 'confetti';

export interface PixelFxEventPayload {
  /** Event kind to trigger on the active PixelFxStage. */
  type: PixelFxEventType;
  /** Optional normalized viewport X coordinate (0..1). Omit for smart default placement. */
  x?: number;
  /** Optional normalized viewport Y coordinate (0..1). Omit for smart default placement. */
  y?: number;
  /** Flip horizontal direction (useful for right-to-left power-up duel acts). */
  flip?: boolean;
  /** Intensity multiplier (default 1; e.g. streak level or finale escalation). */
  intensity?: number;
  /** Optional specific effect/act style override. */
  style?: PixelFxEventStyle;
  /** Optional explicit deterministic seed; auto-incremented when omitted. */
  seed?: number;
  /** Target surface filter ('all' by default). */
  surface?: PixelFxSurface | 'all';
}

export type PixelFxListener = (event: PixelFxEventPayload) => void;

export type PixelFxShowcasePreset =
  | 'pub_tavern'
  | 'pub_arcade'
  | 'pub_chalkboard'
  | 'torch'
  | 'candle'
  | 'energy_core'
  | 'jackpot'
  | 'duel_slash'
  | 'duel_dash'
  | 'duel_lightning'
  | 'shield'
  | 'firework';

export interface PixelFxStageProps {
  /** Active PubQuiz pixel-art theme variant. */
  variant: PixelFxThemeVariant;
  /** Current quiz phase (e.g. LOBBY, QUESTION_ACTIVE, QUESTION_REVEAL, LEADERBOARD, FINALE_*). */
  phase?: string;
  /** Rendering surface; mobile uses a lighter low-res pixel buffer & lower particle density. */
  surface?: PixelFxSurface;
  /** Highlights final-countdown urgency with theme-tinted edge sparks. */
  urgent?: boolean;
  /** Pause animation loop (keeps last drawn frame or clears if reduced motion). */
  paused?: boolean;
  /** Additional CSS classes applied to the wrapper container. */
  className?: string;
  /** Layer z-index for the fixed/absolute overlay canvas (default 15). */
  zIndex?: number;
  /** Master additive glow intensity multiplier (default 1). */
  lightStrength?: number;
}

export interface PixelFxShowcaseProps {
  /** Built-in showcase preset (theme card preview, prop loop, or duel act). */
  preset: PixelFxShowcasePreset;
  /** Optional theme variant used to recolor generic presets like 'jackpot', 'duel_slash', 'shield'. */
  variant?: PixelFxThemeVariant;
  /** CSS display width (number in px or string like '100%'). Default 160. */
  width?: number | string;
  /** CSS display height (number in px or string like '100%'). Default 100. */
  height?: number | string;
  /** Internal pixel buffer width (optional; smart per-preset default). */
  pixelWidth?: number;
  /** Internal pixel buffer height (optional; smart per-preset default). */
  pixelHeight?: number;
  /** Loop one-shots / character acts automatically after a short pause (default true). */
  loop?: boolean;
  /** Show the wooden straw target dummy during character acts (default true). */
  showTarget?: boolean;
  /** Flip horizontally (useful for opposing duel spotlight widgets). */
  flip?: boolean;
  /** Increment to manually replay a one-shot or character act on demand. */
  replayKey?: number | string;
  /** Additional CSS classes applied to the canvas wrapper. */
  className?: string;
  /** Accessible label for screen readers (hidden from a11y tree when omitted). */
  ariaLabel?: string;
}

export interface PixelFxSpawnCue {
  id: PixelFxEffectId;
  mode: 'fx' | 'act';
  /** Delay in seconds before this cue starts (enables staggered fireworks & combos). */
  delay?: number;
  /** Pixel position relative to the stage buffer (0..w, 0..h). */
  x: number;
  y: number;
  flip?: boolean;
  light?: number;
  seed?: number;
  showBody?: boolean;
  showTarget?: boolean;
  options?: Record<string, unknown>;
}

export function isPixelFxThemeVariant(value: string | null | undefined): value is PixelFxThemeVariant {
  return value === 'pub_tavern' || value === 'pub_arcade' || value === 'pub_chalkboard';
}
