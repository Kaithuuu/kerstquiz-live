/**
 * Deterministic PRNG, 2D Perlin / Value / FBM noise, easing, and color math
 * for the Huashu Art Motion real-time painterly Canvas 2D engine.
 *
 * Strictly zero `Math.random()` usage: every frame at a given time `t` and seed
 * is deterministically reproducible.
 */

export const TAU = Math.PI * 2;

export type RngFn = () => number;
export type Point2D = readonly [number, number];
export type RGB = readonly [number, number, number];

export function clamp(x: number, min = 0, max = 1): number {
  return x < min ? min : x > max ? max : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(a: number, b: number, x: number): number {
  if (b === a) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function seg(p: number, a: number, b: number): number {
  if (b === a) return p < a ? 0 : 1;
  return clamp((p - a) / (b - a), 0, 1);
}

export function boilSeed(t: number, fps = 8): number {
  return Math.floor(t * fps);
}

export const ease = {
  linear: (p: number): number => p,
  in: (p: number): number => p * p * p,
  out: (p: number): number => 1 - Math.pow(1 - p, 3),
  inOut: (p: number): number =>
    p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
  outBack: (p: number): number => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
  },
} as const;

/**
 * Mulberry32 deterministic PRNG (matches huashu-art-motion `U.rng`).
 */
export function mulberry32(seed: number): RngFn {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Integer 2D coordinate hash in [0, 1).
 */
export function hash2d(i: number, j = 0): number {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministic 32-bit FNV-1a hash from any string (e.g. phaseKey).
 */
export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// Seeded permutation table for 2D gradient Perlin noise (matches PAINT.noise).
const PERM = new Uint8Array(512);
{
  const r = mulberry32(1337);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function grad(h: number, x: number, y: number): number {
  const u = (h & 1) !== 0 ? x : -x;
  const v = (h & 2) !== 0 ? y : -y;
  return (h & 4) !== 0 ? u + v * 0.5 : u * 0.5 + v;
}

/**
 * Smooth 2D gradient noise in approximately [-1, 1].
 */
export function noise2D(x: number, y: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const X = fx & 255;
  const Y = fy & 255;
  const xf = x - fx;
  const yf = y - fy;
  const u = fade(xf);
  const v = fade(yf);
  const a = PERM[X] + Y;
  const b = PERM[X + 1] + Y;
  return lerp(
    lerp(grad(PERM[a], xf, yf), grad(PERM[b], xf - 1, yf), u),
    lerp(grad(PERM[a + 1], xf, yf - 1), grad(PERM[b + 1], xf - 1, yf - 1), u),
    v,
  );
}

/**
 * Smooth 2D value noise in [0, 1] parameterized by an integer seed.
 */
export function valueNoise2D(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const sx = ix + seed * 31;
  const sy = iy + seed * 17;
  const v00 = hash2d(sx, sy);
  const v10 = hash2d(sx + 1, sy);
  const v01 = hash2d(sx, sy + 1);
  const v11 = hash2d(sx + 1, sy + 1);
  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
}

/**
 * Multi-octave fractal Brownian motion over `noise2D` (approximately [-1, 1]).
 */
export function fbm2D(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq);
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

/**
 * Multi-octave fractal Brownian motion over `valueNoise2D` normalized to [0, 1].
 */
export function fbmValue2D(
  x: number,
  y: number,
  octaves = 4,
  seed = 0,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 13);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

export function hexToRgb(hex: string): [number, number, number] {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbCss(c: RGB, alpha = 1): string {
  const r = clamp(Math.round(c[0]), 0, 255);
  const g = clamp(Math.round(c[1]), 0, 255);
  const b = clamp(Math.round(c[2]), 0, 255);
  if (alpha >= 0.999) return `rgb(${r},${g},${b})`;
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

export function mixRgb(a: RGB, b: RGB, t: number): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function jitterRgb(
  c: RGB,
  rng: RngFn,
  amt: number,
): [number, number, number] {
  return [
    clamp(c[0] + (rng() - 0.5) * amt, 0, 255),
    clamp(c[1] + (rng() - 0.5) * amt, 0, 255),
    clamp(c[2] + (rng() - 0.5) * amt, 0, 255),
  ];
}
