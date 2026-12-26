import { describe, expect, it, vi } from 'vitest';
import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  fit,
  P,
  painterFor,
} from '../../client/src/vfx/pixelfx/engine/core/index.js';
import { burn, hotFirst, noiseFor } from '../../client/src/vfx/pixelfx/engine/fx/fire/_lib.js';
import { Ghosts } from '../../client/src/vfx/pixelfx/engine/fx/scifi/_lib.js';
import { EFFECT_MODULES } from '../../client/src/vfx/pixelfx/engine/registry.js';

describe('PixelFX periodic loop caching & immutability', () => {
  it('Ghosts.at(t) wraps seamlessly and caches 30fps slots without re-simulating', () => {
    const g = new Ghosts(2.4, { box: [-46, -90, 46, 10] });
    for (let i = 0; i < 30; i++) {
      g.add((i / 30) * 2.4, P.MOTE, i - 15, -3, 2, -45, 0.9, '#ffffff', 1);
    }

    const stateSpy = vi.spyOn(g, 'state');

    const first = g.at(0);
    const firstListRef = first.list;
    const firstCount = firstListRef.length;
    const callsOnCold = stateSpy.mock.calls.length;
    expect(callsOnCold).toBeGreaterThan(0);

    // Repeating at wrapped t = 2.4 (exact period) must hit cached slot with 0 new state() calls
    const wrapped = g.at(2.4);
    expect(wrapped.list).toBe(firstListRef);
    expect(wrapped.list.length).toBe(firstCount);
    expect(stateSpy.mock.calls.length).toBe(callsOnCold);

    // Adding a new particle invalidates cached slots
    g.add(0.0, P.STAR, 0, -5, 0, -30, 1.0, '#ffffff', 2);
    const afterAdd = g.at(0);
    expect(afterAdd.list).not.toBe(firstListRef);
    expect(stateSpy.mock.calls.length).toBeGreaterThan(callsOnCold);
  });

  it('pub_arcade and pub_tavern ambient loops render non-zero frames across 2 full cycles', () => {
    const frame = createFrame(320, 180);
    const out = new Uint8ClampedArray(320 * 180 * 4);

    const arcade = [
      createFx(EFFECT_MODULES['weather/chalk-motes'], { x: 160, y: 174, seed: 23 }),
      createFx(EFFECT_MODULES['scifi/teleporter-pad'], { x: 34, y: 174, seed: 5 }),
      createFx(EFFECT_MODULES['scifi/teleporter-pad'], { x: 286, y: 174, seed: 14 }),
      createFx(EFFECT_MODULES['scifi/energy-core'], { x: 26, y: 79, seed: 3 }),
      createFx(EFFECT_MODULES['scifi/energy-core'], { x: 294, y: 79, flip: true, seed: 11 }),
    ];

    const tavern = [
      createFx(EFFECT_MODULES['fire/tavern-hearth'], { x: 160, y: 174, seed: 11 }),
      createFx(EFFECT_MODULES['fire/torch'], { x: 20, y: 100, seed: 4 }),
      createFx(EFFECT_MODULES['fire/torch'], { x: 300, y: 100, flip: true, seed: 19 }),
    ];

    let nonZeroArcade = 0;
    for (let f = 0; f < 10; f++) {
      clearFrame(frame);
      for (const fx of arcade) {
        fx.update(1 / 30);
        fx.draw(frame);
      }
      composite(frame, out, null, 1);
      if (out.some((v) => v > 0)) nonZeroArcade++;
    }
    expect(nonZeroArcade).toBe(10);

    let nonZeroTavern = 0;
    for (let f = 0; f < 10; f++) {
      clearFrame(frame);
      for (const fx of tavern) {
        fx.update(1 / 30);
        fx.draw(frame);
      }
      composite(frame, out, null, 1);
      if (out.some((v) => v > 0)) nonZeroTavern++;
    }
    expect(nonZeroTavern).toBe(10);
  });

  it('burn() cache key distinguishes different tongue geometries and middle palette stops', () => {
    const D = 2;
    const NL = noiseFor(D);
    const H1 = hotFirst(
      fit(['#4a1712', '#8a1f17', '#c9281f', '#f2561d', '#ff8a2a', '#ffc23d', '#ffe26b', '#fff3a6', '#ffffff'], 9)
    );
    const H2 = hotFirst(
      fit(['#4a1712', '#103080', '#2050c0', '#3080ff', '#50b0ff', '#80d0ff', '#ffe26b', '#fff3a6', '#ffffff'], 9)
    );

    const renderWith = (T: number[][], H: number[]) => {
      const f = createFrame(64, 64);
      clearFrame(f);
      const p = painterFor(f);
      p.place(32, 56);
      burn(p, 0.4, T, { H, D, NL, S: 4, height: 18, spread: 4 });
      return Array.from(f.color);
    };

    const a = renderWith([[0, 0, 1, 2, 0]], H1);
    const b = renderWith([[12, 0, 1, 2, 0]], H1);
    const c = renderWith([[0, 0, 1, 2, 0]], H2);

    expect(a).not.toEqual(b);
    expect(a).not.toEqual(c);
  });
});
