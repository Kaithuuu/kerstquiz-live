/**
 * Theme-Calibrated Sakuga Intensity Profiles.
 *
 * Calibrates Sakuga VFX intensity, flat cel-shaded palettes, ink line weights,
 * and Spring squash-and-overshoot dynamics across all 5 quiz themes:
 *
 * - `pub_arcade` & `pub_tavern` (`full`):
 *     Full anime Sakuga — bold squash/overshoot, impact burst, speed lines, slash,
 *     puff, donut, shards, ticks, AND manga SFX lettering (`ドン`, `カチッ`, `シュッ`,
 *     `ポン`, `ズザッ`, `ゴゴゴゴ`) with theme-matched flat ink/accent/highlight colors.
 *
 * - `pub_chalkboard` & `christmas` (`stylized`):
 *     Tactile spring squash + stylized gold/chalk burst, splash, kira glints,
 *     shards, slash, ring — NO Japanese lettering, softer ink lines matched to
 *     slate chalk or illuminated storybook gold.
 *
 * - `apple_studio` (`light` & `dark`, `minimal`):
 *     Ultra-refined Apple spring response (subtle volume-preserving micro-squash),
 *     hairline crisp expanding `ring` + delicate specular `kira` glints ONLY
 *     (NO smoke puffs, NO manga lettering, NO heavy cartoon outlines).
 */

import type { SakugaPalette } from './sakugaCore';

export type SakugaThemeId =
  | 'pub_tavern'
  | 'pub_arcade'
  | 'pub_chalkboard'
  | 'christmas'
  | 'apple_studio';

export type SakugaAppleMode = 'light' | 'dark';

export type SakugaIntensity = 'full' | 'stylized' | 'minimal';

export interface SakugaSpringConfig {
  /** Target vertical scale while held down (e.g. 0.78 full, 0.85 stylized, 0.94 minimal). */
  low: number;
  /** Horizontal volume-preservation factor. */
  wide: number;
  /** Press spring stiffness. */
  k: number;
  /** Press spring damping. */
  d: number;
  /** Pop velocity impulse on release/click. */
  popImpulse: number;
  /** Maximum subtle tilt impulse in degrees (0 for Apple Studio minimal). */
  tiltMax: number;
}

export interface SakugaThemeProfile {
  themeId: SakugaThemeId;
  appleMode?: SakugaAppleMode;
  intensity: SakugaIntensity;
  /** Whether traced Japanese manga SFX lettering (`ドン`, `カチッ`, etc.) is enabled. */
  allowSfxWords: boolean;
  /** Whether smoke puffs (`puff`) and smoke rings (`donut`) are enabled. */
  allowSmoke: boolean;
  /** Whether bold cartoon outlines are used (false for Apple Studio hairline crispness). */
  allowHeavyOutlines: boolean;
  /** Default lettering style for `full` intensity themes. */
  defaultSfxStyle: 'solid' | 'hollow' | 'dotted';
  /** Base line-width multiplier applied to drawn shapes. */
  lineScale: number;
  /** Overall radius/size scale multiplier for canvas effects. */
  effectScale: number;
  /** Default flat cel-shaded palette for general interactions. */
  palette: SakugaPalette;
  /** Celebratory palette for `correct`, `streak`, and `podium`. */
  correctPalette: SakugaPalette;
  /** Misfire/skid palette for `wrong`. */
  wrongPalette: SakugaPalette;
  /** Dramatic palette for `powerup`. */
  powerupPalette: SakugaPalette;
  /** Whirlwind palette for `reroll`. */
  rerollPalette: SakugaPalette;
  /** Spring squash-and-overshoot tuning for interactive controls. */
  spring: SakugaSpringConfig;
}

