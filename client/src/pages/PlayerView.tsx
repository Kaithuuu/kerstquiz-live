import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CircleHelp, Pencil, UserPlus } from 'lucide-react';
import type {
  AnswerPayload,
  Player,
  PlayerAvatar,
  PlayerPrivatePowerUpState,
  PowerUpId,
  PublicGameState,
  QuestionRevealData,
} from '@shared/types';
import { socket } from '../socket';
import { AvatarBadge } from '../components/festive/AvatarBadge';
import { ConfettiBurst } from '../components/festive/ConfettiBurst';
import { AvatarDrawer } from '../components/player/AvatarDrawer';
import { QuestionInputs } from '../components/player/QuestionInputs';
import { RerollButton } from '../components/player/RerollButton';
import { CategoryPicker } from '../components/player/CategoryPicker';
import { PowerUpDraft } from '../components/player/PowerUpDraft';
import { PowerUpBar } from '../components/player/PowerUpBar';
import { PlayerThemeBackdrop } from '../components/player/PlayerThemeBackdrop';
import { PlayerTactileToggle } from '../components/player/PlayerTactileToggle';
import { PlayerTimer } from '../components/player/PlayerTimer';
import { HowToPlay } from '../components/player/HowToPlay';
import { diceLabel } from '../lib/labels';
import {
  getNamePlaceholder,
  getPlayerCardClass,
  getPlayerInputClass,
  getPlayerPrimaryCtaClass,
  getPlayerSecondaryBtnClass,
  getPlayerSubtleWellClass,
  getSemanticToneClass,
} from '../components/player/playerThemeStyles';
import { ConfirmDialog } from '../components/ui/ModalDialog';
import {
  BlurFade,
  BorderBeam,
  MagicCard,
  NumberTicker,
  ShimmerButton,
  SparklesText,
} from '../components/magic';
import { getThemedPowerUp, useTheme } from '../theme';
import { playerTactileAudio } from '../audio/playerTactileAudio';
import { emitPixelFx } from '../vfx/pixelfx/pixelFxBus';
import { SakugaButton, triggerSakuga } from '../vfx/sakuga';

const PLAYER_ID_STORAGE_KEY = 'kerstquiz_player_id';
const SUBMITTED_ANSWERS_STORAGE_KEY = 'kerstquiz_submitted_answers';

function loadPersistedAnswers(): Record<string, AnswerPayload> {
  try {
    const raw = sessionStorage.getItem(SUBMITTED_ANSWERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, AnswerPayload>;
    }
  } catch {
    // Ignore storage errors
  }
  return {};
}

interface ToastItem {
  id: number;
  message: string;
  level: 'info' | 'success' | 'warning';
}

function getCorrectAnswerSummary(
  reveal: QuestionRevealData,
  state: PublicGameState
): string | null {
  const q = state.question;
  if (!q) return null;

  if (reveal.type === 'multiple_choice' || reveal.type === 'multi_select') {
    const ids = new Set(reveal.correctOptionIds ?? []);
    const texts = (q.options ?? [])
      .filter((o) => ids.has(o.id))
      .map((o) => o.text);
    return texts.length > 0 ? texts.join(', ') : null;
  }

  if (reveal.type === 'true_false') {
    const raw = (reveal.correctOptionIds?.[0] ?? '').toLowerCase();
    if (raw === 'true' || raw === 'waar' || raw === 'ja' || raw === '1') {
      return 'WAAR';
    }
    if (raw === 'false' || raw === 'onwaar' || raw === 'nee' || raw === '0') {
      return 'NIET WAAR';
    }
    const matched = (q.options ?? []).find((o) =>
      (reveal.correctOptionIds ?? []).includes(o.id)
    );
    return matched?.text ?? null;
  }

  if (reveal.type === 'open_text') {
    const ans = reveal.acceptedAnswers ?? [];
    return ans.length > 0 ? ans[0] : null;
  }

  if (reveal.type === 'slider' && typeof reveal.sliderCorrectValue === 'number') {
    const unit = q.sliderConfig?.unit ? ` ${q.sliderConfig.unit}` : '';
    return `${reveal.sliderCorrectValue}${unit}`;
  }

  if (reveal.type === 'ranking' && reveal.correctRankingOrder) {
    return reveal.correctRankingOrder
      .map((it, i) => `${i + 1}. ${it.text}`)
      .join(' → ');
  }

  if (
    (reveal.type === 'player_vote' || reveal.type === 'player_ranking') &&
    reveal.playerVoteRanking &&
    reveal.playerVoteRanking.length > 0
  ) {
    if (reveal.type === 'player_vote') {
      const winnerNames = (reveal.playerVoteWinnerIds ?? [])
        .map(
          (id) =>
            reveal.playerVoteRanking?.find((r) => r.playerId === id)?.playerName
        )
        .filter(Boolean);
      return winnerNames.length > 0
        ? `👑 Meeste stemmen: ${winnerNames.join(', ')}`
        : null;
    }
    const top3 = reveal.playerVoteRanking
      .filter((r) => r.points > 0)
      .slice(0, 3)
      .map((r, i) => `${['🥇', '🥈', '🥉'][i]} ${r.playerName}`);
    return top3.length > 0 ? top3.join(' • ') : null;
  }

  return null;
}

function getPlayerAnswerSummary(
  payload: AnswerPayload | undefined,
  reveal: PublicGameState['revealData'],
  gameState: PublicGameState
): string | null {
  const q = gameState.question;
  if (!payload || !reveal || !q) return null;

  if (reveal.type === 'multiple_choice' && payload.optionId) {
    return (q.options ?? []).find((o) => o.id === payload.optionId)?.text ?? null;
  }

  if (reveal.type === 'multi_select' && payload.optionIds?.length) {
    const ids = new Set(payload.optionIds);
    const texts = (q.options ?? []).filter((o) => ids.has(o.id)).map((o) => o.text);
    return texts.length > 0 ? texts.join(', ') : null;
  }

  if (reveal.type === 'true_false' && typeof payload.booleanValue === 'boolean') {
    return payload.booleanValue ? 'WAAR' : 'NIET WAAR';
  }

  if ((reveal.type === 'open_text' || reveal.type === 'word_cloud') && payload.text) {
    return payload.text;
  }

  if (reveal.type === 'slider' && typeof payload.numberValue === 'number') {
    const unit = q.sliderConfig?.unit ? ` ${q.sliderConfig.unit}` : '';
    return `${payload.numberValue}${unit}`;
  }

  if (reveal.type === 'ranking' && payload.orderedIds?.length) {
    const byId = new Map(
      (q.rankingItems ?? q.options ?? []).map((it) => [it.id, it.text])
    );
    const texts = payload.orderedIds.map((id) => byId.get(id)).filter(Boolean);
    return texts.length > 0 ? texts.map((t, i) => `${i + 1}. ${t}`).join(' → ') : null;
  }

  if (reveal.type === 'player_vote' && payload.votedPlayerId) {
    return gameState.players.find((p) => p.id === payload.votedPlayerId)?.name ?? null;
  }

  if (reveal.type === 'player_ranking' && payload.rankedPlayerIds?.length) {
    const names = payload.rankedPlayerIds
      .map((id) => gameState.players.find((p) => p.id === id)?.name)
      .filter(Boolean);
    return names.length > 0
      ? names.map((n, i) => `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} ${n}`).join(' • ')
      : null;
  }

  return null;
}

