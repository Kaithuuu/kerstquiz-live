import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_THEME_PREFERENCE,
  isAppleColorMode,
  isQuizThemeId,
  type ThemePreference,
} from '../../shared/types.js';
import { getServerRoot } from './quizStore.js';

const THEME_FILE = path.join(getServerRoot(), 'data', 'ui-theme.json');

export function getThemeStorePath(): string {
  return THEME_FILE;
}

export function loadThemePreference(): ThemePreference {
  if (!fs.existsSync(THEME_FILE)) {
    return { ...DEFAULT_THEME_PREFERENCE };
  }

  try {
    const raw = fs.readFileSync(THEME_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ThemePreference>;
    return {
      theme: isQuizThemeId(parsed?.theme)
        ? parsed.theme
        : DEFAULT_THEME_PREFERENCE.theme,
      appleColorMode: isAppleColorMode(parsed?.appleColorMode)
        ? parsed.appleColorMode
        : DEFAULT_THEME_PREFERENCE.appleColorMode,
    };
  } catch {
    return { ...DEFAULT_THEME_PREFERENCE };
  }
}

export function saveThemePreference(
  update: Partial<ThemePreference>
): ThemePreference {
  const current = loadThemePreference();
  const next: ThemePreference = {
    theme: isQuizThemeId(update.theme) ? update.theme : current.theme,
    appleColorMode: isAppleColorMode(update.appleColorMode)
      ? update.appleColorMode
      : current.appleColorMode,
  };

  fs.mkdirSync(path.dirname(THEME_FILE), { recursive: true });
  fs.writeFileSync(THEME_FILE, JSON.stringify(next, null, 2), 'utf-8');
  return next;
}
