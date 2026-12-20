/**
 * High-level imperative Sakuga VFX reaction dispatcher.
 *
 * `triggerSakuga(preset, target, themeId?, appleMode?, options?)`
 *
 * Choreographs multi-beat anime reactions on the shared Sakuga clock (`later()`),
 * calibrated cleanly to the active theme's intensity tier:
 * - `full` (`pub_arcade`, `pub_tavern`): full anime Sakuga + at most one manga SFX word on hit
 * - `stylized` (`pub_chalkboard`, `christmas`): tactile chalk/gold cel bursts, slashes, splashes,
 *   shards, rings, and glints — NO Japanese lettering, softer ink contour lines
 * - `minimal` (`apple_studio` light/dark): ultra-clean hairline expanding `ring` + delicate
 *   specular `kira` glints ONLY (NO smoke, NO manga lettering, NO heavy cartoon outlines)
 */

import {
  at,
  burst,
  donut,
  dotted,
  hollow,
  isReducedMotion,
  kira,
  later,
  lines,
  puff,
  ring,
  setPalette,
  sfx,
  shards,
  slash,
  splash,
  ticks,
  wob,
  type SakugaLayer,
  type SakugaPalette,
  type SakugaWordInput,
  type SfxStyleOptions,
} from './sakugaCore';
import {
  getSakugaProfile,
  type SakugaAppleMode,
  type SakugaThemeId,
  type SakugaThemeProfile,
} from './sakugaProfiles';

export type SakugaPreset =
  | 'click'
  | 'select'
  | 'submit'
  | 'lock_in'
  | 'correct'
  | 'wrong'
  | 'powerup'
  | 'reroll'
  | 'streak'
  | 'soundboard'
  | 'podium';

export interface SakugaPointTarget {
  x: number;
  y: number;
  w?: number;
  h?: number;
}

export type SakugaTarget = HTMLElement | SakugaPointTarget | 'center' | null | undefined;

export interface TriggerSakugaOptions {
  /** Multiplier applied to effect radii and lettering size (default `1`). */
  scale?: number;
  /** Normalized anchor when `target` is an `HTMLElement` (default `{ x: 0.5, y: 0.5 }`). */
  anchor?: { x?: number; y?: number };
  /** Coordinate space when `target` is a `{ x, y }` object (default `'page'`). */
  coordSpace?: 'page' | 'viewport';
  /** Optional target canvas layer (defaults to the fixed full-page front overlay). */
  layer?: SakugaLayer;
  /** Optional flat palette override merged onto the resolved preset palette. */
  paletteOverride?: Partial<SakugaPalette>;
}

interface ResolvedPoint {
  x: number;
  y: number;
  w: number;
  h: number;
}

function isHtmlElement(value: HTMLElement | SakugaPointTarget): value is HTMLElement {
  return (
    typeof HTMLElement !== 'undefined' &&
    value instanceof HTMLElement
  );
}

function resolveTarget(target: SakugaTarget, options?: TriggerSakugaOptions): ResolvedPoint | null {
  if (typeof window === 'undefined') return null;

  if (!target || target === 'center') {
    return {
      x: window.scrollX + window.innerWidth * 0.5,
      y: window.scrollY + window.innerHeight * 0.48,
      w: 140,
      h: 52,
    };
  }

  if (isHtmlElement(target)) {
    if (!target.isConnected) return null;
    const fx = options?.anchor?.x ?? 0.5;
    const fy = options?.anchor?.y ?? 0.5;
    return at(target, fx, fy);
  }

  if (!('x' in target) || !('y' in target)) return null;

  const offsetX = options?.coordSpace === 'viewport' ? window.scrollX : 0;
  const offsetY = options?.coordSpace === 'viewport' ? window.scrollY : 0;
  return {
    x: target.x + offsetX,
    y: target.y + offsetY,
    w: target.w ?? 96,
    h: target.h ?? 44,
  };
}

/**
 * Compute a clean page-coordinate position for a manga SFX word so it sits
 * clear of the button label and never clips off the edge of a 390px mobile screen.
 */
