import { isTvStageActive } from '../../lib/motion';

/**
 * Sakuga VFX Core — TypeScript/ESM runtime for Vite + React.
 *
 * Adapted faithfully from the Sakuga VFX core:
 * - Volume-preserving Spring physics (`Spring`, `squashy`)
 * - Shared deterministic clock (`later`, `advance`, `paused`) with on-demand idle stop
 * - Single fixed full-viewport overlay canvas in page coordinates (`at(el, fx, fy)`)
 * - Two flat tones + flat ink outline (zero gradients, zero blur)
 * - Effects exit strictly by shrinking or thinning (never by fading opacity)
 * - Traced manga sound-effect lettering (`don`, `kachi`, `shu`, `pon`, `zuza`, `gogo`)
 * - Strict `prefers-reduced-motion` compliance
 */

export const TAU = Math.PI * 2;

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rnd = (a = 1, b?: number): number =>
  b === undefined ? Math.random() * a : a + Math.random() * (b - a);

export const out = (t: number): number => 1 - (1 - t) ** 3;
export const inn = (t: number): number => t * t * t;
export const back = (t: number): number =>
  1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

export interface SakugaPalette {
  /** Flat light / paper highlight tone. */
  fill: string;
  /** Flat secondary shadow tone. */
  shade: string;
  /** Flat ink / contour stroke color. */
  line: string;
  /** Flat accent color for needles, ticks, and crescents. */
  accent: string;
  /** Primary deep ink color (used by lettering edges). */
  ink: string;
  /** Default `[fill, edge]` pair for manga SFX lettering. */
  sfx: [string, string];
}

export const DEFAULT_PALETTE: SakugaPalette = {
  fill: '#ffffff',
  shade: '#b8b3ff',
  line: '#5a4fd8',
  accent: '#ff5fa8',
  ink: '#1d1a4a',
  sfx: ['#1d1a4a', '#ffffff'],
};

/** Mutable active palette used when an effect call does not override `palette`. */
export const P: SakugaPalette = {
  fill: DEFAULT_PALETTE.fill,
  shade: DEFAULT_PALETTE.shade,
  line: DEFAULT_PALETTE.line,
  accent: DEFAULT_PALETTE.accent,
  ink: DEFAULT_PALETTE.ink,
  sfx: [DEFAULT_PALETTE.sfx[0], DEFAULT_PALETTE.sfx[1]],
};

export function setPalette(next: Partial<SakugaPalette>): SakugaPalette {
  if (next.fill !== undefined) P.fill = next.fill;
  if (next.shade !== undefined) P.shade = next.shade;
  if (next.line !== undefined) P.line = next.line;
  if (next.accent !== undefined) P.accent = next.accent;
  if (next.ink !== undefined) P.ink = next.ink;
  if (next.sfx !== undefined) P.sfx = [next.sfx[0], next.sfx[1]];
  return P;
}

export function getPalette(): SakugaPalette {
  return {
    fill: P.fill,
    shade: P.shade,
    line: P.line,
    accent: P.accent,
    ink: P.ink,
    sfx: [P.sfx[0], P.sfx[1]],
  };
}

function resolvePalette(override?: Partial<SakugaPalette>): SakugaPalette {
  if (!override) return getPalette();
  return {
    fill: override.fill ?? P.fill,
    shade: override.shade ?? P.shade,
    line: override.line ?? P.line,
    accent: override.accent ?? P.accent,
    ink: override.ink ?? P.ink,
    sfx: override.sfx ? [override.sfx[0], override.sfx[1]] : [P.sfx[0], P.sfx[1]],
  };
}

// ───────── Spring physics ─────────

/**
 * Damped harmonic spring with sub-stepped integration (<= 8ms per step)
 * so controls overshoot and settle cleanly without numerical drift.
 */
export class Spring {
  x: number;
  v: number;
  to: number;
  k: number;
  d: number;

  constructor(x = 0, k = 300, d = 20) {
    this.x = x;
    this.v = 0;
    this.to = x;
    this.k = k;
    this.d = d;
  }

  step(dt: number): number {
    if (!(dt > 0)) return this.x;
    const steps = Math.ceil(dt / 0.008);
    const h = dt / steps;
    for (let n = steps; n--; ) {
      this.v += (-this.k * (this.x - this.to) - this.d * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }

  isSettled(epsX = 0.001, epsV = 0.01): boolean {
    return Math.abs(this.x - this.to) < epsX && Math.abs(this.v) < epsV;
  }
}

// ───────── Reduced motion & CSS bootstrap ─────────

const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

let calm = false;
let reduceMedia: MediaQueryList | null = null;
let stylesInjected = false;
const reducedMotionListeners = new Set<() => void>();

function initBrowserHooks(): void {
  if (!isBrowser) return;

  if (!reduceMedia && typeof window.matchMedia === 'function') {
    reduceMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    calm = reduceMedia.matches;
    const onChange = (e: MediaQueryListEvent) => {
      calm = e.matches;
      if (calm) {
        clearAllEffects();
        for (const fn of reducedMotionListeners) fn();
      }
    };
    reduceMedia.addEventListener?.('change', onChange);
  }
}

function ensureOverlayStyles(): void {
  if (!isBrowser || stylesInjected || !document.head) return;
  if (document.head.querySelector('style[data-sakuga-fx="true"]')) {
    stylesInjected = true;
    return;
  }
  const style = document.createElement('style');
  style.setAttribute('data-sakuga-fx', 'true');
  style.textContent =
    ':where(:root){--sk-card:#fff;--sk-ink:#1d1a4a;--sk-dim:#8580b0;--sk-soft:#b8b3ff;--sk-pri:#8f8df7;--sk-pri-ink:#1d1a4a;--sk-acc:#ff5fa8;--sk-track:#c9cbe0;--sk-r:15px;--sk-bw:3.2px;--sk-sh:6px 7px 0 var(--sk-soft);--sk-btn-sh:var(--sk-sh);--sk-btn-line:var(--sk-ink);--sk-alt-sh:var(--sk-sh);--sk-alt-line:var(--sk-ink);--sk-tick:var(--sk-ink);--sk-fill:var(--sk-acc);--sk-on-pri:#fff;}\n' +
    'canvas.sakuga-fx{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000;}';
  document.head.append(style);
  stylesInjected = true;
}

export function isReducedMotion(): boolean {
  if (isTvStageActive()) return false;
  initBrowserHooks();
  return calm;
}

// ───────── Layers ─────────

export type EffectDrawFn = (progress: number, elapsedSec: number, dt: number) => void;

export interface EffectHandle {
  t: number;
  life: number;
  draw: EffectDrawFn;
  dead?: boolean;
}

export interface SakugaLayer {
  c: HTMLCanvasElement | null;
  g: CanvasRenderingContext2D | null;
  live: EffectHandle[];
  dirty: boolean;
}

let activeCtx: CanvasRenderingContext2D | null = null;
let dpr = 1;
let resizeBound = false;
let visibilityBound = false;
let rafId = 0;

const front: SakugaLayer = { c: null, g: null, live: [], dirty: false };
const layers: SakugaLayer[] = [front];
const MAX_LIVE_EFFECTS = 64;

function sizeFront(): void {
  if (!isBrowser) return;
  // A full 4K overlay is too much for laptop graphics; short sparks look the same at 1920 wide
  dpr = Math.min(2, window.devicePixelRatio || 1, Math.max(1, 1920 / window.innerWidth));
  if (front.c) {
    const w = Math.max(1, Math.round(window.innerWidth * dpr));
    const h = Math.max(1, Math.round(window.innerHeight * dpr));
    if (front.c.width !== w) front.c.width = w;
    if (front.c.height !== h) front.c.height = h;
  }
}

/** Release the full-viewport overlay canvas GPU surface while idle. */
function releaseFrontCanvas(): void {
  if (!front.c) return;
  front.c.width = 0;
  front.c.height = 0;
  if (front.c.isConnected) {
    front.c.remove();
  }
  front.c = null;
  front.g = null;
  front.dirty = false;
}

function handleVisibilityChange(): void {
  if (!isBrowser) return;
  if (document.hidden) {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    running = false;
  } else if (!paused && hasActiveWork()) {
    startLoop();
  }
}

function ensureFront(): void {
  if (!isBrowser || !document.body) return;
  initBrowserHooks();
  ensureOverlayStyles();

  if (front.c && !front.c.isConnected) {
    front.c = null;
    front.g = null;
  }

  if (!front.c) {
    const existing = document.body.querySelector<HTMLCanvasElement>('canvas.sakuga-fx');
    const canvas = existing ?? document.createElement('canvas');
    if (!existing) {
      canvas.className = 'sakuga-fx';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.append(canvas);
    }
    front.c = canvas;
    front.g = canvas.getContext('2d');
    sizeFront();
  }

  if (!resizeBound) {
    window.addEventListener('resize', sizeFront, { passive: true });
    resizeBound = true;
  }
  if (!visibilityBound) {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityBound = true;
  }
}

export function backLayer(canvas: HTMLCanvasElement): SakugaLayer {
  const layer: SakugaLayer = {
    c: canvas,
    g: canvas.getContext('2d'),
    live: [],
    dirty: false,
  };
  layers.push(layer);
  return layer;
}

export function removeLayer(layer: SakugaLayer): void {
  if (layer === front) return;
  layer.live = [];
  layer.dirty = false;
  const idx = layers.indexOf(layer);
  if (idx >= 0) layers.splice(idx, 1);
}

function addEffect(life: number, draw: EffectDrawFn, layer?: SakugaLayer): EffectHandle {
  const handle: EffectHandle = { t: 0, life, draw };
  if (!isBrowser) return handle;
  initBrowserHooks();
  if (!calm && !document.hidden) {
    const target = layer ?? front;
    if (target === front) ensureFront();
    if (target.live.length >= MAX_LIVE_EFFECTS) {
      target.live.shift();
    }
    target.live.push(handle);
    startLoop();
  }
  return handle;
}

/** An effect with no end; draws every frame until `handle.dead = true`. */
export function persist(draw: EffectDrawFn, layer?: SakugaLayer): EffectHandle {
  return addEffect(Infinity, draw, layer);
}

export function clearAllEffects(): void {
  timers.length = 0;
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  running = false;
  for (const L of layers) {
    L.live = [];
    if (L === front) {
      releaseFrontCanvas();
      continue;
    }
    if (L.c && L.g) {
      L.g.setTransform(dpr, 0, 0, dpr, 0, 0);
      L.g.clearRect(0, 0, L.c.width / dpr, L.c.height / dpr);
    }
    L.dirty = false;
  }
}

function tickLayers(dt: number): void {
  if (!isBrowser) return;
  for (const L of layers) {
    if (!L.c || !L.g || (!L.live.length && !L.dirty)) continue;
    let ox = window.scrollX;
    let oy = window.scrollY;
    if (L !== front) {
      if (!L.c.isConnected) {
        L.live = [];
        L.dirty = false;
        continue;
      }
      const r = L.c.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width * dpr));
      const h = Math.max(1, Math.round(r.height * dpr));
      if (L.c.width !== w) L.c.width = w;
      if (L.c.height !== h) L.c.height = h;
      ox += r.left;
      oy += r.top;
    }

    const ctx = L.g;
    activeCtx = ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, L.c.width / dpr, L.c.height / dpr);
    ctx.translate(-ox, -oy);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    L.live = L.live.filter((p) => !p.dead && (p.t += dt) < p.life);
    for (const p of L.live) {
      ctx.save();
      p.draw(p.life === Infinity ? 0 : p.t / p.life, p.t, dt);
      ctx.restore();
    }
    L.dirty = L.live.length > 0;
  }
  activeCtx = null;
}

