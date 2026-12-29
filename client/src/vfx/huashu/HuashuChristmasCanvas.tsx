import { useEffect, useRef, useState } from 'react';
import {
  STORYBOOK_PALETTE,
  buildGoldFiligreePlate,
  buildStarryImpastoPlate,
  buildStorybookWinterPlate,
  createBrushedGoldTile,
  createEvergreenSprites,
  createOffscreenCanvas,
  createPaperGrainTile,
  createStarryImpastoIncrementalBuilder,
  drawChimneySmoke,
  drawDiagonalLightBeams,
  drawGoldFiligree,
  drawGoldLeafMotes,
  drawGoldLeafSweep,
  drawImpastoLiveOverlay,
  drawPaintedSnowflakes,
  drawPhaseAtmosphere,
  drawRisingHearthEmbers,
  drawSwayingPines,
  drawVillageCandlelight,
  type GoldFiligreePlate,
  type IncrementalImpastoBuilder,
  type Painter2D,
  type RenderQuality,
  type StarryImpastoPlate,
  type StorybookWinterPlate,
} from './painterlyLib';
import { ChristmasGlPainter } from './christmasGl';
import { shouldReduceMotion } from '../../lib/motion';
import { clamp, lerp } from './prng';

export interface HuashuChristmasCanvasProps {
  /** Active quiz GamePhase (LOBBY, ROUND_INTRO, QUESTION_ACTIVE, QUESTION_REVEAL, LEADERBOARD, FINALE_*). */
  phase?: string;
  /** True during final 5s of QUESTION_ACTIVE to trigger warm rising hearth embers. */
  urgent?: boolean;
  /** Display target: 'tv' uses full painterly detail; 'mobile' uses lighter resolution & stroke counts for crisp 60fps. */
  surface?: 'tv' | 'mobile';
  /** TV only: fraction of the full canvas resolution to render at (default 1). */
  renderScale?: number;
  /** Toggle rendering on/off (default true). */
  enabled?: boolean;
  /** Optional extra Tailwind / CSS classes on the canvas element. */
  className?: string;
}

interface PhaseMood {
  dimAmount: number;
  vignette: number;
  celebrationHalo: number;
  finaleMix: number;
  lanternWarmth: number;
  beamIntensity: number;
  driftAmp: number;
  moteIntensity: number;
  snowOpacity: number;
  emberIntensity: number;
  goldSweepIntensity: number;
}

function getTargetMood(phase: string | undefined, urgent: boolean): PhaseMood {
  const p = (phase ?? 'LOBBY').toUpperCase();

  if (
    p === 'FINALE_AWARDS' ||
    p === 'FINALE_PODIUM' ||
    p === 'FINALE_RESULTS' ||
    p.startsWith('FINALE')
  ) {
    return {
      dimAmount: 0.48,
      vignette: 0.62,
      celebrationHalo: 0.16,
      finaleMix: 1,
      lanternWarmth: 0.9,
      beamIntensity: 0.72,
      driftAmp: 5.5,
      moteIntensity: 0.92,
      snowOpacity: 0.74,
      emberIntensity: 0,
      goldSweepIntensity: 1.05,
    };
  }

  if (p === 'QUESTION_REVEAL' || p === 'LEADERBOARD') {
    return {
      dimAmount: 0.2,
      vignette: 0.54,
      celebrationHalo: 0.96,
      finaleMix: 0,
      lanternWarmth: 1.08,
      beamIntensity: 1,
      driftAmp: 4.5,
      moteIntensity: 1,
      snowOpacity: 0.88,
      emberIntensity: 0,
      goldSweepIntensity: 1,
    };
  }

  if (
    p === 'QUESTION_ACTIVE' ||
    p === 'REROLL_PICKING' ||
    p === 'QUESTION_GRADING'
  ) {
    return {
      dimAmount: urgent ? 0.72 : 0.82,
      vignette: urgent ? 0.92 : 0.86,
      celebrationHalo: 0,
      finaleMix: 0,
      lanternWarmth: urgent ? 0.92 : 0.62,
      beamIntensity: 0.26,
      driftAmp: 1.2, // Calm camera while players read quiz text
      moteIntensity: 0.28,
      snowOpacity: 0.52,
      emberIntensity: urgent ? 1 : 0,
      goldSweepIntensity: 0.58,
    };
  }

  // Default: LOBBY / ROUND_INTRO — full storybook winter village warmth
  return {
    dimAmount: 0.04,
    vignette: 0.42,
    celebrationHalo: 0.12,
    finaleMix: 0,
    lanternWarmth: 1,
    beamIntensity: 0.92,
    driftAmp: 7.2,
    moteIntensity: 0.6,
    snowOpacity: 0.95,
    emberIntensity: 0,
    goldSweepIntensity: 0.92,
  };
}

