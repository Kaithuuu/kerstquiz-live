import { useEffect, useRef, useState } from 'react';
import { shouldReduceMotion } from '../../lib/motion';
import { STORYBOOK_PALETTE, drawFourPointGlint } from './painterlyLib';
import {
  TAU,
  clamp,
  ease,
  fbm2D,
  hashString,
  lerp,
  mulberry32,
  seg,
} from './prng';

export interface HuashuTransitionOverlayProps {
  /** Changing this key triggers a ~750ms painterly watercolor bloom + gold-leaf sweep. */
  phaseKey: string;
  /** Toggle overlay on/off (default true). */
  enabled?: boolean;
}

const TRANSITION_DURATION_MS = 750;

interface BloomBlob {
  x: number;
  y: number;
  t0: number;
  scale: number;
  hueKind: 0 | 1 | 2;
}

interface GoldTile {
  x: number;
  y: number;
  key: number;
  size: number;
  rot: number;
  motif: 0 | 1 | 2;
}

function prefersReducedMotionNow(): boolean {
  return shouldReduceMotion();
}

/**
 * Brief (~750ms) non-blocking watercolor wet-paper bloom + gold-leaf spiral sweep
 * modeled on huashu-art-motion `TRANSITIONS.bleed` and `TRANSITIONS.goldLeaf`.
 */