// ───────── Shared deterministic clock ─────────

export type FrameListener = (dt: number) => void;

interface ScheduledTimer {
  at: number;
  f: () => void;
  cancelled?: boolean;
}

let clockNow = 0;
let lastTimestamp = 0;
let running = false;
let paused = false;

const frames = new Set<FrameListener>();
const timers: ScheduledTimer[] = [];

/**
 * Schedule a callback on the shared Sakuga clock (NOT setTimeout),
 * so deterministic stepping (`advance(dt)`) steps every reaction beat accurately.
 */
export function later(ms: number, fn: () => void): () => void {
  const entry: ScheduledTimer = { at: clockNow + Math.max(0, ms) / 1000, f: fn };
  if (!isBrowser) return () => {};
  initBrowserHooks();
  if (calm || document.hidden) return () => {};
  timers.push(entry);
  startLoop();
  return () => {
    entry.cancelled = true;
    const idx = timers.indexOf(entry);
    if (idx >= 0) timers.splice(idx, 1);
  };
}

export function addFrameListener(fn: FrameListener): () => void {
  frames.add(fn);
  if (isBrowser) startLoop();
  return () => {
    frames.delete(fn);
  };
}

export function advance(dt: number): void {
  if (!(dt > 0)) return;
  clockNow += dt;
  const due = timers
    .filter((q) => !q.cancelled && q.at <= clockNow)
    .sort((a, b) => a.at - b.at);
  if (due.length) {
    for (const q of due) {
      const idx = timers.indexOf(q);
      if (idx >= 0) timers.splice(idx, 1);
    }
    for (const q of due) {
      if (!q.cancelled) q.f();
    }
  }
  for (const f of [...frames]) {
    f(dt);
  }
  tickLayers(dt);
}

function hasActiveWork(): boolean {
  return (
    frames.size > 0 ||
    timers.length > 0 ||
    layers.some((L) => L.live.length > 0 || L.dirty)
  );
}

function loop(ms: number): void {
  rafId = 0;
  if (!running || document.hidden) {
    running = false;
    return;
  }
  const dt = clamp((ms - lastTimestamp) / 1000, 0, 0.034);
  lastTimestamp = ms;
  if (!paused) advance(dt);
  if (paused || !hasActiveWork()) {
    running = false;
    if (!paused && front.live.length === 0 && timers.length === 0) {
      releaseFrontCanvas();
    }
    return;
  }
  rafId = window.requestAnimationFrame(loop);
}

export function startLoop(): void {
  if (!isBrowser || running || paused || document.hidden) return;
  running = true;
  lastTimestamp = performance.now();
  rafId = window.requestAnimationFrame(loop);
}

export function getClockNow(): number {
  return clockNow;
}

export function isPaused(): boolean {
  return paused;
}

export function setPaused(next: boolean): void {
  paused = next;
  if (!paused && hasActiveWork()) {
    startLoop();
  }
}

// ───────── Cel-shaded flat-tone primitives ─────────

export interface BlobOptions {
  lx?: number;
  arcs?: boolean;
  deep?: number;
  palette?: Partial<SakugaPalette>;
}

/**
 * Circles drawn as one united anime shape:
 * flat ink outline, flat shadow tone, then flat light tone offset up-left.
 */
export function blob(
  circles: Array<[number, number, number]>,
  lw = 1.5,
  _unused = true,
  opts: BlobOptions = {}
): void {
  const g = activeCtx;
  if (!g) return;
  const { lx = -1, arcs = false, deep = 1, palette } = opts;
  const pal = resolvePalette(palette);
  const u = new Path2D();
  for (const [x, y, r] of circles) {
    if (r > 0.3) {
      u.moveTo(x + r, y);
      u.arc(x, y, r, 0, TAU);
    }
  }
  g.save();
  g.lineWidth = lw * 2;
  g.strokeStyle = pal.line;
  g.stroke(u);
  g.restore();

  g.save();
  g.clip(u);
  g.fillStyle = pal.shade;
  g.fillRect(-1e4, -1e4, 2e4, 2e4);
  const r0 = circles[0] ? circles[0][2] : 8;
  g.save();
  g.translate(lx * r0 * 0.2 * deep, -r0 * 0.26 * deep);
  g.fillStyle = pal.fill;
  g.fill(u);
  g.restore();

  if (arcs) {
    g.strokeStyle = pal.line;
    g.lineWidth = lw * 0.75;
    g.beginPath();
    for (const [x, y, rr] of circles) {
      if (rr > 3) {
        g.moveTo(x + Math.cos(-2.7) * rr, y + Math.sin(-2.7) * rr);
        g.arc(x, y, rr, -2.7, -0.5);
      }
    }
    g.stroke();
  }
  g.restore();
}

export function shape(
  path: Path2D,
  lw = 1.5,
  off = 3,
  fill?: string,
  palette?: Partial<SakugaPalette>
): void {
  const g = activeCtx;
  if (!g) return;
  const pal = resolvePalette(palette);
  g.save();
  g.lineWidth = lw * 2;
  g.strokeStyle = pal.line;
  g.stroke(path);
  g.restore();

  g.save();
  g.clip(path);
  g.fillStyle = pal.shade;
  g.fillRect(-1e4, -1e4, 2e4, 2e4);
  g.translate(-off * 0.7, -off);
  g.fillStyle = fill ?? pal.fill;
  g.fill(path);
  g.restore();
}

// ───────── Effects ─────────

export interface BaseEffectOptions {
  layer?: SakugaLayer;
  palette?: Partial<SakugaPalette>;
}

export interface PuffOptions extends BaseEffectOptions {
  n?: number;
  size?: number;
  vx?: number;
  vy?: number;
  life?: number;
  spread?: number;
  lineWidth?: number;
}

/** Smoke puff: lobes swell out with overshoot, roll, and shrink away. */
export function puff(x: number, y: number, opts: PuffOptions = {}): EffectHandle {
  const {
    n = 5,
    size = 13,
    vx = 0,
    vy = -18,
    life = 0.8,
    spread = 1,
    lineWidth = 1.5,
    layer,
    palette,
  } = opts;
  const pal = resolvePalette(palette);
  const lobes = Array.from({ length: n }, (_, i) => ({
    a: (i / n) * TAU + rnd(0.6),
    d: rnd(0.25, 0.9) * size * spread,
    r: rnd(0.55, 1) * size,
    ph: rnd(TAU),
    sp: rnd(0.6, 1.3),
  }));
  lobes.unshift({ a: 0, d: 0, r: size, ph: 0, sp: 1 });

  return addEffect(
    life,
    (k, t) => {
      const grow = back(clamp(t / 0.22));
      const die = 1 - inn(clamp((k - 0.55) / 0.45));
      const px = x + vx * out(k) * life;
      const py = y + vy * out(k) * life;
      blob(
        lobes.map((l): [number, number, number] => [
          px + Math.cos(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9),
          py + Math.sin(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9) - out(k) * 5 * l.sp,
          l.r * grow * die * (1 + Math.sin(t * 9 + l.ph) * 0.05),
        ]),
        lineWidth,
        true,
        { lx: 0.5, arcs: size > 6.5, deep: 1.5, palette: pal }
      );
    },
    layer
  );
}

export interface BurstOptions extends BaseEffectOptions {
  r?: number;
  spikes?: number;
  life?: number;
  lineWidth?: number;
}

