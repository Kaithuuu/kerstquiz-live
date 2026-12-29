/**
 * Real-time Canvas 2D Painterly Rendering Library modeled on huashu-art-motion
 * (`25_ghibli`, `18_klimt`, `05_gothic`, `09_postimp`, `lib/brush.js`, `lib/paint.js`).
 *
 * Art direction: "Illuminated Storybook & Ghibli Watercolor Winter"
 * Strictly locked to warm storybook spruce-teal, hearth amber, brushed antique gold-leaf,
 * illuminated parchment cream, holly crimson, and snow-lit sage mist.
 * Zero blue-purple AI-slop gradients. Zero Math.random().
 */

import {
  TAU,
  clamp,
  lerp,
  mulberry32,
  noise2D,
  fbm2D,
  hexToRgb,
  rgbCss,
  mixRgb,
  jitterRgb,
  type Point2D,
  type RGB,
  type RngFn,
} from './prng';

export const STORYBOOK_PALETTE = {
  spruceAbyss: '#081813',
  spruceDeep: '#0B211B',
  spruceMid: '#13342A',
  sprucePine: '#1C483A',
  spruceGlow: '#29614F',
  hearthAmber: '#E89D3C',
  hearthEmber: '#C86424',
  candleWarm: '#F8C76E',
  goldHi: '#F5C451',
  goldMid: '#D9A436',
  goldLo: '#96681B',
  goldSpecular: '#FFF4C9',
  parchment: '#FFF6E5',
  parchmentAged: '#E8D9BC',
  hollyCrimson: '#B91C2C',
  hollyDeep: '#7A1220',
  hollyBright: '#DB3B46',
  sageMist: '#C9DDD4',
  sageShadow: '#7EA093',
  snowMoon: '#EBF3EE',
  inkDark: '#23160E',
  inkWarm: '#4B3323',
} as const;

/** The Canvas 2D calls the per-frame draw functions use, so WebGL (`christmasGl.ts`) can stand in for them. */
export type Painter2D = Pick<
  CanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'translate'
  | 'rotate'
  | 'scale'
  | 'transform'
  | 'drawImage'
  | 'fillRect'
  | 'fillStyle'
  | 'globalAlpha'
  | 'globalCompositeOperation'
> & {
  /** Single-pass version of `drawPhaseAtmosphere`. */
  atmosphere?(plates: AtmospherePlates, levels: AtmosphereLevels): void;
  /** Masked gleam of `drawGoldLeafSweep` without the scratch canvas. */
  goldSweep?(
    filigree: HTMLCanvasElement,
    corners: readonly CornerRect[],
    resolution: number,
    centerX: number,
    halfBand: number,
    slant: number,
  ): void;
};

export interface AtmosphereLevels {
  dim: number;
  vignette: number;
  halo: number;
  scrim: number;
}

export interface AtmospherePlates {
  vignettePlate: HTMLCanvasElement;
  celebrationHaloPlate: HTMLCanvasElement;
  finaleScrimPlate: HTMLCanvasElement;
}

export type RenderQuality = 'tv' | 'mobile' | 'preview';

export interface WatercolorWashOptions {
  layers?: number;
  alpha?: number;
  amp?: number;
  seed?: number;
  edge?: number;
  blend?: GlobalCompositeOperation;
  fill?: string | CanvasGradient;
  baseDepth?: number;
}

export interface WindowAnchor {
  x: number;
  y: number;
  w: number;
  h: number;
  arched: boolean;
  seed: number;
  /** Lit pane with its mullion bars, painted once and flickered live. */
  pane: HTMLCanvasElement;
}

export interface CottageAnchor {
  windows: WindowAnchor[];
  chimney: { x: number; y: number; seed: number };
  glowX: number;
  glowY: number;
  glowR: number;
}

export interface PineAnchor {
  x: number;
  y: number;
  scale: number;
  spriteIndex: number;
  phase: number;
  depth: number;
}

export interface GlintAnchor {
  x: number;
  y: number;
  scale: number;
}

export interface StorybookWinterPlate {
  canvas: HTMLCanvasElement;
  cottages: CottageAnchor[];
  pines: PineAnchor[];
  moon: { x: number; y: number; r: number };
  horizonY: number;
}

export interface GoldFiligreePlate {
  canvas: HTMLCanvasElement;
  glints: GlintAnchor[];
}

export interface ImpastoStar {
  x: number;
  y: number;
  r: number;
  phase: number;
}

export interface ImpastoVortex {
  x: number;
  y: number;
  r: number;
  dir: number;
}

export interface StarryImpastoPlate {
  canvas: HTMLCanvasElement;
  stars: ImpastoStar[];
  vortices: ImpastoVortex[];
}

export function createOffscreenCanvas(
  w: number,
  h: number,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// ---------------------------------------------------------------------------
// 1. Ghibli Watercolor Polygon Deformation & Wet-on-Wet Wash (`25_ghibli`)
// ---------------------------------------------------------------------------

/**
 * Midpoint displacement along edge normals with approx-Gaussian offset
 * (modeled directly on huashu-art-motion `PAINT.deform`).
 */
export function deformPolygon(
  pts: readonly Point2D[],
  depth: number,
  amp: number,
  rng: RngFn,
): Point2D[] {
  let out: Point2D[] = pts.slice();
  let curAmp = amp;
  for (let d = 0; d < depth; d++) {
    const next: Point2D[] = [];
    const lenPts = out.length;
    for (let i = 0; i < lenPts; i++) {
      const a = out[i];
      const b = out[(i + 1) % lenPts];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const segLen = Math.hypot(dx, dy);
      const gauss =
        (rng() + rng() + rng() - 1.5) * curAmp * Math.min(1, segLen / 80);
      const inv = segLen > 1e-4 ? 1 / segLen : 0;
      const nx = -dy * inv;
      const ny = dx * inv;
      next.push(a, [(a[0] + b[0]) * 0.5 + nx * gauss, (a[1] + b[1]) * 0.5 + ny * gauss]);
    }
    out = next;
    curAmp *= 0.6;
  }
  return out;
}

export function rectPts(x: number, y: number, w: number, h: number): Point2D[] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

export function ellipsePts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n = 16,
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: readonly Point2D[]): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

/**
 * Multi-layer translucent watercolor wash with wet-edge pigment pooling
 * (modeled directly on `PAINT.watercolor` from `25_ghibli`).
 */
