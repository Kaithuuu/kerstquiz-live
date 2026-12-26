import React, { useEffect, useRef, useState } from 'react';
import {
  clearFrame,
  composite,
  createAct,
  createFrame,
  createFx,
  type PixelActInstance,
  type PixelFxInstance,
} from './engine/core/index.js';
import { shouldReduceMotion } from '../../lib/motion';
import { EFFECT_MODULES } from './engine/registry.js';
import { getThemePalettes } from './palettes';
import type {
  PixelFxShowcasePreset,
  PixelFxShowcaseProps,
  PixelFxThemeVariant,
} from './types';

interface ShowcaseSceneConfig {
  defaultSize: [number, number];
  /** Representative timestamp for prefers-reduced-motion hero still frame. */
  stillTime: number;
  /** Pause in seconds before looping a one-shot or character act. */
  loopGap: number;
  build: (w: number, h: number, variant: PixelFxThemeVariant, flip: boolean, seed: number) => ShowcaseActor[];
}

interface ShowcaseActor {
  mode: 'fx' | 'act';
  fx?: PixelFxInstance;
  act?: PixelActInstance;
  showBody?: boolean;
  showTarget?: boolean;
}

function getShowcaseConfig(
  preset: PixelFxShowcasePreset,
  showTarget: boolean
): ShowcaseSceneConfig {
  switch (preset) {
    case 'pub_tavern':
      return {
        defaultSize: [148, 92],
        stillTime: 0.45,
        loopGap: 0,
        build: (w, h, _v, _flip, seed) => {
          const pal = getThemePalettes('pub_tavern');
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['fire/tavern-hearth'], {
                x: Math.round(w * 0.5),
                y: h - 4,
                palette: pal.ambientPrimary,
                density: 0.9,
                light: 0.95,
                seed,
              }),
            },
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['fire/torch'], {
                x: 24,
                y: Math.round(h * 0.72),
                palette: pal.ambientPrimary,
                light: 0.95,
                seed: seed + 3,
              }),
            },
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['fire/torch'], {
                x: w - 24,
                y: Math.round(h * 0.72),
                flip: true,
                palette: pal.ambientPrimary,
                light: 0.95,
                seed: seed + 11,
              }),
            },
          ];
        },
      };

    case 'pub_arcade':
      return {
        defaultSize: [148, 92],
        stillTime: 0.35,
        loopGap: 0,
        build: (w, h, _v, _flip, seed) => {
          const pal = getThemePalettes('pub_arcade');
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['scifi/teleporter-pad'], {
                x: Math.round(w * 0.28),
                y: h - 4,
                palette: pal.ambientPrimary,
                light: 0.92,
                seed,
              }),
            },
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['scifi/energy-core'], {
                x: Math.round(w * 0.7),
                y: h - 6,
                palette: pal.ambientAccent,
                light: 0.92,
                seed: seed + 5,
              }),
            },
          ];
        },
      };

    case 'pub_chalkboard':
      return {
        defaultSize: [148, 92],
        stillTime: 0.5,
        loopGap: 0,
        build: (w, h, _v, _flip, seed) => {
          const pal = getThemePalettes('pub_chalkboard');
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['weather/chalk-motes'], {
                x: Math.round(w * 0.5),
                y: h - 4,
                palette: pal.ambientPrimary,
                density: 0.85,
                light: 0.86,
                seed,
              }),
            },
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['fire/candle'], {
                x: Math.round(w * 0.5),
                y: h - 4,
                palette: pal.ambientAccent,
                light: 0.9,
                seed: seed + 4,
              }),
            },
          ];
        },
      };

    case 'torch':
      return {
        defaultSize: [72, 112],
        stillTime: 0.4,
        loopGap: 0,
        build: (w, h, variant, flip, seed) => {
          const pal = getThemePalettes(variant);
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['fire/torch'], {
                x: Math.round(w * 0.5),
                y: Math.round(h * 0.78),
                flip,
                palette: pal.ambientPrimary,
                light: 1,
                seed,
              }),
            },
          ];
        },
      };

    case 'candle':
      return {
        defaultSize: [56, 76],
        stillTime: 0.4,
        loopGap: 0,
        build: (w, h, variant, flip, seed) => {
          const pal = getThemePalettes(variant);
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['fire/candle'], {
                x: Math.round(w * 0.5),
                y: h - 6,
                flip,
                palette: pal.ambientAccent,
                light: 0.95,
                seed,
              }),
            },
          ];
        },
      };

    case 'energy_core':
      return {
        defaultSize: [112, 100],
        stillTime: 0.25,
        loopGap: 0,
        build: (w, h, variant, flip, seed) => {
          const pal = getThemePalettes(variant);
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['scifi/energy-core'], {
                x: Math.round(w * 0.5),
                y: h - 8,
                flip,
                palette: pal.ambientPrimary,
                light: 1,
                seed,
              }),
            },
          ];
        },
      };

    case 'jackpot':
      return {
        defaultSize: [200, 148],
        stillTime: 0.28,
        loopGap: 0.75,
        build: (w, h, variant, _flip, seed) => {
          const pal = getThemePalettes(variant);
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['ui/arcade-jackpot'], {
                x: Math.round(w * 0.5),
                y: h - 14,
                palette: pal.ambientPrimary,
                accent: pal.reward,
                count: 10,
                light: 1,
                seed,
              }),
            },
          ];
        },
      };

    case 'duel_slash':
      return {
        defaultSize: [168, 108],
        stillTime: 0.62,
        loopGap: 0.65,
        build: (w, h, variant, flip, seed) => {
          const pal = getThemePalettes(variant);
          return [
            {
              mode: 'act',
              showBody: true,
              showTarget,
              act: createAct(EFFECT_MODULES['melee/double-slash'], {
                x: flip ? Math.round(w * 0.72) : Math.round(w * 0.28),
                y: h - 14,
                flip,
                palette: pal.attack,
                light: 1.05,
                seed,
              }),
            },
          ];
        },
      };

    case 'duel_dash':
      return {
        defaultSize: [276, 128],
        stillTime: 0.74,
        loopGap: 0.7,
        build: (w, h, _variant, flip, seed) => [
          {
            mode: 'act',
            showBody: true,
            showTarget,
            act: createAct(EFFECT_MODULES['moves/dash-strike'], {
              x: flip ? Math.round(w * 0.84) : Math.round(w * 0.16),
              y: h - 14,
              flip,
              light: 1.05,
              seed,
            }),
          },
        ],
      };

    case 'duel_lightning':
      return {
        defaultSize: [236, 168],
        stillTime: 0.86,
        loopGap: 0.7,
        build: (w, h, _variant, flip, seed) => [
          {
            mode: 'act',
            showBody: true,
            showTarget,
            act: createAct(EFFECT_MODULES['moves/lightning-call'], {
              x: flip ? Math.round(w * 0.8) : Math.round(w * 0.2),
              y: h - 16,
              flip,
              light: 1.05,
              seed,
            }),
          },
        ],
      };

    case 'shield':
      return {
        defaultSize: [152, 104],
        stillTime: 0.48,
        loopGap: 0.7,
        build: (w, h, variant, flip, seed) => {
          const pal = getThemePalettes(variant);
          return [
            {
              mode: 'act',
              showBody: true,
              showTarget: false,
              act: createAct(EFFECT_MODULES['impacts/shield-block'], {
                x: flip ? Math.round(w * 0.6) : Math.round(w * 0.4),
                y: h - 14,
                flip,
                palette: pal.shield,
                light: 1,
                seed,
              }),
            },
          ];
        },
      };

    case 'firework':
      return {
        defaultSize: [200, 180],
        stillTime: 0.75,
        loopGap: 0.65,
        build: (w, h, variant, _flip, seed) => {
          const pal = getThemePalettes(variant);
          return [
            {
              mode: 'fx',
              fx: createFx(EFFECT_MODULES['explosions/firework-burst'], {
                x: Math.round(w * 0.5),
                y: Math.round(h * 0.42),
                palette: pal.fireworks[seed % pal.fireworks.length],
                core: pal.reward,
                light: 1.05,
                seed,
              }),
            },
          ];
        },
      };
  }
}

