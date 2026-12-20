/**
 * Shared TypeScript contracts for QuizLive (server & client).
 */

export type QuizThemeId =
  | 'pub_tavern'
  | 'pub_arcade'
  | 'pub_chalkboard'
  | 'christmas'
  | 'apple_studio';

export type AppleColorMode = 'light' | 'dark';

export const QUIZ_THEME_IDS: readonly QuizThemeId[] = [
  'pub_tavern',
  'pub_arcade',
  'pub_chalkboard',
  'christmas',
  'apple_studio',
] as const;

export interface ThemePreference {
  theme: QuizThemeId;
  appleColorMode: AppleColorMode;
}

export const DEFAULT_THEME_PREFERENCE: ThemePreference = {
  theme: 'pub_tavern',
  appleColorMode: 'light',
};

export function isQuizThemeId(value: unknown): value is QuizThemeId {
  return (
    typeof value === 'string' &&
    (QUIZ_THEME_IDS as readonly string[]).includes(value)
  );
}

export function isAppleColorMode(value: unknown): value is AppleColorMode {
  return value === 'light' || value === 'dark';
}

export type QuestionType =
  | 'multiple_choice'
  | 'multi_select'
  | 'true_false'
  | 'open_text'
  | 'slider'
  | 'ranking'
  | 'word_cloud'
  | 'pin_image'
  | 'player_vote'
  | 'player_ranking'
  | 'media_slide';

export type PlayerVoteScoringMode =
  | 'consensus'
  | 'fun_only'
  | 'winner_gets_points';

export interface PlayerVoteConfig {
  scoringMode: PlayerVoteScoringMode;
  allowSelfVote: boolean;
}

export type PowerUpId =
  | 'double_or_nothing'
  | 'spy_copy'
  | 'christmas_heist'
  | 'fifty_fifty'
  | 'gift_swap'
  | 'grinch_bet'
  | 'christmas_ally';

export type PowerUpDraftMode = 'draft_3' | 'all_7';

export interface PowerUpDefinition {
  id: PowerUpId;
  name: string;
  icon: string;
  description: string;
  needsTarget: boolean;
  replacesOwnAnswer: boolean;
  accentColor: string;
}

export const ALL_POWER_UPS: PowerUpDefinition[] = [
  {
    id: 'double_or_nothing',
    name: 'Dubbel of Niets',
    icon: '✨',
    description: 'Goed = 2× punten op deze vraag. Fout = -300 punten!',
    needsTarget: false,
    replacesOwnAnswer: false,
    accentColor: 'amber',
  },
  {
    id: 'spy_copy',
    name: 'Spiekbriefje',
    icon: '🕵️',
    description: 'Kies stiekem 1 speler en lift mee met hun antwoord en punten.',
    needsTarget: true,
    replacesOwnAnswer: true,
    accentColor: 'sky',
  },
  {
    id: 'christmas_heist',
    name: 'Kerst-Roof',
    icon: '🎁',
    description: 'Heb jij goed en jouw doelwit fout? Steel 250 punten van hen!',
    needsTarget: true,
    replacesOwnAnswer: false,
    accentColor: 'rose',
  },
  {
    id: 'fifty_fifty',
    name: '50/50 Hulplijn',
    icon: '✂️',
    description: 'Ontvang direct een geheime hint of streep foute opties weg.',
    needsTarget: false,
    replacesOwnAnswer: false,
    accentColor: 'purple',
  },
  {
    id: 'gift_swap',
    name: 'Cadeautjesruil',
    icon: '🔄',
    description: 'Ruil na de vraag de gescoorde vraagpunten met 1 gekozen speler!',
    needsTarget: true,
    replacesOwnAnswer: false,
    accentColor: 'emerald',
  },
  {
    id: 'grinch_bet',
    name: 'Grinch-Weddenschap',
    icon: '😈',
    description: 'Wed dat jouw doelwit het FOUT heeft (+300 pt, of +150 voor hen!).',
    needsTarget: true,
    replacesOwnAnswer: false,
    accentColor: 'fuchsia',
  },
  {
    id: 'christmas_ally',
    name: 'Kerst-Bondgenoot',
    icon: '🤝',
    description: 'Hebben jij én je bondgenoot de vraag goed? Allebei +350 pt!',
    needsTarget: true,
    replacesOwnAnswer: false,
    accentColor: 'teal',
  },
];