/** Impact burst: accent needles, shadow star, and flat light star thinning out to nothing. */
export function burst(x: number, y: number, opts: BurstOptions = {}): EffectHandle {
  const { r = 44, spikes = 13, life = 0.34, lineWidth = 1.4, layer, palette } = opts;
  const pal = resolvePalette(palette);
  const j = Array.from({ length: spikes * 2 }, (_, i) =>
    i % 2 ? rnd(0.34, 0.5) : rnd(0.75, 1.15)
  );
  const rot = rnd(TAU);
  const pins = Array.from({ length: 8 }, (_, i) => ({
    a: (i / 8) * TAU + rnd(0.5),
    l: rnd(1.25, 1.75),
    w: rnd(0.03, 0.055),
  }));

  const star = (R: number, turn: number, inner = 1): Path2D => {
    const p = new Path2D();
    j.forEach((m, i) => {
      const a = rot + turn + (i / j.length) * TAU;
      const rr = R * (i % 2 ? m * inner : m);
      if (i) p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    });
    p.closePath();
    return p;
  };

  return addEffect(
    life,
    (k) => {
      const g = activeCtx;
      if (!g) return;
      const R = r * out(clamp(k / 0.3));
      const hollowFactor = 1 + inn(clamp((k - 0.35) / 0.65)) * 1.3;
      const r0 = R * 0.6 * Math.min(1.9, hollowFactor);

      g.save();
      g.fillStyle = pal.accent;
      g.beginPath();
      for (const n of pins) {
        const l = R * n.l;
        if (l <= r0) continue;
        g.moveTo(x + Math.cos(n.a - n.w) * r0, y + Math.sin(n.a - n.w) * r0);
        g.lineTo(x + Math.cos(n.a) * l, y + Math.sin(n.a) * l);
        g.lineTo(x + Math.cos(n.a + n.w) * r0, y + Math.sin(n.a + n.w) * r0);
      }
      g.fill();
      g.restore();

      const big = star(R * 1.16, 0.19, hollowFactor);
      g.save();
      g.fillStyle = pal.shade;
      g.fill(big);
      g.strokeStyle = pal.line;
      g.lineWidth = lineWidth * 0.85;
      g.stroke(big);
      g.restore();

      shape(star(R * 0.84, 0, hollowFactor), lineWidth, 3, pal.fill, pal);
    },
    layer
  );
}

export interface ShardsOptions extends BaseEffectOptions {
  n?: number;
  speed?: number;
  size?: number;
  life?: number;
  dir?: number;
  arc?: number;
  grav?: number;
  lineWidth?: number;
}

/** Crystal chips: faceted shards with an interior ridge tumbling under gravity and shrinking. */
export function shards(x: number, y: number, opts: ShardsOptions = {}): void {
  const {
    n = 7,
    speed = 190,
    size = 5,
    life = 0.75,
    dir = -Math.PI / 2,
    arc = Math.PI,
    grav = 420,
    lineWidth = 1.1,
    layer,
    palette,
  } = opts;
  const pal = resolvePalette(palette);

  for (let i = 0; i < n; i++) {
    const a = dir + rnd(-arc, arc) / 2;
    const v = speed * rnd(0.5, 1.15);
    const s = size * rnd(0.6, 1.4);
    const spin = rnd(-7, 7);
    const pts: Array<[number, number]> = (
      [
        [-1.4, 0.1],
        [-0.6, -0.7],
        [1.2, -0.45],
        [1.5, 0.15],
        [0.4, 0.75],
      ] as Array<[number, number]>
    ).map(([px, py]) => [px * rnd(0.8, 1.2), py * rnd(0.8, 1.2)]);

    addEffect(
      life * rnd(0.7, 1),
      (k, t) => {
        const g = activeCtx;
        if (!g) return;
        const px = x + Math.cos(a) * v * t;
        const py = y + Math.sin(a) * v * t + grav * t * t;
        const sc = s * (1 - inn(clamp((k - 0.6) / 0.4)));
        if (sc <= 0.15) return;
        g.translate(px, py);
        g.rotate(spin * t + a);
        const p = new Path2D();
        pts.forEach(([u, w], q) => {
          if (q) p.lineTo(u * sc, w * sc);
          else p.moveTo(u * sc, w * sc);
        });
        p.closePath();
        shape(p, lineWidth, sc * 0.45, pal.fill, pal);
        if (sc > 2.5) {
          g.strokeStyle = pal.line;
          g.lineWidth = Math.max(0.6, lineWidth * 0.8);
          g.beginPath();
          g.moveTo(pts[1][0] * sc, pts[1][1] * sc);
          g.lineTo(pts[4][0] * sc, pts[4][1] * sc);
          g.stroke();
        }
      },
      layer
    );
  }
}

export interface RingOptions extends BaseEffectOptions {
  rx?: number;
  ry?: number;
  life?: number;
  w?: number;
  /** Extra outer ink outline width. Defaults to 2.4; set to 0 for crisp minimal single-line ring. */
  outlineWidth?: number;
  col?: string;
}

/** Expanding ellipse/circle ring that leaves strictly by thinning its stroke width to 0. */
export function ring(x: number, y: number, opts: RingOptions = {}): EffectHandle {
  const {
    rx = 40,
    ry = 12,
    life = 0.5,
    w = 5,
    outlineWidth = 2.4,
    col,
    layer,
    palette,
  } = opts;
  const pal = resolvePalette(palette);

  return addEffect(
    life,
    (k) => {
      const g = activeCtx;
      if (!g) return;
      const s = out(k);
      const lw = w * (1 - k);
      if (lw <= 0.12) return;
      g.beginPath();
      g.ellipse(x, y, rx * (0.3 + s), ry * (0.3 + s), 0, 0, TAU);
      if (outlineWidth > 0) {
        g.strokeStyle = pal.line;
        g.lineWidth = lw + outlineWidth;
        g.stroke();
        g.strokeStyle = col ?? pal.fill;
        g.lineWidth = lw;
        if (lw > 0.3) g.stroke();
      } else {
        g.strokeStyle = col ?? pal.accent;
        g.lineWidth = lw;
        g.stroke();
      }
    },
    layer
  );
}

export interface SplashOptions extends BaseEffectOptions {
  w?: number;
  h?: number;
  life?: number;
  lineWidth?: number;
}

/** Splash crown: rising liquid/chalk tongues with bright tips plus teardrop droplets. */
export function splash(x: number, y: number, opts: SplashOptions = {}): void {
  const { w = 34, h = 26, life = 0.7, lineWidth = 2.8, layer, palette } = opts;
  const pal = resolvePalette(palette);
  const n = 7;
  const ts = Array.from({ length: n }, (_, i) => ({
    u: i / (n - 1) - 0.5,
    h: h * rnd(0.55, 1.1) * (1 - Math.abs(i / (n - 1) - 0.5) * 0.7),
    lean: rnd(-0.4, 0.4),
    d: rnd(0, 0.14),
  }));

  addEffect(
    life,
    (k) => {
      const g = activeCtx;
      if (!g) return;
      const p = new Path2D();
      const tips: Array<[number, number, number]> = [];
      p.moveTo(x - w * 0.62, y);
      ts.forEach((s) => {
        const kk = clamp((k - s.d) / 0.8);
        const up = Math.sin(kk * Math.PI) * s.h * (1 - kk * 0.25);
        const bx = x + s.u * w;
        const half = (w / n) * 0.62;
        const tx = bx + (s.u * 1.6 + s.lean) * up * 0.5;
        tips.push([tx, y - up, up]);
        p.quadraticCurveTo(bx - half, y - up * 0.25, tx, y - up);
        p.quadraticCurveTo(bx + half * 0.5, y - up * 0.3, bx + half, y);
      });
      p.lineTo(x + w * 0.62, y);
      p.closePath();

      g.save();
      g.lineWidth = lineWidth;
      g.strokeStyle = pal.line;
      g.stroke(p);
      g.restore();

      g.fillStyle = pal.shade;
      g.fill(p);

      g.save();
      g.clip(p);
      g.fillStyle = pal.fill;
      for (const [tx, ty, up] of tips) {
        if (up > 4) {
          g.beginPath();
          g.ellipse(tx, ty + up * 0.2, up * 0.2 + 1.4, up * 0.34, 0, 0, TAU);
          g.fill();
        }
      }
      g.restore();
    },
    layer
  );

  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + rnd(-1.1, 1.1);
    const v = rnd(100, 210);
    const r0 = rnd(2, 4);
    addEffect(
      life * rnd(0.8, 1.15),
      (k, t) => {
        const g = activeCtx;
        if (!g) return;
        const px = x + Math.cos(a) * v * t;
        const py = y - 6 + Math.sin(a) * v * t + 520 * t * t;
        const r = r0 * (1 - inn(clamp((k - 0.6) / 0.4)));
        if (r <= 0.5) return;
        const ang = Math.atan2(Math.sin(a) * v + 1040 * t, Math.cos(a) * v);
        const d = new Path2D();
        g.translate(px, py);
        g.rotate(ang);
        d.moveTo(-r * 2.6, 0);
        d.quadraticCurveTo(-r * 0.6, -r * 1.05, r * 0.5, -r * 0.9);
        d.arc(r * 0.4, 0, r * 0.95, -1.4, 1.4);
        d.quadraticCurveTo(-r * 0.6, r * 1.05, -r * 2.6, 0);
        shape(d, Math.min(1, lineWidth * 0.45), r * 0.5, pal.fill, pal);
      },
      layer
    );
  }
}

export interface SlashOptions extends BaseEffectOptions {
  len?: number;
  ang?: number;
  life?: number;
  thick?: number;
  col?: string;
  lineWidth?: number;
}

