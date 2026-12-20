/**
 * `SakugaButton` — Drop-in React semantic `<button>` with Sakuga VFX spring physics
 * and theme-calibrated canvas effects.
 *
 * Rules upheld:
 * - Renders a real semantic `<button>` with full keyboard (`Enter`/`Space`) & focus support.
 * - Plain at rest: zero idle animation, zero leftover inline `transform` once springs settle.
 * - Volume-preserving squash while pressed + overshoot on release via shared Sakuga `Spring`.
 * - Fires theme-calibrated Sakuga canvas VFX from the button's exact page rect on activation.
 * - State changes (`onClick`) happen immediately; effects strictly decorate them.
 * - Strict `prefers-reduced-motion` compliance (drops motion & canvas FX, keeps button intact).
 */

import React, { forwardRef, useCallback, useEffect, useRef } from 'react';
import {
  at,
  isReducedMotion,
  lerp,
  squashy,
  type SquashyController,
  type SquashyOptions,
} from './sakugaCore';
import { triggerSakuga, type SakugaPreset } from './sakugaPresets';
import {
  getSakugaProfile,
  type SakugaAppleMode,
  type SakugaThemeId,
} from './sakugaProfiles';

export interface SakugaButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** High-level Sakuga canvas reaction preset on click. Pass `'none'` to keep spring squash only. */
  sakugaPreset?: SakugaPreset | 'none';
  /** Active quiz theme ID. If omitted, automatically reads `<html data-theme>`. */
  themeId?: SakugaThemeId | (string & {});
  /** Apple Studio color mode. If omitted, automatically reads `<html data-apple-mode>`. */
  appleMode?: SakugaAppleMode;
  /** Disables both spring squash motion and canvas effects while preserving the semantic button. */
  disableSakuga?: boolean;
  /** Disables canvas effects while preserving spring squash physics. */
  disableCanvasFx?: boolean;
  /** Optional custom spring squash overrides (`low`, `wide`, `k`, `d`). */
  squashOptions?: Partial<Pick<SquashyOptions, 'low' | 'wide' | 'k' | 'd'>>;
  /** Normalized anchor point on the button rect for canvas VFX (default `{ x: 0.5, y: 0.5 }`). */
  fxAnchor?: { x?: number; y?: number };
  /** Scale multiplier applied to canvas effects (default `1`). */
  fxScale?: number;
}