export const PUB_ARCADE_PROFILE: SakugaThemeProfile = {
  themeId: 'pub_arcade',
  intensity: 'full',
  allowSfxWords: true,
  allowSmoke: true,
  allowHeavyOutlines: true,
  defaultSfxStyle: 'solid',
  lineScale: 1.08,
  effectScale: 1.05,
  palette: {
    fill: '#FFFDF0',
    shade: '#38E8FF',
    line: '#100B2C',
    accent: '#FF3D9A',
    ink: '#100B2C',
    sfx: ['#FFE600', '#100B2C'],
  },
  correctPalette: {
    fill: '#FFFDF0',
    shade: '#4ADE80',
    line: '#0B2418',
    accent: '#FFE600',
    ink: '#0B2418',
    sfx: ['#4ADE80', '#0B2418'],
  },
  wrongPalette: {
    fill: '#FFE8EC',
    shade: '#FF4D6D',
    line: '#2B0714',
    accent: '#FF2A5F',
    ink: '#2B0714',
    sfx: ['#FF3D68', '#2B0714'],
  },
  powerupPalette: {
    fill: '#FFFDF0',
    shade: '#C084FC',
    line: '#170B3B',
    accent: '#FF3D9A',
    ink: '#170B3B',
    sfx: ['#FFE600', '#170B3B'],
  },
  rerollPalette: {
    fill: '#F0FDFF',
    shade: '#22D3EE',
    line: '#0C1E33',
    accent: '#FFE600',
    ink: '#0C1E33',
    sfx: ['#38E8FF', '#0C1E33'],
  },
  spring: {
    low: 0.78,
    wide: 0.56,
    k: 560,
    d: 14,
    popImpulse: 2.1,
    tiltMax: 2.8,
  },
};

export const PUB_TAVERN_PROFILE: SakugaThemeProfile = {
  themeId: 'pub_tavern',
  intensity: 'full',
  allowSfxWords: false,
  allowSmoke: true,
  allowHeavyOutlines: true,
  defaultSfxStyle: 'hollow',
  lineScale: 1.0,
  effectScale: 1.0,
  palette: {
    fill: '#FFF6DF',
    shade: '#F4B547',
    line: '#2A160C',
    accent: '#FF6B35',
    ink: '#2A160C',
    sfx: ['#FFF6DF', '#2A160C'],
  },
  correctPalette: {
    fill: '#FFF9E6',
    shade: '#EAB308',
    line: '#2A160C',
    accent: '#4ADE80',
    ink: '#2A160C',
    sfx: ['#FACC15', '#2A160C'],
  },
  wrongPalette: {
    fill: '#FFE8DD',
    shade: '#D97757',
    line: '#2A120C',
    accent: '#E63946',
    ink: '#2A120C',
    sfx: ['#FF6B5B', '#2A120C'],
  },
  powerupPalette: {
    fill: '#FFF6DF',
    shade: '#F59E0B',
    line: '#2A160C',
    accent: '#FF5722',
    ink: '#2A160C',
    sfx: ['#FBBF24', '#2A160C'],
  },
  rerollPalette: {
    fill: '#FFF8EB',
    shade: '#D4A373',
    line: '#2A160C',
    accent: '#38BDF8',
    ink: '#2A160C',
    sfx: ['#FFF6DF', '#2A160C'],
  },
  spring: {
    low: 0.8,
    wide: 0.52,
    k: 520,
    d: 15,
    popImpulse: 1.85,
    tiltMax: 2.4,
  },
};

export const PUB_CHALKBOARD_PROFILE: SakugaThemeProfile = {
  themeId: 'pub_chalkboard',
  intensity: 'stylized',
  allowSfxWords: false,
  allowSmoke: false,
  allowHeavyOutlines: true,
  defaultSfxStyle: 'hollow',
  lineScale: 0.8,
  effectScale: 0.88,
  palette: {
    fill: '#F8F7F2',
    shade: '#D6C9A5',
    line: '#47525E',
    accent: '#F4C152',
    ink: '#263038',
    sfx: ['#F8F7F2', '#263038'],
  },
  correctPalette: {
    fill: '#F8F7F2',
    shade: '#A7D7B8',
    line: '#3F5C4E',
    accent: '#F4C152',
    ink: '#263038',
    sfx: ['#F8F7F2', '#263038'],
  },
  wrongPalette: {
    fill: '#F9ECE8',
    shade: '#E5988B',
    line: '#5C3A38',
    accent: '#E07A5F',
    ink: '#3B2322',
    sfx: ['#F9ECE8', '#3B2322'],
  },
  powerupPalette: {
    fill: '#FFF9E8',
    shade: '#E9C46A',
    line: '#5C4F32',
    accent: '#F4A261',
    ink: '#3B301E',
    sfx: ['#FFF9E8', '#3B301E'],
  },
  rerollPalette: {
    fill: '#F3F8F9',
    shade: '#A8DADC',
    line: '#455A64',
    accent: '#F4C152',
    ink: '#263038',
    sfx: ['#F3F8F9', '#263038'],
  },
  spring: {
    low: 0.85,
    wide: 0.42,
    k: 480,
    d: 17,
    popImpulse: 1.3,
    tiltMax: 1.4,
  },
};

