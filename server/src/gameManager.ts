import crypto from 'node:crypto';
import {
  buildFiftyFiftyHint,
  calculateStreakBonus,
  computeFamilyAwards,
  getRerollCost,
  gradeAnswer,
  gradePlayerVoteRound,
  resolveQuestionPowerUps,
  type ActivePowerUpUsage,
  type PlayerVoteRoundResult,
} from '../../shared/scoring.js';
import {
  ALL_POWER_UPS,
  DEFAULT_QUIZ_SETTINGS,
  DEFAULT_THEME_PREFERENCE,
  isAppleColorMode,
  isQuizThemeId,
  type ActiveRerollState,
  type AnswerPayload,
  type AppleColorMode,
  type FamilyAward,
  type GamePhase,
  type GradedAnswerRecord,
  type HostGameState,
  type JoinPlayerPayload,
  type NetworkInfo,
  type Player,
  type PlayerPrivatePowerUpState,
  type PowerUpDraftMode,
  type PowerUpId,
  type PublicGameState,
  type PublicQuestionView,
  type Question,
  type QuestionOption,
  type QuestionRevealData,
  type QuizData,
  type QuizSettings,
  type QuizThemeId,
  type ServerToClientEvents,
  type ThemePreference,
  type WordCloudEntry,
} from '../../shared/types.js';
import { loadThemePreference, saveThemePreference } from './themeStore.js';

interface SubmittedEntry {
  playerId: string;
  payload: AnswerPayload;
  elapsedMs: number;
}