interface CachedSceneAssets {
  w: number;
  h: number;
  quality: RenderQuality;
  /** Painted pixels per scene unit; above 1 the plates stay sharp on a 4K TV. */
  resolution: number;
  winterPlate: StorybookWinterPlate;
  evergreenSprites: HTMLCanvasElement[];
  filigreePlate: GoldFiligreePlate;
  sweepScratch: HTMLCanvasElement | null;
  impastoPlate: StarryImpastoPlate | null;
  impastoBuilder: IncrementalImpastoBuilder | null;
}

function computeBackingSize(
  cssW: number,
  cssH: number,
  surface: 'tv' | 'mobile',
): { w: number; h: number } {
  const safeW = Math.max(240, Math.round(cssW));
  const safeH = Math.max(240, Math.round(cssH));
  const dpr =
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const maxLongEdge = surface === 'mobile' ? 680 : 1440;
  const desiredScale = surface === 'mobile' ? 1 : Math.min(dpr, 1.25);
  const rawW = safeW * desiredScale;
  const rawH = safeH * desiredScale;
  const longEdge = Math.max(rawW, rawH);
  const clampScale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
  return {
    w: Math.max(240, Math.round(rawW * clampScale)),
    h: Math.max(240, Math.round(rawH * clampScale)),
  };
}

const MAX_GL_LONG_EDGE = 1920;
// 60Hz screens get every frame; faster ones a steady fraction of theirs
const GL_MIN_FRAME_MS = 13;
const CONTEXT_RESTORE_TIMEOUT_MS = 3000;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => shouldReduceMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(shouldReduceMotion());
    setReduced(shouldReduceMotion());
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

/**
 * Real-time Huashu Art Motion Canvas 2D painterly engine for the `christmas`
 * ("Illuminated Storybook & Ghibli Watercolor Winter") theme.
 */
