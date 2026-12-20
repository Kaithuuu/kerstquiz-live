import type { PowerUpId, QuizThemeId } from '@shared/types';

/**
 * Shared theme-adaptive class helpers for all `/play` mobile components.
 * Ensures crisp readability and intentional craft across all 5 themes
 * (pub_tavern, pub_arcade, pub_chalkboard, christmas, apple_studio Light & Dark).
 */

export function getPlayerCardClass(
  themeId: QuizThemeId,
  isLightMode: boolean,
  elevated = false
): string {
  if (themeId === 'apple_studio') {
    return isLightMode
      ? `apple-liquid-glass rounded-3xl ${
          elevated ? 'shadow-[0_18px_44px_rgba(15,23,42,0.1)]' : 'shadow-glass'
        }`
      : `apple-liquid-glass rounded-3xl ${
          elevated ? 'shadow-[0_22px_52px_rgba(0,0,0,0.62)]' : 'shadow-glass'
        }`;
  }

  if (themeId === 'pub_arcade') {
    return `theme-arcade-bevel rounded-2xl backdrop-blur-md ${
      elevated ? 'shadow-arcade' : 'shadow-lg'
    }`;
  }

  if (themeId === 'pub_chalkboard') {
    return `theme-chalkboard-surface rounded-2xl backdrop-blur-sm ${
      elevated ? 'shadow-xl' : 'shadow-lg'
    }`;
  }

  if (themeId === 'pub_tavern') {
    return `theme-tavern-wood rounded-3xl backdrop-blur-md ${
      elevated ? 'shadow-glow' : 'shadow-lg'
    }`;
  }

  // christmas (Storybook watercolor + brushed gold-leaf)
  return `theme-storybook-card rounded-3xl backdrop-blur-md ${
    elevated ? 'shadow-glow' : 'shadow-lg'
  }`;
}

export function getPlayerInputClass(
  themeId: QuizThemeId,
  isLightMode: boolean
): string {
  if (isLightMode) {
    return 'rounded-2xl border border-black/15 bg-white/95 text-theme-primary placeholder:text-theme-muted shadow-sm focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-accent/25';
  }
  if (themeId === 'pub_arcade') {
    return 'rounded-xl border border-theme-reroll/35 bg-theme-deep/90 text-theme-primary placeholder:text-theme-muted focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-reroll/35';
  }
  return 'rounded-2xl border border-[var(--border-strong)] bg-theme-deep/90 text-theme-primary placeholder:text-theme-muted focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-accent/30';
}

export function getPlayerSubtleWellClass(isLightMode: boolean): string {
  return isLightMode
    ? 'border border-black/[0.08] bg-black/[0.035] text-theme-secondary'
    : 'border border-[var(--border-subtle)] bg-theme-sunken/60 text-theme-secondary';
}

export function getPlayerSecondaryBtnClass(isLightMode: boolean): string {
  return isLightMode
    ? 'border border-black/15 bg-white/85 text-theme-primary shadow-sm hover:bg-white active:scale-[0.98]'
    : 'border border-[var(--border-strong)] bg-theme-deep/80 text-theme-primary hover:bg-theme-elevated active:scale-[0.98]';
}

export function getPlayerPrimaryCtaClass(
  themeId: QuizThemeId,
  isLightMode: boolean
): string {
  if (themeId === 'apple_studio') {
    return isLightMode
      ? 'bg-theme-accent text-theme-on-accent shadow-[0_8px_24px_rgba(0,113,227,0.3)] hover:brightness-105'
      : 'bg-theme-accent text-theme-on-accent shadow-[0_8px_24px_rgba(41,151,255,0.32)] hover:brightness-110';
  }
  if (themeId === 'pub_arcade') {
    return 'border border-theme-accent/70 bg-gradient-to-r from-theme-accent via-theme-accent2 to-theme-accent text-theme-on-accent shadow-glow hover:brightness-105';
  }
  return 'border border-theme-accent/50 bg-gradient-to-r from-theme-accent to-theme-accent2 text-theme-on-accent shadow-glow hover:brightness-105';
}

export type SemanticTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'power'
  | 'streak'
  | 'neutral';

export function getSemanticToneClass(
  tone: SemanticTone,
  isLightMode: boolean
): string {
  if (isLightMode) {
    switch (tone) {
      case 'success':
        return 'border-emerald-600/30 bg-emerald-500/12 text-emerald-800';
      case 'warning':
        return 'border-amber-600/35 bg-amber-500/15 text-amber-900';
      case 'danger':
        return 'border-rose-600/30 bg-rose-500/12 text-rose-800';
      case 'info':
        return 'border-sky-600/30 bg-sky-500/12 text-sky-900';
      case 'power':
        return 'border-purple-600/30 bg-purple-500/12 text-purple-900';
      case 'streak':
        return 'border-orange-600/35 bg-orange-500/15 text-orange-800';
      case 'neutral':
      default:
        return 'border-black/10 bg-black/[0.045] text-theme-secondary';
    }
  }

  switch (tone) {
    case 'success':
      return 'border-emerald-400/50 bg-emerald-950/85 text-emerald-100';
    case 'warning':
      return 'border-amber-400/55 bg-amber-950/85 text-amber-100';
    case 'danger':
      return 'border-rose-400/55 bg-rose-950/88 text-rose-100';
    case 'info':
      return 'border-theme-reroll/50 bg-sky-950/75 text-sky-100';
    case 'power':
      return 'border-purple-400/50 bg-purple-950/75 text-purple-100';
    case 'streak':
      return 'border-orange-400/50 bg-orange-500/20 text-orange-200';
    case 'neutral':
    default:
      return 'border-[var(--border-subtle)] bg-theme-deep/75 text-theme-secondary';
  }
}

export function isOffensivePowerUp(powerUpId: PowerUpId | 'random'): boolean {
  return (
    powerUpId === 'christmas_heist' ||
    powerUpId === 'grinch_bet' ||
    powerUpId === 'gift_swap' ||
    powerUpId === 'spy_copy'
  );
}

export function getNamePlaceholder(themeId: QuizThemeId): string {
  switch (themeId) {
    case 'christmas':
      return 'Bijv. Tante Truus';
    case 'pub_tavern':
      return 'Bijv. Barman Bob';
    case 'pub_arcade':
      return 'Bijv. Player One';
    case 'pub_chalkboard':
      return 'Bijv. Team Krijt';
    case 'apple_studio':
    default:
      return 'Jouw voornaam';
  }
}