export interface FiftyFiftyHint {
  questionId: string;
  eliminatedOptionIds?: string[];
  sliderRange?: { min: number; max: number };
  openTextHint?: string;
  revealedRankingFirstItem?: { id: string; text: string };
}

export interface PlayerPrivatePowerUpState {
  roundIndex: number;
  enabled: boolean;
  draftMode: PowerUpDraftMode;
  draftOptions: PowerUpId[];
  chosenPowerUp: PowerUpId | null;
  wasRandomPick: boolean;
  usedInRound: boolean;
  activeOnQuestionId: string | null;
  activeTargetPlayerId: string | null;
  fiftyFiftyHint: FiftyFiftyHint | null;
}

export interface PlayerVoteRankingEntry {
  playerId: string;
  playerName: string;
  avatar: PlayerAvatar;
  points: number;
  firstPlaceVotes: number;
  secondPlaceVotes: number;
  thirdPlaceVotes: number;
  voterIds: string[];
}

export interface PowerUpRevealOutcome {
  powerUpId: PowerUpId;
  icon: string;
  name: string;
  playerId: string;
  playerName: string;
  playerAvatar: PlayerAvatar;
  targetPlayerId?: string;
  targetPlayerName?: string;
  targetPlayerAvatar?: PlayerAvatar;
  succeeded: boolean;
  playerDelta: number;
  targetDelta?: number;
  summaryText: string;
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface SliderConfig {
  min: number;
  max: number;
  step: number;
  correctValue: number;
  tolerance: number;
  unit?: string;
}

export interface PublicSliderConfig {
  min: number;
  max: number;
  step: number;
  tolerance: number;
  unit?: string;
}

/** Normalized 0..1 coordinates on the question image. */
export interface PinConfig {
  targetX: number;
  targetY: number;
  radius: number;
}

export interface PublicPinConfig {
  radius: number;
}

export interface QuestionMedia {
  imageUrl?: string;
  blurReveal?: boolean;
  audioUrl?: string;
  videoUrl?: string;
  embedUrl?: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  category?: string;
  roundTitle?: string;
  options?: QuestionOption[];
  correctOptionIds?: string[];
  acceptedAnswers?: string[];
  sliderConfig?: SliderConfig;
  rankingItems?: QuestionOption[];
  pinConfig?: PinConfig;
  playerVoteConfig?: PlayerVoteConfig;
  media?: QuestionMedia;
  explanation?: string;
  timeLimitSec: number;
  basePoints: number;
}

export interface Round {
  id: string;
  title: string;
  subtitle?: string;
  questions: Question[];
}

export interface CustomAudioMap {
  lobby?: string;
  question?: string;
  leaderboard?: string;
  finale?: string;
}

export interface QuizSettings {
  /** Default rerolls granted to every player when joining (default: 3). */
  defaultRerolls: number;
  /** Show leaderboard every N questions; 0 = only round end / manual (default: 3). */
  leaderboardInterval: number;
  /** Whether faster correct answers earn up to 300 bonus points (default: true). */
  speedBonusEnabled: boolean;
  /** Points awarded for participating in a word cloud question (default: 250). */
  wordCloudBonusPoints?: number;
  /** Whether strategic round power-ups are enabled (default: true). */
  powerUpsEnabled?: boolean;
  /** How players pick their round power-up during ROUND_INTRO (default: 'draft_3'). */
  powerUpDraftMode?: PowerUpDraftMode;
  /** Optional custom uploaded audio URLs per phase. */
  customAudio?: CustomAudioMap;
  /** Optional theme override/snapshot stored on this quiz. */
  theme?: QuizThemeId;
  /** Optional Apple Studio light/dark preference snapshot. */
  appleColorMode?: AppleColorMode;
}

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  defaultRerolls: 3,
  leaderboardInterval: 3,
  speedBonusEnabled: true,
  wordCloudBonusPoints: 250,
  powerUpsEnabled: true,
  powerUpDraftMode: 'draft_3',
};