function placeSfxWord(
  pt: ResolvedPoint,
  wordSize: number,
  dx: number,
  dy: number
): { x: number; y: number } {
  if (typeof window === 'undefined') {
    return { x: pt.x + dx, y: pt.y + dy };
  }
  const marginX = Math.max(44, wordSize * 0.58);
  const marginY = Math.max(28, wordSize * 0.34);
  const minX = window.scrollX + marginX;
  const maxX = window.scrollX + Math.max(marginX + 1, window.innerWidth - marginX);
  const minY = window.scrollY + marginY;
  const maxY = window.scrollY + Math.max(marginY + 1, window.innerHeight - marginY);

  let y = pt.y + dy;
  // If placing above would clip the top of the viewport, place cleanly below instead.
  if (dy < 0 && y < minY) {
    y = pt.y + Math.abs(dy);
  }

  const x = Math.min(maxX, Math.max(minX, pt.x + dx));
  y = Math.min(maxY, Math.max(minY, y));
  return { x, y };
}

function resolvePresetPalette(
  preset: SakugaPreset,
  profile: SakugaThemeProfile,
  override?: Partial<SakugaPalette>
): SakugaPalette {
  let base: SakugaPalette;
  switch (preset) {
    case 'correct':
    case 'streak':
    case 'podium':
      base = profile.correctPalette;
      break;
    case 'wrong':
      base = profile.wrongPalette;
      break;
    case 'powerup':
      base = profile.powerupPalette;
      break;
    case 'reroll':
      base = profile.rerollPalette;
      break;
    default:
      base = profile.palette;
      break;
  }

  if (!override) return base;
  return {
    fill: override.fill ?? base.fill,
    shade: override.shade ?? base.shade,
    line: override.line ?? base.line,
    accent: override.accent ?? base.accent,
    ink: override.ink ?? base.ink,
    sfx: override.sfx ? [override.sfx[0], override.sfx[1]] : [base.sfx[0], base.sfx[1]],
  };
}

function wordStyle(
  mode: 'solid' | 'hollow' | 'dotted',
  pal: SakugaPalette
): SfxStyleOptions {
  if (mode === 'hollow') return hollow(pal);
  if (mode === 'dotted') return dotted(pal);
  return { col: pal.sfx[0], edge: pal.sfx[1], dots: false };
}

