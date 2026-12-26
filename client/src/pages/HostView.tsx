import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  FileEdit,
  Globe,
  KeyRound,
  Loader2,
  Music,
  Radio,
  Sliders,
  Sparkles,
  Unlock,
  Users,
} from 'lucide-react';
import type { HostGameState, NetworkInfo, QuizData } from '@shared/types';
import { socket } from '../socket';
import { useTheme } from '../theme';
import { clearAllEffects } from '../vfx/sakuga';
import { BlurFade, BorderBeam, NumberTicker } from '../components/magic';
import { LiveControls } from '../components/host/LiveControls';
import { PlayerManager } from '../components/host/PlayerManager';
import { SoundboardPanel } from '../components/host/SoundboardPanel';
import { NetworkPanel } from '../components/host/NetworkPanel';
import { QuizEditor } from '../components/host/QuizEditor';
import { ThemeSelectorBanner } from '../components/host/ThemeSelectorBanner';
import {
  clearStoredHostPin,
  readStoredHostPin,
  writeStoredHostPin,
} from '../lib/hostPin';

type HostTab = 'live' | 'players' | 'audio' | 'quiz' | 'network';

interface ToastBanner {
  id: number;
  message: string;
  level: 'info' | 'success' | 'error';
}

const TABS: Array<{
  id: HostTab;
  label: string;
  shortLabel: string;
  icon: typeof Sliders;
}> = [
  { id: 'live', label: 'Live Regie', shortLabel: 'Regie', icon: Sliders },
  { id: 'players', label: 'Spelers', shortLabel: 'Spelers', icon: Users },
  { id: 'audio', label: 'Audio & SFX', shortLabel: 'Audio', icon: Music },
  { id: 'quiz', label: 'Quiz & Import', shortLabel: 'Quiz', icon: FileEdit },
  { id: 'network', label: 'Netwerk', shortLabel: 'Netwerk', icon: Globe },
];

