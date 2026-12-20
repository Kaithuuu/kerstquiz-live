export {
  ALL_PRESET_AVATARS,
  THEME_AVATAR_PACKS,
  THEME_LIST,
  THEMES,
  getThemeAvatars,
  getThemeConfig,
  getThemeConfettiColors,
  getThemeMetaColor,
  getThemePreviewSwatches,
  getThemedPowerUp,
  getThemedPowerUps,
  getThemedSoundboardItems,
  resolvePresetAvatar,
  type PresetAvatarDef,
  type SakugaIntensityProfile,
  type ThemeConfig,
  type ThemeCopy,
  type ThemeSwatches,
  type ThemeVfxEngine,
  type ThemedSoundboardSfxItem,
} from './themes';

export {
  ThemeProvider,
  useOptionalTheme,
  useTheme,
  type ThemeContextValue,
  type ThemeProviderProps,
} from './ThemeProvider';

export {
  DEFAULT_THEME_PREFERENCE,
  QUIZ_THEME_IDS,
  isAppleColorMode,
  isQuizThemeId,
  type AppleColorMode,
  type QuizThemeId,
  type ThemePreference,
} from '@shared/types';