function fireMinimal(
  preset: SakugaPreset,
  pt: ResolvedPoint,
  pal: SakugaPalette,
  sc: number,
  layer?: SakugaLayer
): void {
  // Apple Studio minimal mode: ONLY hairline expanding crisp `ring` + delicate specular `kira` glints.
  // Rings frame the button perimeter and glints sparkle cleanly outside the typography.
  const hw = Math.min(96, Math.max(24, pt.w * 0.46));
  const hh = Math.min(48, Math.max(18, pt.h * 0.56));

  const kOpts = (r: number, life: number, edge = pal.accent) => ({
    r: r * sc,
    life,
    col: pal.fill,
    edge,
    lineWidth: 1.05,
    layer,
    palette: pal,
  });

  const rOpts = (rx: number, ry: number, w: number, life: number, col = pal.accent) => ({
    rx: Math.max(rx * sc, hw * 0.92),
    ry: Math.max(ry * sc, hh * 0.92),
    w,
    life,
    outlineWidth: 0,
    col,
    layer,
    palette: pal,
  });

  switch (preset) {
    case 'click': {
      ring(pt.x, pt.y, rOpts(28, 22, 1.5, 0.34));
      kira(pt.x + hw + 6 * sc, pt.y - hh - 2 * sc, kOpts(6, 0.36));
      break;
    }

    case 'select': {
      ring(pt.x, pt.y, rOpts(34, 24, 1.7, 0.38));
      kira(pt.x + hw + 8 * sc, pt.y - hh - 4 * sc, kOpts(7, 0.42));
      break;
    }

    case 'submit':
    case 'lock_in': {
      ring(pt.x, pt.y, rOpts(46, 28, 1.9, 0.42));
      later(55, () => {
        kira(pt.x - hw - 6 * sc, pt.y - hh - 4 * sc, kOpts(7.5, 0.44));
        kira(pt.x + hw + 8 * sc, pt.y - hh - 2 * sc, kOpts(6, 0.4));
      });
      break;
    }

    case 'correct': {
      ring(pt.x, pt.y, rOpts(54, 34, 2.0, 0.46));
      kira(pt.x + hw + 10 * sc, pt.y - hh - 6 * sc, kOpts(9, 0.5));
      later(70, () => {
        ring(pt.x, pt.y, rOpts(40, 26, 1.35, 0.4, pal.line));
        kira(pt.x - hw - 10 * sc, pt.y - hh - 4 * sc, kOpts(7, 0.46));
      });
      later(135, () => {
        kira(pt.x + 8 * sc, pt.y - hh - 16 * sc, kOpts(6, 0.42));
      });
      break;
    }

    case 'wrong': {
      ring(pt.x, pt.y, rOpts(32, 22, 1.8, 0.34, pal.line));
      kira(pt.x + hw + 6 * sc, pt.y - hh, kOpts(5, 0.32, pal.line));
      break;
    }

    case 'powerup': {
      ring(pt.x, pt.y, rOpts(60, 38, 2.1, 0.5));
      kira(pt.x - hw - 12 * sc, pt.y - hh - 8 * sc, kOpts(8.5, 0.48));
      later(85, () => {
        ring(pt.x, pt.y, rOpts(44, 28, 1.4, 0.42, pal.line));
        kira(pt.x + hw + 12 * sc, pt.y - hh - 6 * sc, kOpts(7.5, 0.46));
      });
      later(160, () => {
        kira(pt.x, pt.y - hh - 18 * sc, kOpts(6.5, 0.42));
      });
      break;
    }

    case 'reroll': {
      ring(pt.x, pt.y, rOpts(52, 26, 1.8, 0.42));
      kira(pt.x + hw + 8 * sc, pt.y - hh - 4 * sc, kOpts(7, 0.42));
      later(80, () => {
        ring(pt.x, pt.y, rOpts(38, 24, 1.35, 0.38, pal.line));
        kira(pt.x - hw - 8 * sc, pt.y + hh + 2 * sc, kOpts(5.5, 0.38));
      });
      break;
    }

    case 'streak': {
      ring(pt.x, pt.y, rOpts(52, 32, 1.9, 0.44));
      kira(pt.x - hw - 8 * sc, pt.y - hh - 2 * sc, kOpts(7.5, 0.44));
      later(65, () => kira(pt.x + hw + 8 * sc, pt.y - hh - 8 * sc, kOpts(8.5, 0.46)));
      later(130, () => kira(pt.x, pt.y - hh - 18 * sc, kOpts(6.5, 0.42)));
      break;
    }

    case 'soundboard': {
      ring(pt.x, pt.y, rOpts(48, 30, 1.8, 0.4));
      kira(pt.x + hw + 8 * sc, pt.y - hh - 4 * sc, kOpts(6.5, 0.38));
      later(70, () => ring(pt.x, pt.y, rOpts(34, 22, 1.25, 0.34, pal.line)));
      break;
    }

    case 'podium': {
      ring(pt.x, pt.y, rOpts(82, 54, 2.2, 0.56));
      kira(pt.x - hw - 22 * sc, pt.y - hh - 18 * sc, kOpts(10, 0.56));
      kira(pt.x + hw + 22 * sc, pt.y - hh - 14 * sc, kOpts(9, 0.54));
      later(125, () => {
        ring(pt.x, pt.y, rOpts(60, 42, 1.6, 0.5, pal.line));
        kira(pt.x, pt.y - hh - 32 * sc, kOpts(11, 0.56));
        kira(pt.x - hw - 34 * sc, pt.y, kOpts(7, 0.48));
      });
      later(250, () => {
        kira(pt.x + hw + 34 * sc, pt.y, kOpts(7.5, 0.48));
        kira(pt.x - 28 * sc, pt.y - hh - 28 * sc, kOpts(6.5, 0.46));
        kira(pt.x + 28 * sc, pt.y - hh - 28 * sc, kOpts(6.5, 0.46));
      });
      break;
    }
  }
}

