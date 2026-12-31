import {
  ALL_POWER_UPS,
  type AnswerPayload,
  type FamilyAward,
  type FiftyFiftyHint,
  type GradedAnswerRecord,
  type Player,
  type PlayerVoteRankingEntry,
  type PlayerVoteScoringMode,
  type PowerUpId,
  type PowerUpRevealOutcome,
  type Question,
  type QuizSettings,
} from './types.js';

export interface GradeResult {
  isCorrect: boolean | null;
  pointsAwarded: number;
  needsReview: boolean;
  autoMatched: boolean;
  precisionScore?: number;
}

/**
 * Calculates the speed bonus (0..maxBonus) linearly from elapsed answer time.
 */
export function calculateSpeedBonus(
  elapsedMs: number,
  totalMs: number,
  maxBonus = 300,
  enabled = true
): number {
  if (!enabled || totalMs <= 0 || maxBonus <= 0) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(elapsedMs, totalMs));
  const ratio = 1 - clamped / totalMs;
  return Math.round(maxBonus * ratio);
}

/**
 * Calculates streak bonus points: +100 at streak 3, +200 at streak >= 4.
 */
export function calculateStreakBonus(newStreak: number): number {
  if (newStreak >= 4) return 200;
  if (newStreak === 3) return 100;
  return 0;
}

/**
 * Normalizes text for fuzzy open-answer comparison:
 * lowercase, trim, strip diacritics, remove punctuation, collapse whitespace.
 */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

/**
 * Checks whether a submitted open answer matches any accepted answer
 * using normalized text equality and gentle Levenshtein tolerance.
 */