/** Crescent slash whose head races forward and whose tail catches up to erase it cleanly. */
export function slash(x: number, y: number, opts: SlashOptions = {}): EffectHandle {
  const {
    len = 110,
    ang = -0.5,
    life = 0.42,
    thick = 15,
    col,
    lineWidth = 1.3,
    layer,
    palette,
  } = opts;
  const pal = resolvePalette(palette);
  const R = len * 0.9;
  const cx = x - Math.cos(ang - Math.PI / 2) * R * 0.86;
  const cy = y - Math.sin(ang - Math.PI / 2) * R * 0.86;
  const a0 = ang - Math.PI / 2 - 0.62;
  const sweep = 1.24;
  const c = col ?? pal.accent;

  return addEffect(
    life,
    (k) => {
      const g = activeCtx;
      if (!g) return;
      const head = out(clamp(k / 0.42));
      const tail = inn(clamp((k - 0.22) / 0.78));
      if (head - tail < 0.01) return;

      const cres = (T: number): Path2D => {
        const p = new Path2D();
        const N = 26;
        for (let i = 0; i <= N; i++) {
          const u = lerp(tail, head, i / N);
          const a = a0 + sweep * u;
          if (i) p.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
          else p.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        }
        for (let i = N; i >= 0; i--) {
          const q = i / N;
          const u = lerp(tail, head, q);
          const a = a0 + sweep * u;
          const rr = R - T * Math.sin(q * Math.PI) ** 0.7;
          p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        }
        p.closePath();
        return p;
      };

      const outer = cres(thick);
      g.save();
      g.fillStyle = c;
      g.fill(outer);
      g.restore();

      g.fillStyle = pal.fill;
      g.fill(cres(thick * 0.42));

      if (lineWidth > 0) {
        g.strokeStyle = pal.line;
        g.lineWidth = lineWidth;
        g.stroke(outer);
      }
    },
    layer
  );
}

export interface LinesOptions extends BaseEffectOptions {
  n?: number;
  dir?: number;
  len?: number;
  spread?: number;
  life?: number;
  col?: string;
}

/** Directional anime speed lines that zip along a vector and thin to nothing. */
export function lines(x: number, y: number, opts: LinesOptions = {}): void {
  const {
    n = 7,
    dir = Math.PI,
    len = 46,
    spread = 26,
    life = 0.3,
    col,
    layer,
    palette,
  } = opts;
  const pal = resolvePalette(palette);
  const strokeCol = col ?? pal.line;

  for (let i = 0; i < n; i++) {
    const o = rnd(-spread, spread);
    const l = len * rnd(0.5, 1.3);
    const d = rnd(0, 0.25);
    const w = rnd(1, 2.6);
    addEffect(
      life,
      (k) => {
        const g = activeCtx;
        if (!g) return;
        const kk = clamp((k - d) / (1 - d));
        const a = out(kk);
        const b = inn(kk);
        const px = x - Math.sin(dir) * o;
        const py = y + Math.cos(dir) * o;
        const lw = w * (1 - b);
        if (kk <= 0 || lw <= 0.1) return;
        g.strokeStyle = strokeCol;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(px + Math.cos(dir) * l * b * 1.4, py + Math.sin(dir) * l * b * 1.4);
        g.lineTo(
          px + Math.cos(dir) * l * (0.2 + a * 1.2),
          py + Math.sin(dir) * l * (0.2 + a * 1.2)
        );
        g.stroke();
      },
      layer
    );
  }
}

export interface TicksOptions extends BaseEffectOptions {
  n?: number;
  r?: number;
  len?: number;
  dir?: number;
  life?: number;
  fan?: number;
  col?: string;
}

/** Accent wedges that point at an impact and fly off it. */
export function ticks(x: number, y: number, opts: TicksOptions = {}): EffectHandle {
  const {
    n = 3,
    r = 16,
    len = 9,
    dir = -0.9,
    life = 0.4,
    fan = 0.42,
    col,
    layer,
    palette,
  } = opts;
  const pal = resolvePalette(palette);
  const fillCol = col ?? pal.accent;

  return addEffect(
    life,
    (k) => {
      const g = activeCtx;
      if (!g) return;
      const a = out(clamp(k / 0.5));
      const b = inn(clamp((k - 0.4) / 0.6));
      g.save();
      g.fillStyle = fillCol;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const an = dir + (i - (n - 1) / 2) * fan;
        const r0 = r + len * b * 1.25;
        const r1 = r + len * a * 1.25;
        const hw = 0.07 + 2.2 / (r1 + 8);
        if (r1 - r0 < 0.6) continue;
        g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0);
        g.lineTo(x + Math.cos(an - hw) * r1, y + Math.sin(an - hw) * r1);
        g.lineTo(x + Math.cos(an + hw) * r1, y + Math.sin(an + hw) * r1);
        g.closePath();
      }
      g.fill();
      g.restore();
    },
    layer
  );
}

export interface DonutOptions extends BaseEffectOptions {
  r?: number;
  vx?: number;
  vy?: number;
  life?: number;
  tilt?: number;
  lineWidth?: number;
}

/** Lumpy anime smoke ring that drifts, opens its center hole, and shrinks away. */
export function donut(x: number, y: number, opts: DonutOptions = {}): EffectHandle {
  const {
    r = 20,
    vx = 30,
    vy = -50,
    life = 1,
    tilt = -0.25,
    lineWidth = 3,
    layer,
    palette,
  } = opts;
  const pal = resolvePalette(palette);
  const ph = rnd(TAU);

  return addEffect(
    life,
    (k, t) => {
      const g = activeCtx;
      if (!g) return;
      const s = back(clamp(t / 0.22)) * (1 - inn(clamp((k - 0.6) / 0.4)));
      if (s < 0.03) return;
      const px = x + vx * out(k) * life;
      const py = y + vy * out(k) * life;
      const hole = 0.42 + 0.22 * k;
      const p = new Path2D();
      for (const [m, bump] of [
        [1, 0.09],
        [hole, 0.05],
      ] as Array<[number, number]>) {
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * TAU;
          const rr = r * s * m * (1 + bump * Math.sin(a * 9 + ph + t * 2));
          const ex = Math.cos(a) * rr;
          const ey = Math.sin(a) * rr * 0.52;
          const tx = px + ex * Math.cos(tilt) - ey * Math.sin(tilt);
          const ty = py + ex * Math.sin(tilt) + ey * Math.cos(tilt);
          if (i) p.lineTo(tx, ty);
          else p.moveTo(tx, ty);
        }
      }

      g.save();
      g.lineWidth = lineWidth;
      g.strokeStyle = pal.line;
      g.stroke(p);
      g.restore();

      g.save();
      g.clip(p, 'evenodd');
      g.fillStyle = pal.shade;
      g.fillRect(-1e4, -1e4, 2e4, 2e4);
      g.translate(r * 0.06, -r * 0.2);
      g.fillStyle = pal.fill;
      g.fill(p, 'evenodd');
      g.restore();
    },
    layer
  );
}

export interface WobOptions extends BaseEffectOptions {
  dir?: number;
  r?: number;
  life?: number;
  col?: string;
}

/** Wobble marks: twin little motion arcs beside an object that just skidded or shook. */
export function wob(x: number, y: number, opts: WobOptions = {}): EffectHandle {
  const { dir = 1, r = 16, life = 0.45, col, layer, palette } = opts;
  const pal = resolvePalette(palette);
  const strokeCol = col ?? pal.line;

  return addEffect(
    life,
    (k) => {
      const g = activeCtx;
      if (!g) return;
      const lw = 2.2 * (1 - k);
      if (lw < 0.2) return;
      g.strokeStyle = strokeCol;
      g.lineWidth = lw;
      g.beginPath();
      for (const d of [0, 7]) {
        const rr = r + d + out(k) * 8;
        const c = dir > 0 ? 0 : Math.PI;
        g.moveTo(x - dir * r + Math.cos(c - 0.45) * rr, y + Math.sin(c - 0.45) * rr);
        g.arc(x - dir * r, y, rr, c - 0.45, c + 0.45);
      }
      g.stroke();
    },
    layer
  );
}

export interface KiraOptions extends BaseEffectOptions {
  r?: number;
  life?: number;
  col?: string;
  edge?: string;
  lineWidth?: number;
}

/** Four-pointed glint that opens and closes crisply without fading alpha. */
export function kira(x: number, y: number, opts: KiraOptions = {}): EffectHandle {
  const { r = 9, life = 0.6, col, edge, lineWidth = 2, layer, palette } = opts;
  const pal = resolvePalette(palette);

  return addEffect(
    life,
    (k, t) => {
      const g = activeCtx;
      if (!g) return;
      const s = r * Math.sin(k * Math.PI) ** 0.6;
      if (s <= 0.25) return;
      const q = s * 0.16;
      const p = new Path2D();
      g.translate(x, y);
      g.rotate(Math.sin(t * 3) * 0.2);
      p.moveTo(0, -s);
      p.quadraticCurveTo(q, -q, s * 0.7, 0);
      p.quadraticCurveTo(q, q, 0, s);
      p.quadraticCurveTo(-q, q, -s * 0.7, 0);
      p.quadraticCurveTo(-q, -q, 0, -s);

      g.save();
      g.fillStyle = col ?? pal.fill;
      g.fill(p);
      g.restore();

      if (lineWidth > 0) {
        g.strokeStyle = edge ?? pal.accent;
        g.lineWidth = lineWidth;
        g.stroke(p);
      }
    },
    layer
  );
}

// ───────── Manga SFX lettering ─────────

export type SakugaWordKey = 'don' | 'kachi' | 'shu' | 'pon' | 'zuza' | 'gogo';
export type SakugaWordInput =
  | SakugaWordKey
  | 'ドン'
  | 'カチッ'
  | 'シュッ'
  | 'ポン'
  | 'ズザッ'
  | 'ゴゴゴゴ';

export type SakugaWordTuple = readonly [width: number, height: number, svgPath: string];

/**
 * Six hand-traced manga sound-effect words from Sakuga core.js:
 * - `don` (ドン): impact
 * - `kachi` (カチッ): click
 * - `shu` (シュッ): swish
 * - `pon` (ポン): pop
 * - `zuza` (ズザッ): skid
 * - `gogo` (ゴゴゴゴ): rumble
 */