export function HostView() {
  const { theme, themeId, appleColorMode, syncFromServerState } = useTheme();
  const [activeTab, setActiveTab] = useState<HostTab>('live');
  const [hostState, setHostState] = useState<HostGameState | null>(null);
  const [networkExtra, setNetworkExtra] = useState<
    (NetworkInfo & { isLocalRequest?: boolean }) | null
  >(null);

  const [authStatus, setAuthStatus] = useState<
    'checking' | 'pin_required' | 'authorized'
  >('checking');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [verifiedPin, setVerifiedPin] = useState<string | undefined>(undefined);
  const [socketConnected, setSocketConnected] = useState(socket.connected);

  const [quizzes, setQuizzes] = useState<QuizData[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<QuizData | null>(null);
  const [toast, setToast] = useState<ToastBanner | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const serverActiveTheme = hostState?.activeTheme;
  const serverAppleMode = hostState?.appleColorMode;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      clearAllEffects();
    };
  }, []);

  // Keep ThemeProvider synced with authoritative server hostState
  useEffect(() => {
    if (!serverActiveTheme) return;
    syncFromServerState(serverActiveTheme, serverAppleMode);
  }, [serverActiveTheme, serverAppleMode, syncFromServerState]);

  const notify = useCallback(
    (message: string, level: 'info' | 'success' | 'error' = 'info') => {
      const id = Date.now();
      setToast({ id, message, level });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  const loadQuizzes = useCallback(async () => {
    try {
      const [listRes, activeRes] = await Promise.all([
        fetch('/api/quizzes'),
        fetch('/api/quizzes/active'),
      ]);
      if (listRes.ok) {
        const listData: QuizData[] = await listRes.json();
        setQuizzes(listData);
      }
      if (activeRes.ok) {
        const activeData: { quiz: QuizData } = await activeRes.json();
        setActiveQuiz(activeData.quiz);
      }
    } catch {
      // Non-fatal while server is starting
    }
  }, []);

  const joinHostSocket = useCallback(
    (pin?: string) => {
      socket.emit('host:join', pin ? { pin } : {}, (res) => {
        if (!res?.ok || !res.data) {
          clearStoredHostPin();
          setVerifiedPin(undefined);
          setAuthStatus('pin_required');
          setPinError(res?.error || 'Ongeldige Host-PIN.');
          return;
        }
        setHostState(res.data);
        setAuthStatus('authorized');
        void loadQuizzes();
      });
    },
    [loadQuizzes]
  );

  // Initial /api/network check & auto-join on localhost or stored PIN
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const resp = await fetch('/api/network');
        if (!resp.ok) throw new Error('Kan netwerkstatus niet ophalen.');
        const netData: NetworkInfo & { isLocalRequest?: boolean } =
          await resp.json();
        if (cancelled) return;
        setNetworkExtra(netData);

        if (netData.isLocalRequest) {
          setVerifiedPin(undefined);
          joinHostSocket(undefined);
          return;
        }

        const savedPin = readStoredHostPin();
        if (savedPin) {
          const verifyResp = await fetch('/api/host/verify-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin: savedPin }),
          });
          const verifyData: { ok: boolean } = await verifyResp.json();
          if (!cancelled && verifyData.ok) {
            setVerifiedPin(savedPin);
            joinHostSocket(savedPin);
            return;
          }
          clearStoredHostPin();
        }

        if (!cancelled) {
          setAuthStatus('pin_required');
        }
      } catch {
        if (!cancelled) {
          setAuthStatus('pin_required');
        }
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [joinHostSocket]);

  // Socket event listeners
  useEffect(() => {
    const onConnect = () => {
      setSocketConnected(true);
      if (authStatus === 'authorized') {
        joinHostSocket(verifiedPin);
      }
    };
    const onDisconnect = () => {
      setSocketConnected(false);
    };
    const onHostState = (nextState: HostGameState) => {
      setHostState(nextState);
    };
    const onToast = (data: {
      message: string;
      level?: 'info' | 'success' | 'warning';
    }) => {
      notify(
        data.message,
        data.level === 'warning' ? 'error' : data.level ?? 'info'
      );
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('host:state', onHostState);
    socket.on('game:toast', onToast);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('host:state', onHostState);
      socket.off('game:toast', onToast);
    };
  }, [authStatus, joinHostSocket, notify, verifiedPin]);

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (cleaned.length < 4) {
      setPinError('Vul de 4-cijferige Host-PIN in.');
      return;
    }

    setVerifyingPin(true);
    setPinError(null);
    try {
      const resp = await fetch('/api/host/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleaned }),
      });
      const data: { ok: boolean } = await resp.json();
      if (!data.ok) {
        setPinError(
          'Onjuiste PIN-code. Controleer het laptopscherm onder Netwerk.'
        );
        return;
      }
      writeStoredHostPin(cleaned);
      setVerifiedPin(cleaned);
      joinHostSocket(cleaned);
    } catch {
      setPinError('Kan verbinding met server niet controleren.');
    } finally {
      setVerifyingPin(false);
    }
  };

  const liveNeedsAttention =
    activeTab !== 'live' &&
    (hostState?.phase === 'QUESTION_GRADING' ||
      hostState?.phase === 'REROLL_PICKING');

  const studioBrandTitle = `${theme.brandTitle} Studio`;
  const playerCount = hostState?.players.length ?? 0;

  if (authStatus === 'checking') {
    return (
      <div className="theme-stage-bg min-h-dvh flex items-center justify-center p-6">
        <BlurFade duration={0.3} yOffset={8} className="w-full max-w-sm">
          <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-theme-surface/95 p-8 text-center shadow-glass">
            <BorderBeam
              size={140}
              duration={10}
              colorFrom="var(--theme-accent)"
              colorTo="rgb(var(--theme-accent-rgb) / 0.35)"
            />
            <Loader2
              className="h-10 w-10 animate-spin text-theme-accent mx-auto"
              aria-hidden="true"
            />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-theme-primary">
              {studioBrandTitle}
            </h1>
            <p className="mt-2 text-sm text-theme-secondary">
              Verbinding maken met de quizserver...
            </p>
          </div>
        </BlurFade>
      </div>
    );
  }

  if (authStatus === 'pin_required') {
    return (
      <div className="theme-stage-bg min-h-dvh flex items-center justify-center p-4">
        <BlurFade duration={0.35} yOffset={10} className="w-full max-w-md">
          <form
            onSubmit={(e) => void handlePinSubmit(e)}
            className="relative overflow-hidden w-full rounded-3xl border border-[var(--border-strong)] bg-theme-surface/95 p-6 sm:p-8 shadow-glass space-y-5 backdrop-blur-xl"
          >
            <BorderBeam
              size={180}
              duration={12}
              colorFrom="var(--theme-accent)"
              colorTo="rgb(var(--theme-accent-rgb) / 0.3)"
            />
            <div className="text-center">
              <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-gold)] bg-theme-accent/15 text-theme-accent">
                <KeyRound className="h-7 w-7" aria-hidden="true" />
              </div>
              <p className="mt-3 text-xs font-semibold text-theme-muted">
                {studioBrandTitle}
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-theme-primary">
                Quizmaster Toegang
              </h1>
              <p className="mt-1.5 text-sm text-theme-secondary">
                Je opent de Host Control Studio vanaf een extern apparaat. Voer
                de 4-cijferige Host-PIN in die op de host-laptop staat.
              </p>
            </div>

            <div>
              <label
                htmlFor="host-pin-input"
                className="block text-xs font-bold uppercase tracking-wider text-theme-secondary mb-1.5"
              >
                4-cijferige Host-PIN
              </label>
              <div className="relative">
                <input
                  id="host-pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  autoFocus
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="••••"
                  aria-invalid={Boolean(pinError)}
                  className="w-full rounded-2xl border border-[var(--border-strong)] bg-theme-sunken/90 pl-4 pr-14 py-4 text-center font-mono text-3xl font-extrabold tracking-[0.5em] text-theme-primary placeholder:text-theme-muted focus:border-theme-accent focus:outline-none"
                />
                <button
                  type="button"
                  aria-pressed={showPin}
                  aria-label={showPin ? 'Verberg Host-PIN' : 'Toon Host-PIN'}
                  onClick={() => setShowPin((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-theme-card text-theme-secondary transition hover:border-[var(--border-strong)] hover:text-theme-primary"
                >
                  {showPin ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {pinError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-200 flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingPin || pinInput.length < 4}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-theme-accent hover:brightness-105 disabled:opacity-50 px-6 py-3.5 text-base font-extrabold text-theme-on-accent shadow-lg transition"
            >
              <Unlock className="h-5 w-5" aria-hidden="true" />
              {verifyingPin ? 'Controleren...' : 'Open Host Control Studio'}
            </button>
          </form>
        </BlurFade>
      </div>
    );
  }

  return (
    <div className="theme-stage-bg min-h-dvh pb-24 md:pb-10 text-theme-primary">
      {/* Top Broadcast Control Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-theme-deep/90 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors duration-300"
              style={{
                backgroundColor: 'rgb(var(--theme-accent-rgb) / 0.14)',
                borderColor: 'rgb(var(--theme-accent-rgb) / 0.42)',
                color: 'var(--theme-accent)',
              }}
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-xl font-bold tracking-tight text-theme-primary truncate">
                  {hostState?.quizTitle || activeQuiz?.title || studioBrandTitle}
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-theme-card px-2 py-0.5 text-[11px] font-semibold text-theme-secondary">
                  {studioBrandTitle}
                </span>
                {hostState?.isDemoMode && (
                  <span className="hidden sm:inline-block rounded-full border border-[var(--border-subtle)] bg-theme-elevated px-2 py-0.5 text-[11px] font-bold text-theme-secondary">
                    Demo
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-theme-muted">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    socketConnected ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  <Radio className="h-3 w-3" aria-hidden="true" />
                  {socketConnected ? 'Live verbonden' : 'Opnieuw verbinden...'}
                </span>
                <span aria-hidden="true" className="text-theme-muted/60">
                  /
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums text-theme-secondary">
                  <NumberTicker
                    value={playerCount}
                    className="font-bold text-theme-primary"
                  />
                  <span>{playerCount === 1 ? 'speler' : 'spelers'}</span>
                </span>
                <span
                  aria-hidden="true"
                  className="hidden sm:inline text-theme-muted/60"
                >
                  /
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-theme-secondary">
                  <span aria-hidden="true">{theme.badgeEmoji}</span>
                  <span>
                    {theme.shortName}
                    {themeId === 'apple_studio'
                      ? ` (${appleColorMode === 'light' ? 'Light' : 'Dark'})`
                      : ''}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.open('/tv', '_blank', 'noopener,noreferrer')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-gold)] bg-theme-accent/15 hover:bg-theme-accent/25 px-3.5 py-2 text-xs font-bold text-theme-accent transition"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Publieksscherm</span> (/tv)
            </button>
          </div>
        </div>

        {/* Desktop / Tablet Tab Navigation */}
        <nav
          aria-label="Quizmaster navigatie"
          className="hidden md:block border-t border-[var(--border-subtle)] bg-theme-sunken/70"
        >
          <div
            role="tablist"
            aria-label="Quizmaster onderdelen"
            className="mx-auto max-w-6xl px-5 flex items-center gap-1.5 pt-2 pb-1.5 overflow-x-auto"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              const showAttention = tab.id === 'live' && liveNeedsAttention;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition whitespace-nowrap ${
                    active
                      ? 'bg-theme-accent/15 text-theme-accent border border-[var(--border-gold)]'
                      : 'text-theme-secondary border border-transparent hover:bg-theme-card hover:text-theme-primary'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {showAttention && (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse"
                      />
                      <span className="sr-only">Actie vereist</span>
                    </>
                  )}
                  {tab.id === 'players' && hostState && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                        active
                          ? 'bg-theme-accent text-theme-on-accent font-extrabold'
                          : 'bg-theme-elevated text-theme-accent'
                      }`}
                    >
                      {hostState.players.length}
                    </span>
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 -bottom-1.5 h-[3px] rounded-full bg-theme-accent"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-4 z-50 max-w-sm"
        >
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs sm:text-sm font-bold shadow-xl backdrop-blur-xl ${
              toast.level === 'success'
                ? 'border-emerald-400/50 bg-emerald-950/90 text-emerald-100'
                : toast.level === 'error'
                  ? 'border-rose-400/50 bg-rose-950/90 text-rose-100'
                  : 'border-[var(--border-gold)] bg-theme-card/95 text-theme-primary'
            }`}
          >
            {toast.level === 'success' ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-300"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="h-4 w-4 shrink-0 text-theme-accent"
                aria-hidden="true"
              />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-3 sm:px-5 py-5 space-y-5">
        {!hostState ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 p-8 text-center shadow-glass">
            <Loader2
              className="h-8 w-8 animate-spin text-theme-accent mx-auto"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm text-theme-secondary">
              Spelstatus laden...
            </p>
          </div>
        ) : (
          <>
            {/* Prominent Pre-Game / Collapsible Theme Selector Banner */}
            <ThemeSelectorBanner
              isLobby={hostState.phase === 'LOBBY'}
              activeTheme={hostState.activeTheme}
              appleColorMode={hostState.appleColorMode}
              onNotify={notify}
            />

            {/* Active Tab Workspace */}
            <BlurFade key={activeTab} duration={0.22} yOffset={6} blur="3px">
              {activeTab === 'live' && (
                <LiveControls
                  hostState={hostState}
                  activeQuiz={activeQuiz}
                  onNotify={notify}
                />
              )}

              {activeTab === 'players' && (
                <PlayerManager hostState={hostState} onNotify={notify} />
              )}

              {activeTab === 'audio' && (
                <SoundboardPanel
                  hostState={hostState}
                  activeQuiz={activeQuiz}
                  onQuizUpdated={(q) => {
                    setActiveQuiz(q);
                    void loadQuizzes();
                  }}
                  onNotify={notify}
                />
              )}

              {activeTab === 'quiz' && (
                <QuizEditor
                  quizzes={quizzes}
                  activeQuiz={activeQuiz}
                  onQuizzesChanged={loadQuizzes}
                  onNotify={notify}
                />
              )}

              {activeTab === 'network' && (
                <NetworkPanel
                  hostState={hostState}
                  networkExtra={networkExtra}
                  onNetworkUpdated={(info) =>
                    setNetworkExtra((prev) => ({
                      ...info,
                      isLocalRequest: prev?.isLocalRequest,
                      hostPin: info.hostPin || prev?.hostPin,
                    }))
                  }
                  onNotify={notify}
                />
              )}
            </BlurFade>
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Quizmaster mobiele navigatie"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-theme-deep/95 backdrop-blur-xl px-1.5 pt-1.5 pb-safe"
      >
        <div
          role="tablist"
          aria-label="Quizmaster onderdelen"
          className="grid grid-cols-5 gap-1"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const showAttention = tab.id === 'live' && liveNeedsAttention;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-theme-accent/15 text-theme-accent border border-[var(--border-gold)]'
                    : 'text-theme-secondary border border-transparent hover:bg-theme-card'
                }`}
              >
                <span className="relative inline-flex">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {showAttention && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse ring-2 ring-theme-deep"
                      />
                      <span className="sr-only">Actie vereist</span>
                    </>
                  )}
                </span>
                <span>{tab.shortLabel}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 bottom-0.5 h-[3px] rounded-full bg-theme-accent"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default HostView;