export const CHRISTMAS_PROFILE: SakugaThemeProfile = {
  themeId: 'christmas',
  intensity: 'stylized',
  allowSfxWords: false,
  allowSmoke: false,
  allowHeavyOutlines: true,
  defaultSfxStyle: 'hollow',
  lineScale: 0.82,
  effectScale: 0.9,
  palette: {
    fill: '#FFF6E5',
    shade: '#F5C451',
    line: '#6E4F1D',
    accent: '#D62839',
    ink: '#2C1E0B',
    sfx: ['#FFF6E5', '#2C1E0B'],
  },
  correctPalette: {
    fill: '#FFF8EC',
    shade: '#F5C451',
    line: '#7A591E',
    accent: '#FBBF24',
    ink: '#2C1E0B',
    sfx: ['#FFF8EC', '#2C1E0B'],
  },
  wrongPalette: {
    fill: '#FFEFE8',
    shade: '#D97B73',
    line: '#6B242B',
    accent: '#B91C2C',
    ink: '#3B1115',
    sfx: ['#FFEFE8', '#3B1115'],
  },
  powerupPalette: {
    fill: '#FFF6E5',
    shade: '#F5C451',
    line: '#6E4F1D',
    accent: '#E89D3C',
    ink: '#2C1E0B',
    sfx: ['#FFF6E5', '#2C1E0B'],
  },
  rerollPalette: {
    fill: '#F4FAF7',
    shade: '#C9DDD4',
    line: '#375A4E',
    accent: '#F5C451',
    ink: '#13342A',
    sfx: ['#F4FAF7', '#13342A'],
  },
  spring: {
    low: 0.84,
    wide: 0.44,
    k: 470,
    d: 16,
    popImpulse: 1.4,
    tiltMax: 1.6,
  },
};

export const APPLE_STUDIO_LIGHT_PROFILE: SakugaThemeProfile = {
  themeId: 'apple_studio',
  appleMode: 'light',
  intensity: 'minimal',
  allowSfxWords: false,
  allowSmoke: false,
  allowHeavyOutlines: false,
  defaultSfxStyle: 'hollow',
  lineScale: 0.55,
  effectScale: 0.72,
  palette: {
    fill: '#FFFFFF',
    shade: '#E5E7EB',
    line: '#0071E3',
    accent: '#0071E3',
    ink: '#1D1D1F',
    sfx: ['#1D1D1F', '#FFFFFF'],
  },
  correctPalette: {
    fill: '#FFFFFF',
    shade: '#D1FAE5',
    line: '#1D9A54',
    accent: '#24B463',
    ink: '#1D1D1F',
    sfx: ['#1D1D1F', '#FFFFFF'],
  },
  wrongPalette: {
    fill: '#FFFFFF',
    shade: '#FEE2E2',
    line: '#D93025',
    accent: '#FF3B30',
    ink: '#1D1D1F',
    sfx: ['#1D1D1F', '#FFFFFF'],
  },
  powerupPalette: {
    fill: '#FFFFFF',
    shade: '#E0E7FF',
    line: '#5E5CE6',
    accent: '#0071E3',
    ink: '#1D1D1F',
    sfx: ['#1D1D1F', '#FFFFFF'],
  },
  rerollPalette: {
    fill: '#FFFFFF',
    shade: '#E0F2FE',
    line: '#0A84FF',
    accent: '#32ADE6',
    ink: '#1D1D1F',
    sfx: ['#1D1D1F', '#FFFFFF'],
  },
  spring: {
    low: 0.94,
    wide: 0.22,
    k: 540,
    d: 24,
    popImpulse: 0.55,
    tiltMax: 0,
  },
};

