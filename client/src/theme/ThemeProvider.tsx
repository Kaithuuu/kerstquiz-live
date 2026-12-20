import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { shouldReduceMotion } from '../lib/motion';
import {
  DEFAULT_THEME_PREFERENCE,
  isAppleColorMode,
  isQuizThemeId,
  type AppleColorMode,
  type HostGameState,
  type PowerUpDefinition,
  type PublicGameState,
  type QuizThemeId,
  type ThemePreference,
} from '@shared/types';
import { socket } from '../socket';
import {
  getThemeAvatars,
  getThemeConfig,
  getThemeConfettiColors,
  getThemeMetaColor,
  getThemedPowerUps,
  getThemedSoundboardItems,
  type PresetAvatarDef,
  type ThemeConfig,
  type ThemedSoundboardSfxItem,
} from './themes';

const THEME_CACHE_KEY = 'quizlive_theme_cache';

function readCachedTheme(): ThemePreference {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_THEME_PREFERENCE };
  }
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_KEY);
    if (!raw) return { ...DEFAULT_THEME_PREFERENCE };
    const parsed = JSON.parse(raw) as Partial<ThemePreference>;
    return {
      theme: isQuizThemeId(parsed.theme)
        ? parsed.theme
        : DEFAULT_THEME_PREFERENCE.theme,
      appleColorMode: isAppleColorMode(parsed.appleColorMode)
        ? parsed.appleColorMode
        : DEFAULT_THEME_PREFERENCE.appleColorMode,
    };
  } catch {
    return { ...DEFAULT_THEME_PREFERENCE };
  }
}

function writeCachedTheme(pref: ThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(pref));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function prefersReducedMotion(): boolean {
  return shouldReduceMotion();
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => {
    finished: Promise<void>;
  };
};

