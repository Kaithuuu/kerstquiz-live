import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Undo2 } from 'lucide-react';
import type { PlayerAvatar, QuizThemeId } from '@shared/types';
import { resolvePresetAvatar, useTheme } from '../../theme';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { SakugaButton } from '../../vfx/sakuga';
import {
  getPlayerCardClass,
  getPlayerSecondaryBtnClass,
  getPlayerSubtleWellClass,
} from './playerThemeStyles';

interface AvatarDrawerProps {
  value: PlayerAvatar;
  onChange: (avatar: PlayerAvatar) => void;
}

const CANVAS_SIZE = 240;
const MAX_UNDO_STEPS = 5;

const DRAW_COLORS = [
  { id: 'white', label: 'Wit', hex: '#FFFFFF' },
  { id: 'gold', label: 'Goud', hex: '#F5C451' },
  { id: 'crimson', label: 'Rood', hex: '#E11D48' },
  { id: 'emerald', label: 'Smaragd', hex: '#10B981' },
  { id: 'blue', label: 'Blauw', hex: '#0071E3' },
  { id: 'purple', label: 'Paars', hex: '#A855F7' },
  { id: 'ink', label: 'Donkere inkt', hex: '#1D1D1F' },
  { id: 'orange', label: 'Oranje', hex: '#FB923C' },
] as const;

const BRUSH_SIZES = [
  { id: 'sm', label: 'S', size: 4 },
  { id: 'md', label: 'M', size: 9 },
  { id: 'lg', label: 'L', size: 16 },
] as const;

function getThemeCanvasBg(themeId: QuizThemeId, isLightMode: boolean): string {
  if (isLightMode) return '#FFFFFF';
  switch (themeId) {
    case 'pub_tavern':
      return '#1C100B';
    case 'pub_arcade':
      return '#0B0E1A';
    case 'pub_chalkboard':
      return '#18211E';
    case 'apple_studio':
      return '#141419';
    case 'christmas':
    default:
      return '#0A1F17';
  }
}

const EXPORT_SIZE = 128;

function exportCanvasDataUrl(canvas: HTMLCanvasElement): string {
  const offscreen = document.createElement('canvas');
  offscreen.width = EXPORT_SIZE;
  offscreen.height = EXPORT_SIZE;
  const ctx = offscreen.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, EXPORT_SIZE, EXPORT_SIZE);
    return offscreen.toDataURL('image/jpeg', 0.75);
  }
  return canvas.toDataURL('image/jpeg', 0.75);
}

