export interface PixelFrame {
  w: number;
  h: number;
  ox: number;
  oy: number;
  color: Uint32Array;
  light: Uint32Array;
}

export interface PixelFxMeta {
  name?: string;
  desc?: string;
  tags?: string[];
  size: [number, number];
  origin: [number, number];
  duration: number;
  loop?: boolean;
  fps?: number;
  bg?: string;
  actor?: number;
  options?: Record<string, unknown>;
}

export interface PixelActHit {
  t: number;
  stop?: number;
  shake?: number;
  amp?: number;
  push?: number;
  straw?: number;
  flash?: number;
  skin?: string | null;
  shiver?: number;
  at?: number;
  target?: boolean;
}

export interface PixelActDef {
  target?: { x?: number };
  targets?: Array<{ x?: number }>;
  poses?: Array<[number, Record<string, unknown>, string?]>;
  hits?: PixelActHit[];
  dust?: Array<Record<string, unknown>>;
  onBody?: boolean;
  follow?: number;
  ghost?: string;
}

export interface PixelFxModule {
  meta: PixelFxMeta;
  act?: PixelActDef;
  create?: (opts: Record<string, unknown>) => {
    update?: (dt: number, opts?: Record<string, unknown>) => void;
    draw: (p: unknown, t?: number, opts?: Record<string, unknown>) => void;
    drawBack?: (p: unknown, t?: number, opts?: Record<string, unknown>) => void;
  };
  draw?: (p: unknown, t: number, opts: Record<string, unknown>) => void;
  drawBack?: (p: unknown, t: number, opts: Record<string, unknown>) => void;
  actorAlpha?: (t: number, opts: Record<string, unknown>) => number;
}

export interface PixelFxOptions {
  x?: number;
  y?: number;
  flip?: boolean;
  angle?: number;
  seed?: number;
  palette?: readonly string[] | string[];
  light?: number;
  actor?: unknown;
  [key: string]: unknown;
}

export interface PixelFxInstance {
  meta: PixelFxMeta;
  options: Record<string, unknown>;
  readonly t: number;
  update(dt: number): void;
  draw(frame: PixelFrame, layer?: 'back' | 'front'): void;
  stop(): void;
  done(): boolean;
}

export interface PixelActDrawOptions {
  body?: boolean;
  target?: boolean;
}

export interface PixelActInstance {
  fx: PixelFxInstance;
  meta: PixelFxMeta;
  act: PixelActDef;
  targets: unknown[];
  readonly t: number;
  readonly shake: [number, number];
  readonly frozen: boolean;
  readonly pose: Record<string, unknown> | null;
  onHit?: (hit: PixelActHit) => void;
  update(dt: number): void;
  draw(frame: PixelFrame, options?: PixelActDrawOptions): void;
  stop(): void;
  done(): boolean;
}

export interface PixelActBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PixelActTiming {
  windup: number;
  recovery: number;
  onBody: boolean;
  targets: number[];
  hits: Array<{
    t: number;
    freeze: number;
    shake: number;
    amp: number;
    push: number;
    skin?: string | null;
    at?: number;
  }>;
  poses: Array<{ t: number; how: string; pose: Record<string, unknown> }>;
}

export declare const PAL: Record<string, readonly string[]>;
export declare const RAMP: Record<string, number[]>;
export declare const WHITE: number;
export declare const BLACK: number;
export declare const INK: number;
export declare const PATCH: number;

export declare function hex(h: string | number): number;
export declare function toHex(c: number): string;
export declare function fit(r: readonly (string | number)[], n: number): number[];
export declare function createFrame(w: number, h: number, ox?: number, oy?: number): PixelFrame;
export declare function clearFrame(f: PixelFrame): PixelFrame;
export declare function createFx(mod: PixelFxModule, o?: PixelFxOptions): PixelFxInstance;
export declare function createAct(mod: PixelFxModule, o?: PixelFxOptions): PixelActInstance;
export declare function composite(
  f: PixelFrame,
  out: Uint8ClampedArray,
  bg?: number | Uint32Array | null,
  lightK?: number
): Uint8ClampedArray;
export declare function actSpan(mod: PixelFxModule): { from: number; to: number };
export declare function actBounds(mod: PixelFxModule): PixelActBounds;
export declare function actTiming(mod: PixelFxModule): PixelActTiming | null;