export interface QuizData {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  settings: QuizSettings;
  rounds: Round[];
  rerollPool: Record<string, Question[]>;
}

export interface PlayerAvatar {
  kind: 'preset' | 'drawing';
  value: string;
}

export interface Player {
  id: string;
  name: string;
  avatar: PlayerAvatar;
  score: number;
  previousRank: number | null;
  rank: number;
  streak: number;
  maxStreak: number;
  rerollsLeft: number;
  connected: boolean;
  totalAnswerTimeMs: number;
  correctCount: number;
  rerollsUsed: number;
  sliderPrecisionSum: number;
  sliderCount: number;
  hasPickedRoundPowerUp?: boolean;
  hasUsedRoundPowerUp?: boolean;
}

export type GamePhase =
  | 'LOBBY'
  | 'ROUND_INTRO'
  | 'QUESTION_ACTIVE'
  | 'REROLL_PICKING'
  | 'QUESTION_GRADING'
  | 'QUESTION_REVEAL'
  | 'LEADERBOARD'
  | 'FINALE_AWARDS'
  | 'FINALE_PODIUM'
  | 'FINALE_RESULTS';

export type SoundboardSfxId =
  | 'hohoho'
  | 'airhorn'
  | 'sad_trombone'
  | 'drumroll'
  | 'vine_boom'
  | 'jingle_bell';

export interface AudioCommand {
  type: 'sfx' | 'music_toggle' | 'volume' | 'phase_preview';
  sfxId?: SoundboardSfxId;
  muted?: boolean;
  volume?: number;
  phase?: keyof CustomAudioMap;
  theme?: QuizThemeId;
}

export interface AnswerPayload {
  optionId?: string;
  optionIds?: string[];
  booleanValue?: boolean;
  text?: string;
  numberValue?: number;
  orderedIds?: string[];
  pin?: { x: number; y: number };
  votedPlayerId?: string;
  rankedPlayerIds?: string[];
}

export interface GradedAnswerRecord {
  playerId: string;
  playerName: string;
  avatar: PlayerAvatar;
  payload: AnswerPayload;
  elapsedMs: number;
  isCorrect: boolean | null;
  pointsAwarded: number;
  needsReview: boolean;
  autoMatched: boolean;
  precisionScore?: number;
}

export interface ActiveRerollState {
  triggeredByPlayerId: string;
  triggeredByPlayerName: string;
  triggeredByAvatar: PlayerAvatar;
  costPaid: number;
  categories: string[];
  expiresAt: number;
}

export interface FamilyAward {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  winnerPlayerId: string;
  winnerName: string;
  winnerAvatar: PlayerAvatar;
  statLabel: string;
}

/**
 * Player/Beamer-safe view of a question.
 * STRICTLY omits correctOptionIds, acceptedAnswers, sliderConfig.correctValue,
 * and pinConfig.targetX / pinConfig.targetY during active and reroll phases.
 * rankingItems are shuffled before sending to clients.
 */
export interface PublicQuestionView {
  id: string;
  type: QuestionType;
  prompt: string;
  category?: string;
  roundTitle?: string;
  options?: QuestionOption[];
  sliderConfig?: PublicSliderConfig;
  rankingItems?: QuestionOption[];
  pinConfig?: PublicPinConfig;
  playerVoteConfig?: PlayerVoteConfig;
  media?: QuestionMedia;
  explanation?: string;
  timeLimitSec: number;
  basePoints: number;
}

