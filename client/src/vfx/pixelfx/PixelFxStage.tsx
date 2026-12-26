import React, { useEffect, useRef, useState } from 'react';
import {
  clearFrame,
  composite,
  createAct,
  createFrame,
  createFx,
  type PixelActInstance,
  type PixelFrame,
  type PixelFxInstance,
} from './engine/core/index.js';
import { shouldReduceMotion } from '../../lib/motion';
import { EFFECT_MODULES } from './engine/registry.js';
import { getThemePalettes, resolveEventCues } from './palettes';
import { subscribePixelFx } from './pixelFxBus';
import type {
  PixelFxEventPayload,
  PixelFxSpawnCue,
  PixelFxStageProps,
  PixelFxSurface,
  PixelFxThemeVariant,
} from './types';

interface AmbientEntry {
  fx: PixelFxInstance;
  layer: 'back' | 'front' | 'both';
}

interface ActiveBurstEntry {
  mode: 'fx' | 'act';
  fx?: PixelFxInstance;
  act?: PixelActInstance;
  showBody: boolean;
  showTarget: boolean;
  elapsed: number;
  autoStopAfter: number | null;
  stopped: boolean;
}

interface PendingCueEntry {
  remaining: number;
  cue: PixelFxSpawnCue;
}

function computePixelDimensions(
  viewportW: number,
  viewportH: number,
  surface: PixelFxSurface
): [number, number] {
  const safeW = Math.max(240, viewportW || 1280);
  const safeH = Math.max(240, viewportH || 720);
  const aspect = safeW / safeH;

  if (surface === 'mobile') {
    if (aspect < 1) {
      const w = 160;
      const h = Math.max(180, Math.min(280, Math.round(w / aspect)));
      return [w, h];
    }
    const w = 192;
    const h = Math.max(108, Math.min(168, Math.round(w / aspect)));
    return [w, h];
  }

  // TV: authentic 16:9 native 320x180 pixel art resolution, adapting cleanly to ultrawide or 4:3
  const w = 320;
  const h = Math.max(140, Math.min(220, Math.round(w / aspect)));
  return [w, h];
}

function buildAmbientLoops(
  variant: PixelFxThemeVariant,
  surface: PixelFxSurface,
  w: number,
  h: number
): AmbientEntry[] {
  const pal = getThemePalettes(variant);
  const isMobile = surface === 'mobile';
  const entries: AmbientEntry[] = [];

  if (variant === 'pub_tavern') {
    entries.push({
      layer: 'both',
      fx: createFx(EFFECT_MODULES['fire/tavern-hearth'], {
        x: Math.round(w * 0.5),
        y: h - 6,
        palette: pal.ambientPrimary,
        density: isMobile ? 0.45 : 1.0,
        light: isMobile ? 0.72 : 0.92,
        seed: 11,
      }),
    });

    if (isMobile) {
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['fire/torch'], {
          x: w - 16,
          y: Math.round(h * 0.28),
          palette: pal.ambientPrimary,
          light: 0.7,
          seed: 7,
        }),
      });
    } else {
      const torchY = Math.round(h * 0.56);
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['fire/torch'], {
          x: 20,
          y: torchY,
          palette: pal.ambientPrimary,
          light: 0.92,
          seed: 4,
        }),
      });
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['fire/torch'], {
          x: w - 20,
          y: torchY,
          flip: true,
          palette: pal.ambientPrimary,
          light: 0.92,
          seed: 19,
        }),
      });
    }
    return entries;
  }

  if (variant === 'pub_arcade') {
    // Subtle drifting electric pixel motes keeping the center stage ultra-clear
    entries.push({
      layer: 'both',
      fx: createFx(EFFECT_MODULES['weather/chalk-motes'], {
        x: Math.round(w * 0.5),
        y: h - 6,
        palette: pal.ambientPrimary,
        density: isMobile ? 0.4 : 0.75,
        light: isMobile ? 0.65 : 0.85,
        seed: 23,
      }),
    });

    if (isMobile) {
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['scifi/teleporter-pad'], {
          x: w - 24,
          y: h - 4,
          palette: pal.ambientPrimary,
          light: 0.64,
          seed: 5,
        }),
      });
    } else {
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['scifi/teleporter-pad'], {
          x: 34,
          y: h - 6,
          palette: pal.ambientPrimary,
          light: 0.82,
          seed: 5,
        }),
      });
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['scifi/teleporter-pad'], {
          x: w - 34,
          y: h - 6,
          palette: pal.ambientAccent,
          light: 0.82,
          seed: 14,
        }),
      });
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['scifi/energy-core'], {
          x: 26,
          y: Math.round(h * 0.44),
          palette: pal.ambientPrimary,
          light: 0.56,
          seed: 3,
        }),
      });
      entries.push({
        layer: 'front',
        fx: createFx(EFFECT_MODULES['scifi/energy-core'], {
          x: w - 26,
          y: Math.round(h * 0.44),
          flip: true,
          palette: pal.ambientAccent,
          light: 0.56,
          seed: 11,
        }),
      });
    }
    return entries;
  }

  // pub_chalkboard: ultra-clean warm lantern motes + cozy bottom-corner pub candles on TV
  entries.push({
    layer: 'both',
    fx: createFx(EFFECT_MODULES['weather/chalk-motes'], {
      x: Math.round(w * 0.5),
      y: h - 6,
      palette: pal.ambientPrimary,
      density: isMobile ? 0.45 : 0.9,
      light: isMobile ? 0.6 : 0.78,
      seed: 19,
    }),
  });

  if (!isMobile) {
    entries.push({
      layer: 'front',
      fx: createFx(EFFECT_MODULES['fire/candle'], {
        x: 20,
        y: h - 4,
        palette: pal.ambientAccent,
        light: 0.72,
        seed: 3,
      }),
    });
    entries.push({
      layer: 'front',
      fx: createFx(EFFECT_MODULES['fire/candle'], {
        x: w - 20,
        y: h - 4,
        flip: true,
        palette: pal.ambientAccent,
        light: 0.72,
        seed: 17,
      }),
    });
  }

  return entries;
}