export function paintWatercolorWash(
  ctx: CanvasRenderingContext2D,
  pts: readonly Point2D[],
  color: string,
  options: WatercolorWashOptions = {},
): void {
  const {
    layers = 4,
    alpha = 0.22,
    amp = 10,
    seed = 1,
    edge = 0.1,
    blend = 'source-over',
    fill,
    baseDepth = 3,
  } = options;
  const rng = mulberry32(seed * 7919 + 13);
  const base = deformPolygon(pts, baseDepth, amp, rng);

  ctx.save();
  ctx.globalCompositeOperation = blend;
  ctx.lineJoin = 'round';
  for (let k = 0; k < layers; k++) {
    const layerPts = deformPolygon(base, 2, amp * 0.55, rng);
    tracePoly(ctx, layerPts);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill ?? color;
    ctx.fill();
    if (edge > 0) {
      ctx.globalAlpha = edge;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 2. Watercolor Paper Grain & Brushed Antique Gold-Leaf (`05_gothic`, `18_klimt`)
// ---------------------------------------------------------------------------

/**
 * Cold-pressed cotton watercolor paper grain tile (fast tileable 256×256).
 */
export function createPaperGrainTile(
  size = 256,
  seed = 17,
): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(size, size);
  const g = canvas.getContext('2d');
  if (!g) return canvas;

  const img = g.createImageData(size, size);
  const d = img.data;
  const rng = mulberry32(seed * 977 + 5);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Seamless-friendly low + high frequency paper tooth
      const u = (x / size) * TAU;
      const v = (y / size) * TAU;
      const macro =
        fbm2D(Math.cos(u) * 1.4 + seed, Math.sin(v) * 1.4 + seed, 3) * 14;
      const fiber =
        noise2D(x * 0.14 + seed * 3, y * 0.045) * 7 +
        noise2D(x * 0.045, y * 0.14 + seed * 5) * 7;
      const tooth = (rng() + rng() - 1) * 16;
      const val = clamp(238 + macro + fiber + tooth, 195, 255);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = clamp(val - 3, 190, 255);
      d[idx + 2] = clamp(val - 11, 180, 255);
      d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Brushed antique gold-leaf tile (modeled on `05_gothic` & `18_klimt`):
 * per-pixel FBM mottling + horizontal metallic burnishing striations + leaf seams.
 */
export function createBrushedGoldTile(
  size = 256,
  seed = 19,
): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(size, size);
  const g = canvas.getContext('2d');
  if (!g) return canvas;

  const img = g.createImageData(size, size);
  const d = img.data;
  const rng = mulberry32(seed * 131 + 19);
  const lo = hexToRgb(STORYBOOK_PALETTE.goldLo);
  const mid = hexToRgb(STORYBOOK_PALETTE.goldMid);
  const hi = hexToRgb(STORYBOOK_PALETTE.goldHi);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const mottle = fbm2D(x * 0.014 + seed, y * 0.014 + 3, 3);
      // High y-frequency vs low x-frequency = horizontal burnished metal leaf
      const burnish =
        noise2D(x * 0.01, y * 0.22) * 0.42 +
        noise2D(x * 0.025, y * 0.55) * 0.22;
      const grain = (rng() - 0.5) * 0.1;
      const f = clamp(0.54 + mottle * 0.48 + burnish * 0.34 + grain, 0, 1);
      const col = f < 0.5 ? mixRgb(lo, mid, f * 2) : mixRgb(mid, hi, (f - 0.5) * 2);
      const idx = (y * size + x) * 4;
      d[idx] = col[0];
      d[idx + 1] = col[1];
      d[idx + 2] = col[2];
      d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // Subtle pasted gold-leaf square seams (`18_klimt` / `05_gothic`)
  g.strokeStyle = 'rgba(85, 52, 10, 0.22)';
  g.lineWidth = 1;
  const step = 64;
  for (let y = 0; y < size; y += step) {
    const off = ((y / step) % 2) * (step * 0.5);
    for (let x = -step; x < size + step; x += step) {
      g.strokeRect(x + off + 0.5, y + 0.5, step, step);
    }
  }

  // Micro gold dust speckles
  for (let i = 0; i < 420; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const s = 0.7 + rng() * 1.6;
    g.fillStyle =
      rng() < 0.65
        ? `rgba(255, 240, 178, ${(0.25 + rng() * 0.45).toFixed(2)})`
        : `rgba(82, 46, 10, ${(0.18 + rng() * 0.28).toFixed(2)})`;
    g.fillRect(px, py, s, s);
  }

  return canvas;
}

/**
 * Four-point illuminated manuscript / Klimt specular star glint.
 */
export function drawFourPointGlint(
  ctx: Painter2D,
  x: number,
  y: number,
  size: number,
  alpha = 1,
  color: string = STORYBOOK_PALETTE.goldSpecular,
): void {
  if (size <= 0.4 || alpha <= 0.02) return;
  const half = size * 2.1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.drawImage(getGlintSprite(color), x - half, y - half, half * 2, half * 2);
  ctx.restore();
}

const glintSprites = new Map<string, HTMLCanvasElement>();

function getGlintSprite(color: string): HTMLCanvasElement {
  let c = glintSprites.get(color);
  if (c) return c;
  c = createOffscreenCanvas(96, 96);
  const g = c.getContext('2d');
  if (g) {
    const r = 48 / 2.1;
    g.translate(48, 48);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -48);
    g.quadraticCurveTo(0, 0, 48, 0);
    g.quadraticCurveTo(0, 0, 0, 48);
    g.quadraticCurveTo(0, 0, -48, 0);
    g.quadraticCurveTo(0, 0, 0, -48);
    g.closePath();
    g.fill();
    g.globalAlpha = 0.48;
    g.beginPath();
    g.arc(0, 0, r * 0.65, 0, TAU);
    g.fill();
  }
  glintSprites.set(color, c);
  return c;
}

// ---------------------------------------------------------------------------
// 3. Cached Painted Evergreen Pine Sprites (`25_ghibli` swaying tree motif)
// ---------------------------------------------------------------------------

export function createEvergreenSprites(
  quality: RenderQuality,
  seed = 77,
  resolution = 1,
): HTMLCanvasElement[] {
  const count = quality === 'preview' ? 2 : 3;
  const sw = quality === 'tv' ? 140 : quality === 'mobile' ? 96 : 64;
  const sh = Math.round(sw * 1.55);
  const sprites: HTMLCanvasElement[] = [];

  for (let sIdx = 0; sIdx < count; sIdx++) {
    const c = createOffscreenCanvas(sw * resolution, sh * resolution);
    const g = c.getContext('2d');
    if (!g) {
      sprites.push(c);
      continue;
    }
    g.scale(resolution, resolution);
    const rng = mulberry32(seed + sIdx * 101);
    const cx = sw * 0.5;

    // Warm walnut trunk
    g.fillStyle = '#2B1D14';
    g.fillRect(cx - sw * 0.045, sh * 0.72, sw * 0.09, sh * 0.28);

    // Tiered watercolor spruce boughs (bottom-up for proper overlap)
    const tiers = quality === 'preview' ? 4 : 6;
    for (let t = 0; t < tiers; t++) {
      const q = t / (tiers - 1); // 0 = bottom, 1 = apex
      const ty = lerp(sh * 0.79, sh * 0.14, q);
      const halfW = sw * lerp(0.42, 0.11, Math.pow(q, 0.92)) * (0.92 + rng() * 0.16);
      const tierH = sh * lerp(0.2, 0.14, q);

      const pts: Point2D[] = [
        [cx + (rng() - 0.5) * 4, ty - tierH * 0.85],
        [cx + halfW * 0.55, ty - tierH * 0.2],
        [cx + halfW, ty + tierH * 0.26],
        [cx + halfW * 0.35, ty + tierH * 0.14],
        [cx, ty + tierH * 0.3],
        [cx - halfW * 0.35, ty + tierH * 0.14],
        [cx - halfW, ty + tierH * 0.26],
        [cx - halfW * 0.55, ty - tierH * 0.2],
      ];

      const baseCol =
        t % 2 === 0 ? STORYBOOK_PALETTE.spruceDeep : STORYBOOK_PALETTE.spruceMid;
      paintWatercolorWash(g, pts, baseCol, {
        layers: quality === 'preview' ? 2 : 3,
        alpha: 0.76,
        amp: quality === 'preview' ? 2.2 : 4.2,
        seed: seed + sIdx * 37 + t * 11,
        edge: 0.18,
        blend: 'source-over',
        baseDepth: 2,
      });

      // Pine-teal midtone bough highlights
      const hiPts: Point2D[] = [
        [cx, ty - tierH * 0.72],
        [cx + halfW * 0.78, ty + tierH * 0.06],
        [cx, ty + tierH * 0.02],
        [cx - halfW * 0.78, ty + tierH * 0.06],
      ];
      paintWatercolorWash(g, hiPts, STORYBOOK_PALETTE.sprucePine, {
        layers: 2,
        alpha: 0.42,
        amp: quality === 'preview' ? 1.8 : 3,
        seed: seed + sIdx * 53 + t * 19,
        edge: 0.06,
        blend: 'source-over',
        baseDepth: 2,
      });

      // Moonlit snow pillow resting on upper bough crest
      const snowPts: Point2D[] = [
        [cx, ty - tierH * 0.78],
        [cx + halfW * 0.68, ty - tierH * 0.08],
        [cx + halfW * 0.34, ty - tierH * 0.18],
        [cx, ty - tierH * 0.3],
        [cx - halfW * 0.34, ty - tierH * 0.18],
        [cx - halfW * 0.68, ty - tierH * 0.08],
      ];
      paintWatercolorWash(g, snowPts, STORYBOOK_PALETTE.sageMist, {
        layers: 2,
        alpha: 0.68,
        amp: quality === 'preview' ? 1.5 : 2.6,
        seed: seed + sIdx * 83 + t * 29,
        edge: 0.12,
        blend: 'source-over',
        baseDepth: 2,
      });
    }

    sprites.push(c);
  }
  return sprites;
}

// ---------------------------------------------------------------------------
// 4. Klimt & Gothic Illuminated Gold-Leaf Corner Filigree (`05_gothic`, `18_klimt`)
// ---------------------------------------------------------------------------

function drawKlimtSpiral(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rot: number,
  color: string,
  lw: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  const maxA = Math.PI * 4.6;
  for (let a = 0; a <= maxA; a += 0.25) {
    const rr = (radius * a) / maxA;
    const px = x + Math.cos(a + rot) * rr;
    const py = y + Math.sin(a + rot) * rr;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawGothicIvyLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  fill: string | CanvasPattern,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-8, -5, -12, -15);
  ctx.quadraticCurveTo(-5, -12, -2, -19);
  ctx.quadraticCurveTo(0, -25, 2, -19);
  ctx.quadraticCurveTo(5, -12, 12, -15);
  ctx.quadraticCurveTo(8, -5, 0, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = STORYBOOK_PALETTE.inkDark;
  ctx.lineWidth = 1.2 / Math.max(0.4, scale);
  ctx.stroke();
  ctx.restore();
}

/**
 * Builds the cached transparent gold-leaf illuminated corner filigree plate.
 * Designed so the traveling specular sweep masks cleanly onto it via `destination-in`.
 */
export function buildGoldFiligreePlate(
  w: number,
  h: number,
  quality: RenderQuality,
  goldTile: HTMLCanvasElement,
  resolution = 1,
): GoldFiligreePlate {
  const canvas = createOffscreenCanvas(w * resolution, h * resolution);
  const g = canvas.getContext('2d');
  const glints: GlintAnchor[] = [];
  if (!g) return { canvas, glints };
  g.scale(resolution, resolution);

  const pattern = g.createPattern(goldTile, 'repeat');
  const goldFill: string | CanvasPattern = pattern ?? STORYBOOK_PALETTE.goldMid;

  const minDim = Math.min(w, h);
  const pad = Math.max(8, Math.round(minDim * (quality === 'preview' ? 0.045 : 0.022)));
  const cornerSpan = Math.round(
    clamp(minDim * (quality === 'mobile' ? 0.2 : quality === 'preview' ? 0.28 : 0.19), 26, 175),
  );
  const lwMain = quality === 'preview' ? 1.6 : quality === 'mobile' ? 2.0 : 2.6;

  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // Delicate outer illuminated manuscript double-rule frame
  g.strokeStyle = goldFill;
  g.globalAlpha = 0.65;
  g.lineWidth = lwMain * 0.72;
  g.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  if (quality !== 'preview') {
    g.globalAlpha = 0.34;
    g.lineWidth = lwMain * 0.45;
    const innerPad = pad + Math.max(5, Math.round(minDim * 0.01));
    g.strokeRect(innerPad, innerPad, w - innerPad * 2, h - innerPad * 2);
  }
  g.globalAlpha = 1;

  // Four symmetrical illuminated Gothic-Klimt corner flourishes
  const corners: ReadonlyArray<readonly [number, number, number, number]> = [
    [pad, pad, 1, 1],
    [w - pad, pad, -1, 1],
    [pad, h - pad, 1, -1],
    [w - pad, h - pad, -1, -1],
  ];

  for (let ci = 0; ci < corners.length; ci++) {
    const [cx, cy, sx, sy] = corners[ci];
    g.save();
    g.translate(cx, cy);
    g.scale(sx, sy);

    const S = cornerSpan;

    // 1) Gothic pointed corner spandrel & filigree gold-leaf plate
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(S * 0.56, 0);
    g.quadraticCurveTo(S * 0.24, S * 0.08, S * 0.18, S * 0.18);
    g.quadraticCurveTo(S * 0.08, S * 0.24, 0, S * 0.56);
    g.closePath();
    g.fillStyle = goldFill;
    g.fill();
    g.strokeStyle = STORYBOOK_PALETTE.inkDark;
    g.lineWidth = lwMain * 0.6;
    g.stroke();

    // 2) Graceful illuminated vine scroll extending horizontally & vertically
    const drawVineArm = (isHoriz: boolean) => {
      g.save();
      if (!isHoriz) {
        g.rotate(Math.PI * 0.5);
        g.scale(1, -1);
      }
      // Primary scroll stem
      g.beginPath();
      g.moveTo(S * 0.14, S * 0.06);
      g.bezierCurveTo(S * 0.45, S * 0.03, S * 0.72, S * 0.17, S * 0.96, S * 0.05);
      g.strokeStyle = STORYBOOK_PALETTE.inkDark;
      g.lineWidth = lwMain * 1.45;
      g.stroke();
      g.strokeStyle = goldFill;
      g.lineWidth = lwMain * 0.95;
      g.stroke();

      // Secondary inner scroll curl
      g.beginPath();
      g.moveTo(S * 0.22, S * 0.14);
      g.bezierCurveTo(S * 0.38, S * 0.27, S * 0.56, S * 0.14, S * 0.64, S * 0.24);
      g.strokeStyle = goldFill;
      g.lineWidth = lwMain * 0.65;
      g.stroke();

      // Klimt spiral rosette tucked inside scroll
      const spR = S * 0.085;
      g.fillStyle = STORYBOOK_PALETTE.spruceDeep;
      g.beginPath();
      g.arc(S * 0.54, S * 0.14, spR * 1.05, 0, TAU);
      g.fill();
      g.strokeStyle = goldFill;
      g.lineWidth = lwMain * 0.55;
      g.stroke();
      drawKlimtSpiral(g, S * 0.54, S * 0.14, spR * 0.9, ci * 0.9, STORYBOOK_PALETTE.goldHi, Math.max(1, lwMain * 0.5));

      // Gothic tri-lobed holly/ivy leaf & crimson holly berry trio
      if (quality !== 'preview') {
        const leafScale = S / 145;
        drawGothicIvyLeaf(g, S * 0.76, S * 0.09, 0.55, leafScale, goldFill);
        drawGothicIvyLeaf(g, S * 0.34, S * 0.21, 2.25, leafScale * 0.85, STORYBOOK_PALETTE.sprucePine);

        // Stamped Klimt gold inlay squares along edge
        const sq = Math.max(3, S * 0.045);
        for (let k = 0; k < 3; k++) {
          const qx = S * (0.64 + k * 0.11);
          const qy = S * 0.015;
          g.fillStyle = k === 1 ? STORYBOOK_PALETTE.hollyCrimson : goldFill;
          g.fillRect(qx, qy, sq, sq);
          g.strokeStyle = STORYBOOK_PALETTE.inkDark;
          g.lineWidth = 1;
          g.strokeRect(qx, qy, sq, sq);
        }
      }

      // Beaded embossed dots along outer vine
      const dotR = Math.max(1.4, S * 0.017);
      for (let d = 0; d < 4; d++) {
        const dx = S * (0.28 + d * 0.2);
        const dy = S * (0.045 + (d % 2) * 0.032);
        g.fillStyle = STORYBOOK_PALETTE.goldSpecular;
        g.beginPath();
        g.arc(dx, dy, dotR, 0, TAU);
        g.fill();
      }
      g.restore();
    };

    drawVineArm(true);
    drawVineArm(false);

    // 3) Corner jewel boss: crimson holly cabochon ringed in brushed gold
    const jewelX = S * 0.13;
    const jewelY = S * 0.13;
    const jewelR = Math.max(3.5, S * 0.072);
    g.fillStyle = STORYBOOK_PALETTE.inkDark;
    g.beginPath();
    g.arc(jewelX, jewelY, jewelR * 1.25, 0, TAU);
    g.fill();
    g.fillStyle = STORYBOOK_PALETTE.hollyCrimson;
    g.beginPath();
    g.arc(jewelX, jewelY, jewelR, 0, TAU);
    g.fill();
    g.strokeStyle = goldFill;
    g.lineWidth = lwMain * 0.7;
    g.stroke();
    // Specular dot inside holly jewel
    g.fillStyle = STORYBOOK_PALETTE.parchment;
    g.beginPath();
    g.arc(jewelX - jewelR * 0.28, jewelY - jewelR * 0.28, jewelR * 0.28, 0, TAU);
    g.fill();

    // Diagonal Klimt spiral flourish shooting inward from corner
    if (quality !== 'preview') {
      g.strokeStyle = goldFill;
      g.lineWidth = lwMain * 0.65;
      g.beginPath();
      g.moveTo(jewelX + jewelR, jewelY + jewelR);
      g.quadraticCurveTo(S * 0.29, S * 0.22, S * 0.34, S * 0.34);
      g.stroke();
      g.fillStyle = goldFill;
      g.beginPath();
      g.arc(S * 0.35, S * 0.35, Math.max(2, S * 0.025), 0, TAU);
      g.fill();
    }

    g.restore();

    // Register glint anchors in full-canvas coordinates
    glints.push({
      x: cx + sx * (S * 0.13),
      y: cy + sy * (S * 0.13),
      scale: quality === 'preview' ? 0.42 : 0.88,
    });
    glints.push({
      x: cx + sx * (S * 0.54),
      y: cy + sy * (S * 0.14),
      scale: quality === 'preview' ? 0.32 : 0.64,
    });
    glints.push({
      x: cx + sx * (S * 0.14),
      y: cy + sy * (S * 0.54),
      scale: quality === 'preview' ? 0.32 : 0.64,
    });
  }

  g.restore();
  return { canvas, glints };
}

// ---------------------------------------------------------------------------
// 5. Ghibli Watercolor Twilight Winter Storybook Plate (`25_ghibli`)
// ---------------------------------------------------------------------------

function createWindowPane(w: number, h: number, arched: boolean): HTMLCanvasElement {
  const scale = 3; // stays crisp on a 4K TV
  const c = createOffscreenCanvas(Math.max(16, w * scale), Math.max(16, h * scale));
  const g = c.getContext('2d');
  if (!g) return c;
  g.scale(c.width / w, c.height / h);
  g.fillStyle = STORYBOOK_PALETTE.candleWarm;
  g.beginPath();
  if (arched) {
    const rx = w * 0.5;
    g.moveTo(0, h);
    g.lineTo(0, rx);
    g.arc(rx, rx, rx, Math.PI, 0);
    g.lineTo(w, h);
    g.closePath();
  } else {
    g.rect(0, 0, w, h);
  }
  g.fill();
  g.strokeStyle = STORYBOOK_PALETTE.inkWarm;
  g.lineWidth = Math.max(0.8, w * 0.1);
  g.beginPath();
  g.moveTo(w * 0.5, 0);
  g.lineTo(w * 0.5, h);
  g.moveTo(0, h * 0.52);
  g.lineTo(w, h * 0.52);
  g.stroke();
  return c;
}

function paintStorybookCottage(
  g: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  seed: number,
  quality: RenderQuality,
): CottageAnchor {
  const rng = mulberry32(seed * 419 + 7);
  const bw = 74 * scale * (0.9 + rng() * 0.22);
  const bh = 44 * scale * (0.92 + rng() * 0.18);
  const roofH = 38 * scale * (0.9 + rng() * 0.22);
  const x0 = cx - bw * 0.5;
  const y0 = baseY - bh;

  // Stone chimney (left or right side)
  const chimSide = rng() < 0.5 ? -1 : 1;
  const chimW = 10 * scale;
  const chimH = 22 * scale;
  const chimX = cx + chimSide * bw * 0.26 - chimW * 0.5;
  const chimY = y0 - roofH * 0.92;
  paintWatercolorWash(g, rectPts(chimX, chimY, chimW, chimH), '#4D392E', {
    layers: 2,
    alpha: 0.85,
    amp: 1.5 * scale,
    seed: seed + 1,
    edge: 0.2,
    blend: 'source-over',
    baseDepth: 1,
  });
  // Snow cap on chimney
  g.fillStyle = STORYBOOK_PALETTE.snowMoon;
  g.beginPath();
  g.ellipse(chimX + chimW * 0.5, chimY, chimW * 0.65, 2.6 * scale, 0, 0, TAU);
  g.fill();

  // Warm parchment-timber cottage wall
  const wallCol = rng() < 0.5 ? '#7E654E' : '#6A5648';
  paintWatercolorWash(g, rectPts(x0, y0, bw, bh), wallCol, {
    layers: quality === 'preview' ? 2 : 3,
    alpha: 0.78,
    amp: 2.2 * scale,
    seed: seed + 2,
    edge: 0.22,
    blend: 'source-over',
    baseDepth: 2,
  });

  // Subtle shaded right wall side for Ghibli depth
  paintWatercolorWash(
    g,
    rectPts(x0 + bw * 0.58, y0, bw * 0.42, bh),
    STORYBOOK_PALETTE.spruceDeep,
    {
      layers: 2,
      alpha: 0.28,
      amp: 1.8 * scale,
      seed: seed + 3,
      edge: 0,
      blend: 'multiply',
      baseDepth: 1,
    },
  );

  // Steep storybook gable roof
  const overhang = 9 * scale;
  const roofPts: Point2D[] = [
    [cx, y0 - roofH],
    [x0 + bw + overhang, y0 + 3 * scale],
    [x0 - overhang, y0 + 3 * scale],
  ];
  const roofCol = rng() < 0.45 ? '#5E2427' : '#3C2A21';
  paintWatercolorWash(g, roofPts, roofCol, {
    layers: quality === 'preview' ? 2 : 3,
    alpha: 0.88,
    amp: 2.5 * scale,
    seed: seed + 4,
    edge: 0.25,
    blend: 'source-over',
    baseDepth: 2,
  });

  // Thick painted watercolor snow blanket over the gabled roof
  const snowPts: Point2D[] = [
    [cx, y0 - roofH - 2 * scale],
    [x0 + bw + overhang + 2 * scale, y0 - 2 * scale],
    [x0 + bw + overhang - 2 * scale, y0 + 5 * scale],
    [cx + bw * 0.2, y0 - roofH * 0.45],
    [cx, y0 - roofH * 0.62],
    [cx - bw * 0.2, y0 - roofH * 0.45],
    [x0 - overhang + 2 * scale, y0 + 5 * scale],
    [x0 - overhang - 2 * scale, y0 - 2 * scale],
  ];
  paintWatercolorWash(g, snowPts, STORYBOOK_PALETTE.snowMoon, {
    layers: 2,
    alpha: 0.9,
    amp: 2.4 * scale,
    seed: seed + 5,
    edge: 0.16,
    blend: 'source-over',
    baseDepth: 2,
  });

  // Soft ink outlines on eaves & walls (`25_ghibli` warm brown line `#4B3323`)
  g.save();
  g.strokeStyle = STORYBOOK_PALETTE.inkWarm;
  g.lineWidth = Math.max(1, 1.5 * scale);
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x0 - overhang, y0 + 3 * scale);
  g.lineTo(cx, y0 - roofH);
  g.lineTo(x0 + bw + overhang, y0 + 3 * scale);
  g.stroke();
  g.restore();

  // Recessed warm windows (animated flicker is drawn live in `drawVillageCandlelight`)
  const windows: WindowAnchor[] = [];
  const winW = 11 * scale;
  const winH = 14 * scale;
  const wy = y0 + bh * 0.32;
  const offsets = [-0.26, 0.22];
  for (let i = 0; i < offsets.length; i++) {
    const wx = cx + offsets[i] * bw - winW * 0.5;
    windows.push({
      x: wx,
      y: wy,
      w: winW,
      h: winH,
      arched: i === 0,
      seed: seed * 17 + i * 23,
      pane: createWindowPane(winW, winH, i === 0),
    });
  }
  // Tiny attic dormer/gable window
  windows.push({
    x: cx - winW * 0.36,
    y: y0 - roofH * 0.42,
    w: winW * 0.72,
    h: winH * 0.62,
    arched: true,
    seed: seed * 31 + 9,
    pane: createWindowPane(winW * 0.72, winH * 0.62, true),
  });

  // Draw recessed dark window frames into static plate
  g.save();
  g.strokeStyle = STORYBOOK_PALETTE.inkDark;
  g.lineWidth = Math.max(1, 1.4 * scale);
  for (const win of windows) {
    g.fillStyle = '#382112';
    g.fillRect(win.x, win.y, win.w, win.h);
    g.strokeRect(win.x, win.y, win.w, win.h);
  }
  g.restore();

  return {
    windows,
    chimney: { x: chimX + chimW * 0.5, y: chimY - 2 * scale, seed: seed * 59 + 3 },
    glowX: cx,
    glowY: y0 + bh * 0.55,
    glowR: bw * 1.15,
  };
}

/**
 * Renders the cached offscreen Ghibli Watercolor Twilight Winter Storybook background plate.
 */
export function buildStorybookWinterPlate(
  w: number,
  h: number,
  quality: RenderQuality,
  paperTile: HTMLCanvasElement,
  seed = 2026,
  resolution = 1,
): StorybookWinterPlate {
  const canvas = createOffscreenCanvas(w * resolution, h * resolution);
  const g = canvas.getContext('2d');
  const cottages: CottageAnchor[] = [];
  const pines: PineAnchor[] = [];
  const horizonY = h * (w > h ? 0.72 : 0.76);
  const moon = {
    x: w * (w > h ? 0.81 : 0.77),
    y: h * (w > h ? 0.2 : 0.15),
    r: Math.min(w, h) * (quality === 'preview' ? 0.085 : 0.056),
  };

  if (!g) {
    return { canvas, cottages, pines, moon, horizonY };
  }
  g.scale(resolution, resolution);

  const rng = mulberry32(seed);
  const isLandscape = w >= h;

  // 1) Deep twilight spruce-teal watercolor sky base (NO blue-purple!)
  const skyGrad = g.createLinearGradient(0, 0, 0, horizonY * 1.15);
  skyGrad.addColorStop(0, STORYBOOK_PALETTE.spruceAbyss);
  skyGrad.addColorStop(0.36, STORYBOOK_PALETTE.spruceDeep);
  skyGrad.addColorStop(0.74, STORYBOOK_PALETTE.spruceMid);
  skyGrad.addColorStop(1, '#265345');
  g.fillStyle = skyGrad;
  g.fillRect(0, 0, w, h);

  // Subtle horizon warm lantern / twilight glow
  const horizonHalo = g.createRadialGradient(
    w * 0.5,
    horizonY * 1.02,
    w * 0.04,
    w * 0.5,
    horizonY * 0.96,
    w * 0.68,
  );
  horizonHalo.addColorStop(0, 'rgba(232, 157, 60, 0.24)');
  horizonHalo.addColorStop(0.45, 'rgba(201, 221, 212, 0.11)');
  horizonHalo.addColorStop(1, 'rgba(11, 33, 27, 0)');
  g.fillStyle = horizonHalo;
  g.fillRect(0, 0, w, h);

  // 2) Wet-on-wet translucent Ghibli watercolor sky washes (`25_ghibli` color blooms)
  const bloomCount = quality === 'tv' ? 18 : quality === 'mobile' ? 10 : 7;
  const skyTints = [
    STORYBOOK_PALETTE.spruceGlow,
    STORYBOOK_PALETTE.sageShadow,
    STORYBOOK_PALETTE.sprucePine,
    STORYBOOK_PALETTE.hearthAmber,
    STORYBOOK_PALETTE.sageMist,
  ];
  for (let i = 0; i < bloomCount; i++) {
    const bx = rng() * w;
    const by = rng() * horizonY * 0.95;
    const rx = w * (0.09 + rng() * 0.18);
    const ry = h * (0.06 + rng() * 0.13);
    const col = skyTints[i % skyTints.length];
    const isWarm = col === STORYBOOK_PALETTE.hearthAmber;
    paintWatercolorWash(g, ellipsePts(bx, by, rx, ry, 10), col, {
      layers: quality === 'preview' ? 2 : 3,
      alpha: isWarm ? 0.032 : 0.055,
      amp: Math.min(w, h) * 0.055,
      seed: seed + 100 + i,
      edge: 0.03,
      blend: 'screen',
      baseDepth: 2,
    });
  }

  // 3) Soft twilight winter clouds (watercolor sage-mist bands)
  const cloudBands = quality === 'preview' ? 3 : 5;
  for (let i = 0; i < cloudBands; i++) {
    const cx = w * (0.12 + (i / Math.max(1, cloudBands - 1)) * 0.76) + (rng() - 0.5) * w * 0.08;
    const cy = h * (0.14 + rng() * 0.26);
    const rx = w * (0.11 + rng() * 0.1);
    const ry = h * (0.022 + rng() * 0.028);
    paintWatercolorWash(g, ellipsePts(cx, cy, rx, ry, 12), STORYBOOK_PALETTE.sageMist, {
      layers: 3,
      alpha: 0.065,
      amp: Math.min(w, h) * 0.028,
      seed: seed + 220 + i,
      edge: 0.025,
      blend: 'screen',
      baseDepth: 2,
    });
  }

  // 4) Painted Storybook Moon & Parchment Halo
  const moonAura = g.createRadialGradient(
    moon.x,
    moon.y,
    moon.r * 0.2,
    moon.x,
    moon.y,
    moon.r * 5.2,
  );
  moonAura.addColorStop(0, 'rgba(255, 246, 229, 0.36)');
  moonAura.addColorStop(0.28, 'rgba(245, 196, 81, 0.15)');
  moonAura.addColorStop(0.65, 'rgba(201, 221, 212, 0.06)');
  moonAura.addColorStop(1, 'rgba(11, 33, 27, 0)');
  g.fillStyle = moonAura;
  g.beginPath();
  g.arc(moon.x, moon.y, moon.r * 5.2, 0, TAU);
  g.fill();

  paintWatercolorWash(
    g,
    ellipsePts(moon.x, moon.y, moon.r, moon.r * 0.98, 16),
    STORYBOOK_PALETTE.parchment,
    {
      layers: 3,
      alpha: 0.62,
      amp: moon.r * 0.08,
      seed: seed + 301,
      edge: 0.14,
      blend: 'source-over',
      baseDepth: 2,
    },
  );
  // Subtle warm gold crescent tint inside the moon
  paintWatercolorWash(
    g,
    ellipsePts(moon.x - moon.r * 0.14, moon.y + moon.r * 0.08, moon.r * 0.68, moon.r * 0.64, 12),
    STORYBOOK_PALETTE.goldHi,
    {
      layers: 2,
      alpha: 0.14,
      amp: moon.r * 0.08,
      seed: seed + 309,
      edge: 0,
      blend: 'multiply',
      baseDepth: 1,
    },
  );

  // 5) Distant subtle painted sky stars (warm parchment & antique gold)
  const starCount = quality === 'tv' ? 70 : quality === 'mobile' ? 40 : 22;
  for (let i = 0; i < starCount; i++) {
    const sx = rng() * w;
    const sy = rng() * horizonY * 0.78;
    const dMoon = Math.hypot(sx - moon.x, sy - moon.y);
    if (dMoon < moon.r * 2.1) continue;
    const sr = 0.7 + rng() * 1.4;
    const a = (0.22 + rng() * 0.52) * (1 - sy / (horizonY * 0.92));
    g.fillStyle =
      i % 3 === 0
        ? `rgba(245, 196, 81, ${a.toFixed(2)})`
        : `rgba(255, 246, 229, ${a.toFixed(2)})`;
    g.beginPath();
    g.arc(sx, sy, sr, 0, TAU);
    g.fill();
  }

  // 6) Layer A: Far snow-dusted pine mountain ridge
  const farPts: Point2D[] = [[-20, h + 20], [-20, horizonY * 0.93]];
  const farSteps = 12;
  for (let i = 0; i <= farSteps; i++) {
    const u = i / farSteps;
    const px = lerp(-20, w + 20, u);
    const wave =
      Math.sin(u * Math.PI * 2.4 + 0.4) * h * 0.055 +
      Math.cos(u * Math.PI * 5.2 + 1.1) * h * 0.022;
    farPts.push([px, horizonY * 0.89 - Math.abs(wave) - (u < 0.25 || u > 0.75 ? h * 0.04 : 0)]);
  }
  farPts.push([w + 20, h + 20]);
  const farGrad = g.createLinearGradient(0, horizonY * 0.72, 0, h);
  farGrad.addColorStop(0, '#366155');
  farGrad.addColorStop(0.45, STORYBOOK_PALETTE.sprucePine);
  farGrad.addColorStop(1, STORYBOOK_PALETTE.spruceDeep);
  paintWatercolorWash(g, farPts, '#2D584B', {
    layers: quality === 'preview' ? 2 : 4,
    alpha: 0.72,
    amp: Math.min(w, h) * 0.016,
    seed: seed + 401,
    edge: 0.14,
    blend: 'source-over',
    fill: farGrad,
    baseDepth: 2,
  });

  // Soft distant silhouette pines along the far ridge
  const farTreeCount = quality === 'tv' ? 38 : quality === 'mobile' ? 22 : 14;
  g.save();
  g.fillStyle = 'rgba(16, 46, 37, 0.72)';
  for (let i = 0; i < farTreeCount; i++) {
    const u = (i + rng() * 0.7) / farTreeCount;
    const tx = u * w;
    const ridgeY =
      horizonY * 0.91 -
      Math.abs(Math.sin(u * Math.PI * 2.4 + 0.4) * h * 0.045) -
      (u < 0.25 || u > 0.75 ? h * 0.032 : 0);
    const th = (14 + rng() * 24) * (h / 720);
    const tw = th * 0.44;
    g.beginPath();
    g.moveTo(tx, ridgeY - th);
    g.lineTo(tx + tw, ridgeY + 6);
    g.lineTo(tx - tw, ridgeY + 6);
    g.closePath();
    g.fill();
  }
  g.restore();

  // 7) Layer B: Mid moonlit snow-blanketed hills (cradling the storybook village)
  const midY = (u: number): number =>
    horizonY * 1.03 +
    Math.sin(u * Math.PI * 1.9 - 0.5) * h * 0.048 -
    Math.cos(u * Math.PI * 1.1) * h * 0.025;

  const midPts: Point2D[] = [[-20, h + 20]];
  const midSteps = 14;
  for (let i = 0; i <= midSteps; i++) {
    const u = i / midSteps;
    midPts.push([lerp(-20, w + 20, u), midY(u)]);
  }
  midPts.push([w + 20, h + 20]);

  const midGrad = g.createLinearGradient(0, horizonY * 0.92, 0, h);
  midGrad.addColorStop(0, STORYBOOK_PALETTE.sageMist);
  midGrad.addColorStop(0.28, '#8EAFA2');
  midGrad.addColorStop(0.68, '#2C5649');
  midGrad.addColorStop(1, STORYBOOK_PALETTE.spruceDeep);
  paintWatercolorWash(g, midPts, '#86A99C', {
    layers: quality === 'preview' ? 2 : 4,
    alpha: 0.78,
    amp: Math.min(w, h) * 0.014,
    seed: seed + 501,
    edge: 0.16,
    blend: 'source-over',
    fill: midGrad,
    baseDepth: 2,
  });

  // Moonlight snow-rim watercolor highlight along the mid hill crest
  const crestPts: Point2D[] = [];
  for (let i = 0; i <= midSteps; i++) {
    const u = i / midSteps;
    crestPts.push([lerp(-10, w + 10, u), midY(u) - 2]);
  }
  for (let i = midSteps; i >= 0; i--) {
    const u = i / midSteps;
    crestPts.push([lerp(-10, w + 10, u), midY(u) + h * 0.036]);
  }
  paintWatercolorWash(g, crestPts, STORYBOOK_PALETTE.snowMoon, {
    layers: 2,
    alpha: 0.36,
    amp: Math.min(w, h) * 0.01,
    seed: seed + 515,
    edge: 0.06,
    blend: 'screen',
    baseDepth: 2,
  });

  // 8) Storybook Village Cottages tucked harmoniously on left & right hillsides
  //    (center remains calmer for crisp quiz readability!)
  const unitScale =
    quality === 'preview'
      ? clamp(Math.min(w, h) / 360, 0.38, 1.35)
      : clamp(Math.min(w, h) / 760, 0.42, 1.25);
  const cottageSpecs: ReadonlyArray<{ u: number; dy: number; sc: number; s: number }> =
    quality === 'preview'
      ? [
          { u: 0.24, dy: 0.035, sc: 0.95, s: 11 },
          { u: 0.74, dy: 0.04, sc: 0.88, s: 23 },
        ]
      : isLandscape
        ? [
            { u: 0.11, dy: 0.03, sc: 1.04, s: 11 },
            { u: 0.21, dy: 0.055, sc: 0.86, s: 23 },
            { u: 0.31, dy: 0.04, sc: 0.72, s: 37 },
            { u: 0.71, dy: 0.04, sc: 0.76, s: 53 },
            { u: 0.83, dy: 0.05, sc: 0.96, s: 71 },
          ]
        : [
            { u: 0.18, dy: 0.035, sc: 0.86, s: 11 },
            { u: 0.78, dy: 0.04, sc: 0.88, s: 23 },
            { u: 0.5, dy: 0.055, sc: 0.7, s: 37 },
          ];

  for (const spec of cottageSpecs) {
    const cx = w * spec.u;
    const baseY = midY(spec.u) + h * spec.dy;
    cottages.push(
      paintStorybookCottage(g, cx, baseY, unitScale * spec.sc, seed + spec.s, quality),
    );
  }

  // 9) Layer C: Foreground snowbank framing the bottom edge
  const foreY = (u: number): number =>
    h * 0.89 +
    Math.cos((u - 0.5) * Math.PI * 1.65) * h * 0.048 -
    Math.sin(u * Math.PI * 3.1) * h * 0.015;
  const forePts: Point2D[] = [[-20, h + 20]];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    forePts.push([lerp(-20, w + 20, u), foreY(u)]);
  }
  forePts.push([w + 20, h + 20]);

  const foreGrad = g.createLinearGradient(0, h * 0.84, 0, h);
  foreGrad.addColorStop(0, '#2B5648');
  foreGrad.addColorStop(0.42, STORYBOOK_PALETTE.spruceMid);
  foreGrad.addColorStop(1, STORYBOOK_PALETTE.spruceAbyss);
  paintWatercolorWash(g, forePts, STORYBOOK_PALETTE.spruceDeep, {
    layers: quality === 'preview' ? 2 : 3,
    alpha: 0.92,
    amp: Math.min(w, h) * 0.012,
    seed: seed + 601,
    edge: 0.18,
    blend: 'source-over',
    fill: foreGrad,
    baseDepth: 2,
  });

  // Soft moonlit snow drift on the foreground slope rim
  const rimPts: Point2D[] = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    rimPts.push([lerp(-10, w + 10, u), foreY(u) - 1]);
  }
  for (let i = 14; i >= 0; i--) {
    const u = i / 14;
    rimPts.push([lerp(-10, w + 10, u), foreY(u) + h * 0.024]);
  }
  paintWatercolorWash(g, rimPts, STORYBOOK_PALETTE.sageMist, {
    layers: 2,
    alpha: 0.28,
    amp: Math.min(w, h) * 0.008,
    seed: seed + 622,
    edge: 0.05,
    blend: 'screen',
    baseDepth: 1,
  });

  // 10) Foreground Swaying Evergreen Pine Anchor Layout (flanking left & right!)
  const pineSpecs: ReadonlyArray<{ u: number; dy: number; sc: number; depth: number }> =
    quality === 'preview'
      ? [
          { u: 0.07, dy: 0.04, sc: 0.85, depth: 1.0 },
          { u: 0.92, dy: 0.03, sc: 0.9, depth: 1.0 },
        ]
      : isLandscape
        ? [
            { u: 0.035, dy: 0.06, sc: 1.38, depth: 1.0 },
            { u: 0.095, dy: 0.02, sc: 0.96, depth: 0.85 },
            { u: 0.175, dy: 0.04, sc: 0.72, depth: 0.72 },
            { u: 0.39, dy: 0.045, sc: 0.62, depth: 0.68 },
            { u: 0.63, dy: 0.045, sc: 0.65, depth: 0.7 },
            { u: 0.87, dy: 0.03, sc: 0.94, depth: 0.86 },
            { u: 0.955, dy: 0.06, sc: 1.42, depth: 1.0 },
          ]
        : [
            { u: 0.06, dy: 0.05, sc: 1.12, depth: 1.0 },
            { u: 0.16, dy: 0.02, sc: 0.78, depth: 0.82 },
            { u: 0.86, dy: 0.03, sc: 0.84, depth: 0.85 },
            { u: 0.95, dy: 0.05, sc: 1.18, depth: 1.0 },
          ];

  const spriteMod = quality === 'preview' ? 2 : 3;
  for (let i = 0; i < pineSpecs.length; i++) {
    const p = pineSpecs[i];
    pines.push({
      x: w * p.u,
      y: foreY(p.u) + h * p.dy,
      scale: unitScale * p.sc,
      spriteIndex: i % spriteMod,
      phase: i * 1.47 + rng() * 0.9,
      depth: p.depth,
    });
  }

  // 11) Bake cold-pressed watercolor paper grain subtly across the plate
  const paperPat = g.createPattern(paperTile, 'repeat');
  if (paperPat) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = 0.22;
    g.fillStyle = paperPat;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = 0.14;
    g.fillRect(0, 0, w, h);
    g.restore();
  }

  return { canvas, cottages, pines, moon, horizonY };
}

