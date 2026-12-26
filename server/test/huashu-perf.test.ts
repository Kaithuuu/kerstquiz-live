import { describe, expect, it } from 'vitest';
import {
  createStarryImpastoStrokeBatcher,
  getFiligreeCornerRects,
  getGoldMoteSpecs,
  getHearthEmberSpecs,
  getSnowflakeSpecs,
} from '../../client/src/vfx/huashu/painterlyLib';

describe('Huashu painterly hot-loop caches & corner sweep bounds', () => {
  it('caches deterministic snowflake, gold mote, and hearth ember specs', () => {
    const s1 = getSnowflakeSpecs(64, 409);
    const s2 = getSnowflakeSpecs(64, 409);
    expect(s1).toBe(s2);
    expect(s1).toHaveLength(64);

    const m1 = getGoldMoteSpecs(44, 'celebration');
    const m2 = getGoldMoteSpecs(44, 'celebration');
    expect(m1).toBe(m2);
    expect(m1).toHaveLength(44);

    const e1 = getHearthEmberSpecs(48);
    const e2 = getHearthEmberSpecs(48);
    expect(e1).toBe(e2);
    expect(e1).toHaveLength(48);
  });

  it('computes 4 bounded filigree corner rects covering <35% of 16:9 canvas area', () => {
    const w = 1440;
    const h = 810;
    const rects = getFiligreeCornerRects(w, h);
    expect(rects).toHaveLength(4);

    let area = 0;
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(w);
      expect(r.y + r.h).toBeLessThanOrEqual(h);
      expect(r.w).toBeGreaterThan(0);
      expect(r.h).toBeGreaterThan(0);
      area += r.w * r.h;
    }

    // Combined area must be well below full-frame overdraw
    expect(area / (w * h)).toBeLessThan(0.35);

    // Must cover all 4 corner origins (0,0), (w-1,0), (0,h-1), (w-1,h-1)
    const contains = (px: number, py: number) =>
      rects.some((r) => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
    expect(contains(10, 10)).toBe(true);
    expect(contains(w - 10, 10)).toBe(true);
    expect(contains(10, h - 10)).toBe(true);
    expect(contains(w - 10, h - 10)).toBe(true);
  });

  it('chunks Starry Impasto sample generation deterministically across bounded slices', () => {
    const batcher = createStarryImpastoStrokeBatcher(640, 360, 'tv', 1889);
    expect(batcher.total).toBeGreaterThan(500);
    let slices = 0;
    let processed = 0;
    while (!batcher.done) {
      processed += batcher.nextSlice(200).length;
      slices++;
    }
    expect(slices).toBeGreaterThan(2);
    expect(processed).toBe(batcher.total);
  });
});