function fireStylized(
  preset: SakugaPreset,
  pt: ResolvedPoint,
  pal: SakugaPalette,
  profile: SakugaThemeProfile,
  sc: number,
  layer?: SakugaLayer
): void {
  // Stylized mode (`pub_chalkboard` & `christmas`):
  // Chalk / storybook gold bursts, slashes, splashes, shards, rings, ticks & kira glints.
  // STRICTLY NO Japanese lettering and softer ink contour lines.
  const lw = profile.lineScale;

  switch (preset) {
    case 'click': {
      ticks(pt.x, pt.y, { n: 3, r: 16 * sc, len: 9 * sc, dir: -Math.PI / 2, fan: 0.55, life: 0.34, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 24 * sc, ry: 12 * sc, w: 2.8, outlineWidth: 1.5, life: 0.36, layer, palette: pal });
      kira(pt.x + 20 * sc, pt.y - 14 * sc, { r: 7 * sc, life: 0.44, lineWidth: 1.5, layer, palette: pal });
      break;
    }

    case 'select': {
      ticks(pt.x, pt.y, { n: 4, r: 18 * sc, len: 11 * sc, dir: -Math.PI / 2, fan: 0.5, life: 0.38, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 28 * sc, ry: 14 * sc, w: 3.0, outlineWidth: 1.5, life: 0.4, layer, palette: pal });
      kira(pt.x + 24 * sc, pt.y - 18 * sc, { r: 8 * sc, life: 0.48, lineWidth: 1.6, layer, palette: pal });
      later(60, () => {
        kira(pt.x - 22 * sc, pt.y - 10 * sc, { r: 6 * sc, life: 0.42, lineWidth: 1.4, layer, palette: pal });
      });
      break;
    }

    case 'submit':
    case 'lock_in': {
      burst(pt.x, pt.y, { r: 34 * sc, spikes: 10, life: 0.32, lineWidth: 1.2 * lw, layer, palette: pal });
      ticks(pt.x, pt.y, { n: 5, r: 22 * sc, len: 12 * sc, dir: -Math.PI / 2, fan: 0.48, life: 0.42, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 38 * sc, ry: 16 * sc, w: 3.4, outlineWidth: 1.6, life: 0.44, layer, palette: pal });
      later(70, () => {
        shards(pt.x, pt.y - 6 * sc, { n: 4, speed: 155 * sc, size: 4.5 * sc, life: 0.62, lineWidth: 0.95 * lw, layer, palette: pal });
        kira(pt.x + 28 * sc, pt.y - 22 * sc, { r: 8.5 * sc, life: 0.48, lineWidth: 1.6, layer, palette: pal });
      });
      break;
    }

    case 'correct': {
      const topY = pt.y - Math.max(18, pt.h * 0.48);
      burst(pt.x, topY, { r: 42 * sc, spikes: 12, life: 0.34, lineWidth: 1.2 * lw, layer, palette: pal });
      shards(pt.x, topY, { n: 7, speed: 195 * sc, size: 5 * sc, life: 0.72, arc: Math.PI * 1.1, lineWidth: 0.95 * lw, layer, palette: pal });
      ring(pt.x, pt.y, {
        rx: Math.max(52 * sc, pt.w * 0.48),
        ry: Math.max(22 * sc, pt.h * 0.52),
        w: 3.4,
        outlineWidth: 1.5,
        life: 0.46,
        layer,
        palette: pal,
      });
      later(55, () => {
        splash(pt.x, topY, { w: 34 * sc, h: 22 * sc, life: 0.58, lineWidth: 2.0 * lw, layer, palette: pal });
        kira(pt.x + Math.max(36, pt.w * 0.46) * sc, topY - 12 * sc, { r: 10 * sc, life: 0.56, lineWidth: 1.6, layer, palette: pal });
      });
      later(130, () => {
        kira(pt.x - Math.max(36, pt.w * 0.46) * sc, topY - 10 * sc, { r: 8.5 * sc, life: 0.5, lineWidth: 1.5, layer, palette: pal });
        kira(pt.x + 6 * sc, topY - 28 * sc, { r: 7.5 * sc, life: 0.46, lineWidth: 1.4, layer, palette: pal });
      });
      break;
    }

    case 'wrong': {
      wob(pt.x - Math.min(48, pt.w * 0.45), pt.y, { dir: -1, r: 14 * sc, life: 0.42, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 28 * sc, ry: 12 * sc, w: 2.8, outlineWidth: 1.4, life: 0.36, layer, palette: pal });
      later(45, () => {
        wob(pt.x + Math.min(48, pt.w * 0.45), pt.y, { dir: 1, r: 14 * sc, life: 0.42, layer, palette: pal });
        shards(pt.x, pt.y, { n: 4, speed: 115 * sc, size: 4 * sc, dir: Math.PI / 2, arc: Math.PI * 0.85, grav: 460, life: 0.55, lineWidth: 0.9 * lw, layer, palette: pal });
      });
      break;
    }

    case 'powerup': {
      slash(pt.x, pt.y, { len: 116 * sc, ang: -0.45, thick: 13 * sc, life: 0.42, lineWidth: 1.15 * lw, layer, palette: pal });
      shards(pt.x, pt.y, { n: 7, speed: 185 * sc, size: 4.8 * sc, life: 0.72, lineWidth: 0.95 * lw, layer, palette: pal });
      later(65, () => {
        burst(pt.x, pt.y, { r: 42 * sc, spikes: 11, life: 0.34, lineWidth: 1.2 * lw, layer, palette: pal });
        kira(pt.x - 34 * sc, pt.y - 24 * sc, { r: 9.5 * sc, life: 0.54, lineWidth: 1.6, layer, palette: pal });
      });
      later(135, () => {
        kira(pt.x + 36 * sc, pt.y - 26 * sc, { r: 8.5 * sc, life: 0.5, lineWidth: 1.5, layer, palette: pal });
      });
      break;
    }

    case 'reroll': {
      slash(pt.x, pt.y, { len: 102 * sc, ang: -0.75, thick: 11 * sc, life: 0.4, lineWidth: 1.1 * lw, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 44 * sc, ry: 18 * sc, w: 3.4, outlineWidth: 1.5, life: 0.46, layer, palette: pal });
      later(75, () => {
        splash(pt.x, pt.y + 4 * sc, { w: 28 * sc, h: 20 * sc, life: 0.56, lineWidth: 2.0 * lw, layer, palette: pal });
        shards(pt.x, pt.y, { n: 6, speed: 165 * sc, size: 4.4 * sc, arc: Math.PI * 1.8, grav: 240, life: 0.62, lineWidth: 0.9 * lw, layer, palette: pal });
        kira(pt.x + 26 * sc, pt.y - 22 * sc, { r: 8 * sc, life: 0.48, lineWidth: 1.5, layer, palette: pal });
      });
      break;
    }

    case 'streak': {
      ticks(pt.x, pt.y, { n: 7, r: 24 * sc, len: 13 * sc, dir: -Math.PI / 2, fan: 0.42, life: 0.46, layer, palette: pal });
      burst(pt.x, pt.y, { r: 38 * sc, spikes: 11, life: 0.34, lineWidth: 1.15 * lw, layer, palette: pal });
      later(60, () => {
        shards(pt.x, pt.y, { n: 5, speed: 180 * sc, size: 4.5 * sc, life: 0.65, lineWidth: 0.9 * lw, layer, palette: pal });
        kira(pt.x - 28 * sc, pt.y - 26 * sc, { r: 9 * sc, life: 0.52, lineWidth: 1.5, layer, palette: pal });
        kira(pt.x + 28 * sc, pt.y - 26 * sc, { r: 9 * sc, life: 0.52, lineWidth: 1.5, layer, palette: pal });
      });
      break;
    }

    case 'soundboard': {
      burst(pt.x, pt.y, { r: 38 * sc, spikes: 10, life: 0.32, lineWidth: 1.15 * lw, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 44 * sc, ry: 18 * sc, w: 3.4, outlineWidth: 1.6, life: 0.44, layer, palette: pal });
      kira(pt.x + 26 * sc, pt.y - 20 * sc, { r: 8 * sc, life: 0.46, lineWidth: 1.5, layer, palette: pal });
      break;
    }

    case 'podium': {
      burst(pt.x, pt.y, { r: 62 * sc, spikes: 14, life: 0.4, lineWidth: 1.25 * lw, layer, palette: pal });
      shards(pt.x, pt.y, { n: 10, speed: 230 * sc, size: 5.5 * sc, arc: Math.PI * 1.3, life: 0.82, lineWidth: 0.95 * lw, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 72 * sc, ry: 26 * sc, w: 4.0, outlineWidth: 1.7, life: 0.54, layer, palette: pal });
      later(120, () => {
        splash(pt.x, pt.y + 8 * sc, { w: 42 * sc, h: 28 * sc, life: 0.65, lineWidth: 2.1 * lw, layer, palette: pal });
        kira(pt.x - 54 * sc, pt.y - 36 * sc, { r: 11 * sc, life: 0.6, lineWidth: 1.6, layer, palette: pal });
        kira(pt.x + 54 * sc, pt.y - 34 * sc, { r: 10 * sc, life: 0.58, lineWidth: 1.6, layer, palette: pal });
      });
      later(240, () => {
        burst(pt.x - 68 * sc, pt.y - 24 * sc, { r: 34 * sc, spikes: 10, life: 0.34, lineWidth: 1.1 * lw, layer, palette: pal });
        burst(pt.x + 68 * sc, pt.y - 24 * sc, { r: 34 * sc, spikes: 10, life: 0.34, lineWidth: 1.1 * lw, layer, palette: pal });
        shards(pt.x, pt.y - 16 * sc, { n: 7, speed: 200 * sc, size: 4.8 * sc, life: 0.72, lineWidth: 0.9 * lw, layer, palette: pal });
        kira(pt.x, pt.y - 56 * sc, { r: 12 * sc, life: 0.6, lineWidth: 1.7, layer, palette: pal });
      });
      break;
    }
  }
}

