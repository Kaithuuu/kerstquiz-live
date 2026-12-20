export { PixelFxStage } from './PixelFxStage';
export { PixelFxShowcase } from './PixelFxShowcase';
export { emitPixelFx, subscribePixelFx, clearPixelFxListeners } from './pixelFxBus';
export { PIXELFX_THEME_PALETTES, getThemePalettes, resolveEventCues } from './palettes';
export type { ThemePixelPalettes } from './palettes';
export { isPixelFxThemeVariant } from './types';
export type {
  PixelFxThemeVariant,
  PixelFxEventType,
  PixelFxSurface,
  PixelFxAttackStyle,
  PixelFxShieldStyle,
  PixelFxEventStyle,
  PixelFxEventPayload,
  PixelFxListener,
  PixelFxShowcasePreset,
  PixelFxStageProps,
  PixelFxShowcaseProps,
  PixelFxSpawnCue,
} from './types';
export { EFFECT_MODULES } from './engine/registry.js';
export type { PixelFxEffectId } from './engine/registry.js';
export {
  createFrame,
  clearFrame,
  createFx,
  createAct,
  composite,
  actBounds,
  actSpan,
  actTiming,
  PAL,
} from './engine/core/index.js';
export type {
  PixelFrame,
  PixelFxMeta,
  PixelFxModule,
  PixelFxOptions,
  PixelFxInstance,
  PixelActInstance,
  PixelActDef,
  PixelActHit,
  PixelActBounds,
  PixelActTiming,
} from './engine/core/index.js';