export const PixelFxShowcase: React.FC<PixelFxShowcaseProps> = ({
  preset,
  variant = 'pub_tavern',
  width = 160,
  height = 100,
  pixelWidth,
  pixelHeight,
  loop = true,
  showTarget = true,
  flip = false,
  replayKey = 0,
  className = '',
  ariaLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => shouldReduceMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(shouldReduceMotion());
    onChange();
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const cfg = getShowcaseConfig(preset, showTarget);
    const pw = Math.max(32, Math.round(pixelWidth ?? cfg.defaultSize[0]));
    const ph = Math.max(32, Math.round(pixelHeight ?? cfg.defaultSize[1]));
    canvas.width = pw;
    canvas.height = ph;
    ctx.imageSmoothingEnabled = false;

    const frame = createFrame(pw, ph);
    const imgData = new ImageData(pw, ph);
    let cycleSeed = 3;
    let actors = cfg.build(pw, ph, variant, flip, cycleSeed);

    const drawActors = () => {
      clearFrame(frame);
      let sx = 0;
      let sy = 0;
      for (const a of actors) {
        if (a.mode === 'act' && a.act) {
          const [ax, ay] = a.act.shake;
          sx += ax;
          sy += ay;
        }
      }
      frame.ox = -Math.max(-5, Math.min(5, Math.round(sx)));
      frame.oy = -Math.max(-5, Math.min(5, Math.round(sy)));

      for (const a of actors) {
        if (a.mode === 'act' && a.act) {
          a.act.draw(frame, { body: a.showBody !== false, target: a.showTarget !== false });
        } else if (a.fx) {
          a.fx.draw(frame);
        }
      }
      composite(frame, imgData.data, null, 1);
      ctx.putImageData(imgData, 0, 0);
    };

    if (reducedMotion) {
      // Advance in 1/30s steps to a crisp representative hero still frame
      const steps = Math.max(1, Math.round(cfg.stillTime * 30));
      for (let s = 0; s < steps; s++) {
        for (const a of actors) {
          if (a.mode === 'act' && a.act) a.act.update(1 / 30);
          else if (a.fx) a.fx.update(1 / 30);
        }
      }
      drawActors();
      return () => {
        canvas.width = 0;
        canvas.height = 0;
      };
    }

    let rafId = 0;
    let lastTime = performance.now();
    let accumMs = 0;
    let waitingGap = 0;
    let finished = false;
    const minFrameMs = 1000 / 36;

    const tick = (now: number) => {
      rafId = 0;
      if (finished || (typeof document !== 'undefined' && document.hidden)) {
        lastTime = now;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
      const rawMs = now - lastTime;
      lastTime = now;
      accumMs += Math.min(rawMs, 64);
      if (accumMs < minFrameMs) return;
      const dt = Math.min(0.05, accumMs / 1000);
      accumMs = 0;

      if (waitingGap > 0) {
        waitingGap -= dt;
        if (waitingGap <= 0) {
          cycleSeed += 7;
          actors = cfg.build(pw, ph, variant, flip, cycleSeed);
        } else {
          return;
        }
      }

      let allDone = true;
      for (const a of actors) {
        if (a.mode === 'act' && a.act) {
          a.act.update(dt);
          if (!a.act.done()) allDone = false;
        } else if (a.fx) {
          a.fx.update(dt);
          if (!a.fx.done()) allDone = false;
        }
      }

      drawActors();

      if (allDone) {
        if (loop) {
          waitingGap = cfg.loopGap > 0 ? cfg.loopGap : 0.01;
        } else {
          finished = true;
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
        }
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!finished && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    if (typeof document === 'undefined' || !document.hidden) {
      rafId = window.requestAnimationFrame(tick);
    }
    return () => {
      finished = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [preset, variant, pixelWidth, pixelHeight, loop, showTarget, flip, replayKey, reducedMotion]);

  return (
    <div
      className={`inline-flex items-center justify-center overflow-hidden select-none ${className}`}
      style={{ width, height }}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      role={ariaLabel ? 'img' : undefined}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{
          imageRendering: 'pixelated',
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </div>
  );
};
