import type { PixelFxModule } from "./core/index.js";

export type PixelFxEffectId =
  | "fire/torch"
  | "fire/tavern-hearth"
  | "fire/candle"
  | "fire/fire-ring"
  | "scifi/energy-core"
  | "scifi/teleporter-pad"
  | "weather/chalk-motes"
  | "ui/arcade-jackpot"
  | "ui/confetti"
  | "pickups/collect-burst"
  | "spawn/coin-drop"
  | "spawn/poof"
  | "lightning/charge-up"
  | "lightning/zap-hit"
  | "melee/double-slash"
  | "moves/dash-strike"
  | "moves/lightning-call"
  | "impacts/shield-block"
  | "holy/divine-shield"
  | "arcane/mana-burst"
  | "explosions/firework-burst";

export declare const EFFECT_MODULES: Record<PixelFxEffectId, PixelFxModule>;