// ---------------------------------------------------------------------------
// 6. Van Gogh Starry Winter Impasto Plate (`09_postimp` for FINALE_* phases)
// ---------------------------------------------------------------------------

export interface ImpastoStrokeBatcher {
  readonly total: number;
  readonly done: boolean;
  nextSlice(maxCount: number): Array<[number, number]>;
}

export interface IncrementalImpastoBuilder {
  readonly plate: StarryImpastoPlate;
  readonly done: boolean;
  step(maxStrokes?: number): boolean;
}

/**
 * Generates deterministic shuffled stroke grid samples for Van Gogh Starry Impasto
 * and yields them in bounded slices so callers can paint without blocking a frame.
 */
export function createStarryImpastoStrokeBatcher(
  w: number,
  h: number,
  quality: RenderQuality,
  seed = 1889,
): ImpastoStrokeBatcher {
  const rng = mulberry32(seed + 7919);
  const cell = quality === 'tv' ? 13 : quality === 'mobile' ? 16 : 10;
  const samples: Array<[number, number]> = [];
  for (let y = -cell * 0.5; y < h + cell; y += cell) {
    for (let x = -cell * 0.5; x < w + cell; x += cell) {
      samples.push([x + (rng() - 0.5) * cell * 0.9, y + (rng() - 0.5) * cell * 0.9]);
    }
  }
  for (let i = samples.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = samples[i];
    samples[i] = samples[j];
    samples[j] = tmp;
  }
  let cursor = 0;
  return {
    total: samples.length,
    get done() {
      return cursor >= samples.length;
    },
    nextSlice(maxCount: number) {
      const end = Math.min(samples.length, cursor + Math.max(1, maxCount));
      const slice = samples.slice(cursor, end);
      cursor = end;
      return slice;
    },
  };
}