export const words: Record<SakugaWordKey, SakugaWordTuple> = {
  don: [
    520,
    297,
    'M3 290C4 287 6 283 7 281C9 277 18 252 19 248C20 246 19 246 15 250C13 253 11 255 11 254C12 253 15 242 19 230C24 218 30 195 34 180C38 165 43 144 46 133C49 122 51 113 51 113C50 113 50 110 51 107C52 104 52 98 52 94C53 86 57 69 63 54C69 41 69 40 70 41C71 42 72 42 74 40L76 38L75 40C75 43 76 42 85 34C90 28 94 24 95 24C95 24 94 27 92 30C87 40 88 40 100 28C106 22 111 18 111 18C111 18 110 20 109 22C107 28 108 28 114 23C123 15 124 15 122 19C120 21 120 22 121 21C124 20 132 14 136 10C141 5 141 5 136 14C132 23 132 23 135 23C136 22 136 22 135 24C133 29 131 36 132 36C132 36 133 35 135 34C136 32 138 31 138 31C138 31 136 39 132 48C123 71 97 147 98 148C98 148 101 147 105 145C108 144 116 141 122 138C128 136 141 131 150 128C179 117 232 98 234 98C235 98 233 101 229 104C226 108 223 111 223 111C224 111 222 114 219 117C213 124 213 124 216 123C218 123 218 124 214 128C209 133 205 139 204 142C203 143 203 143 205 142C208 140 208 141 204 147C201 150 200 152 201 152C204 151 203 152 197 159C193 163 192 166 194 166C196 166 192 169 182 173C176 175 172 177 170 176C169 176 166 177 163 178C157 180 144 185 143 185C143 185 143 184 144 184C144 183 144 183 143 183C142 183 137 185 132 186C122 189 99 198 90 201L85 204L80 216C73 232 61 258 59 261C57 263 57 263 58 258L58 252L55 255C54 256 52 259 51 260C50 261 49 262 50 261C51 258 48 261 43 267C37 274 36 274 39 268C40 265 41 262 41 262C41 261 36 266 29 273C23 280 18 285 17 285C17 284 18 282 19 279C23 271 22 272 14 281C10 286 5 291 4 292L1 296L3 290ZM223 274C222 274 221 273 220 273C219 273 218 272 218 271C218 266 214 260 212 260C211 261 210 260 210 258C208 251 208 247 208 247C208 246 208 246 207 246C207 246 206 243 207 239C207 234 207 232 206 232C205 233 205 232 206 227C207 225 210 222 214 218C222 213 223 212 220 217C218 221 220 220 233 211C244 203 247 201 243 205C242 207 241 208 241 208C242 210 296 172 333 144C343 137 352 131 353 130C356 129 382 110 397 98C403 94 408 90 408 90C408 91 403 99 397 107C393 112 393 116 396 111C397 111 398 110 398 110C398 111 394 116 390 122C379 135 379 136 382 134C384 133 384 133 383 134C379 140 373 148 372 149C371 151 371 151 381 143C385 140 388 138 389 138C389 138 386 142 382 147C378 151 375 155 375 156C377 158 353 182 344 189C342 191 332 199 323 206C304 222 280 241 277 242C276 242 273 244 269 247C259 255 226 276 225 276C225 276 224 275 223 274ZM373 264C372 264 372 263 372 262C372 261 371 259 370 259C369 257 369 257 370 252C373 244 372 243 370 246C366 249 366 248 369 243C373 237 378 226 378 225C378 222 386 217 398 211C411 204 415 202 413 204C412 205 412 206 412 207C413 207 429 203 432 202C434 201 435 200 429 212C425 222 425 222 432 217C436 214 436 214 428 226C424 231 420 238 418 242L414 249L403 255C397 258 391 261 389 263C384 266 384 266 385 263C385 261 383 261 378 264C375 265 374 265 373 264ZM392 199C392 196 438 54 441 46C444 41 453 28 458 23C463 18 463 18 462 21C461 23 460 25 459 27L458 29L461 27C462 26 467 22 470 19C477 13 477 13 473 21C471 24 470 27 470 27C471 27 476 24 483 20C496 12 497 11 495 14C491 17 494 16 505 9C512 5 517 2 517 2C518 2 515 6 512 10C507 17 500 29 502 29C502 29 504 28 506 26C509 25 511 23 512 23C514 22 514 21 507 32C499 44 497 49 502 44C505 41 504 44 498 55C488 70 483 79 477 92C473 98 470 103 470 104C467 107 455 132 456 131C460 128 459 131 450 145C446 153 438 166 434 174C425 190 425 191 426 184L426 179L420 184C416 188 412 191 411 193C409 196 408 194 410 189C411 185 410 185 405 191C403 193 401 195 401 194C402 191 401 192 396 196C394 199 392 200 392 199ZM226 147C228 140 228 140 226 141C225 141 225 140 227 136C232 128 235 122 234 121C234 120 235 118 237 115C245 103 245 103 242 104C241 105 241 104 244 102C250 96 260 88 264 87C268 86 282 87 281 88C281 89 283 89 285 89C287 89 289 90 289 90C289 91 294 92 299 94C304 95 309 96 309 97C310 98 319 102 325 102C331 103 331 103 326 108C325 110 323 113 323 113C323 114 320 118 316 121C312 125 309 129 309 129C310 129 307 132 304 136L299 142L290 142C279 141 265 142 245 148C235 150 226 152 225 153L223 153L226 147ZM133 121C133 103 157 28 160 39C160 41 161 41 166 35C173 28 174 28 173 32C171 36 172 36 180 32C184 30 188 28 188 29C189 29 192 28 195 26C201 22 202 22 199 29C197 31 196 36 195 39C192 46 167 99 165 101C164 102 164 102 164 100C164 99 163 100 158 104C153 109 153 109 153 107L153 104L149 107C147 108 143 112 139 116C136 120 133 122 133 121ZM180 104C180 97 192 64 203 43C210 29 220 16 218 22L218 25L225 21C231 16 233 15 231 18C226 25 230 23 245 13C251 10 255 7 255 8C255 8 253 12 251 15C246 22 245 25 248 22C251 20 250 22 246 30C241 38 240 39 243 38C245 37 245 36 228 62C212 85 208 91 209 87C209 85 208 84 207 86C206 86 204 88 202 90L198 93L199 90C200 87 198 88 188 98C184 102 180 105 180 104Z',
  ],
  gogo: [
    520,
    288,
    'M1 284C1 281 1 274 1 268L2 257L15 253C22 250 32 247 37 246C42 245 46 244 46 243C47 243 50 217 49 216C48 215 31 222 19 228C4 235 6 235 6 231C7 229 7 229 6 229C4 230 4 231 6 220C8 215 9 208 10 206C10 202 10 201 13 201C15 200 24 197 34 194C43 190 51 187 52 187C52 187 52 189 52 192C52 198 53 199 60 196C66 193 79 190 80 190C80 191 79 198 77 207C73 225 70 242 70 254C69 263 72 261 44 270C28 275 18 279 1 288C0 288 0 286 1 284ZM84 281C84 280 85 273 87 263C88 254 89 245 89 243L88 239L102 234C109 232 122 228 129 226C136 224 143 222 143 222C143 221 149 189 149 187C149 185 148 186 133 192C119 197 105 204 97 209L93 211L93 207C94 203 94 202 93 203C91 203 91 202 93 198C98 186 102 173 102 169C102 167 103 166 103 166C109 164 125 159 137 154C145 151 151 149 152 149C152 149 153 152 154 156C154 160 154 163 155 163C155 163 159 161 164 159C171 156 190 152 191 153C191 153 189 164 185 178C179 205 174 231 174 240L174 245L163 248C157 250 148 253 142 255C131 258 101 271 90 278C85 281 84 281 84 281ZM191 269C191 268 192 260 193 251C195 241 196 230 196 225L196 217L200 216C203 215 217 211 233 206C249 200 263 196 265 196C267 195 268 194 269 194C269 193 276 149 276 148C275 147 241 160 230 166C226 168 219 172 214 175C201 182 202 183 205 165C206 159 208 147 209 140L211 126L215 125C217 125 231 121 247 116C263 110 276 106 278 106C280 105 280 105 281 114C281 122 281 123 283 123C284 122 289 120 294 118C307 113 327 109 327 112C327 113 324 125 321 139C312 173 305 212 307 219L307 223L298 226C293 228 283 231 276 232C259 237 209 259 196 267C192 269 192 269 191 269ZM321 255C321 253 333 202 333 201C334 201 333 199 332 197C330 192 331 191 338 191C342 190 357 187 372 184C387 180 404 176 410 175C415 174 420 173 420 172C421 172 433 117 433 115C433 113 430 114 418 118C396 124 369 136 353 146C348 150 344 152 343 152C343 151 343 148 344 144C346 137 346 136 343 138C340 139 340 139 344 124C349 108 352 94 352 88C352 83 353 81 356 81C359 81 381 75 402 69C421 63 436 59 437 59C437 60 437 65 438 70C438 76 439 81 439 82C440 82 446 80 454 77C466 72 469 72 481 70C500 68 498 68 496 73C496 76 493 84 491 92C489 99 485 112 483 119C478 132 470 167 469 178C468 182 467 187 466 191C465 195 465 200 465 203L464 209L455 211C450 212 441 215 435 216C429 218 420 221 415 223C395 228 372 237 353 246C332 257 332 257 332 254C333 251 331 251 326 254C322 257 321 258 321 255ZM55 179L56 164L64 160C69 158 74 156 74 157C74 157 73 164 71 173L67 188L62 191C59 193 56 194 56 194C55 194 55 187 55 179ZM72 188C72 186 78 162 79 161C80 160 93 155 94 155C95 155 93 162 89 173L85 184L79 186C73 188 72 188 72 188ZM157 140C157 130 157 121 156 119C156 116 156 115 159 115C160 114 166 112 171 109C176 107 181 105 181 106C182 106 181 111 179 116C178 122 176 132 175 138C174 145 173 151 173 151C172 151 158 158 158 158C157 158 157 150 157 140ZM178 149C178 146 185 115 186 114C187 113 202 107 204 107C206 107 205 113 199 131L195 146L188 148C184 149 180 150 179 150C179 150 178 150 178 149ZM285 103C285 95 285 84 285 78C285 67 285 67 288 66C293 65 300 63 308 59C320 54 319 54 315 69C311 81 308 93 306 102C305 108 305 109 302 109C301 110 296 112 292 114C288 115 285 117 285 117C284 117 284 111 285 103ZM311 106C311 105 313 97 316 87C318 77 320 68 321 67C321 66 322 65 323 64C325 63 345 56 346 56C348 56 347 62 341 78C332 104 334 102 323 105C318 106 313 107 312 108C312 108 311 107 311 106ZM443 74C442 73 442 15 442 14C443 14 445 13 447 13C450 13 458 10 466 6C474 3 481 0 481 1C482 1 480 10 478 20C475 30 472 45 470 52C469 60 467 66 467 66C466 66 461 68 455 71C442 76 443 75 443 74ZM475 64C475 64 478 52 481 37L487 11L503 5C512 2 519 0 519 1C521 2 505 55 502 59C502 59 497 61 490 62C484 63 478 64 477 65C476 65 475 65 475 64Z',
  ],
  kachi: [
    520,
    295,
    'M28 292C28 290 53 225 68 186C72 175 75 167 75 167C73 167 30 186 15 193C8 196 2 199 1 199C1 198 25 138 26 137C26 136 41 132 59 127C76 122 91 118 92 118C92 117 97 103 102 85C108 68 113 53 114 53C114 52 118 51 122 51C126 50 138 48 147 46C157 45 166 43 166 44C168 45 167 49 156 74C149 89 144 101 144 102C144 103 171 94 195 86C218 78 216 78 220 84C221 87 224 92 227 96L231 102L221 122C208 150 203 160 188 196C163 260 160 265 148 265C143 265 139 262 125 247C114 235 111 231 102 228C97 226 97 226 111 223C117 223 125 221 130 220L139 218L141 213C143 208 168 136 168 135C167 135 157 138 145 142L124 149L108 180C90 219 84 232 82 236C80 241 79 243 73 246C70 248 60 259 49 270C26 295 28 294 28 292ZM258 263C258 261 271 217 281 187C287 168 292 152 292 151C291 151 235 175 220 183C214 186 210 188 209 188C209 187 217 151 219 145C220 142 221 142 262 126C285 117 304 110 304 110C304 109 310 81 310 80C309 80 289 89 263 101C252 106 244 110 243 110C243 109 245 106 247 102C252 92 252 92 245 92C242 92 239 92 239 92C240 88 378 1 383 1C384 1 383 3 382 5C379 10 379 11 384 15C387 17 387 18 387 20C386 25 388 28 395 35L402 42L399 43C396 44 358 60 357 60C357 61 347 94 347 95C347 96 359 92 373 87C403 77 428 69 429 69C429 69 425 75 419 82C413 89 406 98 403 101C398 109 401 108 362 124C348 129 336 134 336 134C336 135 333 141 330 150C307 205 308 203 301 210C297 214 292 221 288 226C273 245 258 264 258 263ZM427 204C427 199 485 90 490 84C491 84 494 84 500 85C505 86 512 87 514 87C517 88 519 89 520 90C520 90 510 105 497 124L475 156L451 180C438 194 427 204 427 204ZM406 136C407 124 408 114 408 113C409 112 433 98 435 98C436 98 437 96 432 121L427 143L417 150C412 155 407 158 406 158C406 158 406 148 406 136ZM439 135C440 124 445 90 445 89C447 88 469 80 470 81C470 81 468 91 465 103L460 124L450 134C445 139 440 143 440 143C439 143 439 140 439 135Z',
  ],
  pon: [
    520,
    297,
    'M323 296C302 290 292 271 300 254C305 244 313 239 330 234C383 222 420 197 456 149C473 126 477 123 490 123C502 123 515 131 518 142C527 165 495 216 452 248C410 280 348 303 323 296ZM154 295C141 292 137 288 134 273C132 265 125 222 120 190C116 160 116 163 113 164C112 164 99 168 85 172C41 186 32 187 19 183C4 179-3 162 2 147C10 127 29 118 84 107C96 104 107 102 107 101C107 101 106 98 105 94C99 74 97 61 101 53C107 40 128 29 147 29C169 29 177 40 177 73C177 83 177 88 178 88C179 88 185 86 193 84L207 81L204 76C191 56 197 29 217 14C242-4 271-4 289 15C314 42 302 84 266 96L260 98L260 105C259 125 245 133 191 145C180 148 180 147 182 159C186 175 192 223 194 242C197 276 193 286 175 293C169 295 157 296 154 295ZM42 292C26 286 21 269 27 246C35 221 50 196 62 189C69 185 86 185 93 189C109 197 110 213 97 249C85 281 74 292 55 293C48 293 44 293 42 292ZM240 251C227 246 218 234 203 204C192 183 192 175 203 165C220 149 242 154 266 178C284 196 288 209 282 227C276 243 253 256 240 251ZM366 172C350 167 309 151 303 147C289 136 289 116 303 100C316 85 333 83 360 94C389 106 404 122 404 138C404 160 386 177 366 172ZM256 63C268 57 270 40 258 34C244 26 226 43 234 56C238 64 248 67 256 63Z',
  ],
  shu: [
    520,
    266,
    'M8 258C11 255 14 252 14 251C14 251 15 250 16 249C17 248 19 244 19 242C19 242 20 241 20 240C22 237 22 236 19 238C16 239 16 238 21 234C25 231 26 229 26 227C26 226 27 225 27 224C28 223 29 222 28 222C28 221 60 197 61 198C62 198 86 181 120 157C144 140 146 138 171 118C216 81 246 58 270 42C277 37 277 37 256 58C235 78 217 98 182 138C139 187 131 194 76 230C56 242 57 242 63 236C66 233 68 230 68 230C67 230 67 230 51 240C45 244 38 249 36 250L32 252L36 247L42 242L37 245C35 246 31 249 28 250C24 253 22 254 24 252C24 251 24 251 23 252C22 252 17 255 12 258L2 264L8 258ZM24 221C28 216 42 207 40 209C38 212 30 218 24 221L20 223L24 221ZM192 189C192 188 194 187 197 185C202 182 203 180 200 181C199 182 202 179 206 175C210 171 213 168 212 168C211 168 211 168 212 166C216 161 216 160 213 161C211 162 209 162 209 162C209 161 217 156 218 156C218 156 220 155 222 153C227 149 250 140 277 132C287 129 290 128 291 127C291 125 294 118 298 109C301 101 304 94 304 93C304 93 291 99 276 106C261 113 247 119 244 120L240 122L242 120C243 118 244 117 244 116C244 116 245 115 246 114C246 113 247 112 247 111C246 111 247 109 247 108C249 106 248 103 246 103C245 104 246 102 248 100C253 94 253 94 249 94C247 95 245 95 245 95C245 94 257 88 258 88C258 89 262 87 266 86C282 78 340 57 341 58C341 59 340 60 338 62C335 67 336 67 344 64C347 63 349 62 350 62C350 62 346 68 342 74C333 88 313 122 314 123C314 123 325 121 336 118C361 111 367 110 366 111C366 112 365 112 364 112C363 112 363 112 364 113C365 114 366 115 365 115C365 116 368 116 373 116L380 115L376 117C373 118 360 123 348 127C336 132 323 136 321 138C319 139 300 146 280 154C259 162 233 172 222 177C192 189 192 189 192 189ZM38 158C43 153 46 150 46 150C45 150 46 148 46 146C47 145 47 143 47 143C46 143 46 142 47 141C48 139 48 139 47 139C45 140 45 139 47 137L49 133L44 136L40 138L46 132C54 124 55 120 48 124C43 127 42 127 46 122C53 115 77 103 108 91C123 85 138 79 150 73C156 71 163 68 166 68C168 67 172 66 174 65C180 62 180 63 172 69C164 76 160 80 164 79C165 78 164 79 162 81C161 82 160 84 160 84C159 85 155 89 149 93C138 100 132 105 135 103C145 98 108 124 82 139C63 150 61 151 66 147C71 143 68 144 56 151C50 155 45 158 44 158C43 158 40 159 36 161L30 165L38 158ZM379 158C380 157 386 149 392 141C411 116 432 84 453 48C463 32 471 22 472 22C472 23 475 22 477 20C480 18 482 17 483 17C483 17 487 15 492 13C497 11 501 9 502 9C503 10 513 5 516 3C526-6 468 68 451 84C441 95 413 124 392 146C384 154 378 160 379 158ZM380 93C380 90 380 81 380 73C381 55 384 41 386 45C386 46 388 45 390 43C392 41 393 40 393 41C393 41 394 41 395 40C396 39 398 38 399 37C400 37 403 36 405 34C407 33 409 32 410 32C410 32 412 30 415 28C417 26 419 25 419 25C419 29 398 75 395 78C394 79 392 82 390 84C388 86 386 89 385 90C384 91 383 93 382 95C379 99 379 99 380 93ZM46 88C57 78 59 76 62 73C63 71 66 69 67 68C69 66 69 66 66 68C62 69 61 69 64 67C66 65 67 62 65 63C63 65 64 62 67 58L70 53L67 54C65 54 62 55 61 55C60 56 61 54 65 52C69 50 72 47 74 46C80 40 154 13 159 15C160 15 160 15 160 14C159 13 159 13 160 14C161 14 167 12 174 9C186 5 189 4 184 7C174 14 168 21 172 21C173 21 171 24 167 28C164 32 162 34 164 34C168 32 160 38 147 45C140 49 132 54 128 57C124 59 115 64 107 69C99 73 90 78 86 80C82 82 80 82 81 82C81 81 82 80 82 80C82 80 83 79 84 78C85 76 82 77 73 82C66 86 60 89 60 89C59 89 60 88 64 81C65 79 64 80 58 82C55 85 49 87 47 89L42 91L46 88ZM412 83C412 82 416 59 418 50C420 41 425 30 426 31C426 32 432 28 433 26C434 25 439 23 451 17C453 16 456 14 457 13C461 10 461 10 448 35C434 60 433 61 425 69C421 73 416 78 415 80C413 84 412 85 412 83Z',
  ],
  zuza: [
    520,
    287,
    'M3 282C6 279 27 251 63 203C78 183 99 155 109 141C119 128 128 115 129 113C130 111 131 110 131 110C130 108 61 142 35 157C28 161 22 164 22 164C22 163 23 161 25 158C31 146 40 118 40 112C40 111 39 109 38 108C38 107 37 106 37 106C37 105 48 101 67 94C82 89 92 85 155 61C177 53 195 46 195 46C195 46 195 52 193 60C192 67 190 79 189 85L188 97L166 126C153 142 143 155 143 156C143 156 148 159 154 162C172 171 213 194 215 196C215 197 213 199 211 202C203 210 189 236 189 241C189 242 189 243 188 243C188 243 152 217 132 201L119 191L101 207C79 226 53 248 52 248C52 248 52 247 53 247C53 246 54 245 54 245C54 244 52 245 26 266C16 275 6 282 4 283L2 285L3 282ZM287 256C297 230 308 203 314 189C326 161 340 127 340 126C339 126 307 137 306 138C306 138 303 147 299 158L293 176L285 183C281 187 274 193 271 197C268 201 266 204 265 204C265 204 270 173 273 154C273 151 273 148 273 148C270 148 223 167 211 173C203 177 202 177 205 171C207 167 217 136 217 134C217 133 216 131 216 130C214 128 214 128 247 119C265 114 280 110 280 110C280 109 281 102 283 93C290 64 289 66 295 63C303 59 336 45 336 45C337 45 334 52 330 61C322 81 316 99 316 100C317 100 325 98 334 95L351 90L356 77C363 57 368 44 370 42C372 39 412 20 413 21C413 22 411 28 408 35C400 52 391 78 391 79C391 80 395 80 407 77C416 75 428 72 434 71L445 68L443 71C417 103 415 105 410 106C407 107 399 109 393 111L381 114L372 136C354 181 351 186 344 194C340 197 333 205 328 212C323 218 311 231 302 242C293 252 286 261 285 261C285 261 286 259 287 256ZM424 202C426 200 436 184 447 166C459 147 472 126 477 119L486 105L493 103C502 100 517 97 518 97C519 97 516 102 512 107C508 112 498 126 489 138C474 159 473 160 458 173C450 180 439 190 435 194C431 197 426 201 425 203L423 204L424 202ZM411 154C411 146 412 136 412 131L412 123L426 115C442 107 443 107 442 110C438 130 431 152 428 153C427 155 422 158 418 162L410 168L411 154ZM442 145C449 108 449 108 454 104C459 101 478 91 479 91C479 91 468 117 462 132C461 134 457 137 452 141C441 149 442 149 442 145ZM193 104C193 103 195 89 198 74C204 36 204 33 207 31C211 28 241 11 242 11C243 11 242 14 240 19C239 23 234 37 229 49C223 68 221 72 218 76C208 88 196 102 194 104L192 106L193 104ZM223 87C223 85 243 31 246 24C247 21 250 19 256 15C270 7 282 1 282 2C281 3 278 11 274 20C270 29 264 42 261 50L256 62L248 68C244 71 237 76 232 81C227 85 223 88 223 87ZM408 70C408 66 425 22 429 18C431 15 457 1 458 2C458 3 453 13 446 26C435 48 434 50 429 54C426 56 420 61 416 65C411 68 408 71 408 70ZM437 63C444 43 455 20 458 18C462 14 488 0 489 1C489 2 470 37 465 44C464 45 458 50 451 54C436 66 436 66 437 63Z',
  ],
};