export function isOpenAnswerAutoMatch(
  submitted: string,
  acceptedAnswers: string[]
): boolean {
  const normSubmitted = normalizeText(submitted);
  if (!normSubmitted) return false;

  for (const candidate of acceptedAnswers) {
    const normCandidate = normalizeText(candidate);
    if (!normCandidate) continue;
    if (normSubmitted === normCandidate) {
      return true;
    }

    const maxLen = Math.max(normSubmitted.length, normCandidate.length);
    if (maxLen >= 4) {
      const maxEdits = maxLen >= 7 ? 2 : 1;
      if (levenshteinDistance(normSubmitted, normCandidate) <= maxEdits) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Escalating reroll cost for the current question slot: 1, 2, 3, ...
 */
export function getRerollCost(currentSlotRerollCount: number): number {
  return 1 + Math.max(0, Math.floor(currentSlotRerollCount));
}

function parseBooleanValue(val: string | undefined): boolean | null {
  if (!val) return null;
  const norm = normalizeText(val);
  if (norm === 'true' || norm === 'waar' || norm === 'ja' || norm === '1') {
    return true;
  }
  if (norm === 'false' || norm === 'onwaar' || norm === 'nee' || norm === '0') {
    return false;
  }
  return null;
}

/**
 * Pure grading function covering all 8 KerstQuiz question types.
 */
export function gradeAnswer(
  question: Question,
  payload: AnswerPayload,
  elapsedMs: number,
  settings: QuizSettings
): GradeResult {
  const basePoints = question.basePoints > 0 ? question.basePoints : 1000;
  const scale = basePoints / 1000;
  const baseCore = Math.round(700 * scale);
  const maxSpeed = Math.round(300 * scale);
  const totalMs = Math.max(1000, question.timeLimitSec * 1000);
  const speedBonus = calculateSpeedBonus(
    elapsedMs,
    totalMs,
    maxSpeed,
    settings.speedBonusEnabled
  );

  switch (question.type) {
    case 'multiple_choice': {
      const correctIds = question.correctOptionIds ?? [];
      const chosen = payload.optionId;
      const isCorrect = Boolean(chosen && correctIds.includes(chosen));
      return {
        isCorrect,
        pointsAwarded: isCorrect ? baseCore + speedBonus : 0,
        needsReview: false,
        autoMatched: isCorrect,
      };
    }

    case 'multi_select': {
      const correctSet = new Set(question.correctOptionIds ?? []);
      const selected = Array.from(new Set(payload.optionIds ?? []));
      if (correctSet.size === 0) {
        return {
          isCorrect: false,
          pointsAwarded: 0,
          needsReview: false,
          autoMatched: false,
        };
      }
      let hits = 0;
      let wrong = 0;
      for (const id of selected) {
        if (correctSet.has(id)) hits++;
        else wrong++;
      }
      const ratio = Math.max(0, (hits - wrong) / correctSet.size);
      const isExact = hits === correctSet.size && wrong === 0;
      const pointsAwarded =
        ratio > 0 ? Math.round(ratio * (baseCore + speedBonus)) : 0;
      return {
        isCorrect: isExact,
        pointsAwarded,
        needsReview: false,
        autoMatched: isExact,
      };
    }

    case 'true_false': {
      const correctIds = question.correctOptionIds ?? [];
      let isCorrect = false;
      if (typeof payload.booleanValue === 'boolean') {
        const expectedBool = parseBooleanValue(correctIds[0]);
        if (expectedBool !== null) {
          isCorrect = payload.booleanValue === expectedBool;
        } else if (question.options && question.options.length >= 2) {
          const matchedOpt = question.options.find((opt) =>
            correctIds.includes(opt.id)
          );
          const optBool = parseBooleanValue(matchedOpt?.text ?? matchedOpt?.id);
          if (optBool !== null) {
            isCorrect = payload.booleanValue === optBool;
          }
        }
      } else if (payload.optionId) {
        isCorrect = correctIds.includes(payload.optionId);
      }

      return {
        isCorrect,
        pointsAwarded: isCorrect ? baseCore + speedBonus : 0,
        needsReview: false,
        autoMatched: isCorrect,
      };
    }

    case 'open_text': {
      const submitted = payload.text ?? '';
      const accepted = question.acceptedAnswers ?? [];
      const autoMatched = isOpenAnswerAutoMatch(submitted, accepted);
      return {
        isCorrect: autoMatched,
        pointsAwarded: autoMatched ? baseCore + speedBonus : 0,
        needsReview: true,
        autoMatched,
      };
    }

    case 'slider': {
      const cfg = question.sliderConfig;
      if (!cfg || typeof payload.numberValue !== 'number' || Number.isNaN(payload.numberValue)) {
        return {
          isCorrect: false,
          pointsAwarded: 0,
          needsReview: false,
          autoMatched: false,
          precisionScore: 0,
        };
      }
      const diff = Math.abs(payload.numberValue - cfg.correctValue);
      const maxRange = Math.max(1, cfg.max - cfg.min);
      const tolerance = cfg.tolerance > 0 ? cfg.tolerance : maxRange * 0.2;
      const precisionScore = Math.max(0, Math.min(1, 1 - diff / maxRange));

      let pointsAwarded = 0;
      let isCorrect = false;
      if (diff === 0) {
        pointsAwarded = basePoints;
        isCorrect = true;
      } else if (diff <= tolerance) {
        const closeness = 1 - diff / tolerance;
        pointsAwarded = Math.round(basePoints * (0.5 + 0.5 * closeness));
        isCorrect = true;
      } else if (diff <= tolerance * 2) {
        const nearRatio = 1 - (diff - tolerance) / tolerance;
        pointsAwarded = Math.round(basePoints * 0.4 * Math.max(0, nearRatio));
        isCorrect = false;
      }

      return {
        isCorrect,
        pointsAwarded,
        needsReview: false,
        autoMatched: isCorrect,
        precisionScore,
      };
    }

    case 'ranking': {
      const correctOrder =
        question.correctOptionIds && question.correctOptionIds.length > 0
          ? question.correctOptionIds
          : (question.rankingItems ?? []).map((item) => item.id);
      const submittedOrder = payload.orderedIds ?? [];
      if (correctOrder.length === 0) {
        return {
          isCorrect: false,
          pointsAwarded: 0,
          needsReview: false,
          autoMatched: false,
        };
      }
      let exactMatches = 0;
      for (let i = 0; i < correctOrder.length; i++) {
        if (submittedOrder[i] === correctOrder[i]) {
          exactMatches++;
        }
      }
      const fraction = exactMatches / correctOrder.length;
      const earnedSpeed = fraction >= 0.5 ? speedBonus : 0;
      const pointsAwarded = Math.round(fraction * baseCore) + earnedSpeed;
      return {
        isCorrect: fraction === 1,
        pointsAwarded,
        needsReview: false,
        autoMatched: fraction === 1,
      };
    }

    case 'pin_image': {
      const cfg = question.pinConfig;
      const pin = payload.pin;
      if (
        !cfg ||
        !pin ||
        typeof pin.x !== 'number' ||
        typeof pin.y !== 'number' ||
        Number.isNaN(pin.x) ||
        Number.isNaN(pin.y)
      ) {
        return {
          isCorrect: false,
          pointsAwarded: 0,
          needsReview: false,
          autoMatched: false,
          precisionScore: 0,
        };
      }
      const dx = pin.x - cfg.targetX;
      const dy = pin.y - cfg.targetY;
      const dist = Math.hypot(dx, dy);
      const radius = cfg.radius > 0 ? cfg.radius : 0.1;
      const precisionScore = Math.max(0, Math.min(1, 1 - dist / Math.SQRT2));

      let pointsAwarded = 0;
      let isCorrect = false;
      if (dist <= radius) {
        const closeness = 1 - dist / radius;
        pointsAwarded = Math.round(basePoints * (0.6 + 0.4 * closeness));
        isCorrect = true;
      } else if (dist <= radius * 2.5) {
        const nearRatio = 1 - (dist - radius) / (radius * 1.5);
        pointsAwarded = Math.round(basePoints * 0.5 * Math.max(0, nearRatio));
        isCorrect = false;
      }

      return {
        isCorrect,
        pointsAwarded,
        needsReview: false,
        autoMatched: isCorrect,
        precisionScore,
      };
    }

    case 'word_cloud': {
      const hasWord = Boolean(payload.text && payload.text.trim().length > 0);
      const bonus = settings.wordCloudBonusPoints ?? 250;
      return {
        isCorrect: null,
        pointsAwarded: hasWord ? bonus : 0,
        needsReview: false,
        autoMatched: false,
      };
    }

    case 'player_vote':
    case 'player_ranking': {
      // Group-graded together in gradePlayerVoteRound once all votes are in
      return {
        isCorrect: null,
        pointsAwarded: 0,
        needsReview: false,
        autoMatched: false,
      };
    }

    case 'media_slide': {
      return {
        isCorrect: null,
        pointsAwarded: 0,
        needsReview: false,
        autoMatched: false,
      };
    }
  }
}

/**
 * Computes fun family awards and identifies the last-place ("De Grootste Verliezer") player.
 */
export function computeFamilyAwards(players: Player[]): {
  awards: FamilyAward[];
  lastPlacePlayer: Player | null;
} {
  if (players.length === 0) {
    return { awards: [], lastPlacePlayer: null };
  }

  const sortedAsc = [...players].sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.correctCount - b.correctCount;
  });
  const lastPlacePlayer = sortedAsc[0] ?? null;

  const awards: FamilyAward[] = [];

  // 1. Fastest average answer time (among players with at least 1 correct answer)
  const withCorrect = players.filter((p) => p.correctCount > 0 && p.totalAnswerTimeMs > 0);
  if (withCorrect.length > 0) {
    const fastest = [...withCorrect].sort(
      (a, b) =>
        a.totalAnswerTimeMs / a.correctCount -
        b.totalAnswerTimeMs / b.correctCount
    )[0];
    const avgSec = (fastest.totalAnswerTimeMs / fastest.correctCount / 1000).toFixed(1);
    awards.push({
      id: 'speed_demon',
      title: 'De Bliksemflits',
      subtitle: 'Razendsnel op de knop voordat de bel klinkt',
      icon: '⚡',
      winnerPlayerId: fastest.id,
      winnerName: fastest.name,
      winnerAvatar: fastest.avatar,
      statLabel: `Gem. ${avgSec}s per goed antwoord`,
    });
  }

  // 2. Highest streak
  const streakCandidates = players.filter((p) => p.maxStreak >= 2);
  if (streakCandidates.length > 0) {
    const streakKing = [...streakCandidates].sort(
      (a, b) => b.maxStreak - a.maxStreak || b.score - a.score
    )[0];
    awards.push({
      id: 'streak_king',
      title: 'De Vuurpijl',
      subtitle: 'Niet te stoppen — een knallende reeks vol vuurwerk!',
      icon: '🎆',
      winnerPlayerId: streakKing.id,
      winnerName: streakKing.name,
      winnerAvatar: streakKing.avatar,
      statLabel: `${streakKing.maxStreak}x op rij goed`,
    });
  }

  // 3. Most rerolls used
  const rerollCandidates = players.filter((p) => p.rerollsUsed >= 1);
  if (rerollCandidates.length > 0) {
    const chaosElf = [...rerollCandidates].sort(
      (a, b) => b.rerollsUsed - a.rerollsUsed || a.score - b.score
    )[0];
    awards.push({
      id: 'chaos_elf',
      title: 'De Knaller',
      subtitle: 'Hield van verrassingen en gooide de vragen om',
      icon: '🎲',
      winnerPlayerId: chaosElf.id,
      winnerName: chaosElf.name,
      winnerAvatar: chaosElf.avatar,
      statLabel: `${chaosElf.rerollsUsed}x vraag gewisseld`,
    });
  }

  // 4. Sharpest slider/pin precision
  const precisionCandidates = players.filter((p) => p.sliderCount >= 1);
  if (precisionCandidates.length > 0) {
    const sniper = [...precisionCandidates].sort(
      (a, b) =>
        b.sliderPrecisionSum / b.sliderCount -
        a.sliderPrecisionSum / a.sliderCount
    )[0];
    const pct = Math.round((sniper.sliderPrecisionSum / sniper.sliderCount) * 100);
    awards.push({
      id: 'precision_reindeer',
      title: 'De Scherpschutter',
      subtitle: 'Schatte afstanden en getallen griezelig nauwkeurig in',
      icon: '🎯',
      winnerPlayerId: sniper.id,
      winnerName: sniper.name,
      winnerAvatar: sniper.avatar,
      statLabel: `${pct}% schattingsnauwkeurigheid`,
    });
  }

  // 5. Most correct answers
  const brainCandidates = players.filter((p) => p.correctCount >= 1);
  if (brainCandidates.length > 0) {
    const brainiac = [...brainCandidates].sort(
      (a, b) => b.correctCount - a.correctCount || b.score - a.score
    )[0];
    awards.push({
      id: 'christmas_genius',
      title: 'De Quiz-Professor',
      subtitle: 'Wist op bijna elke vraag het juiste antwoord',
      icon: '🧠',
      winnerPlayerId: brainiac.id,
      winnerName: brainiac.name,
      winnerAvatar: brainiac.avatar,
      statLabel: `${brainiac.correctCount} goede antwoorden`,
    });
  }

  // 6. De Grootste Verliezer (last place)
  if (lastPlacePlayer && players.length > 1) {
    awards.push({
      id: 'red_lantern',
      title: 'De Grootste Verliezer',
      subtitle: 'Zat er gezellig bij voor de oliebollen en de sfeer!',
      icon: '🏮',
      winnerPlayerId: lastPlacePlayer.id,
      winnerName: lastPlacePlayer.name,
      winnerAvatar: lastPlacePlayer.avatar,
      statLabel: `${lastPlacePlayer.score} punten`,
    });
  }

  return { awards, lastPlacePlayer };
}

export interface PlayerVoteEntryInput {
  playerId: string;
  payload: AnswerPayload;
  elapsedMs: number;
}

export interface PlayerVoteRoundResult {
  scoringMode: PlayerVoteScoringMode;
  ranking: PlayerVoteRankingEntry[];
  winnerIds: string[];
  gradedByPlayerId: Map<string, GradedAnswerRecord>;
  winnerBonusByPlayerId: Map<string, number>;
}

/**
 * Computes group consensus ranking and scores for `player_vote` and `player_ranking`.
 */
export function gradePlayerVoteRound(
  question: Question,
  entries: PlayerVoteEntryInput[],
  players: Player[],
  settings: QuizSettings
): PlayerVoteRoundResult {
  const scoringMode: PlayerVoteScoringMode =
    question.playerVoteConfig?.scoringMode ?? 'consensus';
  const basePoints = question.basePoints > 0 ? question.basePoints : 1000;
  const scale = basePoints / 1000;
  const baseCore = Math.round(700 * scale);
  const maxSpeed = Math.round(300 * scale);
  const totalMs = Math.max(1000, question.timeLimitSec * 1000);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const tally = new Map<string, PlayerVoteRankingEntry>();
  for (const p of players) {
    tally.set(p.id, {
      playerId: p.id,
      playerName: p.name,
      avatar: p.avatar,
      points: 0,
      firstPlaceVotes: 0,
      secondPlaceVotes: 0,
      thirdPlaceVotes: 0,
      voterIds: [],
    });
  }

  for (const entry of entries) {
    if (question.type === 'player_vote') {
      const targetId = entry.payload.votedPlayerId;
      if (!targetId) continue;
      const bucket = tally.get(targetId);
      if (!bucket) continue;
      bucket.points += 1;
      bucket.firstPlaceVotes += 1;
      bucket.voterIds.push(entry.playerId);
    } else if (question.type === 'player_ranking') {
      const picked = (entry.payload.rankedPlayerIds ?? []).slice(0, 3);
      const weights = [3, 2, 1];
      const seen = new Set<string>();
      picked.forEach((targetId, idx) => {
        if (!targetId || seen.has(targetId)) return;
        seen.add(targetId);
        const bucket = tally.get(targetId);
        if (!bucket) return;
        bucket.points += weights[idx] ?? 0;
        if (idx === 0) bucket.firstPlaceVotes += 1;
        else if (idx === 1) bucket.secondPlaceVotes += 1;
        else if (idx === 2) bucket.thirdPlaceVotes += 1;
        if (!bucket.voterIds.includes(entry.playerId)) {
          bucket.voterIds.push(entry.playerId);
        }
      });
    }
  }

  const ranking = Array.from(tally.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.firstPlaceVotes !== a.firstPlaceVotes) {
      return b.firstPlaceVotes - a.firstPlaceVotes;
    }
    if (b.secondPlaceVotes !== a.secondPlaceVotes) {
      return b.secondPlaceVotes - a.secondPlaceVotes;
    }
    return a.playerName.localeCompare(b.playerName);
  });

  const topPoints = ranking[0]?.points ?? 0;
  const winnerIds =
    topPoints > 0
      ? ranking.filter((r) => r.points === topPoints).map((r) => r.playerId)
      : [];
  const winnerSet = new Set(winnerIds);
  const top3Set = new Set(
    ranking.filter((r) => r.points > 0).slice(0, 3).map((r) => r.playerId)
  );
  const groupTop3Ids = ranking.filter((r) => r.points > 0).slice(0, 3).map((r) => r.playerId);

  const gradedByPlayerId = new Map<string, GradedAnswerRecord>();
  const winnerBonusByPlayerId = new Map<string, number>();

  for (const entry of entries) {
    const voter = playerMap.get(entry.playerId);
    if (!voter) continue;

    const speedBonus = calculateSpeedBonus(
      entry.elapsedMs,
      totalMs,
      maxSpeed,
      settings.speedBonusEnabled
    );

    let isCorrect: boolean | null = null;
    let pointsAwarded = 0;

    if (scoringMode === 'fun_only' || scoringMode === 'winner_gets_points') {
      isCorrect = null;
      pointsAwarded = 0;
    } else if (winnerSet.size > 0) {
      if (question.type === 'player_vote') {
        const hit = Boolean(
          entry.payload.votedPlayerId && winnerSet.has(entry.payload.votedPlayerId)
        );
        isCorrect = hit;
        pointsAwarded = hit ? baseCore + speedBonus : 0;
      } else {
        // player_ranking consensus: compare player's top-3 picks against group top-3
        const picks = (entry.payload.rankedPlayerIds ?? []).slice(0, 3);
        const slotCount = Math.max(1, groupTop3Ids.length);
        let matchScore = 0;
        for (let i = 0; i < Math.min(3, picks.length); i++) {
          const pickedId = picks[i];
          if (!pickedId) continue;
          if (groupTop3Ids[i] === pickedId) {
            matchScore += 1;
          } else if (top3Set.has(pickedId)) {
            matchScore += 0.5;
          }
        }
        const ratio = Math.min(1, matchScore / slotCount);
        isCorrect = ratio >= 0.5;
        pointsAwarded =
          ratio > 0
            ? Math.round(ratio * baseCore) + (ratio >= 0.5 ? speedBonus : 0)
            : 0;
      }
    }

    gradedByPlayerId.set(entry.playerId, {
      playerId: voter.id,
      playerName: voter.name,
      avatar: voter.avatar,
      payload: entry.payload,
      elapsedMs: entry.elapsedMs,
      isCorrect,
      pointsAwarded,
      needsReview: false,
      autoMatched: false,
    });
  }

  if (scoringMode === 'winner_gets_points' && winnerIds.length > 0) {
    for (const wId of winnerIds) {
      winnerBonusByPlayerId.set(wId, baseCore);
    }
  }

  return {
    scoringMode,
    ranking,
    winnerIds,
    gradedByPlayerId,
    winnerBonusByPlayerId,
  };
}