/**
 * Incremental builder for the Van Gogh Starry Winter Impasto plate (`09_postimp`).
 * Call `step(220)` across rAF frames to eliminate 260-580ms main-thread stalls on Pi/laptop.
 */
export function createStarryImpastoIncrementalBuilder(
  w: number,
  h: number,
  quality: RenderQuality,
  seed = 1889,
  resolution = 1,
): IncrementalImpastoBuilder {
  const canvas = createOffscreenCanvas(w * resolution, h * resolution);
  const g = canvas.getContext('2d');
  g?.scale(resolution, resolution);
  const vortices: ImpastoVortex[] = [
    { x: w * 0.16, y: h * 0.25, r: Math.min(w, h) * 0.22, dir: 1 },
    { x: w * 0.84, y: h * 0.25, r: Math.min(w, h) * 0.22, dir: -1 },
    { x: w * 0.21, y: h * 0.54, r: Math.min(w, h) * 0.17, dir: -1 },
    { x: w * 0.79, y: h * 0.52, r: Math.min(w, h) * 0.17, dir: 1 },
  ];
  const stars: ImpastoStar[] = [
    { x: w * 0.1, y: h * 0.16, r: Math.min(w, h) * 0.048, phase: 0.2 },
    { x: w * 0.24, y: h * 0.21, r: Math.min(w, h) * 0.036, phase: 1.5 },
    { x: w * 0.76, y: h * 0.21, r: Math.min(w, h) * 0.038, phase: 2.8 },
    { x: w * 0.9, y: h * 0.17, r: Math.min(w, h) * 0.054, phase: 0.9 },
    { x: w * 0.13, y: h * 0.43, r: Math.min(w, h) * 0.032, phase: 4.1 },
    { x: w * 0.87, y: h * 0.42, r: Math.min(w, h) * 0.034, phase: 5.2 },
  ];
  const plate: StarryImpastoPlate = { canvas, stars, vortices };

  if (!g) {
    return { plate, done: true, step: () => true };
  }

  const rng = mulberry32(seed);
  const horizonY = h * 0.75;
  const skySw = ['#0B211B', '#13342A', '#1A4638', '#235746', '#2F6B58', '#0E2921', '#3E7A65'].map(hexToRgb);
  const swirlSw = ['#7EA697', '#5A917C', '#C9B178', '#D9A436', '#3F7360', '#B5CEC3'].map(hexToRgb);
  const haloSw = ['#FFF6E5', '#FCE397', '#F5C451', '#E89D3C', '#D9A436'].map(hexToRgb);
  const hillSw = ['#C9DDD4', '#9ABBAE', '#EBF3EE', '#5B8475', '#285244', '#E5D4B3'].map(hexToRgb);
  const pineSw = ['#081813', '#0D261F', '#153B2F', '#224F3F', '#322216'].map(hexToRgb);
  const darkOutline = hexToRgb('#091914');
  const parchmentRgb = hexToRgb(STORYBOOK_PALETTE.parchment);

  // 1) Underpainting base + golden star halos
  const underGrad = g.createLinearGradient(0, 0, 0, h);
  underGrad.addColorStop(0, STORYBOOK_PALETTE.spruceAbyss);
  underGrad.addColorStop(0.55, STORYBOOK_PALETTE.spruceMid);
  underGrad.addColorStop(0.78, '#285748');
  underGrad.addColorStop(1, STORYBOOK_PALETTE.spruceDeep);
  g.fillStyle = underGrad;
  g.fillRect(0, 0, w, h);

  for (const st of stars) {
    const hg = g.createRadialGradient(st.x, st.y, 2, st.x, st.y, st.r * 2.5);
    hg.addColorStop(0, 'rgba(255, 246, 229, 0.85)');
    hg.addColorStop(0.45, 'rgba(245, 196, 81, 0.42)');
    hg.addColorStop(1, 'rgba(19, 52, 42, 0)');
    g.fillStyle = hg;
    g.beginPath();
    g.arc(st.x, st.y, st.r * 2.5, 0, TAU);
    g.fill();
  }

  const hillY = (x: number): number =>
    horizonY +
    Math.sin((x / w) * Math.PI * 2.3 + 0.5) * h * 0.055 -
    Math.cos((x / w) * Math.PI * 1.2) * h * 0.03;

  const isFlamePine = (x: number, y: number): boolean => {
    const lx = w * 0.095 + Math.sin(y * 0.025) * w * 0.012;
    const lyTop = h * 0.26;
    if (y > lyTop && y < h) {
      const q = (y - lyTop) / (h - lyTop);
      const halfW = w * (0.012 + Math.pow(q, 0.72) * 0.058);
      if (Math.abs(x - lx) < halfW) return true;
    }
    const rx = w * 0.91 + Math.cos(y * 0.022) * w * 0.01;
    const ryTop = h * 0.38;
    if (y > ryTop && y < h) {
      const q = (y - ryTop) / (h - ryTop);
      const halfW = w * (0.01 + Math.pow(q, 0.75) * 0.048);
      if (Math.abs(x - rx) < halfW) return true;
    }
    return false;
  };

  const flowAngle = (x: number, y: number) => {
    if (isFlamePine(x, y)) {
      return { angle: -Math.PI * 0.5 + 0.3 * Math.sin(y * 0.035 + x * 0.01), region: 'pine', nearStar: 0 };
    }
    const hy = hillY(x);
    if (y >= hy) {
      const slope = Math.cos((x / w) * Math.PI * 2.3 + 0.5) * 0.28 + 0.12 * noise2D(x * 0.008, y * 0.008);
      return { angle: slope, region: 'hill', nearStar: 0 };
    }
    let bestStarDist = Infinity;
    let bestStar: ImpastoStar | null = null;
    for (const st of stars) {
      const d = Math.hypot(x - st.x, y - st.y) / (st.r * 2.15);
      if (d < bestStarDist) {
        bestStarDist = d;
        bestStar = st;
      }
    }
    if (bestStar && bestStarDist < 1.0) {
      return {
        angle: Math.atan2(y - bestStar.y, x - bestStar.x) + Math.PI * 0.5,
        region: 'starHalo',
        nearStar: 1 - bestStarDist,
      };
    }
    let bestVDist = Infinity;
    let bestV: ImpastoVortex | null = null;
    for (const v of vortices) {
      const d = Math.hypot(x - v.x, y - v.y) / v.r;
      if (d < bestVDist) {
        bestVDist = d;
        bestV = v;
      }
    }
    if (bestV && bestVDist < 1.55) {
      const tangent =
        Math.atan2(y - bestV.y, x - bestV.x) +
        Math.PI * 0.5 * bestV.dir +
        0.18 * (1 - bestVDist / 1.55) * bestV.dir;
      const band = Math.sin(bestVDist * Math.PI * 3.2) * 0.5 + 0.5;
      return { angle: tangent, region: band > 0.58 ? 'swirl' : 'sky', nearStar: 0 };
    }
    const windAngle =
      0.24 * Math.sin(x * 0.0055 + y * 0.004) +
      0.42 * fbm2D(x * 0.0035, y * 0.0035, 3);
    const ribbon = Math.sin(y * 0.022 + Math.sin(x * 0.005) * 2.4) * 0.5 + 0.5;
    return { angle: windAngle, region: ribbon > 0.72 ? 'swirl' : 'sky', nearStar: 0 };
  };

  const cell = quality === 'tv' ? 13 : quality === 'mobile' ? 16 : 10;
  const strokeLen = cell * 2.35;
  const strokeW = cell * 0.56;
  const batcher = createStarryImpastoStrokeBatcher(w, h, quality, seed);
  let finished = false;

  const paintWindows = () => {
    const winCount = quality === 'mobile' ? 10 : 18;
    for (let i = 0; i < winCount; i++) {
      const u = 0.22 + (i / winCount) * 0.56 + (rng() - 0.5) * 0.025;
      const wx = u * w;
      const wy = hillY(wx) + h * (0.04 + rng() * 0.085);
      const ws = Math.max(4, Math.min(w, h) * 0.0085);
      const rg = g.createRadialGradient(wx, wy, 1, wx, wy, ws * 3.6);
      rg.addColorStop(0, 'rgba(255, 244, 201, 0.65)');
      rg.addColorStop(0.5, 'rgba(232, 157, 60, 0.24)');
      rg.addColorStop(1, 'rgba(232, 157, 60, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(wx, wy, ws * 3.6, 0, TAU);
      g.fill();

      g.fillStyle = i % 4 === 0 ? STORYBOOK_PALETTE.hollyBright : STORYBOOK_PALETTE.goldHi;
      g.fillRect(wx - ws * 0.5, wy - ws * 0.65, ws, ws * 1.3);
      g.strokeStyle = STORYBOOK_PALETTE.inkDark;
      g.lineWidth = 1.4;
      g.strokeRect(wx - ws * 0.5, wy - ws * 0.65, ws, ws * 1.3);
    }
  };

  return {
    plate,
    get done() {
      return finished;
    },
    step(maxStrokes = 220) {
      if (finished) return true;
      g.save();
      g.lineCap = 'round';
      const slice = batcher.nextSlice(maxStrokes);
      for (let i = 0; i < slice.length; i++) {
        const [px, py] = slice[i];
        const info = flowAngle(px, py);
        const pool =
          info.region === 'starHalo'
            ? haloSw
            : info.region === 'swirl'
              ? swirlSw
              : info.region === 'hill'
                ? hillSw
                : info.region === 'pine'
                  ? pineSw
                  : skySw;

        let col: RGB = pool[Math.floor(rng() * pool.length)];
        if (info.region === 'sky' && py < h * 0.25) {
          col = mixRgb(col, darkOutline, 0.25);
        } else if (info.region === 'starHalo') {
          col = mixRgb(col, parchmentRgb, info.nearStar * 0.45);
        }
        col = jitterRgb(col, rng, 14);

        const len = strokeLen * (0.68 + rng() * 0.62) * (info.region === 'starHalo' ? 0.72 : 1);
        const wd = strokeW * (0.72 + rng() * 0.52);
        const ca = Math.cos(info.angle);
        const sa = Math.sin(info.angle);
        const bend = (rng() - 0.5) * 0.24 * len;
        const x0 = px - ca * len * 0.5;
        const y0 = py - sa * len * 0.5;
        const x1 = px + ca * len * 0.5;
        const y1 = py + sa * len * 0.5;
        const mx = px - sa * bend;
        const my = py + ca * bend;

        g.strokeStyle = rgbCss(mixRgb(col, darkOutline, 0.52), 0.75);
        g.lineWidth = wd + 2.2;
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(mx, my, x1, y1);
        g.stroke();

        g.strokeStyle = rgbCss(col, 0.94);
        g.lineWidth = wd;
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(mx, my, x1, y1);
        g.stroke();

        if (info.region === 'starHalo' || (info.region === 'swirl' && rng() < 0.45)) {
          const hiCol = mixRgb(col, parchmentRgb, 0.42);
          g.strokeStyle = rgbCss(hiCol, 0.55);
          g.lineWidth = Math.max(1.2, wd * 0.3);
          g.beginPath();
          g.moveTo(x0 - sa * wd * 0.2, y0 + ca * wd * 0.2);
          g.quadraticCurveTo(mx - sa * wd * 0.2, my + ca * wd * 0.2, x1 - sa * wd * 0.2, y1 + ca * wd * 0.2);
          g.stroke();
        }
      }
      if (batcher.done) {
        paintWindows();
        finished = true;
      }
      g.restore();
      return finished;
    },
  };
}

/**
 * Generates the Van Gogh Starry Winter Impasto plate strictly in our warm
 * spruce-teal / antique-gold / parchment / holly / sage-mist palette.
 */
export function buildStarryImpastoPlate(
  w: number,
  h: number,
  quality: RenderQuality,
  seed = 1889,
): StarryImpastoPlate {
  const builder = createStarryImpastoIncrementalBuilder(w, h, quality, seed);
  builder.step(Number.MAX_SAFE_INTEGER);
  return builder.plate;
}

// ---------------------------------------------------------------------------
// 7. Real-Time Animated Motifs & Lighting Layers (Zero-Alloc Hot Loops)
// ---------------------------------------------------------------------------

interface GlowSprites extends AtmospherePlates {
  lantern: HTMLCanvasElement;
  smoke: HTMLCanvasElement;
  starCore: HTMLCanvasElement;
  embers: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
  snowDab: HTMLCanvasElement;
  snowCrystal: HTMLCanvasElement;
  snowPetalParchment: HTMLCanvasElement;
  snowPetalSage: HTMLCanvasElement;
  lightBeam: HTMLCanvasElement;
  hearthUnderglow: HTMLCanvasElement;
  goldPetals: [HTMLCanvasElement, HTMLCanvasElement];
  starRing: HTMLCanvasElement;
  vortexArcs: [HTMLCanvasElement, HTMLCanvasElement];
}

let cachedGlowSprites: GlowSprites | null = null;

function makeRadialGlowSprite(
  size: number,
  stops: ReadonlyArray<[number, string]>,
): HTMLCanvasElement {
  const c = createOffscreenCanvas(size, size);
  const g = c.getContext('2d');
  if (g) {
    const r = size * 0.5;
    const rg = g.createRadialGradient(r, r, 0, r, r, r);
    for (const [offset, color] of stops) rg.addColorStop(offset, color);
    g.fillStyle = rg;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

function makeSnowDabSprite(): HTMLCanvasElement {
  const sz = 28;
  const c = createOffscreenCanvas(sz, sz);
  const g = c.getContext('2d');
  if (g) {
    const r = 10;
    g.translate(sz * 0.5, sz * 0.5);
    g.fillStyle = STORYBOOK_PALETTE.snowMoon;
    g.beginPath();
    g.moveTo(-r, 0);
    g.quadraticCurveTo(-r * 0.35, -r * 0.85, r * 0.45, -r * 0.55);
    g.quadraticCurveTo(r * 1.05, 0, r * 0.3, r * 0.78);
    g.quadraticCurveTo(-r * 0.65, r * 0.7, -r, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = STORYBOOK_PALETTE.sageMist;
    g.lineWidth = 1.2;
    g.stroke();
  }
  return c;
}

function makeSnowCrystalSprite(): HTMLCanvasElement {
  const sz = 28;
  const c = createOffscreenCanvas(sz, sz);
  const g = c.getContext('2d');
  if (g) {
    const r = 10;
    g.translate(sz * 0.5, sz * 0.5);
    g.lineCap = 'round';
    g.strokeStyle = STORYBOOK_PALETTE.parchment;
    g.lineWidth = 1.9;
    g.beginPath();
    for (let arm = 0; arm < 3; arm++) {
      const a = (arm * Math.PI) / 3;
      const dx = Math.cos(a) * r * 1.05;
      const dy = Math.sin(a) * r * 1.05;
      g.moveTo(-dx, -dy);
      g.lineTo(dx, dy);
    }
    g.stroke();
    g.fillStyle = STORYBOOK_PALETTE.goldSpecular;
    g.beginPath();
    g.arc(0, 0, r * 0.24, 0, TAU);
    g.fill();
  }
  return c;
}

function makeSnowPetalSprite(fill: string): HTMLCanvasElement {
  const sz = 28;
  const c = createOffscreenCanvas(sz, sz);
  const g = c.getContext('2d');
  if (g) {
    const r = 10;
    g.translate(sz * 0.5, sz * 0.5);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(-r * 1.1, 0);
    g.quadraticCurveTo(0, -r * 0.62, r * 1.1, 0);
    g.quadraticCurveTo(0, r * 0.52, -r * 1.1, 0);
    g.closePath();
    g.fill();
  }
  return c;
}

function makeLightBeamSprite(): HTMLCanvasElement {
  const c = createOffscreenCanvas(64, 256);
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255, 246, 229, 1)');
    grad.addColorStop(0.5, 'rgba(245, 196, 81, 0.5)');
    grad.addColorStop(1, 'rgba(201, 221, 212, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(20, 0);
    g.lineTo(44, 0);
    g.lineTo(64, 256);
    g.lineTo(0, 256);
    g.closePath();
    g.fill();
  }
  return c;
}

function makeHearthUnderglowSprite(): HTMLCanvasElement {
  const c = createOffscreenCanvas(4, 128);
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 128, 0, 0);
    grad.addColorStop(0, 'rgba(200, 100, 36, 0.34)');
    grad.addColorStop(0.5, 'rgba(232, 157, 60, 0.14)');
    grad.addColorStop(1, 'rgba(232, 157, 60, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 128);
  }
  return c;
}

function makeGoldPetalSprite(fill: string): HTMLCanvasElement {
  const c = createOffscreenCanvas(32, 32);
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(16, 16, 15, 0, TAU);
    g.fill();
  }
  return c;
}

/**
 * Dashed brush ring (`sweep` radians of it) for the Van Gogh finale. Radius is 100 in a 256px
 * sprite; `lineWidth`, `dash` and `gap` are relative to that radius.
 */
const BRUSH_RING_HALF = 1.28;
function makeBrushRingSprite(
  color: string,
  lineWidth: number,
  dash: number,
  gap: number,
  sweep = TAU,
): HTMLCanvasElement {
  const c = createOffscreenCanvas(256, 256);
  const g = c.getContext('2d');
  if (g) {
    g.translate(128, 128);
    g.lineCap = 'round';
    g.strokeStyle = color;
    g.lineWidth = lineWidth * 100;
    g.setLineDash([dash * 100, gap * 100]);
    g.beginPath();
    g.arc(0, 0, 100, 0, sweep);
    g.stroke();
  }
  return c;
}

function makeAtmospherePlates(): AtmospherePlates {
  const pw = 256;
  const ph = 144;
  const cx = pw * 0.5;
  const cy = ph * 0.48;
  const maxR = Math.hypot(pw, ph) * 0.62;

  const vignettePlate = createOffscreenCanvas(pw, ph);
  const vgCtx = vignettePlate.getContext('2d');
  if (vgCtx) {
    const vg = vgCtx.createRadialGradient(cx, cy, maxR * 0.34, cx, cy, maxR);
    vg.addColorStop(0, 'rgba(8, 24, 19, 0)');
    vg.addColorStop(0.68, 'rgba(8, 24, 19, 0.22)');
    vg.addColorStop(1, 'rgba(5, 16, 12, 0.68)');
    vgCtx.fillStyle = vg;
    vgCtx.fillRect(0, 0, pw, ph);
  }

  const celebrationHaloPlate = createOffscreenCanvas(pw, ph);
  const chCtx = celebrationHaloPlate.getContext('2d');
  if (chCtx) {
    const hg = chCtx.createRadialGradient(cx, cy * 0.9, maxR * 0.05, cx, cy, maxR * 0.95);
    hg.addColorStop(0, 'rgba(255, 244, 201, 0.18)');
    hg.addColorStop(0.45, 'rgba(245, 196, 81, 0.14)');
    hg.addColorStop(1, 'rgba(232, 157, 60, 0)');
    chCtx.fillStyle = hg;
    chCtx.fillRect(0, 0, pw, ph);
  }

  const finaleScrimPlate = createOffscreenCanvas(pw, ph);
  const fsCtx = finaleScrimPlate.getContext('2d');
  if (fsCtx) {
    const topBandH = ph * 0.46;
    const topGrad = fsCtx.createLinearGradient(0, 0, 0, topBandH);
    topGrad.addColorStop(0, 'rgba(6, 19, 15, 0.62)');
    topGrad.addColorStop(0.55, 'rgba(7, 21, 16, 0.34)');
    topGrad.addColorStop(1, 'rgba(7, 21, 16, 0)');
    fsCtx.fillStyle = topGrad;
    fsCtx.fillRect(0, 0, pw, topBandH);

    fsCtx.save();
    fsCtx.translate(cx, ph * 0.4);
    fsCtx.scale(1.18, 0.85);
    const scrimR = Math.min(pw, ph) * 0.58;
    const cg = fsCtx.createRadialGradient(0, 0, scrimR * 0.08, 0, 0, scrimR);
    cg.addColorStop(0, 'rgba(6, 20, 15, 0.56)');
    cg.addColorStop(0.58, 'rgba(8, 24, 19, 0.34)');
    cg.addColorStop(1, 'rgba(8, 24, 19, 0)');
    fsCtx.fillStyle = cg;
    fsCtx.beginPath();
    fsCtx.arc(0, 0, scrimR, 0, TAU);
    fsCtx.fill();
    fsCtx.restore();
  }

  return { vignettePlate, celebrationHaloPlate, finaleScrimPlate };
}

function getGlowSprites(): GlowSprites {
  if (!cachedGlowSprites) {
    const emberStops = (coreRgb: string): ReadonlyArray<[number, string]> => [
      [0, `rgba(${coreRgb}, 1)`],
      [0.45, 'rgba(219, 59, 70, 0.45)'],
      [1, 'rgba(200, 100, 36, 0)'],
    ];
    const atmo = makeAtmospherePlates();
    cachedGlowSprites = {
      lantern: makeRadialGlowSprite(64, [
        [0, 'rgba(248, 199, 110, 1)'],
        [0.45, 'rgba(232, 157, 60, 0.45)'],
        [1, 'rgba(232, 157, 60, 0)'],
      ]),
      smoke: makeRadialGlowSprite(64, [
        [0, 'rgba(255, 246, 229, 1)'],
        [0.55, 'rgba(201, 221, 212, 0.52)'],
        [1, 'rgba(201, 221, 212, 0)'],
      ]),
      starCore: makeRadialGlowSprite(64, [
        [0, 'rgba(255, 246, 229, 1)'],
        [0.45, 'rgba(245, 196, 81, 0.53)'],
        [1, 'rgba(245, 196, 81, 0)'],
      ]),
      embers: [
        makeRadialGlowSprite(48, emberStops('255, 246, 229')),
        makeRadialGlowSprite(48, emberStops('245, 196, 81')),
        makeRadialGlowSprite(48, emberStops('232, 157, 60')),
      ],
      snowDab: makeSnowDabSprite(),
      snowCrystal: makeSnowCrystalSprite(),
      snowPetalParchment: makeSnowPetalSprite(STORYBOOK_PALETTE.parchment),
      snowPetalSage: makeSnowPetalSprite(STORYBOOK_PALETTE.sageMist),
      lightBeam: makeLightBeamSprite(),
      hearthUnderglow: makeHearthUnderglowSprite(),
      goldPetals: [
        makeGoldPetalSprite(STORYBOOK_PALETTE.goldHi),
        makeGoldPetalSprite(STORYBOOK_PALETTE.goldMid),
      ],
      starRing: makeBrushRingSprite('rgb(255, 240, 180)', 0.17, TAU / 20, TAU / 30),
      vortexArcs: [
        makeBrushRingSprite('rgb(245, 196, 81)', 0.115, 0.583, 0.458, Math.PI * 1.45),
        makeBrushRingSprite('rgb(201, 221, 212)', 0.064, 0.326, 0.256, Math.PI * 1.45),
      ],
      ...atmo,
    };
  }
  return cachedGlowSprites;
}

/**
 * Draws gentle candlelit flicker inside storybook cottage windows + warm hearth glow on the snow.
 */
export function drawVillageCandlelight(
  ctx: Painter2D,
  cottages: readonly CottageAnchor[],
  t: number,
  warmth = 1,
): void {
  if (warmth <= 0.02 || cottages.length === 0) return;
  const { lantern } = getGlowSprites();

  ctx.save();
  for (let ci = 0; ci < cottages.length; ci++) {
    const cot = cottages[ci];
    const baseFlicker =
      0.86 +
      0.09 * Math.sin(t * 4.3 + ci * 2.1) +
      0.05 * Math.sin(t * 9.7 + ci * 4.7);

    // Warm golden ambient lantern spill around cottage onto snow
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = clamp(0.28 * baseFlicker * warmth, 0, 1);
    ctx.drawImage(
      lantern,
      cot.glowX - cot.glowR,
      cot.glowY - cot.glowR,
      cot.glowR * 2,
      cot.glowR * 2,
    );

    // Glowing candlelit window panes
    ctx.globalCompositeOperation = 'source-over';
    for (let wi = 0; wi < cot.windows.length; wi++) {
      const win = cot.windows[wi];
      const fl =
        0.84 +
        0.1 * Math.sin(t * 5.2 + win.seed * 0.37) +
        0.06 * Math.sin(t * 11.4 + win.seed);

      ctx.globalAlpha = clamp(fl * warmth, 0.2, 1);
      ctx.drawImage(win.pane, win.x, win.y, win.w, win.h);
    }
  }
  ctx.restore();
}

/**
 * Draws soft painterly watercolor hearth smoke puffs curling upward from chimneys.
 */
export function drawChimneySmoke(
  ctx: Painter2D,
  cottages: readonly CottageAnchor[],
  t: number,
  windStrength = 1,
  opacity = 1,
): void {
  if (opacity <= 0.02 || cottages.length === 0) return;
  const { smoke } = getGlowSprites();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const puffsPerChimney = 5;
  const life = 4.6;

  for (let ci = 0; ci < cottages.length; ci++) {
    const ch = cottages[ci].chimney;
    const baseR = Math.max(3, cottages[ci].glowR * 0.065);
    for (let p = 0; p < puffsPerChimney; p++) {
      const phase = ((t * 0.85 + p * (life / puffsPerChimney) + ch.seed * 0.13) % life) / life;
      const rise = phase * baseR * 12.5;
      const windX =
        Math.pow(phase, 1.35) * baseR * 7.5 * windStrength +
        Math.sin(t * 1.4 + p * 1.7 + ch.seed) * baseR * 1.1 * phase;
      const px = ch.x + windX;
      const py = ch.y - rise;
      const rad = baseR * (0.7 + phase * 2.4);
      const a = Math.sin(phase * Math.PI) * 0.24 * opacity;
      if (a <= 0.008) continue;

      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.translate(px, py);
      ctx.rotate(-0.25);
      ctx.drawImage(smoke, -rad * 1.22, -rad * 0.88, rad * 2.44, rad * 1.76);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Draws foreground cached evergreen sprites swaying organically around their trunks (`25_ghibli`).
 */
export function drawSwayingPines(
  ctx: Painter2D,
  pines: readonly PineAnchor[],
  sprites: readonly HTMLCanvasElement[],
  t: number,
  windStrength = 1,
  resolution = 1,
): void {
  if (pines.length === 0 || sprites.length === 0) return;

  for (let i = 0; i < pines.length; i++) {
    const p = pines[i];
    const sp = sprites[p.spriteIndex % sprites.length];
    const gust = 0.5 + 0.5 * Math.sin(t * 0.9 - p.x * 0.004);
    const sway =
      (Math.sin(t * 1.65 + p.phase) * 0.02 + gust * 0.014) * windStrength;
    const drawW = (sp.width / resolution) * p.scale;
    const drawH = (sp.height / resolution) * p.scale;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(sway);
    ctx.drawImage(sp, -drawW * 0.5, -drawH * 0.96, drawW, drawH);
    ctx.restore();
  }
}

/**
 * Subtle diagonal winter moonlight / golden lantern rays sweeping gently across the sky.
 */
export function drawDiagonalLightBeams(
  ctx: Painter2D,
  w: number,
  h: number,
  t: number,
  intensity = 1,
): void {
  if (intensity <= 0.02) return;
  const { lightBeam } = getGlowSprites();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beamCount = 3;
  const beamH = h * 0.92;
  const slantRatio = -(w * 0.24) / Math.max(1, beamH);
  for (let i = 0; i < beamCount; i++) {
    const drift = Math.sin(t * 0.22 + i * 2.1) * w * 0.045;
    const topX = w * (0.24 + i * 0.28) + drift;
    const halfW = w * (0.045 + (i % 2) * 0.025);
    const pulse = (0.55 + 0.45 * Math.sin(t * 0.55 + i * 1.9)) * 0.082 * intensity;

    ctx.save();
    ctx.globalAlpha = clamp(pulse, 0, 1);
    ctx.transform(1, 0, slantRatio, 1, topX, 0);
    ctx.drawImage(lightBeam, -halfW * 1.65, 0, halfW * 3.3, beamH);
    ctx.restore();
  }
  ctx.restore();
}

export interface SnowflakeSpec {
  depth: number;
  bxNorm: number;
  phaseY: number;
  rot0: number;
  rotSpeed: number;
  flipSpeed: number;
  variant: 0 | 1 | 2;
  isParchment: boolean;
}

const snowflakeSpecCache = new Map<string, readonly SnowflakeSpec[]>();

export function getSnowflakeSpecs(count: number, seed: number): readonly SnowflakeSpec[] {
  const key = `${count}:${seed}`;
  let specs = snowflakeSpecCache.get(key);
  if (specs) return specs;
  const rng = mulberry32(seed);
  const list: SnowflakeSpec[] = new Array(count);
  for (let i = 0; i < count; i++) {
    list[i] = {
      depth: 0.35 + rng() * 0.85,
      bxNorm: rng(),
      phaseY: rng(),
      rot0: rng() * TAU,
      rotSpeed: (rng() - 0.5) * 1.6,
      flipSpeed: 1.8 + rng() * 1.6,
      variant: (i % 3) as 0 | 1 | 2,
      isParchment: i % 5 === 0,
    };
  }
  if (snowflakeSpecCache.size >= 12) {
    const firstKey = snowflakeSpecCache.keys().next().value;
    if (firstKey !== undefined) snowflakeSpecCache.delete(firstKey);
  }
  snowflakeSpecCache.set(key, list);
  return list;
}

/**
 * Multi-depth painterly snowflakes drifting along smooth wind curves.
 * Uses pre-baked hand-painted irregular snow dabs, tapered 6-arm storybook crystals,
 * and tumbling parchment-tinted snow petals (zero per-frame PRNG/path allocation).
 */
export function drawPaintedSnowflakes(
  ctx: Painter2D,
  w: number,
  h: number,
  t: number,
  count: number,
  seed: number,
  windStrength = 1,
  opacity = 1,
): void {
  if (count <= 0 || opacity <= 0.02) return;

  const specs = getSnowflakeSpecs(count, seed);
  const { snowDab, snowCrystal, snowPetalParchment, snowPetalSage } = getGlowSprites();
  const sizeScale = clamp(Math.min(w, h) / 760, 0.55, 1.15);
  const hScale = h / 720;
  const wrapW = w + 90;
  ctx.save();

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const depth = sp.depth;
    const bx = sp.bxNorm * (w + 140) - 70;
    const speedY = lerp(16, 44, depth) * hScale;
    const life = (h + 80) / Math.max(8, speedY);
    const q = ((t / life + sp.phaseY) % 1 + 1) % 1;
    const y = lerp(-36, h + 36, q);

    const windDrift =
      t * 14 * depth * windStrength +
      Math.sin(t * (0.75 + depth * 0.45) + i * 1.9) * (20 + 24 * depth) +
      noise2D(i * 0.7, t * 0.25) * 18 * depth;
    const x = (((bx + windDrift) % wrapW) + wrapW) % wrapW - 45;

    const rot = sp.rot0 + t * sp.rotSpeed;
    const flip = Math.cos(t * sp.flipSpeed + i);
    const size = lerp(2.2, 6.4, depth) * sizeScale;
    const edgeFade = Math.min(1, q * 8) * Math.min(1, (1 - q) * 8);
    const alpha = lerp(0.28, 0.78, depth) * edgeFade * opacity;
    if (alpha <= 0.02) continue;

    // Sprites are baked at radius 10 inside a 28x28 canvas
    const drawHalf = size * 1.4;
    let sprite: HTMLCanvasElement;
    let scaleY = 1;
    if (sp.variant === 0) {
      sprite = snowDab;
      scaleY = 0.55 + Math.abs(flip) * 0.45;
    } else if (sp.variant === 1 && depth > 0.55) {
      sprite = snowCrystal;
    } else {
      sprite = sp.isParchment ? snowPetalParchment : snowPetalSage;
      scaleY = Math.max(0.25, Math.abs(flip));
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (scaleY !== 1) ctx.scale(1, scaleY);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
    ctx.restore();
  }

  ctx.restore();
}

export interface CornerRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Returns the 4 corner bounding rects enclosing the Gothic-Klimt filigree flourishes,
 * avoiding full-frame clear/gradient/mask overdraw during gold-leaf sweeps.
 */
export function getFiligreeCornerRects(w: number, h: number): CornerRect[] {
  const minDim = Math.min(w, h);
  const pad = Math.max(8, Math.round(minDim * 0.022));
  const span = Math.round(clamp(minDim * 0.22, 32, 185));
  const boxW = Math.min(Math.floor(w * 0.48), pad + span + 14);
  const boxH = Math.min(Math.floor(h * 0.48), pad + span + 14);
  return [
    { x: 0, y: 0, w: boxW, h: boxH },
    { x: w - boxW, y: 0, w: boxW, h: boxH },
    { x: 0, y: h - boxH, w: boxW, h: boxH },
    { x: w - boxW, y: h - boxH, w: boxW, h: boxH },
  ];
}

/** Draws only the painted parts of the filigree plate (corners and frame lines), not its empty middle. */
export function drawGoldFiligree(
  ctx: Painter2D,
  filigreeCanvas: HTMLCanvasElement,
  w: number,
  h: number,
  resolution = 1,
): void {
  const corners = getFiligreeCornerRects(w, h);
  const { w: cw, h: ch } = corners[0];
  const edge = Math.ceil(Math.max(8, Math.min(w, h) * 0.022) + Math.max(5, Math.min(w, h) * 0.01) + 4);
  const parts: CornerRect[] = [
    ...corners,
    { x: cw, y: 0, w: w - cw * 2, h: edge },
    { x: cw, y: h - edge, w: w - cw * 2, h: edge },
    { x: 0, y: ch, w: edge, h: h - ch * 2 },
    { x: w - edge, y: ch, w: edge, h: h - ch * 2 },
  ];
  for (const r of parts) {
    ctx.drawImage(
      filigreeCanvas,
      r.x * resolution,
      r.y * resolution,
      r.w * resolution,
      r.h * resolution,
      r.x,
      r.y,
      r.w,
      r.h,
    );
  }
}

/**
 * Traveling diagonal specular gleam masked exclusively onto the gold-leaf filigree
 * (modeled directly on `05_gothic.js` `goldSweep` with uniform sweep velocity).
 * Confines offscreen masking & additive blitting strictly to the 4 corner filigree boxes.
 */
export function drawGoldLeafSweep(
  ctx: Painter2D,
  filigreeCanvas: HTMLCanvasElement,
  /** Not needed when the painter has its own `goldSweep`. */
  scratchCanvas: HTMLCanvasElement | null,
  glints: readonly GlintAnchor[],
  w: number,
  h: number,
  t: number,
  intensity = 1,
  resolution = 1,
): void {
  if (intensity <= 0.02) return;
  const sg = scratchCanvas?.getContext('2d');
  if (!sg && !ctx.goldSweep) return;

  const period = 6.2;
  const cycle = ((t % period) + period) % period;
  const activeDur = 2.4;
  const kSlant = 0.45;

  if (cycle < activeDur) {
    const p = cycle / activeDur;
    // Uniform sweep speed across diagonal so every corner catches the gleam
    const xc = lerp(-w * 0.28, w * 1.32, p);
    const halfBand = Math.max(80, w * 0.16);

    const corners = getFiligreeCornerRects(w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(0.82 * intensity, 0, 1);

    if (ctx.goldSweep) {
      ctx.goldSweep(filigreeCanvas, corners, resolution, xc, halfBand, kSlant);
    } else if (sg && scratchCanvas) {
      const grad = sg.createLinearGradient(
        xc - halfBand,
        h * 0.5 - halfBand * kSlant,
        xc + halfBand,
        h * 0.5 + halfBand * kSlant,
      );
      grad.addColorStop(0, 'rgba(255, 240, 190, 0)');
      grad.addColorStop(0.28, 'rgba(255, 236, 170, 0.34)');
      grad.addColorStop(0.5, 'rgba(255, 252, 230, 0.92)');
      grad.addColorStop(0.72, 'rgba(255, 236, 170, 0.34)');
      grad.addColorStop(1, 'rgba(255, 240, 190, 0)');
      for (let ci = 0; ci < corners.length; ci++) {
        const r = corners[ci];
        // Skip corners completely outside the diagonal sweep band
        const uMin = r.x + kSlant * (r.y - h * 0.5);
        const uMax = r.x + r.w + kSlant * (r.y + r.h - h * 0.5);
        if (xc + halfBand < uMin - 4 || xc - halfBand > uMax + 4) continue;

        sg.globalCompositeOperation = 'source-over';
        sg.clearRect(r.x, r.y, r.w, r.h);
        sg.fillStyle = grad;
        sg.fillRect(r.x, r.y, r.w, r.h);
        sg.globalCompositeOperation = 'destination-in';
        sg.drawImage(filigreeCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
        sg.globalCompositeOperation = 'source-over';

        ctx.drawImage(scratchCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
      }
    }
    ctx.restore();

    // Spark four-point star glints as the diagonal wave crosses each corner jewel
    const proximity = Math.max(48, w * 0.085);
    for (let i = 0; i < glints.length; i++) {
      const gl = glints[i];
      const u = gl.x + kSlant * (gl.y - h * 0.5);
      const hit = clamp(1 - Math.abs(u - xc) / proximity, 0, 1);
      if (hit > 0.05) {
        drawFourPointGlint(
          ctx,
          gl.x,
          gl.y,
          (4 + hit * 7.5) * gl.scale,
          hit * 0.95 * intensity,
        );
      }
    }
  } else {
    // Gentle resting candle-twinkle on alternating corner jewels between sweeps
    for (let i = 0; i < glints.length; i++) {
      const gl = glints[i];
      const tw = Math.sin(t * 2.1 + i * 2.4);
      if (tw > 0.72) {
        const a = ((tw - 0.72) / 0.28) * 0.55 * intensity;
        drawFourPointGlint(ctx, gl.x, gl.y, 4.5 * gl.scale, a);
      }
    }
  }
}

export type GoldMoteMode = 'ambient' | 'celebration' | 'storm';

export interface GoldMoteSpec {
  bxNorm: number;
  byNorm: number;
  baseSize: number;
  ph: number;
  speed: number;
  orbitFrac: number;
}

const goldMoteSpecCache = new Map<string, readonly GoldMoteSpec[]>();

export function getGoldMoteSpecs(count: number, mode: GoldMoteMode): readonly GoldMoteSpec[] {
  const key = `${count}:${mode}`;
  let specs = goldMoteSpecCache.get(key);
  if (specs) return specs;
  const rng = mulberry32(mode === 'storm' ? 911 : mode === 'celebration' ? 507 : 313);
  const list: GoldMoteSpec[] = new Array(count);
  for (let i = 0; i < count; i++) {
    list[i] = {
      bxNorm: rng(),
      byNorm: rng(),
      baseSize: 2.4 + rng() * (mode === 'storm' ? 5.6 : 4.0),
      ph: rng() * TAU,
      speed: mode === 'storm' ? 38 + rng() * 44 : mode === 'celebration' ? 28 + rng() * 32 : 14 + rng() * 18,
      orbitFrac: rng(),
    };
  }
  if (goldMoteSpecCache.size >= 12) {
    const firstKey = goldMoteSpecCache.keys().next().value;
    if (firstKey !== undefined) goldMoteSpecCache.delete(firstKey);
  }
  goldMoteSpecCache.set(key, list);
  return list;
}

/**
 * Drifting gold-leaf flakes & twinkling four-point gold dust (`18_klimt`).
 */
export function drawGoldLeafMotes(
  ctx: Painter2D,
  w: number,
  h: number,
  t: number,
  count: number,
  mode: GoldMoteMode,
  intensity = 1,
  vortices?: readonly ImpastoVortex[],
): void {
  if (count <= 0 || intensity <= 0.02) return;

  const specs = getGoldMoteSpecs(count, mode);
  const { goldPetals } = getGlowSprites();
  ctx.save();

  for (let i = 0; i < specs.length; i++) {
    const m = specs[i];
    const bx = m.bxNorm * w;
    const by = m.byNorm * h;
    const baseSize = m.baseSize;
    const ph = m.ph;

    let x = bx + Math.sin(t * 0.85 + ph) * (mode === 'storm' ? 42 : 20);
    let y = (((by - t * m.speed) % (h + 40)) + (h + 40)) % (h + 40) - 20;

    // In Van Gogh finale storm mode, orbit gently around the nearest vortex!
    if (mode === 'storm' && vortices && vortices.length > 0) {
      const v = vortices[i % vortices.length];
      const orbitR = v.r * (0.28 + m.orbitFrac * 1.15);
      const orbitA = ph + t * (0.35 + (i % 5) * 0.09) * v.dir;
      x = lerp(x, v.x + Math.cos(orbitA) * orbitR, 0.55);
      y = lerp(y, v.y + Math.sin(orbitA) * orbitR * 0.78, 0.55);
    }

    // Half are Klimt tumbling metallic gold-leaf squares/petals; half are twinkling gold dust stars
    if (i % 2 === 0) {
      const rot = ph + t * (1.2 + (i % 3) * 0.6);
      const flip = Math.cos(t * (3.6 + (i % 4)) + ph);
      const edgeFade = mode === 'storm' ? 1 : Math.sin(clamp((y + 20) / (h + 40), 0, 1) * Math.PI);
      const alpha = (0.42 + 0.45 * Math.abs(flip)) * edgeFade * intensity;
      if (alpha <= 0.03) continue;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(1, Math.max(0.18, Math.abs(flip)));
      ctx.globalAlpha = clamp(alpha, 0, 0.92);
      if (i % 4 === 0) {
        ctx.fillStyle = flip >= 0 ? STORYBOOK_PALETTE.goldHi : STORYBOOK_PALETTE.goldMid;
        ctx.fillRect(-baseSize * 0.65, -baseSize * 0.65, baseSize * 1.3, baseSize * 1.3);
      } else {
        const rx = baseSize * 0.8; // the petal fills 15/16 of its sprite
        const ry = baseSize * 0.51;
        ctx.drawImage(goldPetals[flip >= 0 ? 0 : 1], -rx, -ry, rx * 2, ry * 2);
      }
      ctx.restore();
    } else {
      const tw = Math.sin(t * (2.6 + (i % 5) * 0.8) + ph);
      if (tw < 0.42) continue;
      const a = ((tw - 0.42) / 0.58) * intensity * (mode === 'ambient' ? 0.68 : 0.92);
      drawFourPointGlint(
        ctx,
        x,
        y,
        baseSize * (0.65 + a * 0.95),
        a,
        i % 3 === 0 ? STORYBOOK_PALETTE.parchment : STORYBOOK_PALETTE.goldSpecular,
      );
    }
  }

  ctx.restore();
}

export interface HearthEmberSpec {
  bxNorm: number;
  ph: number;
  speed: number;
  swaySpeed: number;
  baseR: number;
}

const hearthEmberSpecCache = new Map<number, readonly HearthEmberSpec[]>();

export function getHearthEmberSpecs(count: number): readonly HearthEmberSpec[] {
  let specs = hearthEmberSpecCache.get(count);
  if (specs) return specs;
  const rng = mulberry32(887);
  const list: HearthEmberSpec[] = new Array(count);
  for (let i = 0; i < count; i++) {
    list[i] = {
      bxNorm: rng(),
      ph: rng(),
      speed: 78 + rng() * 110,
      swaySpeed: 2.6 + rng() * 2,
      baseR: 1.6 + rng() * 3.1,
    };
  }
  if (hearthEmberSpecCache.size >= 8) {
    const firstKey = hearthEmberSpecCache.keys().next().value;
    if (firstKey !== undefined) hearthEmberSpecCache.delete(firstKey);
  }
  hearthEmberSpecCache.set(count, list);
  return list;
}

/**
 * Warm rising hearth embers for `QUESTION_ACTIVE` urgent final 5 seconds.
 */
export function drawRisingHearthEmbers(
  ctx: Painter2D,
  w: number,
  h: number,
  t: number,
  count: number,
  intensity: number,
): void {
  if (count <= 0 || intensity <= 0.02) return;
  const { embers, hearthUnderglow } = getGlowSprites();
  const specs = getHearthEmberSpecs(count);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Subtle warm hearth underglow along bottom edge (pre-baked sprite, 0 gradient allocs)
  const glowH = h * 0.32;
  ctx.globalAlpha = clamp(intensity, 0, 1);
  ctx.drawImage(hearthUnderglow, 0, h - glowH, w, glowH);

  for (let i = 0; i < specs.length; i++) {
    const em = specs[i];
    const bx = em.bxNorm * w;
    const life = (h * 0.78) / em.speed;
    const q = ((t / life + em.ph) % 1 + 1) % 1;
    const y = lerp(h + 18, h * 0.18, q);
    const x =
      bx +
      Math.sin(t * em.swaySpeed + i * 2.3) * (18 + 34 * q) +
      noise2D(i * 1.1, t * 0.9) * 24;
    const r = em.baseR * (1 - q * 0.45);
    const alpha = Math.sin(q * Math.PI) * intensity * (0.65 + 0.35 * Math.sin(t * 14 + i));
    if (alpha <= 0.03) continue;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2 + i) * 0.3);
    ctx.drawImage(embers[i % 3], -r * 2.8, -r * 3.6, r * 5.6, r * 7.2);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Live animated star halos & swirling dashed brush rings for the Van Gogh Finale plate (`09_postimp`).
 */
export function drawImpastoLiveOverlay(
  ctx: Painter2D,
  _w: number,
  _h: number,
  t: number,
  stars: readonly ImpastoStar[],
  vortices: readonly ImpastoVortex[],
  intensity: number,
): void {
  if (intensity <= 0.02) return;

  const { starRing, vortexArcs, starCore } = getGlowSprites();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Swirling luminous brush arcs drifting gently around sky vortices
  for (let vi = 0; vi < vortices.length; vi++) {
    const v = vortices[vi];
    for (let ring = 0; ring < 2; ring++) {
      const half = v.r * (0.48 + ring * 0.38) * BRUSH_RING_HALF;
      const rot = t * (0.28 + ring * 0.12) * v.dir + vi * 1.4;
      ctx.save();
      ctx.globalAlpha = clamp((ring === 0 ? 0.2 : 0.16) * intensity, 0, 1);
      ctx.translate(v.x, v.y);
      ctx.rotate(rot * 0.25);
      ctx.scale(1, 0.82);
      ctx.rotate(rot);
      ctx.drawImage(vortexArcs[ring], -half, -half, half * 2, half * 2);
      ctx.restore();
    }
  }

  // Pulsing concentric dashed star halo rings (`09_postimp` lines 145–150)
  for (let si = 0; si < stars.length; si++) {
    const st = stars[si];
    const pulse = 0.8 + 0.24 * Math.sin(t * 3.4 + st.phase);
    for (let k = 0; k < 2; k++) {
      const ph = ((t * 0.55 + k * 0.5 + st.phase * 0.15) % 1 + 1) % 1;
      const half = st.r * (0.55 + ph * 1.65) * BRUSH_RING_HALF;
      ctx.save();
      ctx.globalAlpha = clamp(0.3 * (1 - ph) * intensity, 0, 1);
      ctx.translate(st.x, st.y);
      ctx.rotate((t * 23) / st.r);
      ctx.drawImage(starRing, -half, -half, half * 2, half * 2);
      ctx.restore();
    }

    // Radiant star core
    const coreR = st.r * 1.15 * pulse;
    ctx.globalAlpha = clamp(0.9 * intensity, 0, 1);
    ctx.drawImage(starCore, st.x - coreR, st.y - coreR, coreR * 2, coreR * 2);
  }

  ctx.restore();
}

/**
 * Phase-reactive contrast framing using pre-baked low-res atmosphere plates
 * (zero per-frame radial/linear gradient allocations; identical smooth shading).
 */
export function drawPhaseAtmosphere(
  ctx: Painter2D,
  w: number,
  h: number,
  dimAmount: number,
  vignetteStrength: number,
  celebrationHalo: number,
  finaleScrim = 0,
): void {
  const sprites = getGlowSprites();
  if (ctx.atmosphere) {
    ctx.atmosphere(sprites, {
      dim: clamp(dimAmount * 0.5, 0, 1),
      vignette: clamp(vignetteStrength, 0, 1),
      // Phase blending never quite reaches 0; below 1% it is invisible and skippable
      halo: celebrationHalo > 0.01 ? clamp(celebrationHalo, 0, 1) : 0,
      scrim: finaleScrim > 0.01 ? clamp(finaleScrim, 0, 1) : 0,
    });
    return;
  }
  const { vignettePlate, celebrationHaloPlate, finaleScrimPlate } = sprites;

  // Center readability softening during active quiz questions & finale
  if (dimAmount > 0.01) {
    ctx.save();
    ctx.fillStyle = '#081813';
    ctx.globalAlpha = clamp(dimAmount * 0.5, 0, 1);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Dedicated spruce-night center & top-stage readability scrim during FINALE_*
  if (finaleScrim > 0.01) {
    ctx.save();
    ctx.globalAlpha = clamp(finaleScrim, 0, 1);
    ctx.drawImage(finaleScrimPlate, 0, 0, w, h);
    ctx.restore();
  }

  // Warm golden illuminated halo wash during reveals / leaderboard
  if (celebrationHalo > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = clamp(celebrationHalo, 0, 1);
    ctx.drawImage(celebrationHaloPlate, 0, 0, w, h);
    ctx.restore();
  }

  // Outer storybook dark-spruce vignette
  if (vignetteStrength > 0.01) {
    ctx.save();
    ctx.globalAlpha = clamp(vignetteStrength, 0, 1);
    ctx.drawImage(vignettePlate, 0, 0, w, h);
    ctx.restore();
  }
}