const WORD_ALIASES: Record<SakugaWordInput, SakugaWordKey> = {
  don: 'don',
  kachi: 'kachi',
  shu: 'shu',
  pon: 'pon',
  zuza: 'zuza',
  gogo: 'gogo',
  'ドン': 'don',
  'カチッ': 'kachi',
  'シュッ': 'shu',
  'ポン': 'pon',
  'ズザッ': 'zuza',
  'ゴゴゴゴ': 'gogo',
};

export function normalizeWordKey(name: SakugaWordInput): SakugaWordKey | null {
  return WORD_ALIASES[name] ?? null;
}

interface ParsedWordShape {
  w: number;
  h: number;
  p: Path2D;
}

const wordShapes: Partial<Record<SakugaWordKey, ParsedWordShape>> = {};
const bakedWords = new Map<string, HTMLCanvasElement>();
const MAX_BAKED_CACHE = 24;

function getWordShape(key: SakugaWordKey): ParsedWordShape | null {
  if (!isBrowser || typeof Path2D === 'undefined') return null;
  const cached = wordShapes[key];
  if (cached) return cached;
  const raw = words[key];
  if (!raw) return null;
  const parsed: ParsedWordShape = { w: raw[0], h: raw[1], p: new Path2D(raw[2]) };
  wordShapes[key] = parsed;
  return parsed;
}