export interface WordCloudEntry {
  text: string;
  count: number;
  playerNames: string[];
}

export interface QuestionRevealData {
  questionId: string;
  type: QuestionType;
  correctOptionIds?: string[];
  acceptedAnswers?: string[];
  sliderCorrectValue?: number;
  sliderTolerance?: number;
  pinTarget?: { x: number; y: number; radius: number };
  correctRankingOrder?: QuestionOption[];
  explanation?: string;
  gradedAnswers: GradedAnswerRecord[];
  optionCounts?: Record<string, number>;
  wordCloudCounts?: WordCloudEntry[];
  playerVoteRanking?: PlayerVoteRankingEntry[];
  playerVoteWinnerIds?: string[];
  playerVoteScoringMode?: PlayerVoteScoringMode;
  powerUpOutcomes?: PowerUpRevealOutcome[];
}

export interface NetworkInfo {
  port: number;
  localUrls: string[];
  preferredLocalUrl: string;
  tunnelUrl: string | null;
  tunnelRunning: boolean;
  tunnelError: string | null;
  hostPin?: string;
}

export interface PublicGameState {
  phase: GamePhase;
  quizTitle: string;
  settings: QuizSettings;
  players: Player[];
  currentRoundIndex: number;
  totalRounds: number;
  currentRoundTitle: string | null;
  currentRoundSubtitle: string | null;
  currentQuestionIndex: number;
  totalQuestionsInRound: number;
  globalQuestionIndex: number;
  totalQuestions: number;
  question: PublicQuestionView | null;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  answeredPlayerIds: string[];
  liveWordCloudCounts?: WordCloudEntry[];
  rerollState: ActiveRerollState | null;
  currentSlotRerollCount: number;
  nextRerollCost: number;
  revealData: QuestionRevealData | null;
  awards: FamilyAward[];
  lastPlacePlayer: Player | null;
  podiumStep: number;
  audioMuted: boolean;
  audioVolume: number;
  activeTheme: QuizThemeId;
  appleColorMode: AppleColorMode;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  serverNow: number;
  networkInfo: NetworkInfo;
}

export interface HostGameState extends PublicGameState {
  fullQuestion: Question | null;
  openAnswersToGrade: GradedAnswerRecord[];
  hostSettings: QuizSettings;
  questionsSinceLeaderboard: number;
  nextIsLeaderboard: boolean;
  availableCategories: string[];
  rerollPoolCounts: Record<string, number>;
  roundsSummary: Array<{
    id: string;
    title: string;
    subtitle?: string;
    questionCount: number;
  }>;
  isDemoMode: boolean;
}

export interface ImportPreviewResult {
  title: string;
  rounds: Round[];
  rerollPool: Record<string, Question[]>;
  warnings: string[];
  totalQuestions: number;
  rerollQuestionsCount: number;
}

export interface JoinPlayerPayload {
  name: string;
  avatar: PlayerAvatar;
  playerId?: string;
}

export interface SubmitAnswerPayload {
  questionId: string;
  payload: AnswerPayload;
}

export interface PickRerollCategoryPayload {
  category: string;
}

export interface HostGradeOpenAnswerPayload {
  playerId: string;
  isCorrect: boolean;
  pointsAwarded?: number;
}

export interface HostAdjustScorePayload {
  playerId: string;
  delta: number;
}

export interface HostAdjustRerollsPayload {
  playerId: string;
  delta: number;
}