export const APPLE_STUDIO_DARK_PROFILE: SakugaThemeProfile = {
  themeId: 'apple_studio',
  appleMode: 'dark',
  intensity: 'minimal',
  allowSfxWords: false,
  allowSmoke: false,
  allowHeavyOutlines: false,
  defaultSfxStyle: 'hollow',
  lineScale: 0.55,
  effectScale: 0.72,
  palette: {
    fill: '#F5F5F7',
    shade: '#A1A1A6',
    line: '#0A84FF',
    accent: '#64D2FF',
    ink: '#F5F5F7',
    sfx: ['#F5F5F7', '#0A0A0C'],
  },
  correctPalette: {
    fill: '#F5F5F7',
    shade: '#86EFAC',
    line: '#30D158',
    accent: '#64D2FF',
    ink: '#F5F5F7',
    sfx: ['#F5F5F7', '#0A0A0C'],
  },
  wrongPalette: {
    fill: '#F5F5F7',
    shade: '#FCA5A5',
    line: '#FF453A',
    accent: '#FF6961',
    ink: '#F5F5F7',
    sfx: ['#F5F5F7', '#0A0A0C'],
  },
  powerupPalette: {
    fill: '#F5F5F7',
    shade: '#C7D2FE',
    line: '#BF5AF2',
    accent: '#64D2FF',
    ink: '#F5F5F7',
    sfx: ['#F5F5F7', '#0A0A0C'],
  },
  rerollPalette: {
    fill: '#F5F5F7',
    shade: '#BAE6FD',
    line: '#64D2FF',
    accent: '#0A84FF',
    ink: '#F5F5F7',
    sfx: ['#F5F5F7', '#0A0A0C'],
  },
  spring: {
    low: 0.94,
    wide: 0.22,
    k: 540,
    d: 24,
    popImpulse: 0.55,
    tiltMax: 0,
  },
};

export const SAKUGA_PROFILES: Record<
  Exclude<SakugaThemeId, 'apple_studio'>,
  SakugaThemeProfile
> & {
  apple_studio: Record<SakugaAppleMode, SakugaThemeProfile>;
} = {
  pub_arcade: PUB_ARCADE_PROFILE,
  pub_tavern: PUB_TAVERN_PROFILE,
  pub_chalkboard: PUB_CHALKBOARD_PROFILE,
  christmas: CHRISTMAS_PROFILE,
  apple_studio: {
    light: APPLE_STUDIO_LIGHT_PROFILE,
    dark: APPLE_STUDIO_DARK_PROFILE,
  },
};

const VALID_THEMES = new Set<SakugaThemeId>([
  'pub_tavern',
  'pub_arcade',
  'pub_chalkboard',
  'christmas',
  'apple_studio',
]);

export function normalizeSakugaThemeId(raw?: string | null): SakugaThemeId {
  if (raw && VALID_THEMES.has(raw as SakugaThemeId)) {
    return raw as SakugaThemeId;
  }
  return 'pub_tavern';
}

export function normalizeAppleMode(raw?: string | null): SakugaAppleMode {
  return raw === 'dark' ? 'dark' : 'light';
}

/** Auto-detect the active theme and Apple Studio color mode from `<html data-theme data-apple-mode>`. */
export function detectDocumentTheme(): {
  themeId: SakugaThemeId;
  appleMode: SakugaAppleMode;
} {
  if (typeof document === 'undefined' || !document.documentElement) {
    return { themeId: 'pub_tavern', appleMode: 'light' };
  }
  const ds = document.documentElement.dataset;
  return {
    themeId: normalizeSakugaThemeId(ds.theme),
    appleMode: normalizeAppleMode(ds.appleMode),
  };
}

/**
 * Resolve the active `SakugaThemeProfile`.
 * If `themeId` or `appleMode` is omitted, reads the live `data-theme` / `data-apple-mode`
 * attributes on `document.documentElement` so callers stay automatically synchronized.
 */
export function getSakugaProfile(
  themeId?: SakugaThemeId | (string & {}),
  appleMode?: SakugaAppleMode
): SakugaThemeProfile {
  const detected = detectDocumentTheme();
  const resolvedTheme = themeId ? normalizeSakugaThemeId(themeId) : detected.themeId;
  const resolvedApple = appleMode ? normalizeAppleMode(appleMode) : detected.appleMode;

  if (resolvedTheme === 'apple_studio') {
    return SAKUGA_PROFILES.apple_studio[resolvedApple];
  }
  return SAKUGA_PROFILES[resolvedTheme];
}