function bakeWord(
  key: SakugaWordKey,
  fc: string,
  oc: string,
  dots: boolean
): HTMLCanvasElement | null {
  const s = getWordShape(key);
  if (!s) return null;
  const cacheKey = `${key}|${fc}|${oc}|${dots ? '1' : '0'}`;
  const existing = bakedWords.get(cacheKey);
  if (existing) return existing;

  const pad = 24;
  const e = s.w * 0.035;
  const c = document.createElement('canvas');
  c.width = s.w + pad * 2;
  c.height = s.h + pad * 2;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.translate(pad, pad);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = oc;
  ctx.fillStyle = oc;
  ctx.lineWidth = e * 2;
  ctx.stroke(s.p);
  ctx.fill(s.p);

  if (dots) {
    const tile = document.createElement('canvas');
    tile.width = 22;
    tile.height = 44;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.fillStyle = fc || '#ffffff';
      tctx.fillRect(0, 0, 22, 44);
      tctx.fillStyle = oc;
      tctx.beginPath();
      for (const [px, py] of [
        [0, 0],
        [22, 0],
        [0, 44],
        [22, 44],
        [11, 22],
      ]) {
        tctx.moveTo(px + 5.2, py);
        tctx.arc(px, py, 5.2, 0, TAU);
      }
      tctx.fill();
      const pattern = ctx.createPattern(tile, 'repeat');
      ctx.fillStyle = pattern ?? fc;
    } else {
      ctx.fillStyle = fc;
    }
  } else {
    ctx.fillStyle = fc;
  }

  ctx.fill(s.p);

  if (bakedWords.size >= MAX_BAKED_CACHE) {
    const firstKey = bakedWords.keys().next().value;
    if (firstKey !== undefined) {
      const evicted = bakedWords.get(firstKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
      bakedWords.delete(firstKey);
    }
  }
  bakedWords.set(cacheKey, c);
  return c;
}

export interface SfxStyleOptions {
  col?: string;
  edge?: string;
  dots?: boolean;
}

/** Hollow lettering style: flat light fill with an ink edge. */
export function hollow(palette?: Partial<SakugaPalette>): SfxStyleOptions {
  const pal = resolvePalette(palette);
  return { col: pal.fill, edge: pal.ink };
}

/** Screentone dotted lettering style: ink halftone dots over light paper fill. */
export function dotted(palette?: Partial<SakugaPalette>): SfxStyleOptions {
  const pal = resolvePalette(palette);
  return { dots: true, col: pal.fill, edge: pal.ink };
}

export interface SfxOptions extends BaseEffectOptions, SfxStyleOptions {
  size?: number;
  rot?: number;
  life?: number;
}

/**
 * Renders one traced manga sound-effect word that springs in slightly oversized,
 * shivers subtly while held, and exits by shrinking to zero.
 */
export function sfx(
  name: SakugaWordInput,
  x: number,
  y: number,
  opts: SfxOptions = {}
): EffectHandle | null {
  const key = normalizeWordKey(name);
  if (!key || !isBrowser) return null;
  const { size = 64, rot = -0.14, life = 0.95, col, edge, dots = false, layer, palette } = opts;
  const pal = resolvePalette(palette);
  const baked = bakeWord(key, col ?? pal.sfx[0], edge ?? pal.sfx[1], Boolean(dots));
  if (!baked) return null;

  const spring = new Spring(0.2, 520, 17);
  spring.to = 1;
  let lastT = 0;
  const k0 = size / words[key][0];

  return addEffect(
    life,
    (k, t) => {
      const g = activeCtx;
      if (!g) return;
      const sc = spring.step(t - lastT) * (1 - inn(clamp((k - 0.86) / 0.14))) * k0;
      lastT = t;
      if (sc <= 0.002) return;
      g.translate(x + Math.sin(t * 31) * 0.8, y + Math.cos(t * 27) * 0.8);
      g.rotate(rot + Math.sin(t * 6) * 0.03);
      g.drawImage(
        baked,
        (-baked.width / 2) * sc,
        (-baked.height / 2) * sc,
        baked.width * sc,
        baked.height * sc
      );
    },
    layer
  );
}