export function HuashuTransitionOverlay({
  phaseKey,
  enabled = true,
}: HuashuTransitionOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevKeyRef = useRef<string>(phaseKey);
  const [activeTransition, setActiveTransition] = useState<{
    id: number;
    seed: number;
  } | null>(null);

  useEffect(() => {
    const prevKey = prevKeyRef.current;
    prevKeyRef.current = phaseKey;

    if (!enabled) {
      setActiveTransition(null);
      return;
    }
    if (prevKey === phaseKey) return;
    if (prefersReducedMotionNow()) return;

    setActiveTransition((cur) => ({
      id: (cur?.id ?? 0) + 1,
      seed: hashString(`${prevKey}->${phaseKey}`) || 2026,
    }));
  }, [phaseKey, enabled]);

  useEffect(() => {
    if (!activeTransition || !enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssW = Math.max(320, window.innerWidth);
    const cssH = Math.max(240, window.innerHeight);
    const longEdge = Math.max(cssW, cssH);
    const scale = longEdge > 1280 ? 1280 / longEdge : 1;
    const w = Math.max(320, Math.round(cssW * scale));
    const h = Math.max(240, Math.round(cssH * scale));
    canvas.width = w;
    canvas.height = h;

    const rng = mulberry32(activeTransition.seed);
    const maxDiag = Math.hypot(w, h);

    // 5 organic watercolor wet-paper blooms (`transitions.js` T.bleed)
    const blobs: BloomBlob[] = [
      { x: w * (0.28 + rng() * 0.16), y: h * (0.32 + rng() * 0.16), t0: 0, scale: 0.95, hueKind: 0 },
      { x: w * (0.62 + rng() * 0.18), y: h * (0.36 + rng() * 0.18), t0: 0.08, scale: 0.85, hueKind: 1 },
      { x: w * (0.24 + rng() * 0.2), y: h * (0.68 + rng() * 0.16), t0: 0.14, scale: 0.72, hueKind: 2 },
      { x: w * (0.72 + rng() * 0.16), y: h * (0.68 + rng() * 0.14), t0: 0.18, scale: 0.74, hueKind: 0 },
      { x: w * (0.48 + rng() * 0.1), y: h * (0.18 + rng() * 0.14), t0: 0.12, scale: 0.68, hueKind: 1 },
    ];

    // 26 Klimt gold-leaf spiral sweep tiles (`transitions.js` T.goldLeaf)
    const cx = w * 0.5;
    const cy = h * 0.46;
    const tiles: GoldTile[] = [];
    for (let i = 0; i < 26; i++) {
      const x = w * (0.06 + rng() * 0.88);
      const y = h * (0.08 + rng() * 0.84);
      const dist = Math.hypot(x - cx, y - cy) / (maxDiag * 0.55);
      const ang = ((Math.atan2(y - cy, x - cx) / TAU) + 1) % 1;
      tiles.push({
        x,
        y,
        key: clamp(dist * 0.52 + ang * 0.16 + rng() * 0.12, 0, 0.78),
        size: (14 + rng() * 18) * (Math.min(w, h) / 720),
        rot: (rng() - 0.5) * 1.4,
        motif: (i % 3) as 0 | 1 | 2,
      });
    }

    const traceOrganicBlob = (bx: number, by: number, radius: number, idx: number, p: number) => {
      const steps = 64;
      ctx.beginPath();
      for (let j = 0; j <= steps; j++) {
        const a = (j / steps) * TAU;
        const n = fbm2D(Math.cos(a) * 1.55 + idx * 7.3, Math.sin(a) * 1.55 + p * 0.9, 3);
        const rr = radius * (1 + 0.26 * n + 0.045 * Math.sin(a * 7 + idx));
        const px = bx + Math.cos(a) * rr;
        const py = by + Math.sin(a) * rr;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    const startTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const p = clamp(elapsed / TRANSITION_DURATION_MS, 0, 1);

      ctx.clearRect(0, 0, w, h);

      // Envelope: swift luminous entry, soft watercolor dissolve to 0
      const masterFade = Math.sin(p * Math.PI) * (1 - seg(p, 0.76, 1));

      // ---- 1) Watercolor Wet-Paper Bloom Veil (`T.bleed`) ----
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const q = ease.inOut(seg(p, b.t0, b.t0 + 0.72));
        if (q <= 0.005) continue;

        const radius = q * maxDiag * 0.62 * b.scale;
        const fillAlpha = Math.sin(q * Math.PI) * 0.22 * (1 - seg(p, 0.7, 1));

        if (fillAlpha > 0.008) {
          ctx.save();
          traceOrganicBlob(b.x, b.y, radius, i, p);
          const rg = ctx.createRadialGradient(b.x, b.y, radius * 0.1, b.x, b.y, radius);
          if (b.hueKind === 0) {
            rg.addColorStop(0, `rgba(19, 52, 42, ${(fillAlpha * 1.2).toFixed(3)})`);
            rg.addColorStop(0.7, `rgba(41, 97, 79, ${(fillAlpha * 0.72).toFixed(3)})`);
            rg.addColorStop(1, 'rgba(201, 221, 212, 0)');
          } else if (b.hueKind === 1) {
            rg.addColorStop(0, `rgba(245, 196, 81, ${(fillAlpha * 0.95).toFixed(3)})`);
            rg.addColorStop(0.65, `rgba(232, 157, 60, ${(fillAlpha * 0.55).toFixed(3)})`);
            rg.addColorStop(1, 'rgba(255, 246, 229, 0)');
          } else {
            rg.addColorStop(0, `rgba(255, 246, 229, ${(fillAlpha * 0.85).toFixed(3)})`);
            rg.addColorStop(0.6, `rgba(201, 221, 212, ${(fillAlpha * 0.5).toFixed(3)})`);
            rg.addColorStop(1, 'rgba(201, 221, 212, 0)');
          }
          ctx.fillStyle = rg;
          ctx.fill();
          ctx.restore();
        }

        // Watercolor backrun pigment edge: fades completely before q = 0.58 (`transitions.js` rule!)
        if (q < 0.58) {
          const rimAlpha = Math.pow(1 - q / 0.58, 1.8) * 0.52;
          ctx.save();
          traceOrganicBlob(b.x, b.y, radius, i, p);
          ctx.strokeStyle =
            b.hueKind === 1
              ? `rgba(217, 164, 54, ${rimAlpha.toFixed(3)})`
              : `rgba(255, 246, 229, ${(rimAlpha * 0.85).toFixed(3)})`;
          ctx.lineWidth = Math.max(2, 5.5 * (1 - q));
          ctx.stroke();
          ctx.restore();
        }
      }

      // ---- 2) Diagonal Illuminated Gold-Leaf Ribbon Sweep (`18_klimt` + `05_gothic`) ----
      const sweepQ = ease.inOut(seg(p, 0.04, 0.92));
      if (sweepQ > 0 && sweepQ < 1) {
        const xc = lerp(-w * 0.35, w * 1.35, sweepQ);
        const bandW = w * 0.24;
        const bandAlpha = Math.sin(sweepQ * Math.PI) * 0.32;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.transform(1, 0, -0.45, 1, h * 0.22, 0);
        const grad = ctx.createLinearGradient(xc - bandW, 0, xc + bandW, 0);
        grad.addColorStop(0, 'rgba(245, 196, 81, 0)');
        grad.addColorStop(0.35, `rgba(245, 196, 81, ${(bandAlpha * 0.65).toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(255, 246, 229, ${(bandAlpha * 1.25).toFixed(3)})`);
        grad.addColorStop(0.65, `rgba(232, 157, 60, ${(bandAlpha * 0.65).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(232, 157, 60, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(xc - bandW, -20, bandW * 2, h + 40);
        ctx.restore();
      }

      // ---- 3) Klimt Spiral Gold-Leaf Flakes & Star Glints (`T.goldLeaf`) ----
      for (let i = 0; i < tiles.length; i++) {
        const tl = tiles[i];
        const q = clamp((p * 1.28 - tl.key) / 0.42, 0, 1);
        if (q <= 0 || q >= 1) continue;

        const enter = q < 0.45 ? ease.out(q / 0.45) : 1;
        const fadeOut = q < 0.45 ? 1 : 1 - ease.in((q - 0.45) / 0.55);
        const alpha = clamp(enter * fadeOut * 0.85, 0, 0.85);
        if (alpha <= 0.02) continue;

        const s = tl.size * (1.28 - 0.28 * enter);
        const spin = tl.rot * (1 - enter) + q * 1.1;
        const flip = Math.cos(q * Math.PI * 1.3 + i);

        ctx.save();
        ctx.translate(tl.x + Math.sin(q * Math.PI + i) * 18, tl.y - q * 22);
        ctx.rotate(spin);
        ctx.scale(1, Math.max(0.22, Math.abs(flip)));
        ctx.globalAlpha = alpha;

        const lg = ctx.createLinearGradient(-s * 0.5, -s * 0.5, s * 0.5, s * 0.5);
        lg.addColorStop(0, STORYBOOK_PALETTE.goldLo);
        lg.addColorStop(clamp(0.25 + q * 0.5, 0.1, 0.9), STORYBOOK_PALETTE.goldSpecular);
        lg.addColorStop(1, STORYBOOK_PALETTE.goldMid);
        ctx.fillStyle = lg;

        if (tl.motif === 0) {
          ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
          ctx.strokeStyle = 'rgba(75, 51, 35, 0.65)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-s * 0.5, -s * 0.5, s, s);
          // Embossed spiral inside gold square
          ctx.beginPath();
          for (let a = 0; a < Math.PI * 4; a += 0.35) {
            const rr = (s * 0.36 * a) / (Math.PI * 4);
            const px = Math.cos(a) * rr;
            const py = Math.sin(a) * rr;
            if (a === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        } else if (tl.motif === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.48, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(75, 51, 35, 0.6)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.28, 0, TAU);
          ctx.stroke();
        } else {
          // Diamond holly-gold flake
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.55);
          ctx.lineTo(s * 0.48, 0);
          ctx.lineTo(0, s * 0.55);
          ctx.lineTo(-s * 0.48, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Spark four-point star glint near peak of tile flash
        if (q > 0.25 && q < 0.65) {
          const gA = Math.sin(((q - 0.25) / 0.4) * Math.PI) * 0.85 * masterFade;
          drawFourPointGlint(ctx, tl.x, tl.y - q * 22, s * 0.35, gA);
        }
      }

      if (p < 1) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        setActiveTransition(null);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [activeTransition, enabled]);

  if (!enabled || !activeTransition) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full"
    />
  );
}