export const SakugaButton = forwardRef<HTMLButtonElement, SakugaButtonProps>(
  function SakugaButton(
    {
      sakugaPreset = 'click',
      themeId,
      appleMode,
      disableSakuga = false,
      disableCanvasFx = false,
      squashOptions,
      fxAnchor,
      fxScale = 1,
      type = 'button',
      disabled,
      onClick,
      onPointerDown,
      onPointerUp,
      onPointerCancel,
      onPointerLeave,
      onKeyDown,
      onKeyUp,
      onBlur,
      children,
      ...rest
    },
    forwardedRef
  ) {
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const squashRef = useRef<SquashyController | null>(null);
    const tiltSignRef = useRef<number>(1);
    const disabledFlagRef = useRef<boolean>(Boolean(disabled || disableSakuga));

    disabledFlagRef.current = Boolean(disabled || disableSakuga);

    const setMergedRef = useCallback(
      (node: HTMLButtonElement | null) => {
        buttonRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const syncSpringConfig = useCallback(() => {
      const ctrl = squashRef.current;
      if (!ctrl) return null;
      const profile = getSakugaProfile(themeId, appleMode);
      ctrl.updateConfig({
        low: squashOptions?.low ?? profile.spring.low,
        wide: squashOptions?.wide ?? profile.spring.wide,
        k: squashOptions?.k ?? profile.spring.k,
        d: squashOptions?.d ?? profile.spring.d,
      });
      return profile;
    }, [themeId, appleMode, squashOptions?.low, squashOptions?.wide, squashOptions?.k, squashOptions?.d]);

    useEffect(() => {
      const el = buttonRef.current;
      if (!el) return;

      const profile = getSakugaProfile(themeId, appleMode);
      const ctrl = squashy(el, {
        low: squashOptions?.low ?? profile.spring.low,
        wide: squashOptions?.wide ?? profile.spring.wide,
        k: squashOptions?.k ?? profile.spring.k,
        d: squashOptions?.d ?? profile.spring.d,
        autoTick: true,
        isDisabled: () => disabledFlagRef.current,
      });
      squashRef.current = ctrl;

      return () => {
        ctrl.destroy();
        if (squashRef.current === ctrl) {
          squashRef.current = null;
        }
      };
      // Re-create only on mount/unmount; live config updates flow via syncSpringConfig.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      syncSpringConfig();
      if (disabled || disableSakuga) {
        const el = buttonRef.current;
        squashRef.current?.release();
        if (el && el.style.transform) {
          el.style.transform = '';
        }
      }
    }, [syncSpringConfig, disabled, disableSakuga]);

    const handlePointerDown = useCallback(
      (e: React.PointerEvent<HTMLButtonElement>) => {
        if (!disabled && !disableSakuga) {
          syncSpringConfig();
        }
        onPointerDown?.(e);
      },
      [disabled, disableSakuga, syncSpringConfig, onPointerDown]
    );

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (
          !disabled &&
          !disableSakuga &&
          !e.repeat &&
          (e.key === ' ' || e.key === 'Enter')
        ) {
          syncSpringConfig();
          squashRef.current?.press();
        }
        onKeyDown?.(e);
      },
      [disabled, disableSakuga, syncSpringConfig, onKeyDown]
    );

    const handleKeyUp = useCallback(
      (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === ' ' || e.key === 'Enter') {
          squashRef.current?.release();
        }
        onKeyUp?.(e);
      },
      [onKeyUp]
    );

    const handleClick = useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        const el = buttonRef.current;
        const fx = fxAnchor?.x ?? 0.5;
        const fy = fxAnchor?.y ?? 0.5;
        // Capture page rect BEFORE user onClick in case state updates unmount/move the button.
        const capturedPoint = el ? at(el, fx, fy) : null;

        // State changes happen immediately; Sakuga VFX only decorate them.
        onClick?.(e);

        if (disabled || disableSakuga || isReducedMotion()) return;

        const profile = syncSpringConfig() ?? getSakugaProfile(themeId, appleMode);
        const ctrl = squashRef.current;
        if (ctrl) {
          const targetLow = squashOptions?.low ?? profile.spring.low;
          const needsQuickSquash = ctrl.s.x > lerp(1, targetLow, 0.35);
          const tiltMag = profile.spring.tiltMax;
          const tiltDeg = tiltMag > 0 ? tiltMag * tiltSignRef.current : 0;
          tiltSignRef.current *= -1;

          ctrl.release();
          ctrl.kick({
            squashTo: needsQuickSquash ? lerp(1, targetLow, 0.72) : undefined,
            popVel: profile.spring.popImpulse,
            tiltDeg,
          });
        }

        if (!disableCanvasFx && sakugaPreset !== 'none' && capturedPoint) {
          triggerSakuga(sakugaPreset, capturedPoint, themeId, appleMode, {
            scale: fxScale,
          });
        }
      },
      [
        fxAnchor?.x,
        fxAnchor?.y,
        onClick,
        disabled,
        disableSakuga,
        syncSpringConfig,
        themeId,
        appleMode,
        squashOptions?.low,
        disableCanvasFx,
        sakugaPreset,
        fxScale,
      ]
    );

    return (
      <button
        {...rest}
        ref={setMergedRef}
        type={type}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={onPointerLeave}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={onBlur}
        onClick={handleClick}
      >
        {children}
      </button>
    );
  }
);

SakugaButton.displayName = 'SakugaButton';