export function aggregateWordCloudCounts(
  entries: Iterable<{ payload: AnswerPayload; playerName?: string; playerId?: string }>,
  resolvePlayerName?: (playerId: string) => string | undefined
): WordCloudEntry[] {
  const map = new Map<string, WordCloudEntry>();
  for (const entry of entries) {
    const raw = entry.payload.text?.trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const resolvedName = (
      entry.playerName ??
      (entry.playerId ? resolvePlayerName?.(entry.playerId) : undefined)
    )?.trim();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      if (resolvedName && !existing.playerNames.includes(resolvedName)) {
        existing.playerNames.push(resolvedName);
      }
    } else {
      map.set(key, {
        text: raw,
        count: 1,
        playerNames: resolvedName ? [resolvedName] : [],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export interface GameManagerOptions {
  isDemoMode?: boolean;
  initialTheme?: ThemePreference;
  onThemePersist?: (pref: ThemePreference) => void;
  networkInfoProvider?: () => NetworkInfo;
  onStateChange?: () => void;
  onEmitToPlayer?: <K extends keyof ServerToClientEvents>(
    playerId: string,
    event: K,
    data: Parameters<ServerToClientEvents[K]>[0]
  ) => void;
  onBroadcast?: <K extends keyof ServerToClientEvents>(
    event: K,
    data: Parameters<ServerToClientEvents[K]>[0]
  ) => void;
}

const DEFAULT_NETWORK_INFO: NetworkInfo = {
  port: 3000,
  localUrls: ['http://localhost:3000'],
  preferredLocalUrl: 'http://localhost:3000',
  tunnelUrl: null,
  tunnelRunning: false,
  tunnelError: null,
};

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class GameManager {
  private quiz: QuizData;
  private isDemoMode: boolean;
  private networkInfoProvider: () => NetworkInfo;
  private onStateChange?: () => void;
  private onEmitToPlayer?: GameManagerOptions['onEmitToPlayer'];
  private onBroadcast?: GameManagerOptions['onBroadcast'];

  private phase: GamePhase = 'LOBBY';
  private players = new Map<string, Player>();

  private currentRoundIndex = 0;
  private currentQuestionIndex = 0;
  private activeQuestion: Question | null = null;
  private shuffledRankingItems: QuestionOption[] | undefined = undefined;

  private questionStartedAt: number | null = null;
  private questionEndsAt: number | null = null;
  private isPaused = false;
  private pausedRemainingMs: number | null = null;
  private pausedAt: number | null = null;

  private answers = new Map<string, SubmittedEntry>();
  private gradedAnswers = new Map<string, GradedAnswerRecord>();
  private pendingVoteRoundResult: PlayerVoteRoundResult | null = null;
  private revealData: QuestionRevealData | null = null;

  private playerPowerUps = new Map<string, PlayerPrivatePowerUpState>();

  private rerollState: ActiveRerollState | null = null;
  private currentSlotRerollCount = 0;
  private rejectedCategoriesForSlot = new Set<string>();
  private usedRerollQuestionIds = new Set<string>();
  private rerollLock = false;

  private questionsSinceLeaderboard = 0;
  private leaderboardReturnToRoundIntro = false;

  private awards: FamilyAward[] = [];
  private lastPlacePlayer: Player | null = null;
  private podiumStep = 0;

  private audioMuted = false;
  private audioVolume = 0.8;
  private activeTheme: QuizThemeId = DEFAULT_THEME_PREFERENCE.theme;
  private appleColorMode: AppleColorMode = DEFAULT_THEME_PREFERENCE.appleColorMode;
  private onThemePersist?: (pref: ThemePreference) => void;

  private questionTimer: ReturnType<typeof setTimeout> | null = null;
  private rerollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(initialQuiz: QuizData, options: GameManagerOptions = {}) {
    this.quiz = this.normalizeQuiz(initialQuiz);
    this.isDemoMode = options.isDemoMode ?? this.quiz.id === 'demo-kerstquiz';
    this.networkInfoProvider =
      options.networkInfoProvider ?? (() => DEFAULT_NETWORK_INFO);
    this.onStateChange = options.onStateChange;
    this.onEmitToPlayer = options.onEmitToPlayer;
    this.onBroadcast = options.onBroadcast;
    this.onThemePersist = options.onThemePersist;

    const loadedTheme = options.initialTheme ?? loadThemePreference();
    this.activeTheme = isQuizThemeId(loadedTheme.theme)
      ? loadedTheme.theme
      : DEFAULT_THEME_PREFERENCE.theme;
    this.appleColorMode = isAppleColorMode(loadedTheme.appleColorMode)
      ? loadedTheme.appleColorMode
      : DEFAULT_THEME_PREFERENCE.appleColorMode;
  }

  private normalizeQuiz(quiz: QuizData): QuizData {
    return {
      ...quiz,
      settings: {
        ...DEFAULT_QUIZ_SETTINGS,
        ...(quiz.settings ?? {}),
      },
      rounds: quiz.rounds ?? [],
      rerollPool: quiz.rerollPool ?? {},
    };
  }

  dispose(): void {
    this.clearQuestionTimer();
    this.clearRerollTimer();
  }

  private clearQuestionTimer(): void {
    if (this.questionTimer) {
      clearTimeout(this.questionTimer);
      this.questionTimer = null;
    }
  }

  private clearRerollTimer(): void {
    if (this.rerollTimer) {
      clearTimeout(this.rerollTimer);
      this.rerollTimer = null;
    }
  }

  private notifyStateChange(): void {
    this.onStateChange?.();
  }

  private getSortedPlayers(): Player[] {
    return Array.from(this.players.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      return a.totalAnswerTimeMs - b.totalAnswerTimeMs;
    });
  }

  private recalculateRanks(): void {
    const sorted = this.getSortedPlayers();
    sorted.forEach((p, idx) => {
      p.rank = idx + 1;
    });
  }

  private getTotalQuestionsCount(): number {
    return this.quiz.rounds.reduce((sum, r) => sum + r.questions.length, 0);
  }

  private getGlobalQuestionIndex(): number {
    let idx = 0;
    for (let r = 0; r < this.currentRoundIndex; r++) {
      idx += this.quiz.rounds[r]?.questions.length ?? 0;
    }
    return idx + this.currentQuestionIndex;
  }

  private getAvailableRerollCategories(excludeRejected = true): string[] {
    const categoriesWithUnused: string[] = [];
    for (const [cat, questions] of Object.entries(this.quiz.rerollPool)) {
      const hasUnused = questions.some((q) => !this.usedRerollQuestionIds.has(q.id));
      if (hasUnused) {
        categoriesWithUnused.push(cat);
      }
    }

    if (excludeRejected && this.rejectedCategoriesForSlot.size > 0) {
      const filtered = categoriesWithUnused.filter(
        (cat) => !this.rejectedCategoriesForSlot.has(cat)
      );
      if (filtered.length > 0) {
        return filtered;
      }
    }

    return categoriesWithUnused;
  }

  private toPublicQuestion(q: Question | null): PublicQuestionView | null {
    if (!q) return null;

    const view: PublicQuestionView = {
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      category: q.category,
      roundTitle: q.roundTitle,
      timeLimitSec: q.timeLimitSec,
      basePoints: q.basePoints,
    };

    if (q.options) {
      view.options = q.options.map((o) => ({ id: o.id, text: o.text }));
    }

    if (q.sliderConfig) {
      // Strictly omit correctValue from public view
      view.sliderConfig = {
        min: q.sliderConfig.min,
        max: q.sliderConfig.max,
        step: q.sliderConfig.step,
        tolerance: q.sliderConfig.tolerance,
        unit: q.sliderConfig.unit,
      };
    }

    if (q.type === 'ranking') {
      view.rankingItems = (
        this.shuffledRankingItems ?? q.rankingItems ?? []
      ).map((item) => ({ id: item.id, text: item.text }));
    }

    if (q.pinConfig) {
      // Strictly omit targetX & targetY from public view
      view.pinConfig = {
        radius: q.pinConfig.radius,
      };
    }

    if (q.playerVoteConfig) {
      view.playerVoteConfig = { ...q.playerVoteConfig };
    }

    if (q.media) {
      view.media = {
        imageUrl: q.media.imageUrl,
        blurReveal: q.media.blurReveal,
        audioUrl: q.media.audioUrl,
        videoUrl: q.media.videoUrl,
        embedUrl: q.media.embedUrl,
      };
    }

    if (q.type === 'media_slide' && q.explanation) {
      view.explanation = q.explanation;
    }

    return view;
  }

  private computeNextIsLeaderboard(): boolean {
    if (this.phase !== 'QUESTION_REVEAL') {
      return false;
    }
    const round = this.quiz.rounds[this.currentRoundIndex];
    const totalInRound = round?.questions.length ?? 0;
    const hasMoreQuestionsInRound = this.currentQuestionIndex + 1 < totalInRound;
    const hasMoreRounds = this.currentRoundIndex + 1 < this.quiz.rounds.length;

    if (!hasMoreQuestionsInRound && !hasMoreRounds) {
      // Last question of the entire quiz goes straight to Finale
      return false;
    }
    if (!hasMoreQuestionsInRound && hasMoreRounds) {
      // End of a round always shows leaderboard before the next round
      return true;
    }

    const interval = this.quiz.settings.leaderboardInterval;
    return interval > 0 && this.questionsSinceLeaderboard >= interval;
  }

  private buildDraftForRound(roundIndex: number): PlayerPrivatePowerUpState {
    const enabled = this.quiz.settings.powerUpsEnabled !== false;
    const draftMode: PowerUpDraftMode =
      this.quiz.settings.powerUpDraftMode === 'all_7' ? 'all_7' : 'draft_3';
    const allIds = ALL_POWER_UPS.map((p) => p.id);
    const draftOptions =
      draftMode === 'all_7' ? allIds : shuffleArray(allIds).slice(0, 3);
    return {
      roundIndex,
      enabled,
      draftMode,
      draftOptions,
      chosenPowerUp: null,
      wasRandomPick: false,
      usedInRound: false,
      activeOnQuestionId: null,
      activeTargetPlayerId: null,
      fiftyFiftyHint: null,
    };
  }

  private emitPowerUpState(playerId: string): void {
    const state = this.playerPowerUps.get(playerId);
    if (!state) return;
    this.onEmitToPlayer?.(playerId, 'player:powerup_state', { ...state });
  }

  private syncPlayerPowerUpFlags(): void {
    for (const p of this.players.values()) {
      const pu = this.playerPowerUps.get(p.id);
      p.hasPickedRoundPowerUp = Boolean(pu?.chosenPowerUp);
      p.hasUsedRoundPowerUp = Boolean(pu?.usedInRound);
    }
  }

  private initRoundPowerUpDrafts(): void {
    for (const playerId of this.players.keys()) {
      const draft = this.buildDraftForRound(this.currentRoundIndex);
      this.playerPowerUps.set(playerId, draft);
      this.emitPowerUpState(playerId);
    }
    this.syncPlayerPowerUpFlags();
  }

  private autoAssignMissingPowerUps(): void {
    if (this.quiz.settings.powerUpsEnabled === false) return;
    for (const playerId of this.players.keys()) {
      let pu = this.playerPowerUps.get(playerId);
      if (!pu || pu.roundIndex !== this.currentRoundIndex) {
        pu = this.buildDraftForRound(this.currentRoundIndex);
        this.playerPowerUps.set(playerId, pu);
      }
      if (!pu.chosenPowerUp) {
        const pool = pu.draftOptions.length > 0 ? pu.draftOptions : ALL_POWER_UPS.map((x) => x.id);
        pu.chosenPowerUp = pool[Math.floor(Math.random() * pool.length)];
        pu.wasRandomPick = false;
        this.emitPowerUpState(playerId);
      }
    }
    this.syncPlayerPowerUpFlags();
  }

  getPlayerPowerUpState(playerId: string): PlayerPrivatePowerUpState | null {
    const state = this.playerPowerUps.get(playerId);
    return state ? { ...state } : null;
  }

  private getAnsweredPlayerIds(): Set<string> {
    const answeredSet = new Set(this.answers.keys());
    if (this.activeQuestion) {
      for (const [pid, pu] of this.playerPowerUps.entries()) {
        if (
          pu.chosenPowerUp === 'spy_copy' &&
          pu.activeOnQuestionId === this.activeQuestion.id &&
          pu.activeTargetPlayerId
        ) {
          answeredSet.add(pid);
        }
      }
    }
    return answeredSet;
  }

  private maybeEndQuestionIfAllAnswered(): boolean {
    if (this.activeQuestion?.type === 'media_slide') {
      return false;
    }
    if (
      this.phase !== 'QUESTION_ACTIVE' ||
      this.isPaused ||
      this.players.size === 0
    ) {
      return false;
    }
    const answered = this.getAnsweredPlayerIds();
    for (const playerId of this.players.keys()) {
      if (!answered.has(playerId)) return false;
    }
    this.endQuestion();
    return true;
  }

  getPublicState(): PublicGameState {
    const currentRound = this.quiz.rounds[this.currentRoundIndex] ?? null;
    const hideQuestion =
      this.phase === 'LOBBY' ||
      this.phase === 'ROUND_INTRO' ||
      this.phase === 'LEADERBOARD' ||
      this.phase === 'FINALE_AWARDS' ||
      this.phase === 'FINALE_PODIUM' ||
      this.phase === 'FINALE_RESULTS';

    const answeredSet = this.getAnsweredPlayerIds();

    const liveWordCloudCounts =
      this.phase === 'QUESTION_ACTIVE' &&
      this.activeQuestion?.type === 'word_cloud'
        ? aggregateWordCloudCounts(
            this.answers.values(),
            (id) => this.players.get(id)?.name
          )
        : undefined;

    return {
      phase: this.phase,
      quizTitle: this.quiz.title,
      settings: { ...this.quiz.settings },
      players: this.getSortedPlayers().map((p) => ({ ...p })),
      currentRoundIndex: this.currentRoundIndex,
      totalRounds: this.quiz.rounds.length,
      currentRoundTitle: currentRound?.title ?? null,
      currentRoundSubtitle: currentRound?.subtitle ?? null,
      currentQuestionIndex: this.currentQuestionIndex,
      totalQuestionsInRound: currentRound?.questions.length ?? 0,
      globalQuestionIndex: this.getGlobalQuestionIndex(),
      totalQuestions: this.getTotalQuestionsCount(),
      question: hideQuestion ? null : this.toPublicQuestion(this.activeQuestion),
      questionStartedAt: this.questionStartedAt,
      questionEndsAt: this.questionEndsAt,
      answeredPlayerIds: Array.from(answeredSet),
      liveWordCloudCounts,
      rerollState: this.rerollState ? { ...this.rerollState } : null,
      currentSlotRerollCount: this.currentSlotRerollCount,
      nextRerollCost: getRerollCost(this.currentSlotRerollCount),
      revealData:
        this.phase === 'QUESTION_REVEAL' && this.revealData
          ? { ...this.revealData }
          : null,
      awards: [...this.awards],
      lastPlacePlayer: this.lastPlacePlayer ? { ...this.lastPlacePlayer } : null,
      podiumStep: this.podiumStep,
      audioMuted: this.audioMuted,
      audioVolume: this.audioVolume,
      activeTheme: this.activeTheme,
      appleColorMode: this.appleColorMode,
      isPaused: this.isPaused,
      pausedRemainingMs: this.pausedRemainingMs,
      serverNow: Date.now(),
      networkInfo: this.networkInfoProvider(),
    };
  }

  getHostState(publicState?: PublicGameState): HostGameState {
    const resolvedPublicState = publicState ?? this.getPublicState();
    const rerollPoolCounts: Record<string, number> = {};
    for (const [cat, questions] of Object.entries(this.quiz.rerollPool)) {
      rerollPoolCounts[cat] = questions.filter(
        (q) => !this.usedRerollQuestionIds.has(q.id)
      ).length;
    }

    return {
      ...resolvedPublicState,
      fullQuestion: this.activeQuestion ? { ...this.activeQuestion } : null,
      openAnswersToGrade:
        this.phase === 'QUESTION_GRADING'
          ? Array.from(this.gradedAnswers.values())
          : [],
      hostSettings: { ...this.quiz.settings },
      questionsSinceLeaderboard: this.questionsSinceLeaderboard,
      nextIsLeaderboard: this.computeNextIsLeaderboard(),
      availableCategories: this.getAvailableRerollCategories(false),
      rerollPoolCounts,
      roundsSummary: this.quiz.rounds.map((r) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        questionCount: r.questions.length,
      })),
      isDemoMode: this.isDemoMode,
    };
  }

  setQuiz(quiz: QuizData, isDemoMode?: boolean): void {
    this.quiz = this.normalizeQuiz(quiz);
    this.isDemoMode = isDemoMode ?? this.quiz.id === 'demo-kerstquiz';
    if (isQuizThemeId(this.quiz.settings.theme)) {
      this.activeTheme = this.quiz.settings.theme;
      if (isAppleColorMode(this.quiz.settings.appleColorMode)) {
        this.appleColorMode = this.quiz.settings.appleColorMode;
      }
      this.persistThemePreference();
    }
    this.resetGame(true);
  }

  private persistThemePreference(): ThemePreference {
    const pref: ThemePreference = {
      theme: this.activeTheme,
      appleColorMode: this.appleColorMode,
    };
    if (this.onThemePersist) {
      this.onThemePersist(pref);
    } else {
      saveThemePreference(pref);
    }
    return pref;
  }

  getTheme(): ThemePreference {
    return {
      theme: this.activeTheme,
      appleColorMode: this.appleColorMode,
    };
  }

  setTheme(
    theme: QuizThemeId,
    appleColorMode?: AppleColorMode
  ): ThemePreference {
    if (!isQuizThemeId(theme)) {
      throw new Error('Ongeldig thema gekozen.');
    }
    if (appleColorMode !== undefined && !isAppleColorMode(appleColorMode)) {
      throw new Error('Ongeldige kleurmodus gekozen.');
    }

    this.activeTheme = theme;
    if (appleColorMode !== undefined) {
      this.appleColorMode = appleColorMode;
    }

    this.quiz.settings = {
      ...this.quiz.settings,
      theme: this.activeTheme,
      appleColorMode: this.appleColorMode,
    };

    const pref = this.persistThemePreference();
    this.notifyStateChange();
    return pref;
  }

  joinPlayer(payload: JoinPlayerPayload): {
    player: Player;
    state: PublicGameState;
  } {
    const trimmedName = payload.name.trim().slice(0, 24);
    if (!trimmedName) {
      throw new Error('Vul een naam in om mee te doen.');
    }

    const normalizedName = trimmedName.toLowerCase();
    for (const existingPlayer of this.players.values()) {
      if (
        existingPlayer.id !== payload.playerId &&
        existingPlayer.name.trim().toLowerCase() === normalizedName
      ) {
        throw new Error(
          `De naam "${trimmedName}" is al in gebruik. Kies een andere naam (bijv. met je achternaam-letter).`
        );
      }
    }

    if (payload.playerId && this.players.has(payload.playerId)) {
      const existing = this.players.get(payload.playerId)!;
      existing.connected = true;
      if (this.phase === 'LOBBY') {
        existing.name = trimmedName;
        existing.avatar = payload.avatar;
      }
      this.recalculateRanks();
      this.notifyStateChange();
      return { player: { ...existing }, state: this.getPublicState() };
    }

    const id = crypto.randomUUID();
    const player: Player = {
      id,
      name: trimmedName,
      avatar: payload.avatar,
      score: 0,
      previousRank: null,
      rank: this.players.size + 1,
      streak: 0,
      maxStreak: 0,
      rerollsLeft: this.quiz.settings.defaultRerolls,
      connected: true,
      totalAnswerTimeMs: 0,
      correctCount: 0,
      rerollsUsed: 0,
      sliderPrecisionSum: 0,
      sliderCount: 0,
    };

    this.players.set(id, player);
    if (this.phase !== 'LOBBY') {
      const draft = this.buildDraftForRound(this.currentRoundIndex);
      if (this.phase === 'QUESTION_ACTIVE') {
        const pool = draft.draftOptions.length > 0 ? draft.draftOptions : ALL_POWER_UPS.map((x) => x.id);
        draft.chosenPowerUp = pool[Math.floor(Math.random() * pool.length)];
      }
      this.playerPowerUps.set(id, draft);
      this.syncPlayerPowerUpFlags();
    }
    this.recalculateRanks();
    this.notifyStateChange();
    return { player: { ...player }, state: this.getPublicState() };
  }

  reconnectPlayer(playerId: string): {
    player: Player;
    state: PublicGameState;
  } {
    const existing = this.players.get(playerId);
    if (!existing) {
      throw new Error('Speler niet gevonden.');
    }
    existing.connected = true;
    this.notifyStateChange();
    return { player: { ...existing }, state: this.getPublicState() };
  }

  disconnectPlayer(playerId: string): void {
    const existing = this.players.get(playerId);
    if (!existing) return;
    existing.connected = false;
    this.notifyStateChange();
  }

  kickPlayer(playerId: string): boolean {
    const existed = this.players.delete(playerId);
    if (!existed) return false;
    this.answers.delete(playerId);
    this.gradedAnswers.delete(playerId);
    this.playerPowerUps.delete(playerId);
    this.recalculateRanks();
    this.onEmitToPlayer?.(playerId, 'game:player_kicked', {
      playerId,
      reason: 'Je bent door de quizmaster uit het spel verwijderd.',
    });
    if (!this.maybeEndQuestionIfAllAnswered()) {
      this.notifyStateChange();
    }
    return true;
  }

  startGame(): void {
    const totalQuestions = this.getTotalQuestionsCount();
    if (this.quiz.rounds.length === 0 || totalQuestions === 0) {
      throw new Error('Deze quiz bevat nog geen vragen.');
    }
    this.clearQuestionTimer();
    this.clearRerollTimer();
    const firstNonEmptyRound = this.quiz.rounds.findIndex(
      (r) => r.questions.length > 0
    );
    this.currentRoundIndex = firstNonEmptyRound >= 0 ? firstNonEmptyRound : 0;
    this.currentQuestionIndex = 0;
    this.activeQuestion = null;
    this.shuffledRankingItems = undefined;
    this.questionStartedAt = null;
    this.questionEndsAt = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pausedAt = null;
    this.answers.clear();
    this.gradedAnswers.clear();
    this.pendingVoteRoundResult = null;
    this.revealData = null;
    this.rerollState = null;
    this.currentSlotRerollCount = 0;
    this.rejectedCategoriesForSlot.clear();
    this.usedRerollQuestionIds.clear();
    this.questionsSinceLeaderboard = 0;
    this.leaderboardReturnToRoundIntro = false;
    this.awards = [];
    this.lastPlacePlayer = null;
    this.podiumStep = 0;
    this.phase = 'ROUND_INTRO';
    this.initRoundPowerUpDrafts();
    this.notifyStateChange();
  }

  private activateQuestion(question: Question, isRerollReplacement: boolean): void {
    this.clearQuestionTimer();
    this.clearRerollTimer();

    if (!isRerollReplacement) {
      this.autoAssignMissingPowerUps();
    }

    const round = this.quiz.rounds[this.currentRoundIndex];
    this.activeQuestion = {
      ...question,
      roundTitle: question.roundTitle ?? round?.title,
    };

    if (question.type === 'ranking' && question.rankingItems) {
      this.shuffledRankingItems = shuffleArray(question.rankingItems);
    } else {
      this.shuffledRankingItems = undefined;
    }

    if (!isRerollReplacement) {
      this.currentSlotRerollCount = 0;
      this.rejectedCategoriesForSlot.clear();
    }

    this.answers.clear();
    this.gradedAnswers.clear();
    this.pendingVoteRoundResult = null;
    this.revealData = null;
    this.rerollState = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;

    const now = Date.now();
    if (this.activeQuestion.type === 'media_slide') {
      this.questionStartedAt = now;
      this.questionEndsAt = null;
      this.clearQuestionTimer();
      this.phase = 'QUESTION_ACTIVE';
      this.notifyStateChange();
      return;
    }

    const limitMs = Math.max(5, this.activeQuestion.timeLimitSec) * 1000;
    this.questionStartedAt = now;
    this.questionEndsAt = now + limitMs;
    this.phase = 'QUESTION_ACTIVE';

    this.scheduleQuestionTimeout(limitMs);
    this.notifyStateChange();
  }

  private scheduleQuestionTimeout(delayMs: number): void {
    this.clearQuestionTimer();
    const safeDelay = Math.max(100, delayMs);
    this.questionTimer = setTimeout(() => {
      if (this.phase === 'QUESTION_ACTIVE' && !this.isPaused) {
        this.endQuestion();
      }
    }, safeDelay);
  }

  startQuestion(): void {
    const round = this.quiz.rounds[this.currentRoundIndex];
    const question = round?.questions[this.currentQuestionIndex];
    if (!question) {
      throw new Error('Geen vraag beschikbaar voor deze positie.');
    }
    this.activateQuestion(question, false);
  }

  submitAnswer(
    playerId: string,
    questionId: string,
    payload: AnswerPayload
  ): { accepted: boolean } {
    if (this.phase !== 'QUESTION_ACTIVE') {
      throw new Error('Er is momenteel geen actieve vraag.');
    }
    if (this.isPaused) {
      throw new Error('De vraag staat op pauze.');
    }
    if (!this.players.has(playerId)) {
      throw new Error('Onbekende speler.');
    }
    if (!this.activeQuestion || this.activeQuestion.id !== questionId) {
      throw new Error('Deze vraag is niet meer actief.');
    }
    if (this.activeQuestion.type === 'media_slide') {
      throw new Error('Dit is een media-slide — er is geen antwoord nodig.');
    }
    const pu = this.playerPowerUps.get(playerId);
    if (
      pu &&
      pu.chosenPowerUp === 'spy_copy' &&
      pu.activeOnQuestionId === questionId
    ) {
      throw new Error('Je gebruikt Spiekbriefje — annuleer die eerst als je zelf wilt antwoorden.');
    }

    if (this.activeQuestion.type === 'player_vote') {
      const targetId = payload.votedPlayerId;
      if (!targetId || !this.players.has(targetId)) {
        throw new Error('Kies een geldige speler om op te stemmen.');
      }
      if (
        !this.activeQuestion.playerVoteConfig?.allowSelfVote &&
        targetId === playerId
      ) {
        throw new Error('Je mag bij deze vraag niet op jezelf stemmen.');
      }
    } else if (this.activeQuestion.type === 'player_ranking') {
      const ranked = payload.rankedPlayerIds ?? [];
      const unique = Array.from(new Set(ranked));
      if (unique.length === 0 || unique.length !== ranked.length) {
        throw new Error('Kies unieke spelers voor jouw Top 3.');
      }
      for (const targetId of unique) {
        if (!this.players.has(targetId)) {
          throw new Error('Een van de gekozen spelers bestaat niet meer.');
        }
        if (
          !this.activeQuestion.playerVoteConfig?.allowSelfVote &&
          targetId === playerId
        ) {
          throw new Error('Je mag jezelf niet in de Top 3 zetten bij deze vraag.');
        }
      }
    }

    const startedAt = this.questionStartedAt ?? Date.now();
    const elapsedMs = Math.max(0, Date.now() - startedAt);
    this.answers.set(playerId, {
      playerId,
      payload,
      elapsedMs,
    });

    if (!this.maybeEndQuestionIfAllAnswered()) {
      this.notifyStateChange();
    }
    return { accepted: true };
  }

  togglePause(): void {
    if (this.phase !== 'QUESTION_ACTIVE') {
      throw new Error('Pauzeren kan alleen tijdens een actieve vraag.');
    }
    if (this.activeQuestion?.type === 'media_slide') {
      throw new Error('Een media-slide heeft geen timer.');
    }

    const now = Date.now();
    if (!this.isPaused) {
      this.pausedRemainingMs = Math.max(
        0,
        (this.questionEndsAt ?? now) - now
      );
      this.pausedAt = now;
      this.clearQuestionTimer();
      this.isPaused = true;
    } else {
      const remaining = Math.max(1000, this.pausedRemainingMs ?? 5000);
      if (this.questionStartedAt !== null && this.pausedAt !== null) {
        this.questionStartedAt += Math.max(0, now - this.pausedAt);
      }
      this.questionEndsAt = now + remaining;
      this.isPaused = false;
      this.pausedRemainingMs = null;
      this.pausedAt = null;
      this.scheduleQuestionTimeout(remaining);
    }

    this.notifyStateChange();
  }

  pickRoundPowerUp(
    playerId: string,
    choice: PowerUpId | 'random'
  ): PlayerPrivatePowerUpState {
    if (!this.players.has(playerId)) {
      throw new Error('Speler niet gevonden.');
    }
    if (this.quiz.settings.powerUpsEnabled === false) {
      throw new Error('Power-ups zijn uitgeschakeld voor deze quiz.');
    }
    let pu = this.playerPowerUps.get(playerId);
    if (!pu || pu.roundIndex !== this.currentRoundIndex) {
      pu = this.buildDraftForRound(this.currentRoundIndex);
      this.playerPowerUps.set(playerId, pu);
    }
    if (this.phase !== 'ROUND_INTRO' && pu.chosenPowerUp !== null) {
      throw new Error('Je hebt je power-up voor deze ronde al gekozen.');
    }
    if (pu.usedInRound) {
      throw new Error('Je power-up voor deze ronde is al gebruikt.');
    }

    if (choice === 'random') {
      const allIds = ALL_POWER_UPS.map((p) => p.id);
      pu.chosenPowerUp = allIds[Math.floor(Math.random() * allIds.length)];
      pu.wasRandomPick = true;
    } else {
      const allowed =
        pu.draftMode === 'all_7'
          ? ALL_POWER_UPS.map((p) => p.id)
          : pu.draftOptions;
      if (!allowed.includes(choice)) {
        throw new Error('Deze power-up zit niet in jouw ronde-keuze.');
      }
      pu.chosenPowerUp = choice;
      pu.wasRandomPick = false;
    }

    this.syncPlayerPowerUpFlags();
    this.emitPowerUpState(playerId);
    if (!this.maybeEndQuestionIfAllAnswered()) {
      this.notifyStateChange();
    }
    return { ...pu };
  }

  activatePowerUp(
    playerId: string,
    questionId: string,
    targetPlayerId?: string
  ): PlayerPrivatePowerUpState {
    if (this.phase !== 'QUESTION_ACTIVE' || !this.activeQuestion) {
      throw new Error('Power-ups kunnen alleen tijdens een actieve vraag.');
    }
    if (this.isPaused) {
      throw new Error('De vraag staat op pauze.');
    }
    if (this.activeQuestion.id !== questionId) {
      throw new Error('Deze vraag is niet meer actief.');
    }
    if (this.quiz.settings.powerUpsEnabled === false) {
      throw new Error('Power-ups zijn uitgeschakeld.');
    }
    if (!this.players.has(playerId)) {
      throw new Error('Speler niet gevonden.');
    }

    const qType = this.activeQuestion.type;
    if (qType === 'media_slide') {
      throw new Error('Geen power-ups op een media-slide.');
    }
    if (
      qType === 'word_cloud' ||
      ((qType === 'player_vote' || qType === 'player_ranking') &&
        this.activeQuestion.playerVoteConfig?.scoringMode === 'fun_only')
    ) {
      throw new Error('Bij deze losse fun-vraag zijn geen power-ups nodig.');
    }

    const pu = this.playerPowerUps.get(playerId);
    if (!pu || pu.roundIndex !== this.currentRoundIndex || !pu.chosenPowerUp) {
      throw new Error('Je hebt geen beschikbare power-up voor deze ronde.');
    }
    if (pu.usedInRound || pu.activeOnQuestionId) {
      throw new Error('Je hebt jouw power-up in deze ronde al ingezet.');
    }

    const def = ALL_POWER_UPS.find((p) => p.id === pu.chosenPowerUp);
    if (!def) {
      throw new Error('Onbekende power-up.');
    }

    if (def.replacesOwnAnswer && this.answers.has(playerId)) {
      throw new Error('Je hebt zelf al geantwoord — Spiekbriefje moet vóór het antwoorden.');
    }

    if (def.needsTarget) {
      if (!targetPlayerId || !this.players.has(targetPlayerId)) {
        throw new Error('Kies een geldig familielid als doelwit.');
      }
      if (targetPlayerId === playerId) {
        throw new Error('Je kunt jezelf niet als doelwit kiezen.');
      }
    }

    if (pu.chosenPowerUp === 'fifty_fifty') {
      const hint = buildFiftyFiftyHint(this.activeQuestion);
      if (!hint) {
        throw new Error('50/50 Hulplijn kan niet op dit vraagtype — bewaar hem voor een andere vraag!');
      }
      pu.fiftyFiftyHint = hint;
      pu.usedInRound = true;
      pu.activeOnQuestionId = questionId;
      pu.activeTargetPlayerId = null;
    } else if (pu.chosenPowerUp === 'spy_copy') {
      pu.activeOnQuestionId = questionId;
      pu.activeTargetPlayerId = targetPlayerId ?? null;
      pu.usedInRound = true;
    } else {
      pu.activeOnQuestionId = questionId;
      pu.activeTargetPlayerId = def.needsTarget ? (targetPlayerId ?? null) : null;
    }

    this.syncPlayerPowerUpFlags();
    this.emitPowerUpState(playerId);
    if (!this.maybeEndQuestionIfAllAnswered()) {
      this.notifyStateChange();
    }
    return { ...pu };
  }

  cancelPowerUp(playerId: string, questionId: string): PlayerPrivatePowerUpState {
    if (this.phase !== 'QUESTION_ACTIVE' || !this.activeQuestion) {
      throw new Error('Annuleren kan alleen tijdens een actieve vraag.');
    }
    const pu = this.playerPowerUps.get(playerId);
    if (!pu || pu.activeOnQuestionId !== questionId) {
      throw new Error('Geen actieve power-up op deze vraag.');
    }
    if (pu.chosenPowerUp === 'fifty_fifty') {
      throw new Error('De 50/50 hint heb je al bekeken en kan niet meer teruggedraaid worden.');
    }
    if (this.answers.has(playerId)) {
      throw new Error('Je antwoord is al ingestuurd.');
    }

    pu.activeOnQuestionId = null;
    pu.activeTargetPlayerId = null;
    pu.usedInRound = false;
    this.syncPlayerPowerUpFlags();
    this.emitPowerUpState(playerId);
    if (!this.maybeEndQuestionIfAllAnswered()) {
      this.notifyStateChange();
    }
    return { ...pu };
  }

  extendTimer(extraSec: number): void {
    if (this.phase !== 'QUESTION_ACTIVE') {
      throw new Error('Tijd verlengen kan alleen tijdens een actieve vraag.');
    }
    if (this.activeQuestion?.type === 'media_slide') {
      throw new Error('Een media-slide heeft geen timer.');
    }
    const deltaMs = Math.round(extraSec * 1000);
    if (this.isPaused) {
      this.pausedRemainingMs = Math.max(1000, (this.pausedRemainingMs ?? 0) + deltaMs);
    } else {
      const newEndsAt = Math.max(
        Date.now() + 1000,
        (this.questionEndsAt ?? Date.now()) + deltaMs
      );
      this.questionEndsAt = newEndsAt;
      this.scheduleQuestionTimeout(newEndsAt - Date.now());
    }
    this.notifyStateChange();
  }

  triggerReroll(playerId: string): { costPaid: number; categories: string[] } {
    if (this.rerollLock) {
      throw new Error('Iemand kiest al een andere vraag.');
    }
    this.rerollLock = true;

    try {
      if (this.phase !== 'QUESTION_ACTIVE' || !this.activeQuestion) {
        throw new Error('Een andere vraag kiezen kan alleen tijdens een actieve vraag.');
      }
      if (this.activeQuestion.type === 'media_slide') {
        throw new Error('Hier valt geen vraag te wisselen.');
      }
      const player = this.players.get(playerId);
      if (!player) {
        throw new Error('Speler niet gevonden.');
      }

      const cost = getRerollCost(this.currentSlotRerollCount);
      if (player.rerollsLeft < cost) {
        throw new Error(
          `Je hebt niet genoeg dobbelstenen (nodig: ${cost}, je hebt er ${player.rerollsLeft}).`
        );
      }

      if (this.activeQuestion.category) {
        this.rejectedCategoriesForSlot.add(this.activeQuestion.category);
      }

      const availableCats = this.getAvailableRerollCategories(true);
      if (availableCats.length === 0) {
        throw new Error('Er zijn geen ongebruikte reservevragen meer beschikbaar.');
      }

      player.rerollsLeft -= cost;
      player.rerollsUsed += 1;
      this.currentSlotRerollCount += 1;

      this.clearQuestionTimer();
      const rerolledQuestionId = this.activeQuestion.id;
      for (const [pid, pu] of this.playerPowerUps.entries()) {
        if (pu.activeOnQuestionId === rerolledQuestionId) {
          pu.activeOnQuestionId = null;
          pu.activeTargetPlayerId = null;
          pu.fiftyFiftyHint = null;
          pu.usedInRound = false;
          this.emitPowerUpState(pid);
          this.onEmitToPlayer?.(pid, 'game:toast', {
            message: '✨ Je power-up is teruggegeven omdat er een andere vraag komt!',
            level: 'info',
          });
        }
      }
      this.syncPlayerPowerUpFlags();
      this.answers.clear();
      this.gradedAnswers.clear();
      this.isPaused = false;
      this.pausedRemainingMs = null;

      const categories =
        availableCats.length <= 4
          ? availableCats
          : shuffleArray(availableCats).slice(0, 4);

      const expiresAt = Date.now() + 15000;
      this.rerollState = {
        triggeredByPlayerId: player.id,
        triggeredByPlayerName: player.name,
        triggeredByAvatar: player.avatar,
        costPaid: cost,
        categories,
        expiresAt,
      };
      this.phase = 'REROLL_PICKING';

      this.clearRerollTimer();
      this.rerollTimer = setTimeout(() => {
        if (this.phase === 'REROLL_PICKING' && this.rerollState) {
          const fallbackCategory = this.rerollState.categories[0];
          if (fallbackCategory) {
            try {
              this.pickRerollCategory(player.id, fallbackCategory, true);
            } catch {
              // ignore if state changed concurrently
            }
          }
        }
      }, 15000);

      this.notifyStateChange();
      return { costPaid: cost, categories };
    } finally {
      this.rerollLock = false;
    }
  }

  pickRerollCategory(
    playerId: string,
    category: string,
    isAutoFallback = false
  ): { chosenCategory: string; question: Question } {
    if (this.phase !== 'REROLL_PICKING' || !this.rerollState) {
      throw new Error('Er valt nu geen onderwerp te kiezen.');
    }
    if (!isAutoFallback && playerId !== this.rerollState.triggeredByPlayerId) {
      throw new Error('Alleen de speler die de dobbelsteen gebruikte mag kiezen.');
    }

    let chosenCategory = category;
    let poolList = this.quiz.rerollPool[chosenCategory] ?? [];
    let unused = poolList.filter((q) => !this.usedRerollQuestionIds.has(q.id));

    if (unused.length === 0) {
      const fallbackCat = this.getAvailableRerollCategories(false)[0];
      if (!fallbackCat) {
        throw new Error('Geen reservevragen meer over.');
      }
      chosenCategory = fallbackCat;
      poolList = this.quiz.rerollPool[chosenCategory] ?? [];
      unused = poolList.filter((q) => !this.usedRerollQuestionIds.has(q.id));
    }

    const picked = unused[0];
    if (!picked) {
      throw new Error('Geen vraag gevonden in deze categorie.');
    }

    this.usedRerollQuestionIds.add(picked.id);
    const { triggeredByPlayerName, costPaid } = this.rerollState;
    this.clearRerollTimer();

    const replacement: Question = {
      ...picked,
      category: chosenCategory,
    };

    this.onBroadcast?.('game:reroll_notice', {
      playerName: triggeredByPlayerName,
      category: chosenCategory,
      costPaid,
    });

    this.activateQuestion(replacement, true);
    return { chosenCategory, question: replacement };
  }

  endQuestion(): void {
    if (this.phase !== 'QUESTION_ACTIVE' || !this.activeQuestion) {
      return;
    }
    this.clearQuestionTimer();
    this.isPaused = false;
    this.pausedRemainingMs = null;

    if (this.activeQuestion.type === 'media_slide') {
      this.advanceAfterQuestionOrLeaderboard(false);
      return;
    }

    this.gradedAnswers.clear();
    this.pendingVoteRoundResult = null;

    if (
      this.activeQuestion.type === 'player_vote' ||
      this.activeQuestion.type === 'player_ranking'
    ) {
      const voteResult = gradePlayerVoteRound(
        this.activeQuestion,
        Array.from(this.answers.values()),
        Array.from(this.players.values()),
        this.quiz.settings
      );
      this.pendingVoteRoundResult = voteResult;
      for (const [pid, rec] of voteResult.gradedByPlayerId.entries()) {
        this.gradedAnswers.set(pid, rec);
      }
    } else {
      for (const entry of this.answers.values()) {
        const player = this.players.get(entry.playerId);
        if (!player) continue;
        const grade = gradeAnswer(
          this.activeQuestion,
          entry.payload,
          entry.elapsedMs,
          this.quiz.settings
        );
        this.gradedAnswers.set(entry.playerId, {
          playerId: player.id,
          playerName: player.name,
          avatar: player.avatar,
          payload: entry.payload,
          elapsedMs: entry.elapsedMs,
          isCorrect: grade.isCorrect,
          pointsAwarded: grade.pointsAwarded,
          needsReview: grade.needsReview,
          autoMatched: grade.autoMatched,
          precisionScore: grade.precisionScore,
        });
      }
    }

    if (this.activeQuestion.type === 'open_text' && this.gradedAnswers.size > 0) {
      this.phase = 'QUESTION_GRADING';
      this.notifyStateChange();
      return;
    }

    this.finalizeQuestionToReveal();
  }

  gradeOpenAnswer(
    playerId: string,
    isCorrect: boolean,
    pointsAwarded?: number
  ): void {
    if (this.phase !== 'QUESTION_GRADING' || !this.activeQuestion) {
      throw new Error('Nakijken kan alleen in de nakijkfase.');
    }
    const record = this.gradedAnswers.get(playerId);
    if (!record) {
      throw new Error('Antwoord van speler niet gevonden.');
    }

    let computedPoints = 0;
    if (typeof pointsAwarded === 'number') {
      computedPoints = Math.max(0, Math.round(pointsAwarded));
    } else if (isCorrect) {
      const basePoints =
        this.activeQuestion.basePoints > 0 ? this.activeQuestion.basePoints : 1000;
      const scale = basePoints / 1000;
      const baseCore = Math.round(700 * scale);
      const maxSpeed = Math.round(300 * scale);
      const totalMs = Math.max(1000, this.activeQuestion.timeLimitSec * 1000);
      const clamped = Math.max(0, Math.min(record.elapsedMs, totalMs));
      const speedBonus = this.quiz.settings.speedBonusEnabled
        ? Math.round(maxSpeed * (1 - clamped / totalMs))
        : 0;
      computedPoints = baseCore + speedBonus;
    }

    record.isCorrect = isCorrect;
    record.pointsAwarded = computedPoints;
    record.needsReview = false;
    this.notifyStateChange();
  }

  finishGrading(): void {
    if (this.phase !== 'QUESTION_GRADING') {
      throw new Error('Geen open antwoorden om af te ronden.');
    }
    for (const rec of this.gradedAnswers.values()) {
      rec.needsReview = false;
    }
    this.finalizeQuestionToReveal();
  }

  private finalizeQuestionToReveal(): void {
    const q = this.activeQuestion;
    if (!q) return;

    // Snapshot previousRank before applying points & sorting new ranks
    for (const p of this.players.values()) {
      p.previousRank = p.rank;
    }

    const isNeutralSocialQuestion =
      q.type === 'word_cloud' ||
      ((q.type === 'player_vote' || q.type === 'player_ranking') &&
        this.pendingVoteRoundResult?.scoringMode !== 'consensus');

    // Collect active power-ups on this question before resolving
    const activeUsages: ActivePowerUpUsage[] = [];
    for (const [pid, pu] of this.playerPowerUps.entries()) {
      if (pu.activeOnQuestionId === q.id && pu.chosenPowerUp) {
        activeUsages.push({
          playerId: pid,
          powerUpId: pu.chosenPowerUp,
          targetPlayerId: pu.activeTargetPlayerId ?? undefined,
        });
      }
    }

    // Resolve spy_copy first into gradedAnswers? No: let's apply base question points,
    // except spy_copy players get their copied base points via resolveQuestionPowerUps!
    for (const p of this.players.values()) {
      const record = this.gradedAnswers.get(p.id);
      if (!record) {
        if (!isNeutralSocialQuestion) {
          const isSpy = activeUsages.some(
            (u) => u.playerId === p.id && u.powerUpId === 'spy_copy'
          );
          if (!isSpy) {
            p.streak = 0;
          }
        }
        continue;
      }

      if (q.type === 'word_cloud') {
        p.score += record.pointsAwarded;
        continue;
      }

      if (typeof record.precisionScore === 'number') {
        p.sliderPrecisionSum += record.precisionScore;
        p.sliderCount += 1;
      }

      if (record.isCorrect === true) {
        p.streak += 1;
        p.maxStreak = Math.max(p.maxStreak, p.streak);
        p.correctCount += 1;
        p.totalAnswerTimeMs += record.elapsedMs;
        const streakBonus = calculateStreakBonus(p.streak);
        record.pointsAwarded += streakBonus;
        p.score += record.pointsAwarded;
      } else if (record.isCorrect === null) {
        // Fun-only / winner_gets_points social round preserves streak
        p.score += record.pointsAwarded;
      } else {
        p.streak = 0;
        p.score += record.pointsAwarded;
      }
    }

    // Award winner bonus when winner_gets_points mode is active
    if (this.pendingVoteRoundResult) {
      for (const [winnerId, bonus] of this.pendingVoteRoundResult.winnerBonusByPlayerId.entries()) {
        const winner = this.players.get(winnerId);
        if (winner && bonus > 0) {
          winner.score += bonus;
        }
      }
    }

    // Resolve all 7 strategic power-ups
    const { powerUpOutcomes, scoreDeltas } = resolveQuestionPowerUps({
      question: q,
      usages: activeUsages,
      players: this.players,
      gradedAnswers: this.gradedAnswers,
    });

    for (const [pid, delta] of scoreDeltas.entries()) {
      const p = this.players.get(pid);
      if (!p) continue;
      p.score = Math.max(0, p.score + delta);
    }

    // Handle spy_copy streak update after resolution
    for (const u of activeUsages) {
      if (u.powerUpId === 'spy_copy') {
        const spyPlayer = this.players.get(u.playerId);
        const rec = this.gradedAnswers.get(u.playerId);
        if (spyPlayer) {
          if (rec?.isCorrect === true) {
            spyPlayer.streak += 1;
            spyPlayer.maxStreak = Math.max(spyPlayer.maxStreak, spyPlayer.streak);
            spyPlayer.correctCount += 1;
          } else if (rec?.isCorrect === false) {
            spyPlayer.streak = 0;
          }
        }
      }
    }

    // Mark active power-ups as spent for this round and clear question-level state
    for (const [pid, pu] of this.playerPowerUps.entries()) {
      if (pu.activeOnQuestionId === q.id) {
        pu.usedInRound = true;
        pu.activeOnQuestionId = null;
        pu.activeTargetPlayerId = null;
        pu.fiftyFiftyHint = null;
        this.emitPowerUpState(pid);
      }
    }
    this.syncPlayerPowerUpFlags();

    this.recalculateRanks();

    const gradedList = Array.from(this.gradedAnswers.values()).sort((a, b) => {
      if (b.pointsAwarded !== a.pointsAwarded) {
        return b.pointsAwarded - a.pointsAwarded;
      }
      return a.elapsedMs - b.elapsedMs;
    });

    const reveal: QuestionRevealData = {
      questionId: q.id,
      type: q.type,
      explanation: q.explanation,
      gradedAnswers: gradedList,
    };

    if (
      q.type === 'multiple_choice' ||
      q.type === 'multi_select' ||
      q.type === 'true_false'
    ) {
      reveal.correctOptionIds = q.correctOptionIds ?? [];
      const counts: Record<string, number> = {};
      for (const opt of q.options ?? []) {
        counts[opt.id] = 0;
      }
      for (const rec of gradedList) {
        if (q.type === 'multiple_choice' && rec.payload.optionId) {
          counts[rec.payload.optionId] = (counts[rec.payload.optionId] ?? 0) + 1;
        } else if (q.type === 'multi_select' && rec.payload.optionIds) {
          for (const id of new Set(rec.payload.optionIds)) {
            counts[id] = (counts[id] ?? 0) + 1;
          }
        } else if (q.type === 'true_false') {
          const key =
            typeof rec.payload.booleanValue === 'boolean'
              ? String(rec.payload.booleanValue)
              : rec.payload.optionId;
          if (key) {
            counts[key] = (counts[key] ?? 0) + 1;
          }
        }
      }
      reveal.optionCounts = counts;
    } else if (q.type === 'open_text') {
      reveal.acceptedAnswers = q.acceptedAnswers ?? [];
    } else if (q.type === 'slider' && q.sliderConfig) {
      reveal.sliderCorrectValue = q.sliderConfig.correctValue;
      reveal.sliderTolerance = q.sliderConfig.tolerance;
    } else if (q.type === 'pin_image' && q.pinConfig) {
      reveal.pinTarget = {
        x: q.pinConfig.targetX,
        y: q.pinConfig.targetY,
        radius: q.pinConfig.radius,
      };
    } else if (q.type === 'ranking') {
      const itemsById = new Map((q.rankingItems ?? []).map((i) => [i.id, i]));
      const correctOrderIds =
        q.correctOptionIds && q.correctOptionIds.length > 0
          ? q.correctOptionIds
          : (q.rankingItems ?? []).map((i) => i.id);
      reveal.correctOptionIds = correctOrderIds;
      reveal.correctRankingOrder = correctOrderIds
        .map((id) => itemsById.get(id))
        .filter((item): item is QuestionOption => Boolean(item));
    } else if (q.type === 'word_cloud') {
      reveal.wordCloudCounts = aggregateWordCloudCounts(gradedList);
    } else if (
      (q.type === 'player_vote' || q.type === 'player_ranking') &&
      this.pendingVoteRoundResult
    ) {
      reveal.playerVoteRanking = this.pendingVoteRoundResult.ranking;
      reveal.playerVoteWinnerIds = this.pendingVoteRoundResult.winnerIds;
      reveal.playerVoteScoringMode = this.pendingVoteRoundResult.scoringMode;
    }

    if (powerUpOutcomes.length > 0) {
      reveal.powerUpOutcomes = powerUpOutcomes;
    }

    this.pendingVoteRoundResult = null;
    this.revealData = reveal;
    this.questionsSinceLeaderboard += 1;
    this.phase = 'QUESTION_REVEAL';
    this.notifyStateChange();
  }

  showLeaderboard(): void {
    this.clearQuestionTimer();
    this.clearRerollTimer();
    this.refundActivePowerUpsForCurrentQuestion();
    this.rerollState = null;
    this.answers.clear();
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pausedAt = null;
    this.leaderboardReturnToRoundIntro = this.phase === 'ROUND_INTRO';
    this.questionsSinceLeaderboard = 0;
    this.phase = 'LEADERBOARD';
    this.notifyStateChange();
  }

  private advanceAfterQuestionOrLeaderboard(checkInterval: boolean): void {
    const round = this.quiz.rounds[this.currentRoundIndex];
    const totalInRound = round?.questions.length ?? 0;
    const hasMoreQuestionsInRound = this.currentQuestionIndex + 1 < totalInRound;

    if (checkInterval && this.computeNextIsLeaderboard()) {
      this.questionsSinceLeaderboard = 0;
      this.leaderboardReturnToRoundIntro = false;
      this.phase = 'LEADERBOARD';
      this.notifyStateChange();
      return;
    }

    if (hasMoreQuestionsInRound) {
      this.currentQuestionIndex += 1;
      this.startQuestion();
      return;
    }

    let nextRoundIndex = this.currentRoundIndex + 1;
    while (
      nextRoundIndex < this.quiz.rounds.length &&
      this.quiz.rounds[nextRoundIndex].questions.length === 0
    ) {
      nextRoundIndex += 1;
    }

    if (nextRoundIndex < this.quiz.rounds.length) {
      this.currentRoundIndex = nextRoundIndex;
      this.currentQuestionIndex = 0;
      this.activeQuestion = null;
      this.revealData = null;
      this.phase = 'ROUND_INTRO';
      this.initRoundPowerUpDrafts();
      this.notifyStateChange();
      return;
    }

    this.triggerFinale();
  }

  nextStep(): void {
    switch (this.phase) {
      case 'LOBBY':
        this.startGame();
        return;

      case 'ROUND_INTRO':
        this.startQuestion();
        return;

      case 'QUESTION_ACTIVE':
        this.endQuestion();
        return;

      case 'QUESTION_GRADING':
        this.finishGrading();
        return;

      case 'QUESTION_REVEAL':
        this.advanceAfterQuestionOrLeaderboard(true);
        return;

      case 'LEADERBOARD':
        if (this.leaderboardReturnToRoundIntro) {
          this.leaderboardReturnToRoundIntro = false;
          this.phase = 'ROUND_INTRO';
          this.notifyStateChange();
          return;
        }
        this.advanceAfterQuestionOrLeaderboard(false);
        return;

      case 'FINALE_AWARDS':
        this.podiumStep = 0;
        this.phase = 'FINALE_PODIUM';
        this.notifyStateChange();
        return;

      case 'FINALE_PODIUM':
        if (this.podiumStep < 3) {
          this.podiumStep += 1;
        } else {
          this.phase = 'FINALE_RESULTS';
        }
        this.notifyStateChange();
        return;

      case 'FINALE_RESULTS':
        this.resetGame(true);
        return;

      case 'REROLL_PICKING':
        return;
    }
  }

  private refundActivePowerUpsForCurrentQuestion(): void {
    const qId = this.activeQuestion?.id;
    if (!qId) return;
    for (const [pid, pu] of this.playerPowerUps.entries()) {
      if (pu.activeOnQuestionId === qId) {
        pu.activeOnQuestionId = null;
        pu.activeTargetPlayerId = null;
        pu.fiftyFiftyHint = null;
        pu.usedInRound = false;
        this.emitPowerUpState(pid);
      }
    }
    this.syncPlayerPowerUpFlags();
  }

  skipQuestion(): void {
    if (
      this.phase !== 'QUESTION_ACTIVE' &&
      this.phase !== 'REROLL_PICKING' &&
      this.phase !== 'QUESTION_GRADING'
    ) {
      return;
    }
    this.clearQuestionTimer();
    this.clearRerollTimer();
    this.refundActivePowerUpsForCurrentQuestion();
    this.answers.clear();
    this.gradedAnswers.clear();
    this.pendingVoteRoundResult = null;
    this.rerollState = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.advanceAfterQuestionOrLeaderboard(false);
  }

  jumpToQuestion(roundIndex: number, questionIndex: number): void {
    const round = this.quiz.rounds[roundIndex];
    const question = round?.questions[questionIndex];
    if (!round || !question) {
      throw new Error('Ongeldige ronde- of vraagindex.');
    }
    this.clearQuestionTimer();
    this.clearRerollTimer();
    this.refundActivePowerUpsForCurrentQuestion();
    if (this.currentRoundIndex !== roundIndex) {
      this.currentRoundIndex = roundIndex;
      this.initRoundPowerUpDrafts();
    }
    this.currentQuestionIndex = questionIndex;
    this.activateQuestion(question, false);
  }

  triggerFinale(): void {
    this.clearQuestionTimer();
    this.clearRerollTimer();
    this.recalculateRanks();
    const sorted = this.getSortedPlayers();
    const { awards, lastPlacePlayer } = computeFamilyAwards(sorted);
    this.awards = awards;
    this.lastPlacePlayer = lastPlacePlayer ? { ...lastPlacePlayer } : null;
    this.podiumStep = 0;
    this.phase = 'FINALE_AWARDS';
    this.notifyStateChange();
  }

  resetGame(keepPlayers = true): void {
    this.clearQuestionTimer();
    this.clearRerollTimer();
    this.phase = 'LOBBY';
    this.currentRoundIndex = 0;
    this.currentQuestionIndex = 0;
    this.activeQuestion = null;
    this.shuffledRankingItems = undefined;
    this.questionStartedAt = null;
    this.questionEndsAt = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.answers.clear();
    this.gradedAnswers.clear();
    this.pendingVoteRoundResult = null;
    this.playerPowerUps.clear();
    this.revealData = null;
    this.rerollState = null;
    this.currentSlotRerollCount = 0;
    this.rejectedCategoriesForSlot.clear();
    this.usedRerollQuestionIds.clear();
    this.questionsSinceLeaderboard = 0;
    this.leaderboardReturnToRoundIntro = false;
    this.awards = [];
    this.lastPlacePlayer = null;
    this.podiumStep = 0;

    if (keepPlayers) {
      for (const p of this.players.values()) {
        p.score = 0;
        p.previousRank = null;
        p.streak = 0;
        p.maxStreak = 0;
        p.rerollsLeft = this.quiz.settings.defaultRerolls;
        p.totalAnswerTimeMs = 0;
        p.correctCount = 0;
        p.rerollsUsed = 0;
        p.sliderPrecisionSum = 0;
        p.sliderCount = 0;
        p.hasPickedRoundPowerUp = false;
        p.hasUsedRoundPowerUp = false;
      }
      this.recalculateRanks();
    } else {
      this.players.clear();
    }

    this.notifyStateChange();
  }

  updateSettings(partial: Partial<QuizSettings>): void {
    this.quiz.settings = {
      ...this.quiz.settings,
      ...partial,
    };

    if (
      this.phase === 'LOBBY' &&
      typeof partial.defaultRerolls === 'number'
    ) {
      const nextRerolls = Math.max(0, Math.round(partial.defaultRerolls));
      this.quiz.settings.defaultRerolls = nextRerolls;
      for (const p of this.players.values()) {
        p.rerollsLeft = nextRerolls;
      }
    }

    if (
      this.phase === 'ROUND_INTRO' &&
      (partial.powerUpsEnabled !== undefined || partial.powerUpDraftMode !== undefined)
    ) {
      this.initRoundPowerUpDrafts();
    }

    let themeChanged = false;
    if (partial.theme !== undefined && isQuizThemeId(partial.theme)) {
      this.activeTheme = partial.theme;
      themeChanged = true;
    }
    if (
      partial.appleColorMode !== undefined &&
      isAppleColorMode(partial.appleColorMode)
    ) {
      this.appleColorMode = partial.appleColorMode;
      themeChanged = true;
    }
    if (themeChanged) {
      this.persistThemePreference();
    }

    this.notifyStateChange();
  }

  adjustScore(playerId: string, delta: number): void {
    const player = this.players.get(playerId);
    if (!player) {
      throw new Error('Speler niet gevonden.');
    }
    player.previousRank = player.rank;
    player.score = Math.max(0, player.score + Math.round(delta));
    this.recalculateRanks();
    this.notifyStateChange();
  }

  adjustRerolls(playerId: string, delta: number): void {
    const player = this.players.get(playerId);
    if (!player) {
      throw new Error('Speler niet gevonden.');
    }
    const prev = player.rerollsLeft;
    player.rerollsLeft = Math.max(0, prev + Math.round(delta));
    const diff = player.rerollsLeft - prev;
    if (diff !== 0) {
      const msg =
        diff > 0
          ? `🎲 De quizmaster gaf je ${diff} extra ${diff > 1 ? 'dobbelstenen' : 'dobbelsteen'}! (Totaal: ${player.rerollsLeft})`
          : `🎲 De quizmaster paste je dobbelstenen aan (${diff}). (Over: ${player.rerollsLeft})`;
      this.onEmitToPlayer?.(playerId, 'game:toast', {
        message: msg,
        level: diff > 0 ? 'success' : 'info',
      });
    }
    this.notifyStateChange();
  }

  setAudioState(opts: { muted?: boolean; volume?: number }): void {
    if (typeof opts.muted === 'boolean') {
      this.audioMuted = opts.muted;
    }
    if (typeof opts.volume === 'number' && !Number.isNaN(opts.volume)) {
      this.audioVolume = Math.max(0, Math.min(1, opts.volume));
    }
    this.notifyStateChange();
  }
}
