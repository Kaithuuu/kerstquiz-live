import { describe, expect, it } from 'vitest';
import {
  clearFrame,
  composite,
  createFrame,
  painterFor,
} from '../../client/src/vfx/pixelfx/engine/core/index.js';

function referenceComposite(
  f: { w: number; h: number; color: Uint32Array; light: Uint32Array },
  out: Uint8ClampedArray,
  bg: number | Uint32Array | null = null,
  lightK = 1
) {
  const n = f.w * f.h;
  const C = f.color;
  const L = f.light;
  const flat = typeof bg === 'number';
  for (let i = 0; i < n; i++) {
    const c = C[i];
    const l = L[i] & 0xffffff;
    let r: number;
    let g: number;
    let b: number;
    let a: number;
    const ca = c >>> 24;
    if (ca === 255) {
      r = c & 255;
      g = (c >>> 8) & 255;
      b = (c >>> 16) & 255;
      a = 255;
    } else if (bg === null) {
      r = c & 255;
      g = (c >>> 8) & 255;
      b = (c >>> 16) & 255;
      a = ca;
    } else {
      const k = flat ? bg : bg[i];
      const frac = ca / 255;
      r = (c & 255) * frac + (k & 255) * (1 - frac);
      g = ((c >>> 8) & 255) * frac + ((k >>> 8) & 255) * (1 - frac);
      b = ((c >>> 16) & 255) * frac + ((k >>> 16) & 255) * (1 - frac);
      a = 255;
    }
    if (l) {
      const lr = (l & 255) * lightK;
      const lg = ((l >>> 8) & 255) * lightK;
      const lb = ((l >>> 16) & 255) * lightK;
      if (a < 255) {
        const pa = a / 255;
        const pr = r * pa + lr;
        const pg = g * pa + lg;
        const pb = b * pa + lb;
        const na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
        if (na > 0) {
          r = Math.min(255, pr / na);
          g = Math.min(255, pg / na);
          b = Math.min(255, pb / na);
          a = na * 255;
        }
      } else {
        r = Math.min(255, r + lr);
        g = Math.min(255, g + lg);
        b = Math.min(255, b + lb);
      }
    }
    const j = i * 4;
    out[j] = r;
    out[j + 1] = g;
    out[j + 2] = b;
    out[j + 3] = a;
  }
  return out;
}

function paintSampleScene(w: number, h: number) {
  const frame = createFrame(w, h);
  clearFrame(frame);
  const p = painterFor(frame);
  p.place(w / 2, h / 2);
  // Opaque pixels
  p.rect(-10, -8, 12, 10, 0xff3388ee, 1);
  // Translucent blended pixels
  p.blendPx(12, 12, 0xff22cc66, 0.5);
  p.blendPx(13, 12, 0xffee44aa, 0.25);
  // Additive light overlapping opaque, translucent, and empty pixels
  p.glow(-4, -2, 11, 0xff44aaff, 0.9);
  p.glow(16, 12, 9, 0xffffdd66, 0.65);
  return frame;
}

describe('PixelFX core renderer parity', () => {
  it('composite matches reference byte-for-byte over transparent bg', () => {
    const frame = paintSampleScene(64, 48);
    const actual = new Uint8ClampedArray(64 * 48 * 4);
    const expected = new Uint8ClampedArray(64 * 48 * 4);

    // Pre-fill actual with non-zero garbage to verify empty pixels are cleared
    actual.fill(177);
    expected.fill(177);

    composite(frame, actual, null, 0.85);
    referenceComposite(frame, expected, null, 0.85);

    expect(Array.from(actual)).toEqual(Array.from(expected));
  });

  it('composite matches reference byte-for-byte over solid and Uint32Array bg', () => {
    const frame = paintSampleScene(48, 36);
    const n = 48 * 36;
    const actualSolid = new Uint8ClampedArray(n * 4);
    const expectedSolid = new Uint8ClampedArray(n * 4);
    composite(frame, actualSolid, 0xff112233, 1.1);
    referenceComposite(frame, expectedSolid, 0xff112233, 1.1);
    expect(Array.from(actualSolid)).toEqual(Array.from(expectedSolid));

    const bgArr = new Uint32Array(n);
    for (let i = 0; i < n; i++) bgArr[i] = (0xff << 24) | ((i * 7) & 0xffffff);
    const actualArr = new Uint8ClampedArray(n * 4);
    const expectedArr = new Uint8ClampedArray(n * 4);
    composite(frame, actualArr, bgArr, 0.75);
    referenceComposite(frame, expectedArr, bgArr, 0.75);
    expect(Array.from(actualArr)).toEqual(Array.from(expectedArr));
  });

  it('Painter.glow clips cleanly at frame bounds with non-zero ox/oy', () => {
    const frame = createFrame(40, 30, -3, 2);
    clearFrame(frame);
    const p = painterFor(frame);
    p.place(0, 0);
    // Glow partially outside top-left and bottom-right bounds
    p.glow(-5, 1, 10, 0xff44aaee, 0.8);
    p.glow(38, 33, 12, 0xffffffff, 1.0);

    // Top-left visible corner (world -3, 2 -> buffer 0,0) should receive light
    expect(frame.light[0]).toBeGreaterThan(0);
    // Right edge of row 0 must NOT receive wrapped light from top-left glow
    expect(frame.light[39]).toBe(0);
    // Bottom-right visible corner (buffer 39,29) should receive light
    expect(frame.light[29 * 40 + 39]).toBeGreaterThan(0);
    // Left edge of bottom row must NOT receive wrapped light
    expect(frame.light[29 * 40]).toBe(0);
  });
});
