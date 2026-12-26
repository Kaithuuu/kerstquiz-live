import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  STORYBOOK_PALETTE,
  buildGoldFiligreePlate,
  buildStorybookWinterPlate,
  createBrushedGoldTile,
  createEvergreenSprites,
  createOffscreenCanvas,
  createPaperGrainTile,
  drawChimneySmoke,
  drawDiagonalLightBeams,
  drawGoldLeafMotes,
  drawGoldLeafSweep,
  drawPaintedSnowflakes,
  drawSwayingPines,
  drawVillageCandlelight,
} from './painterlyLib';

export interface HuashuPreviewCanvasProps {
  /** Logical CSS width in pixels (default 240). */
  width?: number;
  /** Logical CSS height in pixels (default 120). */
  height?: number;
  /** Optional extra Tailwind / CSS classes. */
  className?: string;
}

/**
 * Compact live miniature preview of the "Illuminated Storybook & Ghibli Watercolor Winter"
 * theme for the Host Theme Selector banner.
 * Lightweight (~30fps frame-paced), zero Math.random(), respects `prefers-reduced-motion`.
 */
export function HuashuPreviewCanvas({
  width = 240,
  height = 120,
  className = '',
}: HuashuPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 16 ? rect.width : width;
    const cssH = rect.height > 16 ? rect.height : height;
    const w = Math.max(80, Math.round(cssW * dpr));
    const h = Math.max(48, Math.round(cssH * dpr));
    canvas.width = w;
    canvas.height = h;

    // Build cached miniature watercolor + gold-leaf plates once
    const paperTile = createPaperGrainTile(128, 31);
    const goldTile = createBrushedGoldTile(128, 37);
    const winterPlate = buildStorybookWinterPlate(w, h, 'preview', paperTile, 2026);
    const evergreenSprites = createEvergreenSprites('preview', 77);
    const filigreePlate = buildGoldFiligreePlate(w, h, 'preview', goldTile);
    const sweepScratch = createOffscreenCanvas(w, h);

    const drawStill = (t: number) => {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      ctx.fillStyle = STORYBOOK_PALETTE.spruceDeep;
      ctx.fillRect(0, 0, w, h);

      ctx.drawImage(winterPlate.canvas, 0, 0);
      drawDiagonalLightBeams(ctx, w, h, t, 0.85);
      drawChimneySmoke(ctx, winterPlate.cottages, t, 0.9, 0.85);
      drawVillageCandlelight(ctx, winterPlate.cottages, t, 1.05);
      drawSwayingPines(ctx, winterPlate.pines, evergreenSprites, t, 0.8);
      drawPaintedSnowflakes(ctx, w, h, t, 16, 409, 0.85, 0.9);
      drawGoldLeafMotes(ctx, w, h, t, 10, 'ambient', 0.8);

      ctx.drawImage(filigreePlate.canvas, 0, 0);
      drawGoldLeafSweep(
        ctx,
        filigreePlate.canvas,
        sweepScratch,
        filigreePlate.glints,
        w,
        h,
        t,
        0.95,
      );
    };

    const releaseAll = () => {
      paperTile.width = 0;
      paperTile.height = 0;
      goldTile.width = 0;
      goldTile.height = 0;
      winterPlate.canvas.width = 0;
      winterPlate.canvas.height = 0;
      filigreePlate.canvas.width = 0;
      filigreePlate.canvas.height = 0;
      sweepScratch.width = 0;
      sweepScratch.height = 0;
      for (const sp of evergreenSprites) {
        sp.width = 0;
        sp.height = 0;
      }
      canvas.width = 0;
      canvas.height = 0;
    };

    if (reducedMotion) {
      drawStill(1.05);
      return releaseAll;
    }

    let rafId = 0;
    let lastDraw = performance.now();
    let elapsed = 0.8; // Start near a gleaming corner highlight
    const minFrameMs = 1000 / 30; // Calm 30fps for tiny Host selector banner

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden) {
        lastDraw = now;
        return;
      }
      if (now - lastDraw >= minFrameMs) {
        const dt = Math.min((now - lastDraw) / 1000, 0.1);
        lastDraw = now;
        elapsed += dt;
        drawStill(elapsed);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastDraw = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    drawStill(elapsed);
    if (!document.hidden) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseAll();
    };
  }, [width, height, reducedMotion]);

  const style: CSSProperties = {};
  if (!/\bw-/.test(className)) style.width = width;
  if (!/\bh-/.test(className)) style.height = height;

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      aria-hidden="true"
      style={style}
      className={`block rounded-lg ${className}`}
    />
  );
}