export function PlayerView() {
  const {
    themeId,
    appleColorMode,
    theme,
    isLightMode,
    avatars,
    syncFromServerState,
  } = useTheme();

  const [connected, setConnected] = useState<boolean>(socket.connected);
  const [gameState, setGameState] = useState<PublicGameState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(PLAYER_ID_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [reconnecting, setReconnecting] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(PLAYER_ID_STORAGE_KEY));
    } catch {
      return false;
    }
  });

  // Join form state (defaults to active theme's first preset avatar until user explicitly chooses)
  const [nameInput, setNameInput] = useState('');
  const [avatarInput, setAvatarInput] = useState<PlayerAvatar>(() => ({
    kind: 'preset',
    value: avatars[0]?.id ?? 'tavern_pint',
  }));
  const userPickedAvatarRef = useRef(false);
  const joinBtnRef = useRef<HTMLButtonElement | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // Lobby profile editing & switch-player confirmation
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [switchConfirmOpen, setSwitchConfirmOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const editNameInputId = useId();

  // Per-question submitted answer map (persisted in sessionStorage)
  const [submittedByQuestionId, setSubmittedByQuestionId] = useState<
    Record<string, AnswerPayload>
  >(loadPersistedAnswers);

  // In-flight answer submission question ID
  const [submittingQuestionId, setSubmittingQuestionId] = useState<string | null>(
    null
  );

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(1);

  // Track if server told us reserve pool is empty for current question slot
  const [noReserveForQuestionId, setNoReserveForQuestionId] = useState<
    string | null
  >(null);

  // Private strategic round power-up state
  const [powerUpState, setPowerUpState] =
    useState<PlayerPrivatePowerUpState | null>(null);
  const [powerUpBusy, setPowerUpBusy] = useState(false);

  // Sync server activeTheme & appleColorMode into ThemeProvider + tactile audio engine
  useEffect(() => {
    if (gameState?.activeTheme) {
      syncFromServerState(gameState.activeTheme, gameState.appleColorMode);
      playerTactileAudio.setTheme(gameState.activeTheme);
    }
  }, [
    gameState?.activeTheme,
    gameState?.appleColorMode,
    syncFromServerState,
  ]);

  useEffect(() => {
    playerTactileAudio.setTheme(themeId);
  }, [themeId]);

  // Keep fresh Join screen default avatar aligned to the active theme's first preset
  useEffect(() => {
    if (playerId || userPickedAvatarRef.current) return;
    const defaultId = avatars[0]?.id;
    if (!defaultId) return;
    setAvatarInput((prev) =>
      prev.kind === 'preset' && prev.value === defaultId
        ? prev
        : { kind: 'preset', value: defaultId }
    );
  }, [avatars, playerId]);

  const handleAvatarInputChange = useCallback((next: PlayerAvatar) => {
    userPickedAvatarRef.current = true;
    setAvatarInput(next);
  }, []);

  const pushToast = useCallback(
    (message: string, level: 'info' | 'success' | 'warning' = 'info') => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, message, level }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const clearStoredPlayer = useCallback(() => {
    try {
      localStorage.removeItem(PLAYER_ID_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setPlayerId(null);
  }, []);

  const attemptReconnect = useCallback(
    (savedId: string) => {
      setReconnecting(true);
      socket.emit('player:reconnect', { playerId: savedId }, (res) => {
        setReconnecting(false);
        if (res.ok && res.data) {
          setPlayerId(res.data.player.id);
          setGameState(res.data.state);
          setJoinError(null);
        } else {
          clearStoredPlayer();
          socket.emit('display:join', (dispRes) => {
            if (dispRes.ok && dispRes.data) {
              setGameState(dispRes.data);
            }
          });
        }
      });
    },
    [clearStoredPlayer]
  );

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      let savedId: string | null = null;
      try {
        savedId = localStorage.getItem(PLAYER_ID_STORAGE_KEY);
      } catch {
        savedId = null;
      }
      if (savedId) {
        attemptReconnect(savedId);
      } else {
        setReconnecting(false);
        socket.emit('display:join', (res) => {
          if (res.ok && res.data) {
            setGameState(res.data);
          }
        });
      }
    };

    const onDisconnect = () => {
      setConnected(false);
      setJoining(false);
      setPowerUpBusy(false);
      setSubmittingQuestionId(null);
    };

    const onGameState = (nextState: PublicGameState) => {
      setGameState(nextState);
    };

    const onToast = (data: {
      message: string;
      level?: 'info' | 'success' | 'warning';
    }) => {
      pushToast(data.message, data.level ?? 'info');
    };

    const onRerollNotice = (data: {
      playerName: string;
      category: string;
      costPaid: number;
    }) => {
      pushToast(
        `🎲 ${data.playerName} koos een andere vraag: "${data.category}"`,
        'warning'
      );
    };

    const onPlayerKicked = (data: { playerId: string; reason?: string }) => {
      let currentId: string | null = null;
      try {
        currentId = localStorage.getItem(PLAYER_ID_STORAGE_KEY);
      } catch {
        currentId = null;
      }
      if (currentId && data.playerId === currentId) {
        clearStoredPlayer();
        setPowerUpState(null);
        setJoinError(
          data.reason ||
            'Je bent uit de quiz verwijderd door de quizmaster.'
        );
      }
    };

    const onPowerUpState = (nextPowerUp: PlayerPrivatePowerUpState) => {
      setPowerUpState(nextPowerUp);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('game:state', onGameState);
    socket.on('game:toast', onToast);
    socket.on('game:reroll_notice', onRerollNotice);
    socket.on('game:player_kicked', onPlayerKicked);
    socket.on('player:powerup_state', onPowerUpState);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('game:state', onGameState);
      socket.off('game:toast', onToast);
      socket.off('game:reroll_notice', onRerollNotice);
      socket.off('game:player_kicked', onPlayerKicked);
      socket.off('player:powerup_state', onPowerUpState);
    };
  }, [attemptReconnect, clearStoredPlayer, pushToast]);

  // Persist submitted answers in sessionStorage across mobile browser refreshes
  useEffect(() => {
    try {
      if (Object.keys(submittedByQuestionId).length === 0) {
        sessionStorage.removeItem(SUBMITTED_ANSWERS_STORAGE_KEY);
      } else {
        sessionStorage.setItem(
          SUBMITTED_ANSWERS_STORAGE_KEY,
          JSON.stringify(submittedByQuestionId)
        );
      }
    } catch {
      // Ignore storage errors
    }
  }, [submittedByQuestionId]);

  // Clear submitted answers whenever the game returns to LOBBY
  useEffect(() => {
    if (gameState?.phase === 'LOBBY') {
      setSubmittedByQuestionId((prev) =>
        Object.keys(prev).length > 0 ? {} : prev
      );
      setSubmittingQuestionId(null);
      try {
        sessionStorage.removeItem(SUBMITTED_ANSWERS_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, [gameState?.phase]);

  // If game was reset without players, clear stale local playerId
  useEffect(() => {
    if (!gameState || !playerId || reconnecting) return;
    const stillInGame = gameState.players.some((p) => p.id === playerId);
    if (!stillInGame && gameState.phase === 'LOBBY') {
      clearStoredPlayer();
    }
  }, [gameState, playerId, reconnecting, clearStoredPlayer]);

  const clockOffsetMs = useMemo(
    () =>
      typeof gameState?.serverNow === 'number'
        ? gameState.serverNow - Date.now()
        : 0,
    [gameState]
  );

  // Every new question or phase starts at the top, not where the last one was scrolled to
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [gameState?.phase, gameState?.question?.id]);

  // Close lobby-only dialogs/forms if phase advances
  useEffect(() => {
    if (gameState?.phase && gameState.phase !== 'LOBBY') {
      setEditingProfile(false);
      setSwitchConfirmOpen(false);
      // Don't leave the rules sheet covering the round intro, power-up draft, or active question
      setHowToOpen(false);
    }
  }, [gameState?.phase]);

  const currentPlayer: Player | null = useMemo(() => {
    if (!gameState || !playerId) return null;
    return gameState.players.find((p) => p.id === playerId) ?? null;
  }, [gameState, playerId]);

  const quizDisplayTitle =
    gameState?.quizTitle?.trim() || theme.brandSubtitle || theme.brandTitle;

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      playerTactileAudio.trigger('wrong', themeId);
      setJoinError('Vul eerst je naam in!');
      return;
    }
    playerTactileAudio.trigger('submit', themeId);
    triggerSakuga('submit', joinBtnRef.current ?? 'center', themeId, appleColorMode);
    setJoining(true);
    setJoinError(null);

    try {
      const res = await socket
        .timeout(5000)
        .emitWithAck('player:join', { name: trimmed, avatar: avatarInput });
      if (res.ok && res.data) {
        emitPixelFx({ type: 'join', surface: 'mobile' });
        try {
          localStorage.setItem(PLAYER_ID_STORAGE_KEY, res.data.playerId);
        } catch {
          // Ignore storage errors
        }
        setPlayerId(res.data.playerId);
        setGameState(res.data.state);
        setHowToOpen(res.data.state.phase !== 'QUESTION_ACTIVE');
      } else {
        playerTactileAudio.trigger('wrong', themeId);
        setJoinError(res.error || 'Kon niet deelnemen aan de quiz.');
      }
    } catch {
      playerTactileAudio.trigger('wrong', themeId);
      setJoinError('Geen reactie van de server (timeout).');
    } finally {
      setJoining(false);
    }
  };

  const handleOpenProfileEdit = () => {
    if (!currentPlayer) return;
    playerTactileAudio.trigger('tap', themeId);
    userPickedAvatarRef.current = true;
    setNameInput(currentPlayer.name);
    setAvatarInput(currentPlayer.avatar);
    setProfileError(null);
    setEditingProfile(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPlayer) return;
    const trimmed = nameInput.trim();
    if (!trimmed) {
      playerTactileAudio.trigger('wrong', themeId);
      setProfileError('Vul eerst je naam in!');
      return;
    }
    playerTactileAudio.trigger('submit', themeId);
    setProfileSaving(true);
    setProfileError(null);

    socket.emit(
      'player:join',
      { name: trimmed, avatar: avatarInput, playerId: currentPlayer.id },
      (res) => {
        setProfileSaving(false);
        if (res.ok && res.data) {
          setGameState(res.data.state);
          setEditingProfile(false);
          pushToast('Naam en avatar bijgewerkt!', 'success');
        } else {
          playerTactileAudio.trigger('wrong', themeId);
          setProfileError(res.error || 'Kon profiel niet bijwerken.');
        }
      }
    );
  };

  const handleSwitchPlayerConfirm = () => {
    playerTactileAudio.trigger('tap', themeId);
    setSwitchConfirmOpen(false);
    setEditingProfile(false);
    clearStoredPlayer();
    setPowerUpState(null);
    setSubmittedByQuestionId({});
    try {
      sessionStorage.removeItem(SUBMITTED_ANSWERS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    userPickedAvatarRef.current = false;
    setNameInput('');
    setAvatarInput({
      kind: 'preset',
      value: avatars[0]?.id ?? 'tavern_pint',
    });
    setJoinError(null);
    setProfileError(null);
  };

  const handleSubmitAnswer = async (payload: AnswerPayload) => {
    const q = gameState?.question;
    if (!q) return;

    const previousPayload = submittedByQuestionId[q.id];
    const rollbackPayload = () => {
      setSubmittedByQuestionId((prev) => {
        const copy = { ...prev };
        if (previousPayload) {
          copy[q.id] = previousPayload;
        } else {
          delete copy[q.id];
        }
        return copy;
      });
    };

    // Optimistically record payload so taps feel instant
    setSubmittingQuestionId(q.id);
    setSubmittedByQuestionId((prev) => ({ ...prev, [q.id]: payload }));

    try {
      const res = await socket
        .timeout(5000)
        .emitWithAck('player:submit_answer', { questionId: q.id, payload });
      if (!res.ok) {
        rollbackPayload();
        playerTactileAudio.trigger('wrong', themeId);
        pushToast(
          res.error || 'Antwoord kon niet worden opgeslagen.',
          'warning'
        );
      }
    } catch {
      rollbackPayload();
      playerTactileAudio.trigger('wrong', themeId);
      pushToast(
        'Antwoord niet bevestigd (timeout). Probeer opnieuw.',
        'warning'
      );
    } finally {
      setSubmittingQuestionId((cur) => (cur === q.id ? null : cur));
    }
  };

  const handleTriggerReroll = (): Promise<boolean> => {
    return new Promise((resolve) => {
      socket.emit('player:trigger_reroll', (res) => {
        if (res.ok) {
          resolve(true);
        } else {
          const msg = res.error || 'Andere vraag kiezen lukt nu niet.';
          if (
            msg.toLowerCase().includes('reserve') ||
            msg.toLowerCase().includes('categorie') ||
            msg.toLowerCase().includes('pool')
          ) {
            setNoReserveForQuestionId(gameState?.question?.id ?? null);
          }
          playerTactileAudio.trigger('wrong', themeId);
          pushToast(msg, 'warning');
          resolve(false);
        }
      });
    });
  };

  const handlePickCategory = async (category: string): Promise<boolean> => {
    try {
      const res = await socket
        .timeout(5000)
        .emitWithAck('player:pick_reroll_category', { category });
      if (!res.ok) {
        playerTactileAudio.trigger('wrong', themeId);
        pushToast(res.error || 'Kon categorie niet kiezen.', 'warning');
        return false;
      }
      return true;
    } catch {
      playerTactileAudio.trigger('wrong', themeId);
      pushToast('Geen reactie van de server (timeout).', 'warning');
      return false;
    }
  };

  const handlePickRoundPowerUp = async (powerUpId: PowerUpId | 'random') => {
    setPowerUpBusy(true);
    try {
      const res = await socket
        .timeout(5000)
        .emitWithAck('player:pick_round_powerup', { powerUpId });
      if (res.ok && res.data) {
        setPowerUpState(res.data);
      } else {
        playerTactileAudio.trigger('wrong', themeId);
        pushToast(res.error || 'Kon power-up niet kiezen.', 'warning');
      }
    } catch {
      playerTactileAudio.trigger('wrong', themeId);
      pushToast('Geen reactie van de server (timeout).', 'warning');
    } finally {
      setPowerUpBusy(false);
    }
  };

  const handleActivatePowerUp = async (targetPlayerId?: string) => {
    const q = gameState?.question;
    if (!q) return;
    setPowerUpBusy(true);
    try {
      const res = await socket
        .timeout(5000)
        .emitWithAck('player:activate_powerup', {
          questionId: q.id,
          targetPlayerId,
        });
      if (res.ok && res.data) {
        setPowerUpState(res.data);
      } else {
        playerTactileAudio.trigger('wrong', themeId);
        pushToast(res.error || 'Kon power-up niet activeren.', 'warning');
      }
    } catch {
      playerTactileAudio.trigger('wrong', themeId);
      pushToast('Geen reactie van de server (timeout).', 'warning');
    } finally {
      setPowerUpBusy(false);
    }
  };

  const handleCancelPowerUp = async () => {
    const q = gameState?.question;
    if (!q) return;
    setPowerUpBusy(true);
    try {
      const res = await socket
        .timeout(5000)
        .emitWithAck('player:cancel_powerup', { questionId: q.id });
      if (res.ok && res.data) {
        setPowerUpState(res.data);
      } else {
        playerTactileAudio.trigger('wrong', themeId);
        pushToast(res.error || 'Kon power-up niet annuleren.', 'warning');
      }
    } catch {
      playerTactileAudio.trigger('wrong', themeId);
      pushToast('Geen reactie van de server (timeout).', 'warning');
    } finally {
      setPowerUpBusy(false);
    }
  };

  // Toast overlay renderer (high-contrast across both Light Porcelain and Dark themes)
  const toastOverlay = (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 z-50 mx-auto flex max-w-md flex-col gap-2 px-4"
    >
      {toasts.map((t) => {
        const cls = isLightMode
          ? t.level === 'success'
            ? 'border-emerald-600/35 bg-white/95 text-emerald-800 shadow-lg'
            : t.level === 'warning'
            ? 'border-amber-600/40 bg-white/95 text-amber-900 shadow-lg'
            : 'border-theme-accent/35 bg-white/95 text-theme-primary shadow-lg'
          : t.level === 'success'
          ? 'border-emerald-400/60 bg-emerald-950/95 text-emerald-100'
          : t.level === 'warning'
          ? 'border-amber-400/70 bg-amber-950/95 text-amber-100'
          : 'border-theme-accent/50 bg-theme-surface/95 text-theme-primary';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl border px-4 py-2.5 text-center text-sm font-bold shadow-xl backdrop-blur-md ${cls}`}
          >
            {t.message}
          </div>
        );
      })}
    </div>
  );

  // Loading / Reconnecting screen
  if (reconnecting) {
    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-clip p-6 pb-safe-lg text-center">
        <PlayerThemeBackdrop
          themeId={themeId}
          appleColorMode={appleColorMode}
          phase={gameState?.phase}
        />
        {toastOverlay}
        <div
          className={`relative z-10 w-full max-w-sm p-8 ${getPlayerCardClass(
            themeId,
            isLightMode,
            true
          )}`}
        >
          <div className="text-4xl">{theme.badgeEmoji}</div>
          <h1 className="mt-3 font-display text-2xl font-bold text-theme-accent">
            Opnieuw verbinden...
          </h1>
          <p className="mt-2 text-base text-theme-secondary">
            Even je plek in {quizDisplayTitle} ophalen
          </p>
        </div>
      </div>
    );
  }

  // Join screen when not yet registered
  if (!playerId || !currentPlayer) {
    const joinBtnBg =
      themeId === 'apple_studio'
        ? 'rgb(var(--t-gold))'
        : themeId === 'christmas'
        ? 'linear-gradient(135deg, rgb(var(--t-crimson)) 0%, rgb(var(--t-holly)) 100%)'
        : 'linear-gradient(135deg, rgb(var(--t-gold)) 0%, rgb(var(--t-amber)) 100%)';

    return (
      <div className="relative min-h-dvh overflow-x-clip px-4 py-5 pb-safe-lg">
        <PlayerThemeBackdrop
          themeId={themeId}
          appleColorMode={appleColorMode}
          phase="LOBBY"
        />
        {toastOverlay}

        <div className="relative z-10 mx-auto w-full max-w-md space-y-4">
          <header className="space-y-2.5 text-center">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-bold ${
                  isLightMode
                    ? 'border-black/10 bg-white/85 text-theme-primary shadow-sm'
                    : 'border-theme-accent/35 bg-theme-surface/80 text-theme-accent'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    connected ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                <span>{connected ? theme.copy.lobbyBadge : 'Verbinding maken...'}</span>
              </div>
              <PlayerTactileToggle showLabel />
            </div>

            <div className="pt-1">
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-theme-primary theme-text-glow">
                <span className="mr-1.5">{theme.badgeEmoji}</span>
                {quizDisplayTitle}
              </h1>
              <p className="mt-1 text-base text-theme-secondary">
                Kies je naam en kies of teken je eigen avatar!
              </p>
            </div>
          </header>

          <form onSubmit={handleJoinSubmit} className="space-y-4">
            {/* Name + live avatar preview inside MagicCard with subtle BorderBeam */}
            <MagicCard
              className={`rounded-3xl p-3.5 ${
                isLightMode
                  ? 'apple-liquid-glass'
                  : getPlayerCardClass(themeId, isLightMode, true)
              }`}
              gradientOpacity={isLightMode ? 0.35 : 0.75}
            >
              <BorderBeam
                size={150}
                duration={14}
                borderWidth={1.5}
                colorFrom="rgb(var(--t-gold))"
                colorTo="rgb(var(--t-reroll))"
              />
              <div className="flex items-center gap-3">
                <AvatarBadge avatar={avatarInput} size="lg" />
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="player-name"
                    className="block text-sm font-bold tracking-wide text-theme-accent"
                  >
                    Jouw naam
                  </label>
                  <input
                    id="player-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      if (joinError) setJoinError(null);
                    }}
                    placeholder={getNamePlaceholder(themeId)}
                    maxLength={24}
                    autoComplete="nickname"
                    className={`mt-1 w-full px-3.5 py-2.5 text-base font-bold ${getPlayerInputClass(
                      themeId,
                      isLightMode
                    )}`}
                  />
                </div>
              </div>
            </MagicCard>

            {/* Theme-aware Avatar Drawer */}
            <AvatarDrawer
              value={avatarInput}
              onChange={handleAvatarInputChange}
            />

            {joinError && (
              <div
                role="alert"
                className={`rounded-2xl border px-4 py-3 text-center text-base font-bold ${getSemanticToneClass(
                  'danger',
                  isLightMode
                )}`}
              >
                ⚠️ {joinError}
              </div>
            )}

            <ShimmerButton
              ref={joinBtnRef}
              type="submit"
              disabled={joining || !connected}
              background={joinBtnBg}
              shimmerColor="#FFFFFF"
              borderRadius="1rem"
              className={`w-full min-h-[58px] px-6 py-4 font-display text-lg font-extrabold ${
                themeId === 'christmas' ? '!text-white' : ''
              }`}
            >
              {joining
                ? 'Even geduld...'
                : `${theme.copy.joinCta} ${theme.badgeEmoji}`}
            </ShimmerButton>
          </form>
        </div>
      </div>
    );
  }

  // Joined Player View
  const phase = gameState?.phase ?? 'LOBBY';
  const question = gameState?.question ?? null;
  const isSubmitting = Boolean(question && submittingQuestionId === question.id);
  const alreadyAnsweredServer = Boolean(
    gameState && gameState.answeredPlayerIds.includes(currentPlayer.id)
  );
  const submittedPayload =
    question && (alreadyAnsweredServer || isSubmitting)
      ? submittedByQuestionId[question.id] ?? null
      : null;
  const hasAnswered = Boolean(alreadyAnsweredServer || isSubmitting);

  const totalLimitMs = Math.max(1000, (question?.timeLimitSec ?? 30) * 1000);

  const phaseTransitionKey = `${phase}-${gameState?.currentRoundIndex ?? 0}-${
    question?.id ?? ''
  }`;

  const headerCls = isLightMode
    ? 'border-b border-black/10 bg-white/84 backdrop-blur-xl shadow-[0_2px_14px_rgba(15,23,42,0.05)]'
    : 'border-b border-[var(--border-subtle)] bg-theme-canvas/86 backdrop-blur-md';

  return (
    <div className="relative min-h-dvh overflow-x-clip pb-safe-lg">
      <PlayerThemeBackdrop
        themeId={themeId}
        appleColorMode={appleColorMode}
        phase={phase}
      />
      {toastOverlay}

      {/* Sticky compact player header (+ folded QUESTION_ACTIVE timer & progress) */}
      <header className={`sticky top-0 z-40 relative px-3 py-2.5 ${headerCls}`}>
        <div className="mx-auto max-w-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <AvatarBadge avatar={currentPlayer.avatar} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-base font-extrabold text-theme-primary">
                    {currentPlayer.name}
                  </span>
                  {!connected && (
                    <span
                      title="Verbinding verbroken"
                      className="h-2 w-2 shrink-0 rounded-full bg-rose-500"
                    />
                  )}
                </div>
                <div className="text-sm font-semibold text-theme-muted">
                  {phase === 'FINALE_AWARDS' || phase === 'FINALE_PODIUM'
                    ? 'Finale bezig...'
                    : `Plaats ${currentPlayer.rank || '—'}`}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {currentPlayer.streak >= 2 && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-xl border px-2 py-1 text-sm font-extrabold ${getSemanticToneClass(
                    'streak',
                    isLightMode
                  )}`}
                >
                  🔥 {currentPlayer.streak}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-0.5 rounded-xl border px-2 py-1 text-sm font-extrabold ${getSemanticToneClass(
                  'info',
                  isLightMode
                )}`}
              >
                <span className="sr-only">
                  Je hebt nog {diceLabel(currentPlayer.rerollsLeft)}
                </span>
                <span aria-hidden="true">🎲 {currentPlayer.rerollsLeft}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-sm font-extrabold ${
                  isLightMode
                    ? 'border-theme-accent/35 bg-theme-accent/12 text-theme-accent'
                    : 'border-theme-accent/50 bg-theme-accent/20 text-theme-accent'
                }`}
              >
                <span aria-hidden="true">⭐</span>
                <NumberTicker value={currentPlayer.score} />
                <span className="sr-only">punten</span>
              </span>
              <button
                type="button"
                aria-label="Uitleg: zo werkt de quiz"
                onClick={() => {
                  playerTactileAudio.trigger('tap', themeId);
                  setHowToOpen(true);
                }}
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${getPlayerSecondaryBtnClass(
                  isLightMode
                )}`}
              >
                <CircleHelp aria-hidden="true" className="h-6 w-6" />
              </button>
            </div>
          </div>

          {phase === 'QUESTION_ACTIVE' && gameState && question && (
            <div
              className={`mt-2 flex items-center justify-between gap-2 border-t pt-2 text-sm font-bold ${
                isLightMode ? 'border-black/10' : 'border-[var(--border-subtle)]'
              }`}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-lg px-2 py-0.5 ${
                    isLightMode
                      ? 'bg-black/[0.06] text-theme-primary'
                      : 'bg-theme-elevated/85 text-theme-primary'
                  }`}
                >
                  Vraag {gameState.globalQuestionIndex + 1} van{' '}
                  {gameState.totalQuestions}
                </span>
                {question.category && (
                  <span
                    className={`rounded-lg px-2 py-0.5 ${
                      isLightMode
                        ? 'bg-theme-accent/12 text-theme-accent'
                        : 'bg-theme-accent/15 text-theme-accent'
                    }`}
                  >
                    {question.category}
                  </span>
                )}
                {gameState.currentSlotRerollCount > 0 && (
                  <span
                    className={`rounded-lg border px-2 py-0.5 ${getSemanticToneClass(
                      'info',
                      isLightMode
                    )}`}
                  >
                    🎲 {gameState.currentSlotRerollCount}× gewisseld
                  </span>
                )}
              </div>

              {question?.type !== 'media_slide' && (
                <PlayerTimer
                  variant="badge"
                  questionEndsAt={gameState.questionEndsAt}
                  isPaused={gameState.isPaused}
                  pausedRemainingMs={gameState.pausedRemainingMs}
                  totalLimitMs={totalLimitMs}
                  clockOffsetMs={clockOffsetMs}
                  isLightMode={isLightMode}
                />
              )}
            </div>
          )}
        </div>

        {phase === 'QUESTION_ACTIVE' &&
          gameState &&
          question &&
          question.type !== 'media_slide' && (
            <PlayerTimer
              variant="bar"
              questionEndsAt={gameState.questionEndsAt}
              isPaused={gameState.isPaused}
              pausedRemainingMs={gameState.pausedRemainingMs}
              totalLimitMs={totalLimitMs}
              clockOffsetMs={clockOffsetMs}
              isLightMode={isLightMode}
            />
          )}
      </header>

      {!connected && (
        <div
          role="status"
          aria-live="polite"
          className={`sticky top-[64px] z-30 border-b px-4 py-2 text-center text-sm font-bold backdrop-blur ${getSemanticToneClass(
            'danger',
            isLightMode
          )}`}
        >
          Verbinding verbroken — automatisch opnieuw verbinden...
        </div>
      )}

      {gameState && (
        <HowToPlay
          open={howToOpen}
          onClose={() => setHowToOpen(false)}
          settings={gameState.settings}
        />
      )}

      <main className="relative z-10 mx-auto w-full max-w-lg px-4 pt-5">
        <BlurFade key={phaseTransitionKey} duration={0.26} yOffset={8}>
          {/* LOBBY */}
          {phase === 'LOBBY' && (
            <div className="space-y-4">
              {editingProfile ? (
                <form
                  onSubmit={handleSaveProfile}
                  className={`space-y-4 p-5 ${getPlayerCardClass(
                    themeId,
                    isLightMode,
                    true
                  )}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-extrabold text-theme-accent">
                      Naam of avatar aanpassen
                    </h2>
                  </div>

                  <div
                    className={`flex items-center gap-3 rounded-2xl p-3 ${getPlayerSubtleWellClass(
                      isLightMode
                    )}`}
                  >
                    <AvatarBadge avatar={avatarInput} size="lg" />
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={editNameInputId}
                        className="block text-sm font-bold tracking-wide text-theme-accent"
                      >
                        Jouw naam
                      </label>
                      <input
                        id={editNameInputId}
                        type="text"
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          if (profileError) setProfileError(null);
                        }}
                        placeholder={getNamePlaceholder(themeId)}
                        maxLength={24}
                        autoComplete="nickname"
                        className={`mt-1 w-full px-3.5 py-2.5 text-base font-bold ${getPlayerInputClass(
                          themeId,
                          isLightMode
                        )}`}
                      />
                    </div>
                  </div>

                  <AvatarDrawer
                    value={avatarInput}
                    onChange={handleAvatarInputChange}
                  />

                  {profileError && (
                    <div
                      role="alert"
                      className={`rounded-2xl border px-4 py-3 text-center text-base font-bold ${getSemanticToneClass(
                        'danger',
                        isLightMode
                      )}`}
                    >
                      ⚠️ {profileError}
                    </div>
                  )}

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      disabled={profileSaving}
                      onClick={() => {
                        playerTactileAudio.trigger('tap', themeId);
                        setEditingProfile(false);
                        setProfileError(null);
                      }}
                      className={`inline-flex min-h-[48px] flex-1 items-center justify-center rounded-2xl px-4 py-2.5 text-base font-bold transition disabled:opacity-50 ${getPlayerSecondaryBtnClass(
                        isLightMode
                      )}`}
                    >
                      Annuleren
                    </button>
                    <SakugaButton
                      type="submit"
                      sakugaPreset="submit"
                      themeId={themeId}
                      appleMode={appleColorMode}
                      disabled={profileSaving || !connected}
                      className={`inline-flex min-h-[48px] flex-1 items-center justify-center rounded-2xl px-4 py-2.5 text-base font-extrabold transition disabled:opacity-50 ${getPlayerPrimaryCtaClass(
                        themeId,
                        isLightMode
                      )}`}
                    >
                      {profileSaving ? 'Opslaan...' : 'Opslaan'}
                    </SakugaButton>
                  </div>
                </form>
              ) : (
                <div
                  className={`space-y-4 p-6 text-center ${getPlayerCardClass(
                    themeId,
                    isLightMode,
                    true
                  )}`}
                >
                  <div className="flex justify-center">
                    <AvatarBadge avatar={currentPlayer.avatar} size="xl" />
                  </div>
                  <div>
                    <span
                      className={`inline-block rounded-full border px-3 py-1 text-sm font-bold ${getSemanticToneClass(
                        'success',
                        isLightMode
                      )}`}
                    >
                      ✓ Aangemeld
                    </span>
                    <h2 className="mt-2 font-display text-2xl font-extrabold text-theme-primary">
                      Welkom, {currentPlayer.name}!
                    </h2>
                    <p className="mt-1.5 text-base text-theme-secondary">
                      {theme.copy.waitingForHost}
                    </p>
                  </div>

                  <div
                    className={`rounded-2xl px-4 py-3 text-sm font-semibold ${getPlayerSubtleWellClass(
                      isLightMode
                    )}`}
                  >
                    👥 {gameState?.players.length ?? 1}{' '}
                    {(gameState?.players.length ?? 1) === 1
                      ? 'speler'
                      : 'spelers'}{' '}
                    doen mee
                  </div>

                  <div className="flex flex-col gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        playerTactileAudio.trigger('tap', themeId);
                        setHowToOpen(true);
                      }}
                      className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-base font-extrabold ${getPlayerPrimaryCtaClass(
                        themeId,
                        isLightMode
                      )}`}
                    >
                      <CircleHelp aria-hidden="true" className="h-5 w-5" />
                      <span>Zo werkt de quiz</span>
                    </button>
                    <SakugaButton
                      type="button"
                      sakugaPreset="click"
                      themeId={themeId}
                      appleMode={appleColorMode}
                      fxScale={0.8}
                      onClick={handleOpenProfileEdit}
                      className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-base font-bold transition ${
                        isLightMode
                          ? 'border-theme-accent/35 bg-theme-accent/10 text-theme-accent hover:bg-theme-accent/16'
                          : 'border-theme-accent/40 bg-theme-deep/75 text-theme-accent hover:bg-theme-elevated'
                      }`}
                    >
                      <Pencil aria-hidden="true" className="h-4 w-4" />
                      <span>Naam of avatar aanpassen</span>
                    </SakugaButton>

                    <button
                      type="button"
                      onClick={() => {
                        playerTactileAudio.trigger('tap', themeId);
                        setSwitchConfirmOpen(true);
                      }}
                      className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${getPlayerSecondaryBtnClass(
                        isLightMode
                      )}`}
                    >
                      <UserPlus aria-hidden="true" className="h-4 w-4" />
                      <span>Andere speler op dit toestel</span>
                    </button>
                  </div>
                </div>
              )}

              <ConfirmDialog
                open={switchConfirmOpen}
                onClose={() => setSwitchConfirmOpen(false)}
                onConfirm={handleSwitchPlayerConfirm}
                title="Andere speler aanmelden?"
                description="Je meldt dit toestel af voor de huidige speler zodat iemand anders met een eigen naam en avatar kan meedoen."
                confirmLabel="Wissel speler"
                tone="warning"
              />
            </div>
          )}

          {/* ROUND_INTRO */}
          {phase === 'ROUND_INTRO' && gameState && (
            <div className="space-y-4">
              <MagicCard
                className={`rounded-3xl p-6 text-center ${getPlayerCardClass(
                  themeId,
                  isLightMode,
                  true
                )}`}
                gradientOpacity={isLightMode ? 0.35 : 0.75}
              >
                <BorderBeam
                  size={160}
                  duration={12}
                  borderWidth={1.5}
                  colorFrom="rgb(var(--t-gold))"
                  colorTo="rgb(var(--t-amber))"
                />
                <div className="space-y-3">
                  <span
                    className={`inline-block rounded-full border px-4 py-1 text-sm font-extrabold tracking-wide ${
                      isLightMode
                        ? 'border-theme-accent/30 bg-theme-accent/10 text-theme-accent'
                        : 'border-theme-accent/40 bg-theme-accent/15 text-theme-accent'
                    }`}
                  >
                    {theme.copy.roundLabel} {gameState.currentRoundIndex + 1}{' '}
                    van {gameState.totalRounds}
                  </span>
                  <h2 className="font-display text-3xl font-extrabold text-theme-primary theme-text-glow">
                    {gameState.currentRoundTitle || 'Nieuwe Ronde'}
                  </h2>
                  {gameState.currentRoundSubtitle && (
                    <p className="text-base text-theme-secondary">
                      {gameState.currentRoundSubtitle}
                    </p>
                  )}
                  {(!gameState.settings.powerUpsEnabled ||
                    !powerUpState?.enabled) && (
                    <div
                      className={`inline-block rounded-full border px-3.5 py-1 text-sm font-bold ${getSemanticToneClass(
                        'success',
                        isLightMode
                      )}`}
                    >
                      {theme.badgeEmoji} Maak je klaar voor de eerste vraag!
                    </div>
                  )}
                </div>
              </MagicCard>

              {gameState.settings.powerUpsEnabled !== false && powerUpState && (
                <PowerUpDraft
                  powerUpState={powerUpState}
                  onPick={handlePickRoundPowerUp}
                  busy={powerUpBusy}
                />
              )}
            </div>
          )}

          {/* QUESTION_ACTIVE */}
          {phase === 'QUESTION_ACTIVE' && gameState && question && (
            question.type === 'media_slide' ? (
              <div
                className={`space-y-3 p-5 text-center ${getPlayerCardClass(
                  themeId,
                  isLightMode,
                  true
                )}`}
              >
                <span
                  className={`inline-block rounded-full border px-3 py-1 text-sm font-bold ${getSemanticToneClass(
                    'info',
                    isLightMode
                  )}`}
                >
                  📺 Kijk naar de TV
                </span>
                <h2 className="font-display text-2xl font-extrabold leading-snug text-theme-primary">
                  {question.prompt}
                </h2>
                {question.explanation?.trim() && (
                  <p className="text-base text-theme-secondary">
                    {question.explanation}
                  </p>
                )}
                {question.media?.imageUrl && !question.media.blurReveal && (
                  <img
                    src={question.media.imageUrl}
                    alt="Slide afbeelding"
                    className={`mx-auto mt-2 max-h-48 w-full rounded-2xl object-contain ${
                      isLightMode ? 'bg-black/[0.04]' : 'bg-black/25'
                    }`}
                  />
                )}
                <p
                  className={`rounded-2xl px-4 py-3 text-sm font-semibold ${getPlayerSubtleWellClass(
                    isLightMode
                  )}`}
                >
                  Je hoeft nu niets te doen op je telefoon.
                </p>
              </div>
            ) : (
            <div className="space-y-4">
              {gameState.isPaused && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-center text-base font-bold ${getSemanticToneClass(
                    'warning',
                    isLightMode
                  )}`}
                >
                  ⏸️ De quizmaster heeft de tijd even gepauzeerd
                </div>
              )}

              {/* Prompt */}
              <div
                className={`p-4 ${getPlayerCardClass(themeId, isLightMode)}`}
              >
                <h2 className="font-display text-xl font-bold leading-snug text-theme-primary">
                  {question.prompt}
                </h2>

                {/* Picture stays on the TV: here it would push the answers off screen */}
                {question.media?.imageUrl && question.type !== 'pin_image' && (
                  <p className="mt-2 text-sm font-semibold text-theme-secondary">
                    {question.media.blurReveal
                      ? '📺 Kijk op de TV: de foto wordt langzaam scherp!'
                      : '📺 Foto op de TV'}
                  </p>
                )}
              </div>

              {/* Answer confirmation banner when already answered (not via spy_copy) */}
              {hasAnswered &&
                !(
                  powerUpState?.chosenPowerUp === 'spy_copy' &&
                  powerUpState.activeOnQuestionId === question.id
                ) && (
                  <div
                    className={`rounded-2xl border px-4 py-3 text-center shadow-sm ${getSemanticToneClass(
                      'success',
                      isLightMode
                    )}`}
                  >
                    <p className="text-base font-extrabold">
                      ✅ Antwoord verstuurd!
                    </p>
                    <p className="mt-0.5 text-sm opacity-90">
                      {question.type === 'multiple_choice' ||
                      question.type === 'true_false'
                        ? `Je kunt nog wisselen zolang de klok loopt (${gameState.answeredPlayerIds.length}/${gameState.players.length})`
                        : `Even wachten op de andere spelers... (${gameState.answeredPlayerIds.length}/${gameState.players.length})`}
                    </p>
                  </div>
                )}

              {/* Question inputs or Spy Copy standby */}
              {powerUpState?.chosenPowerUp === 'spy_copy' &&
              powerUpState.activeOnQuestionId === question.id ? (
                <div
                  className={`rounded-3xl border p-5 text-center shadow-lg ${getSemanticToneClass(
                    'info',
                    isLightMode
                  )}`}
                >
                  <div className="text-4xl">
                    {getThemedPowerUp('spy_copy', themeId).icon}
                  </div>
                  <p className="mt-2 text-base font-extrabold">
                    Je lift stiekem mee met{' '}
                    {gameState.players.find(
                      (p) => p.id === powerUpState.activeTargetPlayerId
                    )?.name ?? 'jouw doelwit'}
                    !
                  </p>
                  <p className="mt-1 text-sm opacity-90">
                    Je hoeft zelf geen antwoord in te vullen — spannend
                    afwachten!
                  </p>
                </div>
              ) : (
                (!alreadyAnsweredServer || submittedPayload) && (
                  <QuestionInputs
                    key={question.id}
                    question={question}
                    onSubmit={handleSubmitAnswer}
                    disabled={gameState.isPaused || isSubmitting}
                    submittedPayload={submittedPayload}
                    players={gameState.players}
                    currentPlayerId={currentPlayer.id}
                    fiftyFiftyHint={powerUpState?.fiftyFiftyHint}
                  />
                )
              )}

              {/* Strategic Round Power-Up Bar */}
              <PowerUpBar
                powerUpState={powerUpState}
                question={question}
                players={gameState.players}
                currentPlayerId={currentPlayer.id}
                hasSubmittedAnswer={hasAnswered}
                disabled={gameState.isPaused || powerUpBusy}
                onActivate={handleActivatePowerUp}
                onCancel={handleCancelPowerUp}
              />

              {/* Reroll Button */}
              <div className="pt-1">
                <RerollButton
                  rerollsLeft={currentPlayer.rerollsLeft}
                  nextRerollCost={gameState.nextRerollCost}
                  currentSlotRerollCount={gameState.currentSlotRerollCount}
                  hasReserveCategories={noReserveForQuestionId !== question.id}
                  disabled={gameState.isPaused}
                  onTriggerReroll={handleTriggerReroll}
                />
              </div>
            </div>
            )
          )}

          {/* REROLL_PICKING */}
          {phase === 'REROLL_PICKING' && gameState?.rerollState && (
            <CategoryPicker
              rerollState={gameState.rerollState}
              isPicker={
                gameState.rerollState.triggeredByPlayerId === currentPlayer.id
              }
              onPickCategory={handlePickCategory}
            />
          )}

          {/* QUESTION_GRADING */}
          {phase === 'QUESTION_GRADING' && (
            <div
              className={`space-y-4 p-7 text-center ${getPlayerCardClass(
                themeId,
                isLightMode,
                true
              )}`}
            >
              <div className="text-5xl">{theme.badgeEmoji} 📝</div>
              <h2 className="font-display text-2xl font-extrabold text-theme-accent">
                Nakijken...
              </h2>
              <p className="text-base text-theme-secondary">
                De quizmaster kijkt open antwoorden na...
              </p>
            </div>
          )}

          {/* QUESTION_REVEAL */}
          {phase === 'QUESTION_REVEAL' && gameState && (
            <RevealCard gameState={gameState} currentPlayer={currentPlayer} />
          )}

          {/* LEADERBOARD */}
          {phase === 'LEADERBOARD' && gameState && (
            <LeaderboardCard
              gameState={gameState}
              currentPlayer={currentPlayer}
            />
          )}

          {/* FINALE PHASES */}
          {(phase === 'FINALE_AWARDS' ||
            phase === 'FINALE_PODIUM' ||
            phase === 'FINALE_RESULTS') &&
            gameState && (
              <FinaleCard
                gameState={gameState}
                currentPlayer={currentPlayer}
                quizDisplayTitle={quizDisplayTitle}
              />
            )}
        </BlurFade>
      </main>
    </div>
  );
}

function RevealCard({
  gameState,
  currentPlayer,
}: {
  gameState: PublicGameState;
  currentPlayer: Player;
}) {
  const { themeId, appleColorMode, isLightMode } = useTheme();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const triggeredKeyRef = useRef<string>('');

  const reveal = gameState.revealData;
  const myRecord = reveal?.gradedAnswers.find(
    (a) => a.playerId === currentPlayer.id
  );
  const correctSummary = reveal
    ? getCorrectAnswerSummary(reveal, gameState)
    : null;
  const myAnswerSummary = myRecord
    ? getPlayerAnswerSummary(myRecord.payload, reveal, gameState)
    : null;

  const isWordCloud = reveal?.type === 'word_cloud';
  const isNeutralSocial =
    (reveal?.type === 'player_vote' || reveal?.type === 'player_ranking') &&
    reveal.playerVoteScoringMode !== 'consensus';
  const gotPoints = (myRecord?.pointsAwarded ?? 0) > 0;
  const isCorrect = myRecord?.isCorrect === true;

  const myPowerUpEvents = (reveal?.powerUpOutcomes ?? []).filter(
    (o) =>
      o.playerId === currentPlayer.id || o.targetPlayerId === currentPlayer.id
  );

  // Fire personal reveal Sakuga + PixelFX + Tactile Audio once per revealed question
  const revealKey = `${gameState.question?.id ?? gameState.globalQuestionIndex}-${
    myRecord ? `${myRecord.isCorrect}-${myRecord.pointsAwarded}` : 'none'
  }`;

  useEffect(() => {
    if (!reveal || triggeredKeyRef.current === revealKey) return;
    triggeredKeyRef.current = revealKey;

    if (isWordCloud || isNeutralSocial) {
      playerTactileAudio.trigger('tap', themeId);
      return;
    }

    if (isCorrect || gotPoints) {
      const preset = currentPlayer.streak >= 3 ? 'streak' : 'correct';
      playerTactileAudio.trigger('correct', themeId);
      triggerSakuga(
        preset,
        cardRef.current ?? 'center',
        themeId,
        appleColorMode
      );
      emitPixelFx({
        type: preset,
        surface: 'mobile',
        intensity: currentPlayer.streak >= 3 ? 1.25 : 1,
      });
    } else {
      playerTactileAudio.trigger('wrong', themeId);
      triggerSakuga(
        'wrong',
        cardRef.current ?? 'center',
        themeId,
        appleColorMode
      );
      emitPixelFx({ type: 'wrong', surface: 'mobile' });
    }
  }, [
    reveal,
    revealKey,
    isWordCloud,
    isNeutralSocial,
    isCorrect,
    gotPoints,
    currentPlayer.streak,
    themeId,
    appleColorMode,
  ]);

  const cardTone = isLightMode
    ? !myRecord
      ? 'border-black/15 bg-white/92 text-theme-primary'
      : isWordCloud || isNeutralSocial
      ? 'border-sky-500/45 bg-gradient-to-b from-sky-50/95 to-white/95 text-theme-primary'
      : isCorrect
      ? 'border-emerald-500/55 bg-gradient-to-b from-emerald-50/95 to-white/95 text-theme-primary shadow-[0_14px_34px_rgba(16,185,129,0.16)]'
      : gotPoints
      ? 'border-amber-500/55 bg-gradient-to-b from-amber-50/95 to-white/95 text-theme-primary'
      : 'border-rose-500/50 bg-gradient-to-b from-rose-50/95 to-white/95 text-theme-primary'
    : !myRecord
    ? 'border-[var(--border-strong)] bg-theme-surface/88 text-theme-primary'
    : isWordCloud || isNeutralSocial
    ? 'border-sky-400/60 bg-gradient-to-b from-sky-950/90 to-theme-surface/95 text-theme-primary'
    : isCorrect
    ? 'border-emerald-400/70 bg-gradient-to-b from-emerald-950/90 to-theme-surface/95 text-theme-primary shadow-[0_0_30px_rgba(16,185,129,0.25)]'
    : gotPoints
    ? 'border-amber-400/70 bg-gradient-to-b from-amber-950/85 to-theme-surface/95 text-theme-primary'
    : 'border-rose-400/60 bg-gradient-to-b from-rose-950/90 to-theme-surface/95 text-theme-primary';

  return (
    <div className="space-y-4">
      <div
        ref={cardRef}
        className={`space-y-3 rounded-3xl border-2 p-6 text-center shadow-xl backdrop-blur-md ${cardTone}`}
      >
        <div className="text-5xl">
          {!myRecord
            ? '⏰'
            : isWordCloud
            ? '☁️'
            : isNeutralSocial
            ? '🗳️'
            : isCorrect
            ? '🎉'
            : gotPoints
            ? '👏'
            : themeId === 'christmas'
            ? '❄️'
            : '😅'}
        </div>

        <h2 className="font-display text-2xl font-extrabold text-theme-primary">
          {!myRecord
            ? 'Geen antwoord ingestuurd'
            : isWordCloud
            ? 'Bedankt voor je woord!'
            : isNeutralSocial
            ? 'Stemmen geteld!'
            : isCorrect
            ? 'Helemaal goed!'
            : gotPoints
            ? 'Lekker dichtbij!'
            : 'Helaas, niet goed!'}
        </h2>

        {myRecord && (
          <div
            className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2 text-lg font-extrabold ${
              isLightMode
                ? 'border-theme-accent/35 bg-theme-accent/10 text-theme-accent'
                : 'border-theme-accent/35 bg-black/35 text-theme-accent'
            }`}
          >
            <NumberTicker
              value={myRecord.pointsAwarded}
              prefix={myRecord.pointsAwarded >= 0 ? '+' : ''}
              suffix=" punten"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-sm font-bold">
          <span
            className={`rounded-full border px-3 py-1 ${getSemanticToneClass(
              'neutral',
              isLightMode
            )}`}
          >
            🏆 Plaats {currentPlayer.rank} van {gameState.players.length}
          </span>
          {currentPlayer.streak >= 2 && (
            <span
              className={`rounded-full border px-3 py-1 ${getSemanticToneClass(
                'streak',
                isLightMode
              )}`}
            >
              🔥 Reeks: {currentPlayer.streak}
              {currentPlayer.streak === 3
                ? ' (+100 bonus!)'
                : currentPlayer.streak >= 4
                ? ' (+200 bonus!)'
                : ''}
            </span>
          )}
        </div>
      </div>

      {myPowerUpEvents.length > 0 && (
        <div
          className={`space-y-2 rounded-3xl border p-4 backdrop-blur-md ${getSemanticToneClass(
            'power',
            isLightMode
          )}`}
        >
          <div className="text-sm font-extrabold tracking-wide">
            ⚡ Power-Up Resultaat
          </div>
          {myPowerUpEvents.map((ev, idx) => {
            const themedDef = getThemedPowerUp(ev.powerUpId, themeId);
            return (
              <div
                key={`${ev.powerUpId}-${ev.playerId}-${idx}`}
                className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 text-sm ${
                  isLightMode
                    ? 'border border-purple-600/15 bg-white/85 text-theme-primary'
                    : 'bg-black/30 text-theme-primary'
                }`}
              >
                <span className="shrink-0 text-xl">
                  {themedDef?.icon ?? ev.icon}
                </span>
                <span className="flex-1 font-semibold leading-snug">
                  {ev.summaryText}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {(myAnswerSummary || correctSummary || reveal?.explanation) && (
        <div
          className={`space-y-2.5 p-4 ${getPlayerCardClass(
            themeId,
            isLightMode
          )}`}
        >
          {myAnswerSummary && !isCorrect && (
            <div>
              <div
                className={`text-sm font-bold tracking-wide ${
                  gotPoints
                    ? isLightMode
                      ? 'text-amber-700'
                      : 'text-amber-300'
                    : isLightMode
                    ? 'text-rose-700'
                    : 'text-rose-300'
                }`}
              >
                Jouw antwoord
              </div>
              <div className="mt-0.5 text-base font-bold text-theme-primary">
                {myAnswerSummary}
              </div>
            </div>
          )}
          {correctSummary && (
            <div>
              <div
                className={`text-sm font-bold tracking-wide ${
                  isLightMode ? 'text-emerald-700' : 'text-emerald-300'
                }`}
              >
                Juiste antwoord
              </div>
              <div className="mt-0.5 text-base font-extrabold text-theme-primary">
                {correctSummary}
              </div>
            </div>
          )}
          {reveal?.explanation && (
            <p className="text-base leading-relaxed text-theme-secondary">
              💡 {reveal.explanation}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function LeaderboardCard({
  gameState,
  currentPlayer,
}: {
  gameState: PublicGameState;
  currentPlayer: Player;
}) {
  const { themeId, isLightMode } = useTheme();
  const rankDelta =
    currentPlayer.previousRank !== null
      ? currentPlayer.previousRank - currentPlayer.rank
      : 0;

  const topPlayers = useMemo(
    () => [...gameState.players].sort((a, b) => a.rank - b.rank).slice(0, 3),
    [gameState.players]
  );

  return (
    <div className="space-y-4">
      <div
        className={`space-y-3 border-2 border-theme-accent/45 p-6 text-center ${getPlayerCardClass(
          themeId,
          isLightMode,
          true
        )}`}
      >
        <div className="text-sm font-extrabold tracking-wide text-theme-accent">
          📊 Tussenstand
        </div>
        <div className="font-display text-5xl font-extrabold text-theme-primary theme-text-glow">
          {currentPlayer.rank}e plaats
        </div>
        <div className="text-base font-bold text-theme-secondary">
          van {gameState.players.length}{' '}
          {gameState.players.length === 1 ? 'speler' : 'spelers'} •{' '}
          <span className="text-theme-accent">
            <NumberTicker value={currentPlayer.score} suffix=" punten" />
          </span>
        </div>

        <div className="flex flex-wrap justify-center gap-2 pt-1 text-sm font-extrabold">
          {rankDelta > 0 && (
            <span
              className={`rounded-full border px-3 py-1 ${getSemanticToneClass(
                'success',
                isLightMode
              )}`}
            >
              ▲ +{rankDelta} gestegen!
            </span>
          )}
          {rankDelta < 0 && (
            <span
              className={`rounded-full border px-3 py-1 ${getSemanticToneClass(
                'danger',
                isLightMode
              )}`}
            >
              ▼ {rankDelta} gezakt
            </span>
          )}
          {rankDelta === 0 && (
            <span
              className={`rounded-full border px-3 py-1 ${getSemanticToneClass(
                'neutral',
                isLightMode
              )}`}
            >
              Zelfde plaats als net
            </span>
          )}
          {currentPlayer.streak >= 3 && (
            <span
              className={`rounded-full border px-3 py-1 ${getSemanticToneClass(
                'streak',
                isLightMode
              )}`}
            >
              🔥 Op dreef ({currentPlayer.streak}×)
            </span>
          )}
        </div>
      </div>

      {topPlayers.length > 0 && (
        <div
          className={`space-y-2.5 p-4 ${getPlayerCardClass(
            themeId,
            isLightMode
          )}`}
        >
          <h3 className="text-sm font-extrabold tracking-wide text-theme-accent">
            Huidige Top 3
          </h3>
          {topPlayers.map((p) => {
            const isMe = p.id === currentPlayer.id;
            const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : '🥉';
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-2xl px-3 py-2 ${
                  isMe
                    ? isLightMode
                      ? 'border border-theme-accent/50 bg-theme-accent/12'
                      : 'border border-theme-accent/60 bg-theme-accent/15'
                    : getPlayerSubtleWellClass(isLightMode)
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="shrink-0 text-lg">{medal}</span>
                  <AvatarBadge avatar={p.avatar} size="xs" />
                  <span className="truncate text-base font-bold text-theme-primary">
                    {p.name} {isMe ? '(jij)' : ''}
                  </span>
                </div>
                <span className="shrink-0 text-base font-extrabold tabular-nums text-theme-accent">
                  {p.score}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FinaleCard({
  gameState,
  currentPlayer,
  quizDisplayTitle,
}: {
  gameState: PublicGameState;
  currentPlayer: Player;
  quizDisplayTitle: string;
}) {
  const { themeId, appleColorMode, theme, isLightMode } = useTheme();
  const finaleCardRef = useRef<HTMLDivElement | null>(null);
  const celebratedKeyRef = useRef<string>('');

  const myAwards = gameState.awards.filter(
    (a) => a.winnerPlayerId === currentPlayer.id
  );
  const isRedLantern =
    gameState.lastPlacePlayer?.id === currentPlayer.id &&
    gameState.players.length > 1;
  const displayedAwards =
    gameState.phase === 'FINALE_RESULTS' && isRedLantern
      ? myAwards.filter((a) => a.id !== 'red_lantern')
      : myAwards;

  const isRevealedOnPodium =
    (gameState.phase === 'FINALE_RESULTS' && currentPlayer.rank <= 3) ||
    (gameState.phase === 'FINALE_PODIUM' &&
      ((gameState.podiumStep >= 1 && currentPlayer.rank === 3) ||
        (gameState.podiumStep >= 2 && currentPlayer.rank === 2) ||
        (gameState.podiumStep >= 3 && currentPlayer.rank === 1)));

  const confettiTriggerKey = isRevealedOnPodium
    ? `podium-${gameState.phase}-${gameState.podiumStep}-${currentPlayer.rank}`
    : gameState.phase === 'FINALE_AWARDS' && myAwards.length > 0
    ? `award-${myAwards.length}`
    : null;

  useEffect(() => {
    if (!confettiTriggerKey || celebratedKeyRef.current === confettiTriggerKey) {
      return;
    }
    celebratedKeyRef.current = confettiTriggerKey;
    playerTactileAudio.trigger('correct', themeId);
    triggerSakuga(
      'podium',
      finaleCardRef.current ?? 'center',
      themeId,
      appleColorMode
    );
    emitPixelFx({
      type: currentPlayer.rank === 1 ? 'win' : 'podium',
      surface: 'mobile',
      intensity: currentPlayer.rank === 1 ? 1.35 : 1,
    });
  }, [confettiTriggerKey, currentPlayer.rank, themeId, appleColorMode]);

  const awardsHeading =
    themeId === 'christmas' ? 'Familie-Awards!' : `${theme.copy.finaleTitle}`;

  return (
    <div className="space-y-4">
      <ConfettiBurst
        triggerKey={confettiTriggerKey}
        mode={
          currentPlayer.rank === 1 && isRevealedOnPodium
            ? 'win'
            : isRevealedOnPodium
            ? 'podium'
            : 'award'
        }
        themeId={themeId}
        appleColorMode={appleColorMode}
      />

      <div ref={finaleCardRef}>
        <MagicCard
          className={`rounded-3xl border-2 border-theme-accent/45 p-6 text-center ${getPlayerCardClass(
            themeId,
            isLightMode,
            true
          )}`}
          gradientOpacity={isLightMode ? 0.35 : 0.78}
        >
        <BorderBeam
          size={180}
          duration={10}
          borderWidth={1.75}
          colorFrom="rgb(var(--t-gold))"
          colorTo="rgb(var(--t-amber))"
        />

        <div className="space-y-3">
          {gameState.phase === 'FINALE_AWARDS' && (
            <>
              <div className="text-5xl">🏆</div>
              <h2 className="font-display text-2xl font-extrabold text-theme-accent">
                {awardsHeading}
              </h2>
              <p className="text-base text-theme-secondary">
                {myAwards.length > 0
                  ? 'Gefeliciteerd, jij hebt een bijzondere Quiz-Award gewonnen!'
                  : 'Bekijk de winnaars op het grote scherm!'}
              </p>
            </>
          )}

          {gameState.phase === 'FINALE_PODIUM' && (
            <>
              <div className="text-5xl">
                {isRevealedOnPodium
                  ? currentPlayer.rank === 1
                    ? '👑🥇'
                    : currentPlayer.rank === 2
                    ? '🥈'
                    : '🥉'
                  : '🥁'}
              </div>
              <h2 className="font-display text-2xl font-extrabold text-theme-accent">
                {isRevealedOnPodium ? (
                  <SparklesText sparklesCount={6}>
                    {currentPlayer.rank === 1
                      ? `Jij bent de ${quizDisplayTitle} Kampioen!`
                      : `Jij staat op het podium: plaats ${currentPlayer.rank}!`}
                  </SparklesText>
                ) : (
                  'Het podium wordt onthuld...'
                )}
              </h2>
              <p className="text-base text-theme-secondary">
                Eindscore:{' '}
                <strong className="text-theme-accent">
                  <NumberTicker value={currentPlayer.score} />
                </strong>{' '}
                punten
              </p>
            </>
          )}

          {gameState.phase === 'FINALE_RESULTS' && (
            <>
              <div className="flex justify-center">
                <AvatarBadge avatar={currentPlayer.avatar} size="xl" />
              </div>
              <div className="text-sm font-extrabold tracking-wide text-theme-accent">
                Einduitslag
              </div>
              <h2 className="font-display text-4xl font-extrabold text-theme-primary theme-text-glow">
                {currentPlayer.rank <= 3 ? (
                  <SparklesText sparklesCount={6}>
                    Plaats {currentPlayer.rank}
                  </SparklesText>
                ) : (
                  `Plaats ${currentPlayer.rank}`
                )}
              </h2>
              <div className="text-lg font-extrabold text-theme-accent">
                ⭐ <NumberTicker value={currentPlayer.score} suffix=" punten" />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                <div
                  className={`rounded-2xl p-2.5 ${getPlayerSubtleWellClass(
                    isLightMode
                  )}`}
                >
                  <div
                    className={`text-lg font-extrabold tabular-nums ${
                      isLightMode ? 'text-emerald-700' : 'text-emerald-300'
                    }`}
                  >
                    <NumberTicker value={currentPlayer.correctCount} />
                  </div>
                  <div className="text-sm text-theme-muted">Goed</div>
                </div>
                <div
                  className={`rounded-2xl p-2.5 ${getPlayerSubtleWellClass(
                    isLightMode
                  )}`}
                >
                  <div
                    className={`text-lg font-extrabold tabular-nums ${
                      isLightMode ? 'text-orange-700' : 'text-orange-300'
                    }`}
                  >
                    <NumberTicker value={currentPlayer.maxStreak} suffix="×" />
                  </div>
                  <div className="text-sm text-theme-muted">Langste reeks</div>
                </div>
                <div
                  className={`rounded-2xl p-2.5 ${getPlayerSubtleWellClass(
                    isLightMode
                  )}`}
                >
                  <div
                    className={`text-lg font-extrabold tabular-nums ${
                      isLightMode ? 'text-sky-700' : 'text-theme-reroll'
                    }`}
                  >
                    <NumberTicker
                      value={currentPlayer.rerollsUsed}
                      suffix="×"
                    />
                  </div>
                  <div className="text-sm text-theme-muted">Vragen gewisseld</div>
                </div>
              </div>
            </>
          )}
        </div>
      </MagicCard>
      </div>

      {/* De Grootste Verliezer spotlight */}
      {gameState.phase === 'FINALE_RESULTS' && isRedLantern && (
        <div
          className={`rounded-3xl border-2 p-5 text-center shadow-lg ${
            isLightMode
              ? 'border-rose-500/45 bg-rose-50/95 text-rose-900'
              : 'border-rose-400/70 bg-gradient-to-r from-rose-950/90 to-red-900/90 text-rose-100 shadow-crimsonGlow'
          }`}
        >
          <div className="text-4xl">🏮</div>
          <h3
            className={`mt-1 font-display text-xl font-extrabold ${
              isLightMode ? 'text-rose-800' : 'text-rose-200'
            }`}
          >
            De Grootste Verliezer!
          </h3>
          <p className="mt-1 text-base">
            Je sluit de rij af, maar je zat er het gezelligst bij! Proost! 🥂
          </p>
        </div>
      )}

      {/* Won Awards */}
      {displayedAwards.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-extrabold tracking-wide text-theme-accent">
            Jouw Gewonnen Awards
          </h3>
          {displayedAwards.map((award) => (
            <div
              key={award.id}
              className={`flex items-center gap-3.5 border border-theme-accent/45 p-4 ${getPlayerCardClass(
                themeId,
                isLightMode
              )}`}
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-3xl ${
                  isLightMode ? 'bg-theme-accent/12' : 'bg-theme-accent/20'
                }`}
              >
                {award.icon}
              </span>
              <div className="min-w-0">
                <div className="font-display text-base font-extrabold text-theme-accent">
                  {award.title}
                </div>
                <div className="text-sm text-theme-secondary">
                  {award.subtitle}
                </div>
                <div
                  className={`mt-1 text-sm font-bold ${
                    isLightMode ? 'text-emerald-700' : 'text-emerald-300'
                  }`}
                >
                  {award.statLabel}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default PlayerView;