function instantiateCue(cue: PixelFxSpawnCue): ActiveBurstEntry | null {
  const mod = EFFECT_MODULES[cue.id];
  if (!mod) return null;

  const opts = {
    ...(cue.options ?? {}),
    x: cue.x,
    y: cue.y,
    flip: !!cue.flip,
    light: cue.light ?? 1,
    seed: cue.seed ?? 1,
  };

  if (cue.mode === 'act') {
    const act = createAct(mod, opts);
    return {
      mode: 'act',
      act,
      showBody: cue.showBody !== false,
      showTarget: cue.showTarget !== false,
      elapsed: 0,
      autoStopAfter: mod.meta.loop ? 1.9 : null,
      stopped: false,
    };
  }

  const fx = createFx(mod, opts);
  return {
    mode: 'fx',
    fx,
    showBody: false,
    showTarget: false,
    elapsed: 0,
    autoStopAfter: mod.meta.loop ? 1.9 : null,
    stopped: false,
  };
}

function phaseLightFactor(phase: string | undefined): number {
  if (!phase) return 1;
  const p = phase.toUpperCase();
  if (p === 'QUESTION_ACTIVE') return 0.78;
  if (p.includes('FINALE') || p.includes('PODIUM') || p.includes('WINNER')) return 1.08;
  return 1;
}

function isCelebrationPhase(phase: string | undefined): boolean {
  if (!phase) return false;
  const p = phase.toUpperCase();
  return p.includes('FINALE_WINNER') || p.includes('FINALE_PODIUM') || p === 'PODIUM';
}

