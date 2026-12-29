import { memo } from 'react';
import { useReducedMotionConfig } from 'framer-motion';
import type { AppleColorMode, GamePhase, QuizThemeId } from '@shared/types';
import {
  HuashuChristmasCanvas,
  HuashuTransitionOverlay,
} from '../../vfx/huashu';
import {
  PixelFxStage,
  isPixelFxThemeVariant,
} from '../../vfx/pixelfx';
import { DotPattern, Particles, RetroGrid } from '../magic';

export interface TvThemeBackdropProps {
  themeId: QuizThemeId;
  appleColorMode: AppleColorMode;
  phase?: GamePhase | string;
  phaseKey: string;
  urgent?: boolean;
  enabled?: boolean;
  /** Christmas background sharpness (1 = full) for devices that can't keep up. */
  renderScale?: number;
}

/**
 * Theme-bespoke full-bleed stage backdrop for `/tv`.
 * - `pub_tavern` / `pub_arcade` / `pub_chalkboard`: PixelFX live sprite stage + bespoke architectural framing
 * - `christmas`: Huashu Art Motion real-time Ghibli watercolor & Van Gogh finale canvas + watercolor transition overlay
 * - `apple_studio`: Apple Keynote Liquid Glass Light Porcelain / Obsidian Titanium Pro studio aura
 */