function fireFull(
  preset: SakugaPreset,
  pt: ResolvedPoint,
  pal: SakugaPalette,
  profile: SakugaThemeProfile,
  sc: number,
  layer?: SakugaLayer
): void {
  // Full anime Sakuga (`pub_arcade` & `pub_tavern`):
  // Bold two-tone cel shapes + bright speed lines + smoke + AT MOST ONE manga SFX word on hit!
  const lw = profile.lineScale;
  const wordUp = -Math.max(54, pt.h * 0.92);
  const speedLineCol = pal.shade;

  const spawnWord = (
    word: SakugaWordInput,
    size: number,
    style: 'solid' | 'hollow' | 'dotted',
    opts: { dx?: number; dy?: number; rot?: number; life?: number } = {}
  ) => {
    const sized = size * sc;
    const pos = placeSfxWord(pt, sized, (opts.dx ?? 22) * sc, opts.dy ?? wordUp);
    sfx(word, pos.x, pos.y, {
      size: sized,
      rot: opts.rot ?? -0.14,
      life: opts.life ?? 0.82,
      layer,
      palette: pal,
      ...wordStyle(style, pal),
    });
  };

  switch (preset) {
    case 'click': {
      ticks(pt.x, pt.y, { n: 4, r: 18 * sc, len: 10 * sc, dir: -Math.PI / 2, fan: 0.55, life: 0.36, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 28 * sc, ry: 14 * sc, w: 3.4, life: 0.38, layer, palette: pal });
      later(20, () => {
        spawnWord('kachi', 50, 'hollow', { dx: 24, dy: wordUp * 0.85, rot: -0.16, life: 0.58 });
      });
      break;
    }

    case 'select': {
      ticks(pt.x, pt.y, { n: 5, r: 20 * sc, len: 12 * sc, dir: -Math.PI / 2, fan: 0.52, life: 0.4, layer, palette: pal });
      kira(pt.x - 24 * sc, pt.y - 16 * sc, { r: 8 * sc, life: 0.46, layer, palette: pal });
      later(20, () => {
        spawnWord('kachi', 58, profile.defaultSfxStyle === 'solid' ? 'solid' : 'hollow', {
          dx: 26,
          dy: wordUp * 0.9,
          rot: -0.14,
          life: 0.66,
        });
      });
      break;
    }

    case 'submit': {
      burst(pt.x, pt.y, { r: 40 * sc, spikes: 11, life: 0.34, lineWidth: 1.4 * lw, layer, palette: pal });
      ticks(pt.x, pt.y, { n: 5, r: 26 * sc, len: 14 * sc, dir: -Math.PI / 2, fan: 0.48, life: 0.44, layer, palette: pal });
      later(40, () => {
        spawnWord('pon', 76, 'hollow', { dx: 24, dy: wordUp, rot: -0.12, life: 0.78 });
      });
      later(100, () => {
        puff(pt.x + 34 * sc, pt.y - 16 * sc, { n: 3, size: 8.5 * sc, vx: 18, vy: -14, life: 0.55, layer, palette: pal });
      });
      break;
    }

    case 'lock_in': {
      burst(pt.x, pt.y, { r: 46 * sc, spikes: 13, life: 0.36, lineWidth: 1.45 * lw, layer, palette: pal });
      lines(pt.x, pt.y, { n: 7, dir: -Math.PI / 2, len: 46 * sc, spread: 34 * sc, life: 0.3, col: speedLineCol, layer, palette: pal });
      later(35, () => {
        spawnWord('don', 80, profile.defaultSfxStyle, { dx: 20, dy: wordUp, rot: -0.15, life: 0.85 });
      });
      later(110, () => {
        puff(pt.x - 32 * sc, pt.y - 12 * sc, { n: 4, size: 9 * sc, vx: -18, vy: -14, life: 0.58, layer, palette: pal });
      });
      break;
    }

    case 'correct': {
      burst(pt.x, pt.y, { r: 54 * sc, spikes: 13, life: 0.38, lineWidth: 1.45 * lw, layer, palette: pal });
      shards(pt.x, pt.y, { n: 8, speed: 215 * sc, size: 5.2 * sc, life: 0.78, arc: Math.PI * 1.15, lineWidth: 1.1 * lw, layer, palette: pal });
      later(40, () => {
        spawnWord('don', 86, profile.defaultSfxStyle, { dx: 22, dy: wordUp * 1.08, rot: -0.13, life: 0.9 });
        kira(pt.x - 36 * sc, pt.y - 26 * sc, { r: 10 * sc, life: 0.58, layer, palette: pal });
        kira(pt.x + 38 * sc, pt.y - 22 * sc, { r: 9 * sc, life: 0.54, layer, palette: pal });
      });
      later(135, () => {
        kira(pt.x + 4 * sc, pt.y - 44 * sc, { r: 8 * sc, life: 0.5, layer, palette: pal });
      });
      break;
    }

    case 'wrong': {
      wob(pt.x - Math.min(54, pt.w * 0.48), pt.y, { dir: -1, r: 16 * sc, life: 0.46, layer, palette: pal });
      puff(pt.x - 22 * sc, pt.y + 8 * sc, { n: 4, size: 11 * sc, vx: -24, vy: -10, life: 0.65, layer, palette: pal });
      later(45, () => {
        wob(pt.x + Math.min(54, pt.w * 0.48), pt.y, { dir: 1, r: 16 * sc, life: 0.46, layer, palette: pal });
        spawnWord('zuza', 74, 'hollow', { dx: 16, dy: wordUp * 0.95, rot: -0.07, life: 0.82 });
      });
      later(115, () => {
        puff(pt.x + 26 * sc, pt.y + 6 * sc, { n: 3, size: 9 * sc, vx: 22, vy: -8, life: 0.55, layer, palette: pal });
      });
      break;
    }

    case 'powerup': {
      slash(pt.x, pt.y, { len: 128 * sc, ang: -0.45, thick: 16 * sc, life: 0.44, lineWidth: 1.35 * lw, layer, palette: pal });
      lines(pt.x, pt.y, { n: 9, dir: -0.45, len: 58 * sc, spread: 34 * sc, life: 0.34, col: speedLineCol, layer, palette: pal });
      later(60, () => {
        burst(pt.x, pt.y, { r: 50 * sc, spikes: 13, life: 0.36, lineWidth: 1.4 * lw, layer, palette: pal });
        spawnWord('gogo', 86, 'dotted', { dx: 24, dy: wordUp * 1.05, rot: -0.11, life: 0.95 });
      });
      later(145, () => {
        shards(pt.x, pt.y, { n: 6, speed: 205 * sc, size: 5 * sc, life: 0.72, lineWidth: 1.1 * lw, layer, palette: pal });
        kira(pt.x - 36 * sc, pt.y - 22 * sc, { r: 9.5 * sc, life: 0.54, layer, palette: pal });
      });
      break;
    }

    case 'reroll': {
      donut(pt.x, pt.y, { r: 24 * sc, vx: 26, vy: -44, tilt: -0.28, life: 0.88, layer, palette: pal });
      slash(pt.x, pt.y, { len: 108 * sc, ang: -0.75, thick: 13 * sc, life: 0.4, lineWidth: 1.3 * lw, layer, palette: pal });
      later(50, () => {
        spawnWord('shu', 78, 'hollow', { dx: 22, dy: wordUp, rot: -0.18, life: 0.82 });
        lines(pt.x, pt.y, { n: 6, dir: -0.75, len: 50 * sc, spread: 24 * sc, life: 0.32, col: speedLineCol, layer, palette: pal });
      });
      later(125, () => {
        donut(pt.x - 16 * sc, pt.y + 6 * sc, { r: 16 * sc, vx: -22, vy: -32, tilt: 0.25, life: 0.72, layer, palette: pal });
      });
      break;
    }

    case 'streak': {
      lines(pt.x, pt.y, { n: 10, dir: -Math.PI / 2, len: 62 * sc, spread: 44 * sc, life: 0.34, col: speedLineCol, layer, palette: pal });
      ticks(pt.x, pt.y, { n: 7, r: 26 * sc, len: 15 * sc, dir: -Math.PI / 2, fan: 0.44, life: 0.48, layer, palette: pal });
      later(45, () => {
        spawnWord('don', 78, profile.defaultSfxStyle, { dx: 20, dy: wordUp * 1.05, rot: -0.14, life: 0.86 });
        kira(pt.x - 32 * sc, pt.y - 24 * sc, { r: 9.5 * sc, life: 0.54, layer, palette: pal });
        kira(pt.x + 32 * sc, pt.y - 24 * sc, { r: 9.5 * sc, life: 0.54, layer, palette: pal });
      });
      later(130, () => {
        kira(pt.x, pt.y - 44 * sc, { r: 8.5 * sc, life: 0.5, layer, palette: pal });
      });
      break;
    }

    case 'soundboard': {
      burst(pt.x, pt.y, { r: 44 * sc, spikes: 12, life: 0.34, lineWidth: 1.4 * lw, layer, palette: pal });
      ring(pt.x, pt.y, { rx: 48 * sc, ry: 20 * sc, w: 4.4, life: 0.46, layer, palette: pal });
      later(35, () => {
        spawnWord('don', 70, 'hollow', { dx: 22, dy: wordUp, rot: -0.15, life: 0.76 });
        ticks(pt.x, pt.y, { n: 4, r: 24 * sc, len: 12 * sc, dir: -Math.PI / 2, fan: 0.55, life: 0.4, layer, palette: pal });
      });
      break;
    }

    case 'podium': {
      burst(pt.x, pt.y, { r: 68 * sc, spikes: 15, life: 0.42, lineWidth: 1.5 * lw, layer, palette: pal });
      lines(pt.x, pt.y, { n: 12, dir: -Math.PI / 2, len: 74 * sc, spread: 80 * sc, life: 0.4, col: speedLineCol, layer, palette: pal });
      shards(pt.x, pt.y, { n: 10, speed: 245 * sc, size: 5.8 * sc, arc: Math.PI * 1.35, life: 0.88, lineWidth: 1.15 * lw, layer, palette: pal });
      later(105, () => {
        spawnWord('don', 98, profile.defaultSfxStyle, { dx: 0, dy: wordUp * 1.25, rot: -0.1, life: 1.02 });
        kira(pt.x - 56 * sc, pt.y - 36 * sc, { r: 12 * sc, life: 0.62, layer, palette: pal });
        kira(pt.x + 56 * sc, pt.y - 36 * sc, { r: 12 * sc, life: 0.62, layer, palette: pal });
      });
      later(215, () => {
        burst(pt.x - 76 * sc, pt.y - 26 * sc, { r: 40 * sc, spikes: 11, life: 0.36, lineWidth: 1.35 * lw, layer, palette: pal });
        burst(pt.x + 76 * sc, pt.y - 26 * sc, { r: 40 * sc, spikes: 11, life: 0.36, lineWidth: 1.35 * lw, layer, palette: pal });
        shards(pt.x, pt.y - 16 * sc, { n: 8, speed: 215 * sc, size: 5 * sc, life: 0.78, lineWidth: 1.1 * lw, layer, palette: pal });
      });
      later(330, () => {
        ticks(pt.x, pt.y - 20 * sc, { n: 7, r: 42 * sc, len: 18 * sc, dir: -Math.PI / 2, fan: 0.45, life: 0.5, layer, palette: pal });
        kira(pt.x - 24 * sc, pt.y - 62 * sc, { r: 9.5 * sc, life: 0.54, layer, palette: pal });
        kira(pt.x + 24 * sc, pt.y - 62 * sc, { r: 9.5 * sc, life: 0.54, layer, palette: pal });
      });
      break;
    }
  }
}

/**
 * Fire a theme-calibrated Sakuga VFX reaction from an element, page point, or screen center.
 *
 * Strictly drops all effects when `prefers-reduced-motion: reduce` is active.
 */
export function triggerSakuga(
  preset: SakugaPreset,
  target: SakugaTarget = 'center',
  themeId?: SakugaThemeId | (string & {}),
  appleMode?: SakugaAppleMode,
  options?: TriggerSakugaOptions
): void {
  if (typeof window === 'undefined' || isReducedMotion()) return;

  const pt = resolveTarget(target, options);
  if (!pt) return;

  const profile = getSakugaProfile(themeId, appleMode);
  const pal = resolvePresetPalette(preset, profile, options?.paletteOverride);
  // Keep global `P` synchronized with the active theme's base palette for any direct low-level callers.
  setPalette(profile.palette);

  const sc = Math.max(0.35, (options?.scale ?? 1) * profile.effectScale);
  const layer = options?.layer;

  if (profile.intensity === 'minimal') {
    fireMinimal(preset, pt, pal, sc, layer);
  } else if (profile.intensity === 'stylized') {
    fireStylized(preset, pt, pal, profile, sc, layer);
  } else {
    fireFull(preset, pt, pal, profile, sc, layer);
  }
}