export interface SocketAck<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ClientToServerEvents {
  'player:join': (
    data: JoinPlayerPayload,
    cb?: (res: SocketAck<{ playerId: string; state: PublicGameState }>) => void
  ) => void;
  'player:reconnect': (
    data: { playerId: string },
    cb?: (res: SocketAck<{ player: Player; state: PublicGameState }>) => void
  ) => void;
  'player:submit_answer': (
    data: SubmitAnswerPayload,
    cb?: (res: SocketAck<{ accepted: boolean }>) => void
  ) => void;
  'player:trigger_reroll': (
    cb?: (res: SocketAck<{ costPaid: number }>) => void
  ) => void;
  'player:pick_reroll_category': (
    data: PickRerollCategoryPayload,
    cb?: (res: SocketAck<{ chosenCategory: string }>) => void
  ) => void;
  'player:pick_round_powerup': (
    data: { powerUpId: PowerUpId | 'random' },
    cb?: (res: SocketAck<PlayerPrivatePowerUpState>) => void
  ) => void;
  'player:activate_powerup': (
    data: { questionId: string; targetPlayerId?: string },
    cb?: (res: SocketAck<PlayerPrivatePowerUpState>) => void
  ) => void;
  'player:cancel_powerup': (
    data: { questionId: string },
    cb?: (res: SocketAck<PlayerPrivatePowerUpState>) => void
  ) => void;

  'display:join': (cb?: (res: SocketAck<PublicGameState>) => void) => void;
  'host:join': (
    data?: { pin?: string } | ((res: SocketAck<HostGameState>) => void),
    cb?: (res: SocketAck<HostGameState>) => void
  ) => void;

  'host:start_game': (cb?: (res: SocketAck) => void) => void;
  'host:next_step': (cb?: (res: SocketAck) => void) => void;
  'host:start_question': (cb?: (res: SocketAck) => void) => void;
  'host:end_question': (cb?: (res: SocketAck) => void) => void;
  'host:toggle_pause': (cb?: (res: SocketAck) => void) => void;
  'host:extend_timer': (
    data: { extraSec: number },
    cb?: (res: SocketAck) => void
  ) => void;
  'host:grade_open_answer': (
    data: HostGradeOpenAnswerPayload,
    cb?: (res: SocketAck) => void
  ) => void;
  'host:finish_grading': (cb?: (res: SocketAck) => void) => void;
  'host:show_leaderboard': (cb?: (res: SocketAck) => void) => void;
  'host:skip_question': (cb?: (res: SocketAck) => void) => void;
  'host:jump_to_question': (
    data: { roundIndex: number; questionIndex: number },
    cb?: (res: SocketAck) => void
  ) => void;
  'host:trigger_finale': (cb?: (res: SocketAck) => void) => void;
  'host:reset_game': (
    data?: { keepPlayers?: boolean },
    cb?: (res: SocketAck) => void
  ) => void;
  'host:update_settings': (
    data: Partial<QuizSettings>,
    cb?: (res: SocketAck) => void
  ) => void;
  'host:kick_player': (
    data: { playerId: string },
    cb?: (res: SocketAck) => void
  ) => void;
  'host:adjust_score': (
    data: HostAdjustScorePayload,
    cb?: (res: SocketAck) => void
  ) => void;
  'host:adjust_rerolls': (
    data: HostAdjustRerollsPayload,
    cb?: (res: SocketAck) => void
  ) => void;
  'host:audio_command': (
    data: AudioCommand,
    cb?: (res: SocketAck) => void
  ) => void;
  'host:set_theme': (
    data: { theme: QuizThemeId; appleColorMode?: AppleColorMode },
    cb?: (res: SocketAck<ThemePreference>) => void
  ) => void;
}

export interface ServerToClientEvents {
  'game:state': (state: PublicGameState) => void;
  'host:state': (state: HostGameState) => void;
  'game:audio': (cmd: AudioCommand) => void;
  'game:player_kicked': (data: { playerId: string; reason?: string }) => void;
  'game:reroll_notice': (data: {
    playerName: string;
    category: string;
    costPaid: number;
  }) => void;
  'game:toast': (data: { message: string; level?: 'info' | 'success' | 'warning' }) => void;
  'player:powerup_state': (state: PlayerPrivatePowerUpState) => void;
}

// ============================================================
// Gemini AI Studio Contracts
// ============================================================

export type AiModelId = 'gemini-4-hydrogen' | 'gemini-4-neon';