export const TvThemeBackdrop = memo(function TvThemeBackdrop({
  themeId,
  appleColorMode,
  phase = 'LOBBY',
  phaseKey,
  urgent = false,
  enabled = true,
  renderScale = 1,
}: TvThemeBackdropProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  if (!enabled) return null;
  const isLightMode = themeId === 'apple_studio' && appleColorMode === 'light';
  const isFinale =
    phase === 'FINALE_AWARDS' ||
    phase === 'FINALE_PODIUM' ||
    phase === 'FINALE_RESULTS';

  // 1. Pub themes: PixelFX live sprite canvas + bespoke CSS stage dressing
  if (isPixelFxThemeVariant(themeId)) {
    return (
      <>
        {/* Architectural base dressing beneath PixelFX */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          {themeId === 'pub_tavern' && (
            <>
              {/* Subtle mahogany wainscoting frame & warm hearth vignette */}
              <div
                className="absolute inset-0 opacity-70"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(90deg, rgba(242,184,75,0.03) 0px, rgba(242,184,75,0.03) 1px, transparent 1px, transparent 96px)',
                }}
              />
              <div
                className="absolute inset-x-0 bottom-0 h-56"
                style={{
                  background:
                    'radial-gradient(ellipse 68% 85% at 50% 105%, rgba(217,125,43,0.28), rgba(168,42,46,0.12) 55%, transparent 80%)',
                }}
              />
              {/* Burnished brass stage frame */}
              <div className="absolute inset-3 rounded-3xl border border-theme-accent/20 shadow-[inset_0_0_90px_rgba(8,3,2,0.72)]" />
              {urgent && (
                <div
                  className={`absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_48%,rgba(217,72,65,0.34)_100%)] ${
                    prefersReducedMotion ? '' : 'animate-pulse-soft'
                  }`}
                />
              )}
            </>
          )}

          {themeId === 'pub_arcade' && (
            <>
              {/* Perspective neon RetroGrid */}
              {enabled && (
                <RetroGrid
                  angle={64}
                  cellSize={54}
                  opacity={urgent ? 0.52 : 0.36}
                  lineColor={
                    urgent
                      ? 'rgba(255, 59, 139, 0.55)'
                      : isFinale
                      ? 'rgba(255, 210, 63, 0.45)'
                      : 'rgba(0, 229, 255, 0.42)'
                  }
                  fadeColor="#090B14"
                />
              )}
              {/* Arcade horizon neon bloom */}
              <div
                className="absolute inset-x-0 top-0 h-64"
                style={{
                  background: urgent
                    ? 'radial-gradient(ellipse 75% 65% at 50% -10%, rgba(255,59,139,0.34), transparent 72%)'
                    : 'radial-gradient(ellipse 75% 65% at 50% -10%, rgba(0,229,255,0.20), rgba(185,110,255,0.12) 48%, transparent 72%)',
                }}
              />
              {/* CRT scanline sheen + neon cabinet bezel */}
              <div className="theme-arcade-crt absolute inset-0 opacity-85" />
              <div
                className={`absolute inset-2.5 rounded-2xl border-2 transition-colors duration-300 ${
                  urgent
                    ? 'border-[#FF3B8B]/75 shadow-[inset_0_0_52px_rgba(255,59,139,0.35)]'
                    : 'border-theme-reroll/30 shadow-[inset_0_0_48px_rgba(0,229,255,0.12)]'
                }`}
              />
            </>
          )}

          {themeId === 'pub_chalkboard' && (
            <>
              {/* Tactile dark slate texture & warm overhead pub lamp pool */}
              <div
                className="absolute inset-0 opacity-90"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(247,245,238,0.032) 1px, transparent 0), radial-gradient(rgba(247,245,238,0.022) 1px, transparent 0)',
                  backgroundSize: '26px 26px',
                  backgroundPosition: '0 0, 13px 13px',
                }}
              />
              <div
                className="absolute inset-x-0 top-0 h-72"
                style={{
                  background:
                    'radial-gradient(ellipse 64% 68% at 50% -6%, rgba(243,201,105,0.22), rgba(227,158,72,0.06) 58%, transparent 80%)',
                }}
              />
              {/* Clean double hand-drawn chalk frame with brass corner pins */}
              <div className="absolute inset-3.5 rounded-2xl border border-[#F7F5EE]/22 shadow-[inset_0_0_64px_rgba(0,0,0,0.45)]" />
              <div className="absolute inset-5 rounded-xl border border-dashed border-[#F7F5EE]/12" />
              <span className="absolute left-5 top-5 h-2.5 w-2.5 rounded-full bg-theme-accent/70 shadow-[0_0_10px_rgba(243,201,105,0.5)]" />
              <span className="absolute right-5 top-5 h-2.5 w-2.5 rounded-full bg-theme-accent/70 shadow-[0_0_10px_rgba(243,201,105,0.5)]" />
              <span className="absolute bottom-5 left-5 h-2.5 w-2.5 rounded-full bg-theme-accent/70 shadow-[0_0_10px_rgba(243,201,105,0.5)]" />
              <span className="absolute bottom-5 right-5 h-2.5 w-2.5 rounded-full bg-theme-accent/70 shadow-[0_0_10px_rgba(243,201,105,0.5)]" />
              {urgent && (
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_54%,rgba(224,102,96,0.28)_100%)]" />
              )}
            </>
          )}
        </div>

        {/* Live PixelFX Sprite & Character Stage */}
        {enabled && (
          <PixelFxStage
            variant={themeId}
            phase={phase}
            surface="tv"
            urgent={urgent}
            zIndex={10}
            lightStrength={themeId === 'pub_chalkboard' ? 0.65 : 1}
          />
        )}
      </>
    );
  }

  // 2. Christmas: Huashu Art Motion Painterly Canvas + Wet-Paper Transition Overlay
  if (themeId === 'christmas') {
    return (
      <>
        <HuashuChristmasCanvas
          phase={phase}
          urgent={urgent}
          surface="tv"
          renderScale={renderScale}
          enabled={enabled}
        />
        <HuashuTransitionOverlay phaseKey={phaseKey} enabled={enabled} />
      </>
    );
  }

  // 3. Apple Studio: Light Porcelain & Liquid Glass OR Obsidian Titanium Pro
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Luminous Keynote studio mesh (soft multi-stop radials without costly blur-3xl GPU passes) */}
      {isLightMode ? (
        <>
          <div
            className="absolute -left-24 -top-24 h-[38rem] w-[38rem] rounded-full"
            style={{
              background: urgent
                ? 'radial-gradient(circle, rgba(255,59,48,0.16) 0%, rgba(255,59,48,0.06) 42%, transparent 72%)'
                : 'radial-gradient(circle, rgba(0,113,227,0.15) 0%, rgba(0,113,227,0.05) 42%, transparent 72%)',
            }}
          />
          <div
            className="absolute -right-24 top-12 h-[36rem] w-[36rem] rounded-full"
            style={{
              background: isFinale
                ? 'radial-gradient(circle, rgba(175,82,222,0.13) 0%, rgba(0,113,227,0.06) 48%, transparent 74%)'
                : 'radial-gradient(circle, rgba(90,200,250,0.18) 0%, rgba(90,200,250,0.06) 44%, transparent 72%)',
            }}
          />
          <div
            className="absolute bottom-[-10rem] left-1/2 h-[30rem] w-[50rem] -translate-x-1/2 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,255,255,0.82) 0%, rgba(0,113,227,0.05) 52%, transparent 76%)',
            }}
          />
          <DotPattern
            width={24}
            height={24}
            cr={1.1}
            className="text-[#1D1D1F]/[0.08]"
          />
          {enabled && (
            <Particles
              className="absolute inset-0 opacity-55"
              quantity={26}
              size={0.9}
              staticity={75}
              ease={65}
              color="#0071E3"
              vy={-0.05}
              refreshKey="apple-light"
            />
          )}
        </>
      ) : (
        <>
          {/* Obsidian Titanium Pro anodized sheen */}
          <div
            className="absolute -left-24 -top-20 h-[40rem] w-[40rem] rounded-full"
            style={{
              background: urgent
                ? 'radial-gradient(circle, rgba(255,69,58,0.20) 0%, rgba(255,69,58,0.07) 44%, transparent 72%)'
                : 'radial-gradient(circle, rgba(41,151,255,0.16) 0%, rgba(41,151,255,0.05) 44%, transparent 72%)',
            }}
          />
          <div
            className="absolute -right-20 top-10 h-[38rem] w-[38rem] rounded-full"
            style={{
              background: isFinale
                ? 'radial-gradient(circle, rgba(191,90,242,0.18) 0%, rgba(100,210,255,0.08) 48%, transparent 74%)'
                : 'radial-gradient(circle, rgba(100,210,255,0.12) 0%, rgba(100,210,255,0.04) 44%, transparent 72%)',
            }}
          />
          <DotPattern
            width={24}
            height={24}
            cr={1.05}
            className="text-white/[0.08]"
          />
          {enabled && (
            <Particles
              className="absolute inset-0 opacity-60"
              quantity={28}
              size={0.85}
              staticity={72}
              ease={60}
              color="#64D2FF"
              vy={-0.05}
              refreshKey="apple-dark"
            />
          )}
        </>
      )}
    </div>
  );
});