export interface ThemeContextValue {
  themeId: QuizThemeId;
  appleColorMode: AppleColorMode;
  theme: ThemeConfig;
  isLightMode: boolean;
  hostStudio: boolean;
  avatars: PresetAvatarDef[];
  powerUps: PowerUpDefinition[];
  soundboardItems: ThemedSoundboardSfxItem[];
  confettiColors: string[];
  syncFromServerState: (
    theme: QuizThemeId,
    appleColorMode?: AppleColorMode
  ) => void;
  setThemeLocal: (
    theme: QuizThemeId,
    appleColorMode?: AppleColorMode
  ) => void;
  setHostStudio: (enabled: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  children: ReactNode;
  hostStudio?: boolean;
  initialTheme?: QuizThemeId;
  initialAppleColorMode?: AppleColorMode;
}

export function ThemeProvider({
  children,
  hostStudio: hostStudioProp = false,
  initialTheme,
  initialAppleColorMode,
}: ThemeProviderProps): JSX.Element {
  const cached = useMemo(() => readCachedTheme(), []);
  const [themeId, setThemeId] = useState<QuizThemeId>(
    initialTheme && isQuizThemeId(initialTheme) ? initialTheme : cached.theme
  );
  const [appleColorMode, setAppleColorMode] = useState<AppleColorMode>(
    initialAppleColorMode && isAppleColorMode(initialAppleColorMode)
      ? initialAppleColorMode
      : cached.appleColorMode
  );
  const [hostStudioOverride, setHostStudioOverride] = useState<boolean | null>(
    null
  );

  const hostStudio = hostStudioOverride ?? hostStudioProp;
  const hasMountedRef = useRef(false);
  const prevAppliedKeyRef = useRef<string>('');

  const applyPreference = useCallback(
    (nextTheme: QuizThemeId, nextAppleMode?: AppleColorMode) => {
      if (isQuizThemeId(nextTheme)) {
        setThemeId((prev) => (prev === nextTheme ? prev : nextTheme));
      }
      if (nextAppleMode !== undefined && isAppleColorMode(nextAppleMode)) {
        setAppleColorMode((prev) =>
          prev === nextAppleMode ? prev : nextAppleMode
        );
      }
    },
    []
  );

  // Hydrate persisted server theme immediately on mount (before Socket.IO sync)
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/theme', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<ThemePreference> | null) => {
        if (!data) return;
        if (isQuizThemeId(data.theme)) {
          applyPreference(
            data.theme,
            isAppleColorMode(data.appleColorMode)
              ? data.appleColorMode
              : undefined
          );
        }
      })
      .catch(() => {
        // Ignore network abort or offline startup; socket will sync once connected
      });

    return () => controller.abort();
  }, [applyPreference]);

  // Keep theme automatically synced from Socket.IO game:state & host:state broadcasts
  useEffect(() => {
    const handleState = (state: PublicGameState | HostGameState) => {
      if (!state) return;
      if (isQuizThemeId(state.activeTheme)) {
        applyPreference(
          state.activeTheme,
          isAppleColorMode(state.appleColorMode)
            ? state.appleColorMode
            : undefined
        );
      }
    };

    socket.on('game:state', handleState);
    socket.on('host:state', handleState);

    return () => {
      socket.off('game:state', handleState);
      socket.off('host:state', handleState);
    };
  }, [applyPreference]);

  // Reset manual override if route-level prop changes
  useEffect(() => {
    setHostStudioOverride(null);
  }, [hostStudioProp]);

  // Apply data-theme, data-apple-mode, data-host-studio, <meta theme-color>, and document.title
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const cfg = getThemeConfig(themeId);
    const applyKey = `${themeId}:${appleColorMode}:${hostStudio ? 'host' : 'stage'}`;

    const commitDom = () => {
      root.dataset.theme = themeId;
      root.dataset.appleMode = appleColorMode;
      if (hostStudio) {
        root.dataset.hostStudio = 'true';
      } else {
        delete root.dataset.hostStudio;
      }

      const metaColor = hostStudio
        ? '#0B0D11'
        : getThemeMetaColor(themeId, appleColorMode);
      const themeMeta = document.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"]'
      );
      if (themeMeta) {
        themeMeta.setAttribute('content', metaColor);
      }

      document.title = hostStudio
        ? `Host Studio — ${cfg.brandTitle}`
        : `${cfg.brandTitle} — ${cfg.brandSubtitle}`;
    };

    const docWithVt = document as DocumentWithViewTransition;
    const themeChangedAfterMount =
      hasMountedRef.current &&
      prevAppliedKeyRef.current !== '' &&
      prevAppliedKeyRef.current !== applyKey;

    if (
      themeChangedAfterMount &&
      !hostStudio &&
      !prefersReducedMotion() &&
      typeof docWithVt.startViewTransition === 'function'
    ) {
      try {
        docWithVt.startViewTransition(commitDom);
      } catch {
        commitDom();
      }
    } else {
      commitDom();
    }

    hasMountedRef.current = true;
    prevAppliedKeyRef.current = applyKey;
    writeCachedTheme({ theme: themeId, appleColorMode });
  }, [themeId, appleColorMode, hostStudio]);

  const value = useMemo<ThemeContextValue>(() => {
    const theme = getThemeConfig(themeId);
    const isLightMode =
      !hostStudio && themeId === 'apple_studio' && appleColorMode === 'light';

    return {
      themeId,
      appleColorMode,
      theme,
      isLightMode,
      hostStudio,
      avatars: getThemeAvatars(themeId),
      powerUps: getThemedPowerUps(themeId),
      soundboardItems: getThemedSoundboardItems(themeId),
      confettiColors: getThemeConfettiColors(themeId, appleColorMode),
      syncFromServerState: applyPreference,
      setThemeLocal: applyPreference,
      setHostStudio: (enabled: boolean) => setHostStudioOverride(enabled),
    };
  }, [themeId, appleColorMode, hostStudio, applyPreference]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme moet binnen een <ThemeProvider> gebruikt worden.');
  }
  return ctx;
}

export function useOptionalTheme(): ThemeContextValue | null {
  return useContext(ThemeContext);
}