export const PixelFxStage: React.FC<PixelFxStageProps> = ({
  variant,
  phase,
  surface = 'tv',
  urgent = false,
  paused = false,
  className = '',
  zIndex = 15,
  lightStrength = 1,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => shouldReduceMotion());

  // Live mutable refs so the rAF loop never tears down when phase/urgent/lightStrength updates
  const phaseRef = useRef<string | undefined>(phase);
  const urgentRef = useRef<boolean>(urgent);
  const pausedRef = useRef<boolean>(paused);
  const lightStrengthRef = useRef<number>(lightStrength);
  const variantRef = useRef<PixelFxThemeVariant>(variant);
  const surfaceRef = useRef<PixelFxSurface>(surface);

  phaseRef.current = phase;
  urgentRef.current = urgent;
  pausedRef.current = paused;
  lightStrengthRef.current = lightStrength;
  variantRef.current = variant;
  surfaceRef.current = surface;

  // Listen to prefers-reduced-motion changes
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
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const maxBursts = surface === 'mobile' ? 4 : 10;
    let seedCounter = 1;
    let width = 320;
    let height = 180;
    let frame: PixelFrame = createFrame(width, height);
    let imgData = new ImageData(width, height);
    let ambients: AmbientEntry[] = [];
    const activeBursts: ActiveBurstEntry[] = [];
    const pendingCues: PendingCueEntry[] = [];
    let urgentCooldown = 0.4;
    let celebrationCooldown = 1.4;

    const rebuildSurface = (rectW: number, rectH: number) => {
      const [nextW, nextH] = computePixelDimensions(rectW, rectH, surface);
      width = nextW;
      height = nextH;
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = false;
      frame = createFrame(width, height);
      imgData = new ImageData(width, height);
      ambients = buildAmbientLoops(variant, surface, width, height);
    };

    const rect = container.getBoundingClientRect();
    rebuildSurface(rect.width || window.innerWidth, rect.height || window.innerHeight);

    const drawStaticReducedMotionFrame = () => {
      // Advance ambient loops once to a warm representative hero moment (t = 0.45s) and freeze cleanly
      for (const a of ambients) a.fx.update(0.45);
      clearFrame(frame);
      frame.ox = 0;
      frame.oy = 0;
      for (const a of ambients) a.fx.draw(frame);
      const lk = Math.max(0, lightStrengthRef.current * 0.72);
      composite(frame, imgData.data, null, lk);
      ctx.putImageData(imgData, 0, 0);
    };

    if (reducedMotion) {
      drawStaticReducedMotionFrame();
      return () => {
        ambients = [];
        canvas.width = 0;
        canvas.height = 0;
      };
    }

    const enqueueEvent = (event: PixelFxEventPayload) => {
      if (event.surface && event.surface !== 'all' && event.surface !== surfaceRef.current) return;
      const seed = event.seed ?? (seedCounter += 7);
      const cues = resolveEventCues(variantRef.current, event, surfaceRef.current, width, height, seed);
      for (const cue of cues) {
        if (cue.delay && cue.delay > 0) {
          pendingCues.push({ remaining: cue.delay, cue });
        } else {
          const entry = instantiateCue(cue);
          if (entry) {
            if (activeBursts.length >= maxBursts) activeBursts.shift();
            activeBursts.push(entry);
          }
        }
      }
    };

    const unsubscribe = subscribePixelFx(enqueueEvent);

    let resizeObs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const { width: rw, height: rh } = entry.contentRect;
        if (rw > 0 && rh > 0) {
          const [nw, nh] = computePixelDimensions(rw, rh, surface);
          if (nw !== width || nh !== height) {
            rebuildSurface(rw, rh);
          }
        }
      });
      resizeObs.observe(container);
    }

    let hidden = typeof document !== 'undefined' ? document.hidden : false;
    let rafId = 0;
    let lastTime = performance.now();
    // Match native pixel-art effect meta.fps (30fps on TV, 24fps on mobile) for crisp motion + Raspberry Pi efficiency
    const minFrameMs = surface === 'mobile' ? 1000 / 24 : 1000 / 30;
    let accumMs = 0;

    const tick = (now: number) => {
      rafId = 0;
      if (hidden) {
        lastTime = now;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
      const rawMs = now - lastTime;
      lastTime = now;
      if (pausedRef.current) return;

      accumMs += Math.min(rawMs, 64);
      if (accumMs < minFrameMs - 1) return;
      const dt = Math.min(0.06, accumMs / 1000);
      accumMs = Math.max(0, accumMs - minFrameMs);

      // 1. Update ambient loops
      for (const a of ambients) {
        a.fx.update(dt);
      }

      // 2. Phase-aware automatic celebration fireworks on TV Finale Winner / Podium
      if (surface === 'tv' && isCelebrationPhase(phaseRef.current)) {
        celebrationCooldown -= dt;
        if (celebrationCooldown <= 0) {
          celebrationCooldown = 2.4;
          const s = (seedCounter += 13);
          const pal = getThemePalettes(variantRef.current);
          const fwPal = pal.fireworks[s % pal.fireworks.length];
          const xNorm = 0.18 + ((s * 29) % 64) / 100;
          const yNorm = 0.26 + ((s * 17) % 24) / 100;
          const entry = instantiateCue({
            id: 'explosions/firework-burst',
            mode: 'fx',
            x: Math.round(xNorm * width),
            y: Math.round(yNorm * height),
            light: variantRef.current === 'pub_chalkboard' ? 0.78 : 0.96,
            seed: s,
            options: { palette: fwPal, core: pal.reward },
          });
          if (entry) {
            if (activeBursts.length >= maxBursts) activeBursts.shift();
            activeBursts.push(entry);
          }
        }
      } else {
        celebrationCooldown = 0.9;
      }

      // 3. Urgent final-5s edge energy pulse
      if (urgentRef.current) {
        urgentCooldown -= dt;
        if (urgentCooldown <= 0) {
          urgentCooldown = surface === 'mobile' ? 1.8 : 1.25;
          enqueueEvent({
            type: 'countdown_urgent',
            flip: seedCounter % 2 === 1,
          });
        }
      } else {
        urgentCooldown = 0.35;
      }

      // 4. Release delayed cues
      for (let i = pendingCues.length - 1; i >= 0; i--) {
        pendingCues[i].remaining -= dt;
        if (pendingCues[i].remaining <= 0) {
          const entry = instantiateCue(pendingCues[i].cue);
          pendingCues.splice(i, 1);
          if (entry) {
            if (activeBursts.length >= maxBursts) activeBursts.shift();
            activeBursts.push(entry);
          }
        }
      }

      // 5. Update active bursts & character acts, collecting crisp pixel screen-shake
      let shakeX = 0;
      let shakeY = 0;
      for (let i = activeBursts.length - 1; i >= 0; i--) {
        const b = activeBursts[i];
        b.elapsed += dt;
        if (b.mode === 'act' && b.act) {
          b.act.update(dt);
          if (b.autoStopAfter !== null && !b.stopped && b.elapsed >= b.autoStopAfter) {
            b.act.stop();
            b.stopped = true;
          }
          const [sx, sy] = b.act.shake;
          shakeX += sx;
          shakeY += sy;
          if (b.act.done()) {
            activeBursts.splice(i, 1);
          }
        } else if (b.fx) {
          b.fx.update(dt);
          if (b.autoStopAfter !== null && !b.stopped && b.elapsed >= b.autoStopAfter) {
            b.fx.stop();
            b.stopped = true;
          }
          if (b.fx.done()) {
            activeBursts.splice(i, 1);
          }
        }
      }

      // 6. Render into two-buffer frame (color + additive light) and composite with transparent alpha
      clearFrame(frame);
      frame.ox = -Math.max(-6, Math.min(6, Math.round(shakeX)));
      frame.oy = -Math.max(-6, Math.min(6, Math.round(shakeY)));

      for (const a of ambients) {
        if (a.layer === 'both') a.fx.draw(frame);
        else a.fx.draw(frame, a.layer);
      }

      for (const b of activeBursts) {
        if (b.mode === 'act' && b.act) {
          b.act.draw(frame, { body: b.showBody, target: b.showTarget });
        } else if (b.fx) {
          b.fx.draw(frame);
        }
      }

      const masterLight = Math.max(0, lightStrengthRef.current * phaseLightFactor(phaseRef.current));
      composite(frame, imgData.data, null, masterLight);
      ctx.putImageData(imgData, 0, 0);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    if (!hidden) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      unsubscribe();
      resizeObs?.disconnect();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      activeBursts.length = 0;
      pendingCues.length = 0;
      ambients = [];
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [variant, surface, reducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-pixelfx-stage={variant}
      data-pixelfx-surface={surface}
      className={`pointer-events-none fixed inset-0 overflow-hidden select-none ${className}`}
      style={{ zIndex }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{
          imageRendering: 'pixelated',
          width: '100%',
          height: '100%',
        }}
      />
    </div>
  );
};