export function HuashuChristmasCanvas({
  phase = 'LOBBY',
  urgent = false,
  surface = 'tv',
  renderScale = 1,
  enabled = true,
  className = '',
}: HuashuChristmasCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [glFailed, setGlFailed] = useState(false);
  const renderScaleRef = useRef(renderScale);
  renderScaleRef.current = renderScale;

  const phaseRef = useRef<string>(phase);
  const urgentRef = useRef<boolean>(urgent);
  phaseRef.current = phase;
  urgentRef.current = urgent;

  // Persistent reusable texture tiles across resizes
  const tilesRef = useRef<{
    paper: HTMLCanvasElement;
    gold: HTMLCanvasElement;
  } | null>(null);

  // Trigger a single static redraw when props change in reduced-motion mode
  const renderStillRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!enabled) {
      if (tilesRef.current) {
        tilesRef.current.paper.width = 0;
        tilesRef.current.paper.height = 0;
        tilesRef.current.gold.width = 0;
        tilesRef.current.gold.height = 0;
        tilesRef.current = null;
      }
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = surface === 'tv' && !glFailed ? ChristmasGlPainter.create(canvas) : null;
    const ctx2d = gl ? null : canvas.getContext('2d', { alpha: false });
    const maybeCtx: Painter2D | null = gl ?? ctx2d;
    if (!maybeCtx) return;
    const ctx = maybeCtx;

    const releaseCanvas = (c: HTMLCanvasElement | null | undefined) => {
      if (!c) return;
      c.width = 0;
      c.height = 0;
    };

    const disposeAssets = (target: CachedSceneAssets | null) => {
      if (!target) return;
      releaseCanvas(target.winterPlate.canvas);
      releaseCanvas(target.filigreePlate.canvas);
      releaseCanvas(target.sweepScratch);
      releaseCanvas(target.impastoPlate?.canvas);
      releaseCanvas(target.impastoBuilder?.plate.canvas);
      for (const sp of target.evergreenSprites) releaseCanvas(sp);
    };

    const quality: RenderQuality = surface === 'mobile' ? 'mobile' : 'tv';
    if (!tilesRef.current) {
      tilesRef.current = {
        paper: createPaperGrainTile(128, 17),
        gold: createBrushedGoldTile(128, 19),
      };
    }

    let cancelled = false;
    let assets: CachedSceneAssets | null = null;
    const mood: PhaseMood = { ...getTargetMood(phaseRef.current, urgentRef.current) };

    const buildAssets = (): CachedSceneAssets => {
      const rect = canvas.getBoundingClientRect();
      const cssW = rect.width > 0 ? rect.width : window.innerWidth;
      const cssH = rect.height > 0 ? rect.height : window.innerHeight;
      const { w, h } = computeBackingSize(cssW, cssH, surface);

      const physicalLongEdge = Math.max(cssW, cssH) * (window.devicePixelRatio || 1);
      const resolution = gl
        ? Math.max(1, Math.min(physicalLongEdge, MAX_GL_LONG_EDGE) / Math.max(w, h))
        : 1;
      if (gl) {
        gl.releaseTextures();
      } else {
        canvas.width = w;
        canvas.height = h;
      }

      const { paper, gold } = tilesRef.current!;
      const winterPlate = buildStorybookWinterPlate(w, h, quality, paper, 2026, resolution);
      const evergreenSprites = createEvergreenSprites(quality, 77, gl ? 2 : 1);
      const filigreePlate = buildGoldFiligreePlate(w, h, quality, gold, resolution);
      const sweepScratch = gl ? null : createOffscreenCanvas(w, h);

      const isFinaleNow = getTargetMood(phaseRef.current, urgentRef.current).finaleMix > 0.5;
      const impastoPlate =
        surface !== 'mobile' && isFinaleNow && reducedMotion
          ? buildStarryImpastoPlate(w, h, quality, 1889)
          : null;

      return {
        w,
        h,
        quality,
        resolution,
        winterPlate,
        evergreenSprites,
        filigreePlate,
        sweepScratch,
        impastoPlate,
        impastoBuilder: null,
      };
    };

    // Progressively paint Van Gogh impasto strokes (~6000/s in small slices) once in
    // LEADERBOARD or FINALE_* so entering the Finale never triggers a 260-580ms stall.
    const stepImpastoBuild = (scene: CachedSceneAssets, synchronous: boolean): StarryImpastoPlate | null => {
      if (scene.impastoPlate) return scene.impastoPlate;
      if (surface === 'mobile') return null;
      if (synchronous) {
        scene.impastoPlate = buildStarryImpastoPlate(scene.w, scene.h, scene.quality, 1889);
        return scene.impastoPlate;
      }
      if (!scene.impastoBuilder) {
        scene.impastoBuilder = createStarryImpastoIncrementalBuilder(
          scene.w,
          scene.h,
          scene.quality,
          1889,
          scene.resolution,
        );
      }
      if (scene.impastoBuilder.step(gl ? 100 : 220)) {
        scene.impastoPlate = scene.impastoBuilder.plate;
        scene.impastoBuilder = null;
        return scene.impastoPlate;
      }
      return null;
    };

    const renderFrame = (t: number, curMood: PhaseMood, isStatic: boolean) => {
      if (!assets) return;
      const { w, h, resolution, winterPlate, evergreenSprites, filigreePlate, sweepScratch } =
        assets;

      // Base deep spruce fill (never transparent flash)
      if (gl) {
        const cw = Math.round(w * resolution * renderScaleRef.current);
        const ch = Math.round(h * resolution * renderScaleRef.current);
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        gl.begin(w, h, STORYBOOK_PALETTE.spruceAbyss);
      } else if (ctx2d) {
        ctx2d.imageSmoothingEnabled = true;
        ctx2d.imageSmoothingQuality = 'medium';
        ctx2d.fillStyle = STORYBOOK_PALETTE.spruceAbyss;
        ctx2d.fillRect(0, 0, w, h);
      }

      // Gentle Huashu handheld camera breathing drift (`CAM.drift`)
      const driftScale = isStatic ? 0 : curMood.driftAmp * (w / 1280);
      const camDx =
        driftScale *
        (Math.sin(t * 0.42) + 0.35 * Math.sin(t * 1.07 + 1.2));
      const camDy =
        driftScale * 0.65 * Math.sin(t * 0.51 + 2.4);
      const overScale = driftScale > 0.1 ? 1.028 : 1;

      const windStrength = 0.85 + 0.35 * Math.sin(t * 0.31);
      const flakeCount = surface === 'mobile' ? 28 : 64;
      const moteCount =
        surface === 'mobile'
          ? curMood.finaleMix > 0.5
            ? 24
            : 14
          : curMood.finaleMix > 0.5
            ? 56
            : curMood.celebrationHalo > 0.5
              ? 44
              : 24;
      const emberCount = surface === 'mobile' ? 22 : 48;

      // ---- WORLD CAMERA LAYER (Ghibli Storybook + Living Village) ----
      ctx.save();
      ctx.translate(w * 0.5 + camDx, h * 0.5 + camDy);
      ctx.scale(overScale, overScale);
      ctx.translate(-w * 0.5, -h * 0.5);

      // 1) Ghibli Watercolor Twilight Winter plate (fades gently when Finale impasto dominates)
      if (curMood.finaleMix < 0.99) {
        ctx.globalAlpha = 1;
        ctx.drawImage(winterPlate.canvas, 0, 0, w, h);

        // Living village motifs: candle flicker, hearth chimney smoke, swaying pines, winter rays
        const villageVis = 1 - curMood.finaleMix;
        drawDiagonalLightBeams(ctx, w, h, t, curMood.beamIntensity * villageVis);
        drawChimneySmoke(ctx, winterPlate.cottages, t, windStrength, villageVis);
        drawVillageCandlelight(
          ctx,
          winterPlate.cottages,
          t,
          curMood.lanternWarmth * villageVis,
        );
        if (villageVis > 0.05) {
          ctx.save();
          ctx.globalAlpha = villageVis;
          drawSwayingPines(
            ctx,
            winterPlate.pines,
            evergreenSprites,
            t,
            windStrength,
            gl ? 2 : 1,
          );
          ctx.restore();
        }
      }

      // 2) Van Gogh Starry Winter Impasto layer for FINALE_* phases (`09_postimp`)
      const activePhaseUpper = (phaseRef.current ?? '').toUpperCase();
      if (
        !isStatic &&
        surface !== 'mobile' &&
        !assets.impastoPlate &&
        (activePhaseUpper === 'LEADERBOARD' || curMood.finaleMix > 0.01)
      ) {
        stepImpastoBuild(assets, false);
      }
      if (curMood.finaleMix > 0.01 && surface !== 'mobile') {
        const impasto = isStatic ? stepImpastoBuild(assets, true) : assets.impastoPlate;
        if (impasto) {
          ctx.save();
          ctx.globalAlpha = clamp(curMood.finaleMix, 0, 1);
          ctx.drawImage(impasto.canvas, 0, 0, w, h);
          ctx.restore();

          drawImpastoLiveOverlay(
            ctx,
            w,
            h,
            t,
            impasto.stars,
            impasto.vortices,
            curMood.finaleMix,
          );
        }
      }

      ctx.restore();

      // ---- ATMOSPHERIC PARTICLES & PHASE LIGHTING ----
      // 3) Multi-depth painted winter snowflakes
      drawPaintedSnowflakes(
        ctx,
        w,
        h,
        t,
        flakeCount,
        409,
        windStrength,
        curMood.snowOpacity,
      );

      // 4) Phase-reactive contrast framing, celebration halo & finale spruce stage scrim
      drawPhaseAtmosphere(
        ctx,
        w,
        h,
        curMood.dimAmount,
        curMood.vignette,
        curMood.celebrationHalo,
        curMood.finaleMix,
      );

      // 5) Rising warm hearth embers when `urgent` (final 5s of QUESTION_ACTIVE)
      if (curMood.emberIntensity > 0.01) {
        drawRisingHearthEmbers(
          ctx,
          w,
          h,
          t,
          emberCount,
          curMood.emberIntensity,
        );
      }

      // 6) Drifting Klimt gold-leaf motes & twinkling star dust
      const moteMode =
        curMood.finaleMix > 0.5
          ? 'storm'
          : curMood.celebrationHalo > 0.5
            ? 'celebration'
            : 'ambient';
      drawGoldLeafMotes(
        ctx,
        w,
        h,
        t,
        moteCount,
        moteMode,
        curMood.moteIntensity,
        assets.impastoPlate?.vortices,
      );

      // ---- ILLUMINATED MANUSCRIPT GOLD-LEAF CORNER FILIGREE ----
      // 7) Crisp Klimt/Gothic corner flourishes + traveling diagonal specular gleam
      ctx.save();
      ctx.globalAlpha = lerp(0.88, 0.72, curMood.dimAmount);
      drawGoldFiligree(ctx, filigreePlate.canvas, w, h, resolution);
      ctx.restore();

      drawGoldLeafSweep(
        ctx,
        filigreePlate.canvas,
        sweepScratch,
        filigreePlate.glints,
        w,
        h,
        isStatic ? 0.95 : t, // Poised gleaming sweep in static reduced-motion frame
        curMood.goldSweepIntensity,
        resolution,
      );
      gl?.end();
    };

    assets = buildAssets();

    // Static still-frame mode for `prefers-reduced-motion: reduce`
    const renderStaticStill = () => {
      const target = getTargetMood(phaseRef.current, urgentRef.current);
      Object.assign(mood, target);
      renderFrame(4.2, mood, true);
    };
    renderStillRef.current = renderStaticStill;

    let resizeTimer = 0;
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        disposeAssets(assets);
        assets = buildAssets();
        if (reducedMotion) {
          renderStaticStill();
        }
      }, 150);
    };
    window.addEventListener('resize', handleResize);

    // A driver reset wipes the GPU's textures: rebuild them, or fall back to Canvas 2D
    let restoreTimer = 0;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      restoreTimer = window.setTimeout(() => setGlFailed(true), CONTEXT_RESTORE_TIMEOUT_MS);
    };
    const handleContextRestored = () => {
      window.clearTimeout(restoreTimer);
      gl?.init();
    };
    if (gl) {
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);
    }
    const disposeGl = () => {
      window.clearTimeout(restoreTimer);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      gl?.releaseTextures();
    };

    if (reducedMotion) {
      renderStaticStill();
      return () => {
        cancelled = true;
        renderStillRef.current = null;
        window.clearTimeout(resizeTimer);
        window.removeEventListener('resize', handleResize);
        disposeGl();
        disposeAssets(assets);
        assets = null;
        releaseCanvas(canvas);
      };
    }

    // Live rAF animation loop: 60fps with WebGL, else capped to 28fps on TV and 18fps on mobile
    const minFrameMs = gl ? GL_MIN_FRAME_MS : surface === 'mobile' ? 1000 / 18 : 1000 / 28;
    let rafId = 0;
    let lastNow = performance.now();
    let lastRenderNow = lastNow - minFrameMs;
    let elapsed = 0;

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden || cancelled) {
        lastNow = now;
        return;
      }

      const sinceRender = now - lastRenderNow;
      if (sinceRender < minFrameMs) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastRenderNow = gl ? now : now - (sinceRender % minFrameMs);

      const dt = Math.min((now - lastNow) / 1000, 0.1);
      lastNow = now;
      elapsed += dt;
      const target = getTargetMood(phaseRef.current, urgentRef.current);
      // Smooth exponential lerp (~0.65s settle) between quiz phases
      const blend = 1 - Math.exp(-dt * 4.5);
      mood.dimAmount = lerp(mood.dimAmount, target.dimAmount, blend);
      mood.vignette = lerp(mood.vignette, target.vignette, blend);
      mood.celebrationHalo = lerp(
        mood.celebrationHalo,
        target.celebrationHalo,
        blend,
      );
      mood.finaleMix = lerp(mood.finaleMix, target.finaleMix, blend);
      mood.lanternWarmth = lerp(mood.lanternWarmth, target.lanternWarmth, blend);
      mood.beamIntensity = lerp(mood.beamIntensity, target.beamIntensity, blend);
      mood.driftAmp = lerp(mood.driftAmp, target.driftAmp, blend);
      mood.moteIntensity = lerp(mood.moteIntensity, target.moteIntensity, blend);
      mood.snowOpacity = lerp(mood.snowOpacity, target.snowOpacity, blend);
      mood.emberIntensity = lerp(
        mood.emberIntensity,
        target.emberIntensity,
        blend * 1.4,
      );
      mood.goldSweepIntensity = lerp(
        mood.goldSweepIntensity,
        target.goldSweepIntensity,
        blend,
      );

      renderFrame(elapsed, mood, false);
      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!cancelled && !rafId) {
        lastNow = performance.now();
        lastRenderNow = lastNow - minFrameMs;
        rafId = window.requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (!document.hidden) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      cancelled = true;
      renderStillRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      disposeGl();
      disposeAssets(assets);
      assets = null;
      releaseCanvas(canvas);
    };
  }, [enabled, surface, reducedMotion, glFailed]);

  // In reduced-motion mode, repaint static frame whenever `phase` or `urgent` changes
  useEffect(() => {
    if (reducedMotion && enabled && renderStillRef.current) {
      renderStillRef.current();
    }
  }, [phase, urgent, reducedMotion, enabled]);

  if (!enabled) return null;

  return (
    <canvas
      key={`${surface}-${glFailed}`} // a canvas can never switch between WebGL and 2D
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full ${className}`}
    />
  );
}
