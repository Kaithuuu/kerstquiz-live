import { Suspense, lazy } from 'react';
import type { AppleColorMode, QuizThemeId } from '@shared/types';
import { DotPattern } from '../magic';
import { isPixelFxThemeVariant } from '../../vfx/pixelfx/types';

const HuashuChristmasCanvas = lazy(() =>
  import('../../vfx/huashu/HuashuChristmasCanvas').then((m) => ({
    default: m.HuashuChristmasCanvas,
  })),
);

const PixelFxStage = lazy(() =>
  import('../../vfx/pixelfx/PixelFxStage').then((m) => ({
    default: m.PixelFxStage,
  })),
);

export interface PlayerThemeBackdropProps {
  themeId: QuizThemeId;
  appleColorMode: AppleColorMode;
  phase?: string;
  urgent?: boolean;
}

/**
 * Lightweight 60fps mobile/tablet theme backdrop for `/play`.
 * - `pub_tavern` / `pub_arcade` / `pub_chalkboard`: PixelFxStage (`surface="mobile"`)
 *   layered over rich `.theme-stage-bg` + subtle theme texture.
 * - `christmas`: HuashuChristmasCanvas (`surface="mobile"`) watercolor & gold-leaf storybook canvas.
 * - `apple_studio` (light & dark): Clean luminous Porcelain / Obsidian Titanium with subtle DotPattern.
 */
export function PlayerThemeBackdrop({
  themeId,
  appleColorMode,
  phase,
  urgent = false,
}: PlayerThemeBackdropProps) {
  const isAppleLight = themeId === 'apple_studio' && appleColorMode === 'light';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none theme-stage-bg"
    >
      {/* Theme-specific subtle base texture */}
      {themeId === 'pub_tavern' && (
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 90% 42% at 50% 100%, rgba(217, 125, 43, 0.2), transparent 72%), repeating-linear-gradient(90deg, rgba(253, 245, 232, 0.015) 0px, rgba(253, 245, 232, 0.015) 2px, transparent 2px, transparent 18px)',
          }}
        />
      )}

      {themeId === 'pub_arcade' && (
        <div className="theme-arcade-crt absolute inset-0 opacity-70" />
      )}

      {themeId === 'pub_chalkboard' && (
        <div
          className="absolute inset-0 opacity-75"
          style={{
            backgroundImage:
              'radial-gradient(rgba(247, 245, 238, 0.05) 1px, transparent 0), radial-gradient(rgba(247, 245, 238, 0.03) 1px, transparent 0)',
            backgroundSize: '26px 26px',
            backgroundPosition: '0 0, 13px 13px',
          }}
        />
      )}

      {/* PixelFX live pixel-art engine for the 3 PubQuiz themes */}
      {isPixelFxThemeVariant(themeId) && (
        <Suspense fallback={null}>
          <PixelFxStage
            variant={themeId}
            phase={phase}
            surface="mobile"
            urgent={urgent}
            zIndex={2}
            lightStrength={themeId === 'pub_chalkboard' ? 0.78 : 0.88}
          />
        </Suspense>
      )}

      {/* Huashu Art Motion watercolor + gold-leaf canvas for Christmas */}
      {themeId === 'christmas' && (
        <Suspense fallback={null}>
          <HuashuChristmasCanvas
            phase={phase}
            urgent={urgent}
            surface="mobile"
            enabled
          />
        </Suspense>
      )}

      {/* Apple Studio Porcelain / Obsidian clean subtle dot matrix */}
      {themeId === 'apple_studio' && (
        <>
          <DotPattern
            width={24}
            height={24}
            cr={1.05}
            className={
              isAppleLight
                ? 'text-theme-primary/10'
                : 'text-theme-primary/15'
            }
          />
          {urgent && (
            <div
              className="absolute inset-0 transition-opacity duration-300"
              style={{
                background: isAppleLight
                  ? 'radial-gradient(ellipse at 50% 0%, rgba(255, 59, 48, 0.1), transparent 55%)'
                  : 'radial-gradient(ellipse at 50% 0%, rgba(255, 69, 58, 0.16), transparent 55%)',
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

export default PlayerThemeBackdrop;