export type AiDifficulty = 'makkelijk' | 'gemiddeld' | 'pittig';

export type AiRewriteAction =
  | 'funnier'
  | 'easier'
  | 'harder'
  | 'add_explanation'
  | 'change_type'
  | 'custom';

export interface AiStatusResponse {
  configured: boolean;
  keySource: 'settings' | 'env' | 'none';
  maskedKey: string | null;
  defaultModel: AiModelId;
  defaultUseSearchGrounding: boolean;
  autoGradeOpenAnswers: boolean;
}

export interface AiUpdateSettingsRequest {
  apiKey?: string;
  defaultModel?: AiModelId;
  defaultUseSearchGrounding?: boolean;
  autoGradeOpenAnswers?: boolean;
}

export interface AiGroundingSource {
  title: string;
  url: string;
}

export interface AiTokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface AiGenerateQuizRequest {
  prompt: string;
  audience?: string;
  difficulty?: AiDifficulty;
  roundCount?: number;
  questionsPerRound?: number;
  includeRerollPool?: boolean;
  rerollCategoryCount?: number;
  rerollQuestionsPerCategory?: number;
  allowedTypes?: QuestionType[];
  model?: AiModelId;
  useSearchGrounding?: boolean;
  previousInteractionId?: string;
  refineInstruction?: string;
}

export interface AiQuizGenerationResponse {
  interactionId: string;
  preview: ImportPreviewResult;
  sources: AiGroundingSource[];
  usage: AiTokenUsage;
  modelUsed: string;
  warnings: string[];
}

export interface AiSuggestQuestionsRequest {
  prompt: string;
  count?: number;
  targetTitle?: string;
  targetKind?: 'round' | 'reroll';
  existingPrompts?: string[];
  allowedTypes?: QuestionType[];
  difficulty?: AiDifficulty;
  audience?: string;
  model?: AiModelId;
  useSearchGrounding?: boolean;
  previousInteractionId?: string;
  refineInstruction?: string;
}

export interface AiQuestionsSuggestionResponse {
  interactionId: string;
  questions: Question[];
  sources: AiGroundingSource[];
  usage: AiTokenUsage;
  modelUsed: string;
  warnings: string[];
}

export interface AiGenerateRerollCategoriesRequest {
  prompt: string;
  categoryCount?: number;
  questionsPerCategory?: number;
  existingCategories?: string[];
  existingPrompts?: string[];
  allowedTypes?: QuestionType[];
  difficulty?: AiDifficulty;
  audience?: string;
  model?: AiModelId;
  useSearchGrounding?: boolean;
  previousInteractionId?: string;
  refineInstruction?: string;
}

export interface AiRerollCategoriesResponse {
  interactionId: string;
  categories: Record<string, Question[]>;
  sources: AiGroundingSource[];
  usage: AiTokenUsage;
  modelUsed: string;
  warnings: string[];
}

export interface AiRewriteQuestionRequest {
  question: Question;
  action: AiRewriteAction;
  targetType?: QuestionType;
  customInstruction?: string;
  model?: AiModelId;
  useSearchGrounding?: boolean;
}

export interface AiRewriteQuestionResponse {
  question: Question;
  sources: AiGroundingSource[];
  usage: AiTokenUsage;
  modelUsed: string;
}

export interface AiOpenAnswerJudgment {
  playerId: string;
  recommendedCorrect: boolean;
  confidence: number;
  reason: string;
}

export interface AiGradeOpenAnswersRequest {
  questionPrompt: string;
  acceptedAnswers: string[];
  answers: Array<{
    playerId: string;
    playerName: string;
    text: string;
  }>;
}

export interface AiGradeOpenAnswersResponse {
  judgments: AiOpenAnswerJudgment[];
  usage: AiTokenUsage;
  modelUsed: string;
}

export interface AiPdfImportResponse {
  preview: ImportPreviewResult;
  usage: AiTokenUsage;
  modelUsed: string;
}
