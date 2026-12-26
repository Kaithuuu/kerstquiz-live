import { useEffect, useRef } from 'react';
import { shouldReduceMotion } from '../../lib/motion';

export interface ParticlesProps {
  className?: string;
  quantity?: number;
  staticity?: number;
  ease?: number;
  size?: number;
  color?: string;
  vx?: number;
  vy?: number;
  refreshKey?: string | number;
}

interface ParticleCircle {
  x: number;
  y: number;
  translateX: number;
  translateY: number;
  size: number;
  alpha: number;
  targetAlpha: number;
  dx: number;
  dy: number;
  magnetism: number;
}

function parseRgbString(input: string): [number, number, number] {
  const trimmed = input.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    const num = Number.parseInt(hex, 16);
    if (!Number.isNaN(num)) {
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    }
  }
  const parts = trimmed.match(/\d+/g);
  if (parts && parts.length >= 3) {
    return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
  }
  return [242, 184, 75];
}

function resolveThemeParticleRgb(explicitColor?: string): [number, number, number] {
  if (explicitColor) {
    return parseRgbString(explicitColor);
  }
  if (typeof window !== 'undefined') {
    const cssVal = getComputedStyle(document.documentElement).getPropertyValue(
      '--t-gold'
    );
    if (cssVal.trim()) {
      return parseRgbString(cssVal);
    }
  }
  return [242, 184, 75];
}

export function Particles({
  className = '',
  quantity = 38,
  staticity = 55,
  ease = 50,
  size = 0.85,
  color,
  vx = 0,
  vy = -0.08,
  refreshKey,
}: ParticlesProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = shouldReduceMotion();
    const isTvStage =
      typeof document !== 'undefined' &&
      document.documentElement.dataset.tvStage === 'true';
    const dpr = 1;

    let width = 0;
    let height = 0;
    let cachedRect = container.getBoundingClientRect();
    let rafId = 0;
    let rgb = resolveThemeParticleRgb(color);
    let fillColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    const mouse = { x: 0, y: 0, active: false };
    let circles: ParticleCircle[] = [];

    const createCircle = (): ParticleCircle => ({
      x: Math.random() * width,
      y: Math.random() * height,
      translateX: 0,
      translateY: 0,
      size: Math.max(0.8, Math.random() * 2 + size),
      alpha: reducedMotion ? 0.25 + Math.random() * 0.4 : 0,
      targetAlpha: Number((Math.random() * 0.55 + 0.15).toFixed(2)),
      dx: (Math.random() - 0.5) * 0.14,
      dy: (Math.random() - 0.5) * 0.14,
      magnetism: 0.2 + Math.random() * 3.2,
    });

    const drawAll = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = fillColor;
      for (let i = 0; i < circles.length; i++) {
        const c = circles[i];
        ctx.globalAlpha = c.alpha;
        ctx.beginPath();
        ctx.arc(c.x + c.translateX, c.y + c.translateY, c.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      cachedRect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(cachedRect.width));
      height = Math.max(1, Math.floor(cachedRect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cachedRect = canvas.getBoundingClientRect();
      rgb = resolveThemeParticleRgb(color);
      fillColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
      const count = Math.max(6, Math.min(120, quantity));
      circles = Array.from({ length: count }, createCircle);
      drawAll();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const x = e.clientX - cachedRect.left - width / 2;
      const y = e.clientY - cachedRect.top - height / 2;
      const inside =
        e.clientX >= cachedRect.left &&
        e.clientX <= cachedRect.right &&
        e.clientY >= cachedRect.top &&
        e.clientY <= cachedRect.bottom;
      mouse.active = inside;
      if (inside) {
        mouse.x = x;
        mouse.y = y;
      }
    };

    const minFrameMs = 1000 / 30;
    let lastDraw = 0;

    const animate = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(animate);
      if (now - lastDraw < minFrameMs - 1) return;
      const stepScale = lastDraw > 0 ? Math.min(2.5, (now - lastDraw) / 16.67) : 1;
      lastDraw = now;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = fillColor;
      for (let i = 0; i < circles.length; i++) {
        const c = circles[i];
        const edgeDist = Math.min(
          c.x + c.translateX - c.size,
          width - c.x - c.translateX - c.size,
          c.y + c.translateY - c.size,
          height - c.y - c.translateY - c.size
        );
        const edgeFactor = Math.max(0, Math.min(1, edgeDist / 24));
        if (edgeFactor >= 1) {
          c.alpha = Math.min(c.targetAlpha, c.alpha + 0.015 * stepScale);
        } else {
          c.alpha = c.targetAlpha * edgeFactor;
        }

        c.x += (c.dx + vx) * stepScale;
        c.y += (c.dy + vy) * stepScale;

        if (!isTvStage) {
          const targetTx = mouse.active ? mouse.x / (staticity / c.magnetism) : 0;
          const targetTy = mouse.active ? mouse.y / (staticity / c.magnetism) : 0;
          c.translateX += (targetTx - c.translateX) / ease;
          c.translateY += (targetTy - c.translateY) / ease;
        }

        ctx.globalAlpha = c.alpha;
        ctx.beginPath();
        ctx.arc(c.x + c.translateX, c.y + c.translateY, c.size, 0, Math.PI * 2);
        ctx.fill();

        if (
          c.x < -c.size ||
          c.x > width + c.size ||
          c.y < -c.size ||
          c.y > height + c.size
        ) {
          circles[i] = createCircle();
        }
      }
      ctx.globalAlpha = 1;
    };

    resize();
    const ro = new ResizeObserver(() => resize());
    ro.observe(container);

    // Watch root data-theme changes to refresh color when no explicit color passed
    const mo = !color
      ? new MutationObserver(() => {
          rgb = resolveThemeParticleRgb();
          fillColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
          if (reducedMotion) {
            drawAll();
          }
        })
      : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-apple-mode'],
    });

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!reducedMotion && !rafId) {
        lastDraw = 0;
        rafId = window.requestAnimationFrame(animate);
      }
    };

    if (!reducedMotion) {
      if (!isTvStage) {
        window.addEventListener('pointermove', handlePointerMove, { passive: true });
      }
      document.addEventListener('visibilitychange', handleVisibilityChange);
      if (!document.hidden) {
        rafId = window.requestAnimationFrame(animate);
      }
    }

    return () => {
      ro.disconnect();
      mo?.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
      circles = [];
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [color, ease, quantity, refreshKey, size, staticity, vx, vy]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

export default Particles;