/** Paint a traced word onto its own offscreen canvas. */
export function paint(
  name: SakugaWordInput,
  opts: SfxStyleOptions & { palette?: Partial<SakugaPalette> } = {}
): HTMLCanvasElement | null {
  const key = normalizeWordKey(name);
  if (!key || !isBrowser) return null;
  const pal = resolvePalette(opts.palette);
  return bakeWord(key, opts.col ?? pal.sfx[0], opts.edge ?? pal.sfx[1], Boolean(opts.dots));
}

// ───────── DOM coordinate & spring press helpers ─────────

export interface ElementPoint {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Compute a point on an element in page coordinates (`scrollX`, `scrollY` included). */
export function at(el: Element, fx = 0.5, fy = 0.5): ElementPoint {
  const b = el.getBoundingClientRect();
  return {
    x: b.left + (isBrowser ? window.scrollX : 0) + b.width * fx,
    y: b.top + (isBrowser ? window.scrollY : 0) + b.height * fy,
    w: b.width,
    h: b.height,
  };
}

export interface SquashyOptions {
  /** Target vertical scale while held down (default `0.82`). */
  low?: number;
  /** Press spring stiffness (default `520`). */
  k?: number;
  /** Press spring damping (default `15`). */
  d?: number;
  /** Horizontal volume-preservation expansion factor (default `0.55`). */
  wide?: number;
  /** Optional pop spring stiffness (default `300`). */
  popK?: number;
  /** Optional pop spring damping (default `12`). */
  popD?: number;
  /** Optional tilt spring stiffness (default `260`). */
  tiltK?: number;
  /** Optional tilt spring damping (default `10`). */
  tiltD?: number;
  /**
   * When true, automatically subscribes to the shared clock on interaction
   * and unsubscribes as soon as all springs settle (zero idle CPU).
   */
  autoTick?: boolean;
  /** Optional dynamic guard to suppress spring motion (e.g. disabled prop). */
  isDisabled?: () => boolean;
}

export interface SquashyController {
  s: Spring;
  pop: Spring;
  tilt: Spring;
  step: (dt: number) => void;
  press: () => void;
  release: () => void;
  kick: (impulse?: { popVel?: number; tiltDeg?: number; squashTo?: number }) => void;
  updateConfig: (next: Partial<Pick<SquashyOptions, 'low' | 'k' | 'd' | 'wide'>>) => void;
  isSettled: () => boolean;
  destroy: () => void;
}

/**
 * Volume-preserving spring squash while held + overshoot on release.
 * Plain at rest: clears `el.style.transform` completely once settled.
 */
export function squashy(el: HTMLElement, opts: SquashyOptions = {}): SquashyController {
  let low = opts.low ?? 0.82;
  let wide = opts.wide ?? 0.55;
  const autoTick = opts.autoTick ?? false;
  const isDisabled = opts.isDisabled;

  const s = new Spring(1, opts.k ?? 520, opts.d ?? 15);
  const pop = new Spring(1, opts.popK ?? 300, opts.popD ?? 12);
  const tilt = new Spring(0, opts.tiltK ?? 260, opts.tiltD ?? 10);

  let unsubFrame: (() => void) | null = null;
  let destroyed = false;
  let pressed = false;

  const checkDisabled = (): boolean => {
    if (destroyed || isReducedMotion()) return true;
    if (isDisabled?.()) return true;
    if ('disabled' in el && (el as HTMLButtonElement).disabled) return true;
    return false;
  };

  const isSettled = (): boolean =>
    s.isSettled(0.001, 0.01) && pop.isSettled(0.001, 0.01) && tilt.isSettled(0.02, 0.05);

  const ensureTicking = (): void => {
    if (!autoTick || unsubFrame || destroyed) return;
    unsubFrame = addFrameListener((dt) => {
      step(dt);
      if (isSettled()) {
        unsubFrame?.();
        unsubFrame = null;
      }
    });
  };

  const step = (dt: number): void => {
    if (destroyed) return;
    if (isReducedMotion()) {
      s.x = s.to = 1;
      s.v = 0;
      pop.x = pop.to = 1;
      pop.v = 0;
      tilt.x = tilt.to = 0;
      tilt.v = 0;
      if (el.style.transform) el.style.transform = '';
      return;
    }

    const y = s.step(dt);
    const p = pop.step(dt);
    const r = tilt.step(dt);
    const still =
      Math.abs(y - 1) < 0.001 &&
      Math.abs(s.v) < 0.01 &&
      Math.abs(p - 1) < 0.001 &&
      Math.abs(pop.v) < 0.01 &&
      Math.abs(r) < 0.02 &&
      Math.abs(tilt.v) < 0.05;

    if (still) {
      if (el.style.transform) el.style.transform = '';
    } else {
      const sx = (1 + (1 - y) * wide) * p;
      const sy = y * p;
      el.style.transform =
        Math.abs(r) < 0.01
          ? `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
          : `rotate(${r.toFixed(3)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    }
  };

  const press = (): void => {
    if (checkDisabled()) return;
    pressed = true;
    s.to = low;
    ensureTicking();
  };

  const release = (): void => {
    if (destroyed) return;
    pressed = false;
    s.to = 1;
    if (!isReducedMotion()) ensureTicking();
  };

  const kick = (impulse: { popVel?: number; tiltDeg?: number; squashTo?: number } = {}): void => {
    if (checkDisabled()) return;
    if (impulse.squashTo !== undefined) {
      s.x = impulse.squashTo;
      s.to = 1;
    }
    if (impulse.popVel !== undefined) {
      pop.v += impulse.popVel;
      pop.to = 1;
    }
    if (impulse.tiltDeg !== undefined && impulse.tiltDeg !== 0) {
      tilt.v += impulse.tiltDeg * 14;
      tilt.to = 0;
    }
    ensureTicking();
  };

  const updateConfig = (next: Partial<Pick<SquashyOptions, 'low' | 'k' | 'd' | 'wide'>>): void => {
    if (next.low !== undefined) {
      low = next.low;
      if (pressed) s.to = low;
    }
    if (next.wide !== undefined) wide = next.wide;
    if (next.k !== undefined) s.k = next.k;
    if (next.d !== undefined) s.d = next.d;
  };

  const resetForReducedMotion = (): void => {
    pressed = false;
    s.x = s.to = 1;
    s.v = 0;
    pop.x = pop.to = 1;
    pop.v = 0;
    tilt.x = tilt.to = 0;
    tilt.v = 0;
    unsubFrame?.();
    unsubFrame = null;
    if (el.style.transform) el.style.transform = '';
  };

  initBrowserHooks();
  reducedMotionListeners.add(resetForReducedMotion);

  const onPointerDown = () => press();
  const onRelease = () => release();

  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointerup', onRelease);
  el.addEventListener('pointerleave', onRelease);
  el.addEventListener('pointercancel', onRelease);
  el.addEventListener('blur', onRelease);

  const destroy = (): void => {
    destroyed = true;
    reducedMotionListeners.delete(resetForReducedMotion);
    unsubFrame?.();
    unsubFrame = null;
    el.removeEventListener('pointerdown', onPointerDown);
    el.removeEventListener('pointerup', onRelease);
    el.removeEventListener('pointerleave', onRelease);
    el.removeEventListener('pointercancel', onRelease);
    el.removeEventListener('blur', onRelease);
    if (el.style.transform) el.style.transform = '';
  };

  return { s, pop, tilt, step, press, release, kick, updateConfig, isSettled, destroy };
}

// ───────── Window runtime bridge (enables deterministic inspection with look.mjs) ─────────

export interface SakugaRuntimeApi {
  readonly version: number;
  paused: boolean;
  readonly P: SakugaPalette;
  readonly calm: boolean;
  readonly now: number;
  readonly TAU: number;
  clamp: typeof clamp;
  lerp: typeof lerp;
  rnd: typeof rnd;
  Spring: typeof Spring;
  advance: typeof advance;
  later: typeof later;
  persist: typeof persist;
  clearAllEffects: typeof clearAllEffects;
  setPalette: typeof setPalette;
  blob: typeof blob;
  shape: typeof shape;
  puff: typeof puff;
  burst: typeof burst;
  shards: typeof shards;
  ring: typeof ring;
  splash: typeof splash;
  slash: typeof slash;
  lines: typeof lines;
  ticks: typeof ticks;
  donut: typeof donut;
  wob: typeof wob;
  kira: typeof kira;
  sfx: typeof sfx;
  hollow: typeof hollow;
  dotted: typeof dotted;
  at: typeof at;
  squashy: typeof squashy;
  words: typeof words;
  paint: typeof paint;
}

declare global {
  interface Window {
    SakugaFX?: SakugaRuntimeApi;
  }
}

export const sakugaRuntime: SakugaRuntimeApi = {
  version: 1,
  get paused() {
    return paused;
  },
  set paused(val: boolean) {
    setPaused(val);
  },
  get P() {
    return P;
  },
  get calm() {
    return isReducedMotion();
  },
  get now() {
    return clockNow;
  },
  TAU,
  clamp,
  lerp,
  rnd,
  Spring,
  advance,
  later,
  persist,
  clearAllEffects,
  setPalette,
  blob,
  shape,
  puff,
  burst,
  shards,
  ring,
  splash,
  slash,
  lines,
  ticks,
  donut,
  wob,
  kira,
  sfx,
  hollow,
  dotted,
  at,
  squashy,
  words,
  paint,
};

if (isBrowser && !window.SakugaFX) {
  window.SakugaFX = sakugaRuntime;
}