/**
 * Generates a private 50/50 hint for the active question when applicable.
 */
export function buildFiftyFiftyHint(question: Question): FiftyFiftyHint | null {
  if (question.type === 'multiple_choice' || question.type === 'multi_select') {
    const options = question.options ?? [];
    const correctSet = new Set(question.correctOptionIds ?? []);
    const wrongIds = options.filter((o) => !correctSet.has(o.id)).map((o) => o.id);
    if (wrongIds.length === 0) return null;
    const maxEliminate =
      question.type === 'multiple_choice'
        ? Math.min(2, Math.max(1, wrongIds.length - 1))
        : Math.max(1, Math.floor(wrongIds.length / 2));
    // Deterministic slice or shuffled
    const shuffled = [...wrongIds].sort(() => Math.random() - 0.5);
    return {
      questionId: question.id,
      eliminatedOptionIds: shuffled.slice(0, maxEliminate),
    };
  }

  if (question.type === 'slider' && question.sliderConfig) {
    const cfg = question.sliderConfig;
    const span = Math.max(1, cfg.max - cfg.min);
    const halfWindow = Math.max(cfg.step || 1, Math.round(span * 0.2));
    const low = Math.max(cfg.min, cfg.correctValue - Math.round(halfWindow * 0.6));
    const high = Math.min(cfg.max, cfg.correctValue + Math.round(halfWindow * 0.6));
    return {
      questionId: question.id,
      sliderRange: { min: low, max: high },
    };
  }

  if (question.type === 'open_text') {
    const primary = question.acceptedAnswers?.[0]?.trim();
    if (!primary) return null;
    const firstChar = primary.charAt(0).toUpperCase();
    return {
      questionId: question.id,
      openTextHint: `Begint met "${firstChar}" (${primary.length} tekens)`,
    };
  }

  if (question.type === 'ranking' && question.rankingItems?.length) {
    const firstId = question.correctOptionIds?.[0] ?? question.rankingItems[0].id;
    const firstItem = question.rankingItems.find((i) => i.id === firstId);
    if (!firstItem) return null;
    return {
      questionId: question.id,
      revealedRankingFirstItem: { id: firstItem.id, text: firstItem.text },
    };
  }

  return null;
}