export function AvatarDrawer({ value, onChange }: AvatarDrawerProps) {
  const { themeId, appleColorMode, theme, isLightMode, avatars } = useTheme();
  const canvasBg = getThemeCanvasBg(themeId, isLightMode);

  const [activeTab, setActiveTab] = useState<'draw' | 'preset'>(
    value.kind === 'drawing' ? 'draw' : 'preset'
  );
  const [selectedColor, setSelectedColor] = useState<string>(() =>
    isLightMode ? '#1D1D1F' : '#FFFFFF'
  );
  const [userPickedColor, setUserPickedColor] = useState(false);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1].size);
  const [isEraser, setIsEraser] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(value.kind === 'drawing');
  const [undoCount, setUndoCount] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const initializedRef = useRef(false);
  const historyRef = useRef<ImageData[]>([]);
  const baseId = useId();
  const presetTabId = `${baseId}-tab-preset`;
  const drawTabId = `${baseId}-tab-draw`;
  const presetPanelId = `${baseId}-panel-preset`;
  const drawPanelId = `${baseId}-panel-draw`;

  // Adapt initial brush color to light/dark background before user explicitly picks one
  useEffect(() => {
    if (!userPickedColor) {
      setSelectedColor(isLightMode ? '#1D1D1F' : '#FFFFFF');
    }
  }, [isLightMode, userPickedColor]);

  const fillCanvasBg = useCallback(
    (ctx: CanvasRenderingContext2D, bgHex: string = canvasBg) => {
      ctx.save();
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      ctx.restore();
    },
    [canvasBg]
  );

  const pushUndoSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    try {
      const snap = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      historyRef.current = [
        ...historyRef.current.slice(-(MAX_UNDO_STEPS - 1)),
        snap,
      ];
      setUndoCount(historyRef.current.length);
    } catch {
      // Ignore if canvas readback fails
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!initializedRef.current) {
      initializedRef.current = true;
      fillCanvasBg(ctx, canvasBg);

      if (
        value.kind === 'drawing' &&
        (value.value.startsWith('data:image/') ||
          value.value.startsWith('/uploads/'))
      ) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
        };
        img.src = value.value;
      }
      return;
    }

    // If the user hasn't drawn yet and the Host switches themes, refresh blank backdrop
    if (!hasDrawn) {
      fillCanvasBg(ctx, canvasBg);
    }
  }, [fillCanvasBg, canvasBg, hasDrawn, value]);

  const emitDrawing = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setHasDrawn(true);
    onChange({ kind: 'drawing', value: exportCanvasDataUrl(canvas) });
  }, [onChange]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  };

  const drawSegment = (
    from: { x: number; y: number },
    to: { x: number; y: number }
  ) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    ctx.strokeStyle = isEraser ? canvasBg : selectedColor;
    ctx.fillStyle = isEraser ? canvasBg : selectedColor;

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    // Ensure single tap produces a clean dot
    if (from.x === to.x && from.y === to.y) {
      ctx.beginPath();
      ctx.arc(to.x, to.y, brushSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    pushUndoSnapshot();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    drawSegment(pt, pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current ?? pt;
    drawSegment(prev, pt);
    lastPointRef.current = pt;
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    try {
      if (canvasRef.current?.hasPointerCapture(e.pointerId)) {
        canvasRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if capture was already released
    }
    emitDrawing();
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || historyRef.current.length === 0) return;

    playerTactileAudio.trigger('tap', themeId);
    const nextHistory = [...historyRef.current];
    const snapshot = nextHistory.pop();
    if (!snapshot) return;

    historyRef.current = nextHistory;
    setUndoCount(nextHistory.length);
    ctx.putImageData(snapshot, 0, 0);
    emitDrawing();
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    playerTactileAudio.trigger('tap', themeId);
    pushUndoSnapshot();
    fillCanvasBg(ctx, canvasBg);
    setHasDrawn(false);
    if (value.kind === 'drawing') {
      onChange({ kind: 'drawing', value: exportCanvasDataUrl(canvas) });
    }
  };

  const handleStampThemedAccent = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    playerTactileAudio.trigger('select', themeId);
    pushUndoSnapshot();

    ctx.save();

    if (themeId === 'christmas') {
      // Tilted Santa hat near top-center so players can draw a face underneath
      ctx.translate(120, 62);
      ctx.rotate(-0.12);

      ctx.beginPath();
      ctx.moveTo(-48, 22);
      ctx.quadraticCurveTo(-18, -42, 46, -24);
      ctx.quadraticCurveTo(22, -4, 44, 22);
      ctx.closePath();
      const grad = ctx.createLinearGradient(-40, -30, 40, 22);
      grad.addColorStop(0, '#E11D48');
      grad.addColorStop(1, '#9E1B24');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#7F1D1D';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-28, 12);
      ctx.quadraticCurveTo(-8, -22, 20, -18);
      ctx.strokeStyle = 'rgba(255, 246, 229, 0.35)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(50, -20, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();

      const puffs = [-42, -26, -9, 9, 26, 41];
      for (const px of puffs) {
        ctx.beginPath();
        ctx.arc(px, 22, 11, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.roundRect(-52, 14, 102, 16, 8);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();
    } else if (themeId === 'apple_studio') {
      // Crisp geometric 4-point Studio Sparkle near top-right corner
      ctx.translate(182, 54);
      const grad = ctx.createLinearGradient(-26, -26, 26, 26);
      grad.addColorStop(0, '#0071E3');
      grad.addColorStop(1, '#5AC8FA');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.quadraticCurveTo(4, -4, 28, 0);
      ctx.quadraticCurveTo(4, 4, 0, 28);
      ctx.quadraticCurveTo(-4, 4, -28, 0);
      ctx.quadraticCurveTo(-4, -4, 0, -28);
      ctx.closePath();
      ctx.fill();
    } else {
      // Golden Quiz Crown near top-center for Pub Tavern / Arcade / Chalkboard
      ctx.translate(120, 62);
      ctx.rotate(-0.08);
      const grad = ctx.createLinearGradient(-46, -24, 46, 22);
      grad.addColorStop(0, '#FFE066');
      grad.addColorStop(0.55, '#F5B841');
      grad.addColorStop(1, '#D97D2B');

      ctx.beginPath();
      ctx.moveTo(-44, 20);
      ctx.lineTo(-50, -18);
      ctx.lineTo(-20, 0);
      ctx.lineTo(0, -30);
      ctx.lineTo(20, 0);
      ctx.lineTo(50, -18);
      ctx.lineTo(44, 20);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#92400E';
      ctx.stroke();

      // Crown jewels
      const tips: Array<[number, number, string]> = [
        [-50, -18, '#38BDF8'],
        [0, -30, '#F43F5E'],
        [50, -18, '#38BDF8'],
      ];
      for (const [tx, ty, color] of tips) {
        ctx.beginPath();
        ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#FFFBEB';
        ctx.stroke();
      }
    }

    ctx.restore();
    emitDrawing();
  };

  const handleSelectTab = (tab: 'draw' | 'preset') => {
    playerTactileAudio.trigger('tap', themeId);
    setActiveTab(tab);
    if (tab === 'draw' && hasDrawn && canvasRef.current) {
      onChange({ kind: 'drawing', value: exportCanvasDataUrl(canvasRef.current) });
    }
  };

  // Detect if player currently holds a preset avatar from a different theme (e.g. after mid-session switch)
  const selectedPresetInCurrentTheme =
    value.kind === 'preset' && avatars.some((a) => a.id === value.value);
  const crossThemePreset =
    value.kind === 'preset' && !selectedPresetInCurrentTheme
      ? resolvePresetAvatar(value.value, themeId)
      : null;

  const stampLabel =
    themeId === 'christmas'
      ? '🎅 Kerstmuts stempel'
      : themeId === 'apple_studio'
      ? '✨ Vonk stempel'
      : '👑 Kroon stempel';

  return (
    <div
      className={`w-full p-3.5 ${getPlayerCardClass(themeId, isLightMode)}`}
    >
      {/* Tab switcher */}
      <div
        role="tablist"
        aria-label="Avatar kiezen of tekenen"
        className={`grid grid-cols-2 gap-1.5 rounded-2xl p-1.5 ${getPlayerSubtleWellClass(
          isLightMode
        )}`}
      >
        <button
          id={presetTabId}
          type="button"
          role="tab"
          aria-selected={activeTab === 'preset'}
          aria-controls={presetPanelId}
          onClick={() => handleSelectTab('preset')}
          className={`relative min-h-[44px] rounded-xl px-3 py-2 text-base font-bold transition-all ${
            activeTab === 'preset'
              ? 'bg-theme-accent text-theme-on-accent shadow-sm'
              : 'text-theme-secondary hover:text-theme-primary'
          }`}
        >
          <span>
            {theme.badgeEmoji} Avatars
          </span>
        </button>
        <button
          id={drawTabId}
          type="button"
          role="tab"
          aria-selected={activeTab === 'draw'}
          aria-controls={drawPanelId}
          onClick={() => handleSelectTab('draw')}
          className={`relative min-h-[44px] rounded-xl px-3 py-2 text-base font-bold transition-all ${
            activeTab === 'draw'
              ? 'bg-theme-accent text-theme-on-accent shadow-sm'
              : 'text-theme-secondary hover:text-theme-primary'
          }`}
        >
          <span>🎨 Teken zelf</span>
        </button>
      </div>

      {/* Draw tab (kept mounted so canvas state is preserved across tab switches) */}
      <div
        id={drawPanelId}
        role="tabpanel"
        aria-labelledby={drawTabId}
        hidden={activeTab !== 'draw'}
        className={
          activeTab === 'draw'
            ? 'mt-3.5 flex flex-col items-center gap-3'
            : 'hidden'
        }
      >
        <div
          className={`relative rounded-2xl p-1 ${
            isLightMode
              ? 'border border-black/15 bg-black/[0.04] shadow-sm'
              : 'bg-gradient-to-br from-theme-accent/50 via-theme-highlight/35 to-theme-reroll/40 shadow-glow'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            onLostPointerCapture={finishStroke}
            style={{ touchAction: 'none', backgroundColor: canvasBg }}
            className="block aspect-square w-[min(240px,calc(100vw-4.5rem))] touch-none select-none rounded-[14px] cursor-crosshair"
          />
          {!hasDrawn && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span
                className={`rounded-full px-3 py-1 text-sm font-semibold ${
                  isLightMode
                    ? 'border border-black/10 bg-white/90 text-theme-secondary shadow-sm'
                    : 'bg-black/55 text-theme-secondary'
                }`}
              >
                Teken met je vinger ✍️
              </span>
            </div>
          )}
        </div>

        {/* Color palette (44x44px touch targets) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {DRAW_COLORS.map((color) => {
            const active = !isEraser && selectedColor === color.hex;
            return (
              <button
                key={color.id}
                type="button"
                aria-label={color.label}
                aria-pressed={active}
                title={color.label}
                onClick={() => {
                  playerTactileAudio.trigger('tap', themeId);
                  setSelectedColor(color.hex);
                  setUserPickedColor(true);
                  setIsEraser(false);
                }}
                style={{ backgroundColor: color.hex }}
                className={`h-10 w-10 rounded-full border-2 transition-transform sm:h-11 sm:w-11 ${
                  active
                    ? 'scale-105 border-theme-accent ring-2 ring-theme-accent/65'
                    : isLightMode
                    ? 'border-black/20 hover:scale-105'
                    : 'border-white/35 hover:scale-105'
                }`}
              />
            );
          })}
        </div>

        {/* Brush sizes + tools (44x44px minimum touch targets) */}
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          <div
            className={`flex items-center gap-1 rounded-xl p-1 ${getPlayerSubtleWellClass(
              isLightMode
            )}`}
          >
            {BRUSH_SIZES.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-label={`Penseel ${b.label}`}
                aria-pressed={brushSize === b.size}
                onClick={() => {
                  playerTactileAudio.trigger('tap', themeId);
                  setBrushSize(b.size);
                }}
                className={`flex h-10 w-10 items-center justify-center rounded-lg text-sm font-bold transition ${
                  brushSize === b.size
                    ? 'bg-theme-accent text-theme-on-accent'
                    : 'text-theme-secondary hover:bg-theme-hover/50'
                }`}
                title={`Penseel ${b.label}`}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: b.size + 2, height: b.size + 2 }}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={isEraser}
            onClick={() => {
              playerTactileAudio.trigger('tap', themeId);
              setIsEraser((prev) => !prev);
            }}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-bold transition ${
              isEraser
                ? 'border-theme-accent bg-theme-accent/20 text-theme-accent'
                : getPlayerSecondaryBtnClass(isLightMode)
            }`}
          >
            🧹 Gum
          </button>

          <button
            type="button"
            disabled={undoCount === 0}
            onClick={handleUndo}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${getPlayerSecondaryBtnClass(
              isLightMode
            )}`}
          >
            <Undo2 aria-hidden="true" className="h-4 w-4" />
            <span>Ongedaan</span>
          </button>

          <button
            type="button"
            onClick={handleClear}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-bold transition ${
              isLightMode
                ? 'border-rose-600/25 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15'
                : 'border-rose-400/35 bg-theme-deep/75 text-rose-300 hover:bg-rose-500/15'
            }`}
          >
            🗑️ Wis
          </button>
        </div>

        <SakugaButton
          type="button"
          sakugaPreset="select"
          themeId={themeId}
          appleMode={appleColorMode}
          fxScale={0.85}
          onClick={handleStampThemedAccent}
          className={`w-full min-h-[44px] rounded-2xl border px-4 py-2 text-base font-bold shadow transition ${
            isLightMode
              ? 'border-theme-accent/35 bg-theme-accent/12 text-theme-accent hover:bg-theme-accent/18'
              : 'border-theme-accent/45 bg-gradient-to-r from-theme-danger/85 to-theme-highlight/85 text-white hover:brightness-110'
          }`}
        >
          {stampLabel}
        </SakugaButton>
      </div>

      {/* Preset icons tab (Active Theme's 12 presets) */}
      {activeTab === 'preset' && (
        <div
          id={presetPanelId}
          role="tabpanel"
          aria-labelledby={presetTabId}
          className="mt-3.5 space-y-2.5"
        >
          {crossThemePreset && (
            <div
              className={`flex items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-sm font-semibold ${getPlayerSubtleWellClass(
                isLightMode
              )}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg shadow-inner"
                  style={{ background: crossThemePreset.bg }}
                >
                  {crossThemePreset.emoji}
                </span>
                <span className="truncate text-theme-primary">
                  Huidig: <strong>{crossThemePreset.label}</strong>
                </span>
              </div>
              <span className="shrink-0 rounded-full bg-theme-accent/15 px-2 py-0.5 text-[11px] font-bold text-theme-accent">
                Behouden
              </span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
            {avatars.map((preset) => {
              const isSelected =
                value.kind === 'preset' && value.value === preset.id;
              return (
                <SakugaButton
                  key={preset.id}
                  type="button"
                  sakugaPreset="select"
                  themeId={themeId}
                  appleMode={appleColorMode}
                  fxScale={0.7}
                  aria-pressed={isSelected}
                  onClick={() => {
                    playerTactileAudio.trigger('select', themeId);
                    onChange({ kind: 'preset', value: preset.id });
                  }}
                  className={`relative flex min-h-[82px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border p-2 transition-colors ${
                    isSelected
                      ? isLightMode
                        ? 'border-theme-accent bg-theme-accent/12 ring-2 ring-theme-accent/45 shadow-sm'
                        : 'border-theme-accent bg-theme-accent/20 shadow-glow ring-2 ring-theme-accent/60'
                      : isLightMode
                      ? 'border-black/10 bg-white/80 hover:border-black/25 hover:bg-white'
                      : 'border-[var(--border-subtle)] bg-theme-deep/65 hover:border-[var(--border-strong)] hover:bg-theme-elevated/70'
                  }`}
                >
                  <span
                    className="flex h-11 w-11 items-center justify-center rounded-full text-2xl shadow-inner"
                    style={{ background: preset.bg }}
                  >
                    {preset.emoji}
                  </span>
                  <span className="w-full break-words text-center text-[13px] font-semibold leading-tight text-theme-secondary">
                    {preset.label}
                  </span>
                  {isSelected && (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-theme-accent text-sm font-black text-theme-on-accent shadow">
                      ✓
                    </span>
                  )}
                </SakugaButton>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
