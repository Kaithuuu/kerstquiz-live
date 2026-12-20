/**
 * Huashu Art Motion — Real-time HTML5 Canvas 2D Painterly Visual Engine
 * for the `christmas` ("Illuminated Storybook & Ghibli Watercolor Winter") theme.
 */

export {
  HuashuChristmasCanvas,
  type HuashuChristmasCanvasProps,
} from './HuashuChristmasCanvas';

export {
  HuashuTransitionOverlay,
  type HuashuTransitionOverlayProps,
} from './HuashuTransitionOverlay';

export {
  HuashuPreviewCanvas,
  type HuashuPreviewCanvasProps,
} from './HuashuPreviewCanvas';

export {
  STORYBOOK_PALETTE,
  buildGoldFiligreePlate,
  buildStarryImpastoPlate,
  buildStorybookWinterPlate,
  createBrushedGoldTile,
  createEvergreenSprites,
  createOffscreenCanvas,
  createPaperGrainTile,
  deformPolygon,
  drawChimneySmoke,
  drawDiagonalLightBeams,
  drawFourPointGlint,
  drawGoldLeafMotes,
  drawGoldLeafSweep,
  drawImpastoLiveOverlay,
  drawPaintedSnowflakes,
  drawPhaseAtmosphere,
  drawRisingHearthEmbers,
  drawSwayingPines,
  drawVillageCandlelight,
  ellipsePts,
  paintWatercolorWash,
  rectPts,
  type CottageAnchor,
  type GlintAnchor,
  type GoldFiligreePlate,
  type GoldMoteMode,
  type ImpastoStar,
  type ImpastoVortex,
  type PineAnchor,
  type RenderQuality,
  type StarryImpastoPlate,
  type StorybookWinterPlate,
  type WatercolorWashOptions,
  type WindowAnchor,
} from './painterlyLib';

export {
  TAU,
  boilSeed,
  clamp,
  ease,
  fbm2D,
  fbmValue2D,
  hash2d,
  hashString,
  hexToRgb,
  jitterRgb,
  lerp,
  mixRgb,
  mulberry32,
  noise2D,
  rgbCss,
  seg,
  smoothstep,
  valueNoise2D,
  type Point2D,
  type RGB,
  type RngFn,
} from './prng';