export interface ActivePowerUpUsage {
  playerId: string;
  powerUpId: PowerUpId;
  targetPlayerId?: string;
}

export interface ResolvePowerUpsParams {
  question: Question;
  usages: ActivePowerUpUsage[];
  players: Map<string, Player>;
  gradedAnswers: Map<string, GradedAnswerRecord>;
}

export interface ResolvePowerUpsResult {
  powerUpOutcomes: PowerUpRevealOutcome[];
  scoreDeltas: Map<string, number>;
}

function getPowerUpMeta(id: PowerUpId) {
  return ALL_POWER_UPS.find((p) => p.id === id) ?? ALL_POWER_UPS[0];
}

/**
 * Resolves all activated power-ups for a finished question in deterministic order:
 * 1. spy_copy (with cycle protection)
 * 2. double_or_nothing
 * 3. gift_swap (snapshot-based so simultaneous swaps stay fair)
 * 4. christmas_heist, grinch_bet, christmas_ally
 */
export function resolveQuestionPowerUps(
  params: ResolvePowerUpsParams
): ResolvePowerUpsResult {
  const { question, usages, players, gradedAnswers } = params;
  const powerUpOutcomes: PowerUpRevealOutcome[] = [];
  const scoreDeltas = new Map<string, number>();

  const addDelta = (playerId: string, delta: number) => {
    if (!delta) return;
    scoreDeltas.set(playerId, (scoreDeltas.get(playerId) ?? 0) + delta);
  };

  if (usages.length === 0) {
    return { powerUpOutcomes, scoreDeltas };
  }

  // 1. spy_copy: follow target's answer/result (resolving direct chains without loops)
  const spyByPlayer = new Map<string, ActivePowerUpUsage>();
  for (const u of usages) {
    if (u.powerUpId === 'spy_copy' && u.targetPlayerId) {
      spyByPlayer.set(u.playerId, u);
    }
  }

  for (const u of spyByPlayer.values()) {
    const player = players.get(u.playerId);
    if (!player) continue;
    const visited = new Set<string>([u.playerId]);
    let currTargetId: string | undefined = u.targetPlayerId;
    while (currTargetId && spyByPlayer.has(currTargetId) && !visited.has(currTargetId)) {
      visited.add(currTargetId);
      currTargetId = spyByPlayer.get(currTargetId)?.targetPlayerId;
    }

    const directTarget = u.targetPlayerId ? players.get(u.targetPlayerId) : undefined;
    const resolvedTargetRec =
      currTargetId && !visited.has(currTargetId)
        ? gradedAnswers.get(currTargetId)
        : undefined;

    const meta = getPowerUpMeta('spy_copy');
    if (resolvedTargetRec && directTarget) {
      const copiedPoints = resolvedTargetRec.pointsAwarded;
      const existingRec = gradedAnswers.get(player.id);
      if (existingRec) {
        const diff = copiedPoints - existingRec.pointsAwarded;
        existingRec.payload = resolvedTargetRec.payload;
        existingRec.isCorrect = resolvedTargetRec.isCorrect;
        existingRec.pointsAwarded = copiedPoints;
        addDelta(player.id, diff);
      } else {
        gradedAnswers.set(player.id, {
          playerId: player.id,
          playerName: player.name,
          avatar: player.avatar,
          payload: resolvedTargetRec.payload,
          elapsedMs: resolvedTargetRec.elapsedMs,
          isCorrect: resolvedTargetRec.isCorrect,
          pointsAwarded: copiedPoints,
          needsReview: false,
          autoMatched: false,
        });
        addDelta(player.id, copiedPoints);
      }

      const succeeded = copiedPoints > 0 || resolvedTargetRec.isCorrect === true;
      powerUpOutcomes.push({
        powerUpId: 'spy_copy',
        icon: meta.icon,
        name: meta.name,
        playerId: player.id,
        playerName: player.name,
        playerAvatar: player.avatar,
        targetPlayerId: directTarget.id,
        targetPlayerName: directTarget.name,
        targetPlayerAvatar: directTarget.avatar,
        succeeded,
        playerDelta: copiedPoints,
        summaryText: `${player.name} spiekte bij ${directTarget.name} (${copiedPoints >= 0 ? `+${copiedPoints}` : copiedPoints} pt)!`,
      });
    } else if (directTarget) {
      powerUpOutcomes.push({
        powerUpId: 'spy_copy',
        icon: meta.icon,
        name: meta.name,
        playerId: player.id,
        playerName: player.name,
        playerAvatar: player.avatar,
        targetPlayerId: directTarget.id,
        targetPlayerName: directTarget.name,
        targetPlayerAvatar: directTarget.avatar,
        succeeded: false,
        playerDelta: 0,
        summaryText: `${player.name} spiekte bij ${directTarget.name}, maar die had geen antwoord!`,
      });
    }
  }

  // 2. double_or_nothing
  for (const u of usages) {
    if (u.powerUpId !== 'double_or_nothing') continue;
    const player = players.get(u.playerId);
    if (!player) continue;
    const rec = gradedAnswers.get(player.id);
    const meta = getPowerUpMeta('double_or_nothing');
    const earned = rec?.pointsAwarded ?? 0;
    const isWin = rec?.isCorrect === true || (rec?.isCorrect === null && earned > 0);
    if (isWin && earned > 0) {
      addDelta(player.id, earned);
      if (rec) rec.pointsAwarded += earned;
      powerUpOutcomes.push({
        powerUpId: 'double_or_nothing',
        icon: meta.icon,
        name: meta.name,
        playerId: player.id,
        playerName: player.name,
        playerAvatar: player.avatar,
        succeeded: true,
        playerDelta: earned,
        summaryText: `${player.name} zette Dubbel of Niets in en pakte +${earned} extra punten!`,
      });
    } else {
      const penalty = -300;
      addDelta(player.id, penalty);
      powerUpOutcomes.push({
        powerUpId: 'double_or_nothing',
        icon: meta.icon,
        name: meta.name,
        playerId: player.id,
        playerName: player.name,
        playerAvatar: player.avatar,
        succeeded: false,
        playerDelta: penalty,
        summaryText: `${player.name} gokte Dubbel of Niets... en verloor 300 punten!`,
      });
    }
  }

  // 3. gift_swap (mutable points map updated after each swap; ignore duplicate mutual swaps)
  const swapPoints = new Map<string, number>();
  for (const [pid, rec] of gradedAnswers.entries()) {
    swapPoints.set(pid, rec.pointsAwarded);
  }
  const swappedPairs = new Set<string>();

  for (const u of usages) {
    if (u.powerUpId !== 'gift_swap' || !u.targetPlayerId) continue;
    if (u.playerId === u.targetPlayerId) continue;
    const player = players.get(u.playerId);
    const target = players.get(u.targetPlayerId);
    if (!player || !target) continue;
    const pairKey =
      player.id < target.id
        ? `${player.id}:${target.id}`
        : `${target.id}:${player.id}`;
    if (swappedPairs.has(pairKey)) continue;
    swappedPairs.add(pairKey);

    const meta = getPowerUpMeta('gift_swap');
    const myEarned = swapPoints.get(player.id) ?? 0;
    const targetEarned = swapPoints.get(target.id) ?? 0;
    const myDelta = targetEarned - myEarned;
    const targetDelta = myEarned - targetEarned;
    swapPoints.set(player.id, targetEarned);
    swapPoints.set(target.id, myEarned);
    addDelta(player.id, myDelta);
    addDelta(target.id, targetDelta);

    const succeeded = myDelta > 0;
    powerUpOutcomes.push({
      powerUpId: 'gift_swap',
      icon: meta.icon,
      name: meta.name,
      playerId: player.id,
      playerName: player.name,
      playerAvatar: player.avatar,
      targetPlayerId: target.id,
      targetPlayerName: target.name,
      targetPlayerAvatar: target.avatar,
      succeeded,
      playerDelta: myDelta,
      targetDelta,
      summaryText:
        myDelta > 0
          ? `${player.name} ruilde cadeautjes met ${target.name} en won +${myDelta} pt!`
          : myDelta < 0
          ? `${player.name} ruilde cadeautjes met ${target.name} — oeps (${myDelta} pt)!`
          : `${player.name} ruilde met ${target.name}, allebei evenveel (${myEarned} pt)!`,
    });
  }

  // 4. christmas_heist, grinch_bet, christmas_ally, fifty_fifty
  for (const u of usages) {
    const player = players.get(u.playerId);
    if (!player) continue;
    const target = u.targetPlayerId ? players.get(u.targetPlayerId) : undefined;
    const playerRec = gradedAnswers.get(player.id);
    const targetRec = target ? gradedAnswers.get(target.id) : undefined;
    const playerRight = playerRec?.isCorrect === true;
    const targetRight = targetRec?.isCorrect === true;

    if (u.powerUpId === 'christmas_heist' && target) {
      const meta = getPowerUpMeta('christmas_heist');
      if (playerRight && !targetRight) {
        const stolen = 250;
        addDelta(player.id, stolen);
        addDelta(target.id, -stolen);
        powerUpOutcomes.push({
          powerUpId: 'christmas_heist',
          icon: meta.icon,
          name: meta.name,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          targetPlayerAvatar: target.avatar,
          succeeded: true,
          playerDelta: stolen,
          targetDelta: -stolen,
          summaryText: `${player.name} roofde 250 punten weg bij ${target.name}!`,
        });
      } else {
        powerUpOutcomes.push({
          powerUpId: 'christmas_heist',
          icon: meta.icon,
          name: meta.name,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          targetPlayerAvatar: target.avatar,
          succeeded: false,
          playerDelta: 0,
          targetDelta: 0,
          summaryText: `${player.name} probeerde te roven bij ${target.name}, maar dat mislukte!`,
        });
      }
    } else if (u.powerUpId === 'grinch_bet' && target) {
      const meta = getPowerUpMeta('grinch_bet');
      if (!targetRight) {
        addDelta(player.id, 300);
        powerUpOutcomes.push({
          powerUpId: 'grinch_bet',
          icon: meta.icon,
          name: meta.name,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          targetPlayerAvatar: target.avatar,
          succeeded: true,
          playerDelta: 300,
          targetDelta: 0,
          summaryText: `${player.name} gokte dat ${target.name} het fout had (+300 pt)!`,
        });
      } else {
        addDelta(target.id, 150);
        powerUpOutcomes.push({
          powerUpId: 'grinch_bet',
          icon: meta.icon,
          name: meta.name,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          targetPlayerAvatar: target.avatar,
          succeeded: false,
          playerDelta: 0,
          targetDelta: 150,
          summaryText: `${player.name} onderschatte ${target.name}: ${target.name} krijgt +150 pt!`,
        });
      }
    } else if (u.powerUpId === 'christmas_ally' && target) {
      const meta = getPowerUpMeta('christmas_ally');
      if (playerRight && targetRight) {
        addDelta(player.id, 350);
        addDelta(target.id, 350);
        powerUpOutcomes.push({
          powerUpId: 'christmas_ally',
          icon: meta.icon,
          name: meta.name,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          targetPlayerAvatar: target.avatar,
          succeeded: true,
          playerDelta: 350,
          targetDelta: 350,
          summaryText: `${player.name} & ${target.name} scoorden samen als bondgenoten (+350 pt elk)!`,
        });
      } else {
        powerUpOutcomes.push({
          powerUpId: 'christmas_ally',
          icon: meta.icon,
          name: meta.name,
          playerId: player.id,
          playerName: player.name,
          playerAvatar: player.avatar,
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          targetPlayerAvatar: target.avatar,
          succeeded: false,
          playerDelta: 0,
          targetDelta: 0,
          summaryText: `${player.name} & ${target.name} misten hun bondgenoot-bonus.`,
        });
      }
    } else if (u.powerUpId === 'fifty_fifty') {
      const meta = getPowerUpMeta('fifty_fifty');
      powerUpOutcomes.push({
        powerUpId: 'fifty_fifty',
        icon: meta.icon,
        name: meta.name,
        playerId: player.id,
        playerName: player.name,
        playerAvatar: player.avatar,
        succeeded: playerRight,
        playerDelta: 0,
        summaryText: `${player.name} gebruikte een 50/50 Hulplijn bij ${question.type === 'slider' ? 'de schatting' : 'deze vraag'}.`,
      });
    }
  }

  return { powerUpOutcomes, scoreDeltas };
}
