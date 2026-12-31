import { describe, expect, it } from 'vitest';
import {
  calculateSpeedBonus,
  calculateStreakBonus,
  computeFamilyAwards,
  getRerollCost,
  gradeAnswer,
  gradePlayerVoteRound,
  isOpenAnswerAutoMatch,
  levenshteinDistance,
  normalizeText,
  resolveQuestionPowerUps,
} from '../../shared/scoring.js';
import {
  DEFAULT_QUIZ_SETTINGS,
  type GradedAnswerRecord,
  type Player,
  type Question,
  type QuizSettings,
} from '../../shared/types.js';

const settingsSpeedOn: QuizSettings = {
  ...DEFAULT_QUIZ_SETTINGS,
  speedBonusEnabled: true,
  wordCloudBonusPoints: 250,
};

const settingsSpeedOff: QuizSettings = {
  ...DEFAULT_QUIZ_SETTINGS,
  speedBonusEnabled: false,
  wordCloudBonusPoints: 250,
};

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p1',
    name: 'Speler',
    avatar: { kind: 'preset', value: '🎅' },
    score: 0,
    previousRank: null,
    rank: 1,
    streak: 0,
    maxStreak: 0,
    rerollsLeft: 3,
    connected: true,
    totalAnswerTimeMs: 0,
    correctCount: 0,
    rerollsUsed: 0,
    sliderPrecisionSum: 0,
    sliderCount: 0,
    ...overrides,
  };
}

describe('scoring utilities', () => {
  it('calculates speed bonus linearly when enabled and 0 when disabled', () => {
    expect(calculateSpeedBonus(0, 20000, 300, true)).toBe(300);
    expect(calculateSpeedBonus(10000, 20000, 300, true)).toBe(150);
    expect(calculateSpeedBonus(20000, 20000, 300, true)).toBe(0);
    expect(calculateSpeedBonus(5000, 20000, 300, false)).toBe(0);
  });

  it('calculates streak bonus: 3 -> +100, 4+ -> +200', () => {
    expect(calculateStreakBonus(0)).toBe(0);
    expect(calculateStreakBonus(1)).toBe(0);
    expect(calculateStreakBonus(2)).toBe(0);
    expect(calculateStreakBonus(3)).toBe(100);
    expect(calculateStreakBonus(4)).toBe(200);
    expect(calculateStreakBonus(7)).toBe(200);
  });

  it('computes escalating reroll costs: 1, 2, 3', () => {
    expect(getRerollCost(0)).toBe(1);
    expect(getRerollCost(1)).toBe(2);
    expect(getRerollCost(2)).toBe(3);
  });

  it('normalizes diacritics and computes Levenshtein distance', () => {
    expect(normalizeText('  Crème Brûlée!  ')).toBe('creme brulee');
    expect(normalizeText('Noël')).toBe('noel');
    expect(levenshteinDistance('scrooge', 'scroge')).toBe(1);
    expect(isOpenAnswerAutoMatch('Crème Brûlée', ['creme brulee'])).toBe(true);
    expect(isOpenAnswerAutoMatch('Ebenezer Scroooge', ['Ebenezer Scrooge'])).toBe(true);
    expect(isOpenAnswerAutoMatch('Scroge', ['Scrooge'])).toBe(true);
    expect(isOpenAnswerAutoMatch('Rudolph', ['Rudolp'])).toBe(true);
    expect(isOpenAnswerAutoMatch('Kerstman', ['Paashaas'])).toBe(false);
  });
});

describe('gradeAnswer across all 8 QuestionTypes', () => {
  it('1. multiple_choice: awards base + speed bonus when enabled, base only when disabled', () => {
    const q: Question = {
      id: 'q-mc',
      type: 'multiple_choice',
      prompt: 'Welk land?',
      options: [
        { id: 'a', text: 'Zweden' },
        { id: 'b', text: 'Noorwegen' },
      ],
      correctOptionIds: ['b'],
      timeLimitSec: 20,
      basePoints: 1000,
    };

    const fastCorrect = gradeAnswer(q, { optionId: 'b' }, 0, settingsSpeedOn);
    expect(fastCorrect.isCorrect).toBe(true);
    expect(fastCorrect.pointsAwarded).toBe(1000);

    const halfTimeCorrect = gradeAnswer(q, { optionId: 'b' }, 10000, settingsSpeedOn);
    expect(halfTimeCorrect.isCorrect).toBe(true);
    expect(halfTimeCorrect.pointsAwarded).toBe(850);

    const noSpeed = gradeAnswer(q, { optionId: 'b' }, 0, settingsSpeedOff);
    expect(noSpeed.isCorrect).toBe(true);
    expect(noSpeed.pointsAwarded).toBe(700);

    const wrong = gradeAnswer(q, { optionId: 'a' }, 1000, settingsSpeedOn);
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.pointsAwarded).toBe(0);
  });

  it('2. multi_select: full points on exact match, partial credit, and penalty for wrong selections', () => {
    const q: Question = {
      id: 'q-ms',
      type: 'multi_select',
      prompt: 'Rendieren?',
      options: [
        { id: 'a', text: 'Dasher' },
        { id: 'b', text: 'Olaf' },
        { id: 'c', text: 'Comet' },
        { id: 'd', text: 'Blitzen' },
      ],
      correctOptionIds: ['a', 'c', 'd'],
      timeLimitSec: 20,
      basePoints: 1000,
    };

    const exact = gradeAnswer(q, { optionIds: ['a', 'c', 'd'] }, 0, settingsSpeedOff);
    expect(exact.isCorrect).toBe(true);
    expect(exact.pointsAwarded).toBe(700);

    // 2 right, 0 wrong -> 2/3 of 700 = 467
    const partialClean = gradeAnswer(q, { optionIds: ['a', 'c'] }, 0, settingsSpeedOff);
    expect(partialClean.isCorrect).toBe(false);
    expect(partialClean.pointsAwarded).toBe(Math.round((2 / 3) * 700));

    // 2 right, 1 wrong -> (2 - 1)/3 = 1/3 of 700 = 233 (penalty applied)
    const partialWithWrong = gradeAnswer(
      q,
      { optionIds: ['a', 'c', 'b'] },
      0,
      settingsSpeedOff
    );
    expect(partialWithWrong.isCorrect).toBe(false);
    expect(partialWithWrong.pointsAwarded).toBe(Math.round((1 / 3) * 700));
    expect(partialWithWrong.pointsAwarded).toBeLessThan(partialClean.pointsAwarded);

    // 1 right, 1 wrong -> (1 - 1)/3 = 0
    const cancelledOut = gradeAnswer(q, { optionIds: ['a', 'b'] }, 0, settingsSpeedOff);
    expect(cancelledOut.isCorrect).toBe(false);
    expect(cancelledOut.pointsAwarded).toBe(0);
  });

  it('3. true_false: supports booleanValue and optionId', () => {
    const q: Question = {
      id: 'q-tf',
      type: 'true_false',
      prompt: 'Jingle Bells voor Thanksgiving?',
      options: [
        { id: 'true', text: 'Waar' },
        { id: 'false', text: 'Niet waar' },
      ],
      correctOptionIds: ['true'],
      timeLimitSec: 20,
      basePoints: 1000,
    };

    expect(gradeAnswer(q, { booleanValue: true }, 0, settingsSpeedOn)).toMatchObject({
      isCorrect: true,
      pointsAwarded: 1000,
    });
    expect(gradeAnswer(q, { booleanValue: false }, 0, settingsSpeedOn)).toMatchObject({
      isCorrect: false,
      pointsAwarded: 0,
    });
    expect(gradeAnswer(q, { optionId: 'true' }, 0, settingsSpeedOff)).toMatchObject({
      isCorrect: true,
      pointsAwarded: 700,
    });
  });

  it('4. open_text: diacritics, Levenshtein typos, and needsReview flag', () => {
    const q: Question = {
      id: 'q-open',
      type: 'open_text',
      prompt: 'Welk dessert?',
      acceptedAnswers: ['Crème Brûlée', 'Ebenezer Scrooge'],
      timeLimitSec: 20,
      basePoints: 1000,
    };

    const diacriticMatch = gradeAnswer(
      q,
      { text: 'creme brulee' },
      0,
      settingsSpeedOn
    );
    expect(diacriticMatch.isCorrect).toBe(true);
    expect(diacriticMatch.autoMatched).toBe(true);
    expect(diacriticMatch.needsReview).toBe(true);
    expect(diacriticMatch.pointsAwarded).toBe(1000);

    const typoMatch = gradeAnswer(
      q,
      { text: 'Ebenezer Scroooge' },
      0,
      settingsSpeedOff
    );
    expect(typoMatch.isCorrect).toBe(true);
    expect(typoMatch.autoMatched).toBe(true);
    expect(typoMatch.pointsAwarded).toBe(700);

    const miss = gradeAnswer(q, { text: 'Tiramisu' }, 0, settingsSpeedOn);
    expect(miss.isCorrect).toBe(false);
    expect(miss.autoMatched).toBe(false);
    expect(miss.pointsAwarded).toBe(0);
    expect(miss.needsReview).toBe(true);
  });

  it('5. slider: distance-based scoring & precisionScore', () => {
    const q: Question = {
      id: 'q-slider',
      type: 'slider',
      prompt: 'Jaar eerste kerstkaart?',
      sliderConfig: {
        min: 1800,
        max: 1900,
        step: 1,
        correctValue: 1843,
        tolerance: 10,
      },
      timeLimitSec: 25,
      basePoints: 1000,
    };

    const exact = gradeAnswer(q, { numberValue: 1843 }, 5000, settingsSpeedOn);
    expect(exact.isCorrect).toBe(true);
    expect(exact.pointsAwarded).toBe(1000);
    expect(exact.precisionScore).toBe(1);

    // Within tolerance (diff=5, closeness=0.5 -> 0.5 + 0.5*0.5 = 0.75 -> 750)
    const withinTol = gradeAnswer(q, { numberValue: 1848 }, 5000, settingsSpeedOn);
    expect(withinTol.isCorrect).toBe(true);
    expect(withinTol.pointsAwarded).toBe(750);
    expect(withinTol.precisionScore).toBeCloseTo(0.95, 5);

    // Between tolerance and 2*tolerance (diff=15 -> nearRatio=0.5 -> 0.4*0.5*1000 = 200)
    const near = gradeAnswer(q, { numberValue: 1858 }, 5000, settingsSpeedOn);
    expect(near.isCorrect).toBe(false);
    expect(near.pointsAwarded).toBe(200);

    // Far away (diff=40 > 2*10)
    const far = gradeAnswer(q, { numberValue: 1883 }, 5000, settingsSpeedOn);
    expect(far.isCorrect).toBe(false);
    expect(far.pointsAwarded).toBe(0);
  });

  it('6. ranking: partial credit + speed bonus when >= 50% positions match', () => {
    const q: Question = {
      id: 'q-rank',
      type: 'ranking',
      prompt: 'Oud naar nieuw',
      rankingItems: [
        { id: 'r1', text: '1946' },
        { id: 'r2', text: '1990' },
        { id: 'r3', text: '2003' },
        { id: 'r4', text: '2019' },
      ],
      correctOptionIds: ['r1', 'r2', 'r3', 'r4'],
      timeLimitSec: 20,
      basePoints: 1000,
    };

    const perfectFast = gradeAnswer(
      q,
      { orderedIds: ['r1', 'r2', 'r3', 'r4'] },
      0,
      settingsSpeedOn
    );
    expect(perfectFast.isCorrect).toBe(true);
    expect(perfectFast.pointsAwarded).toBe(1000);

    // 2 of 4 positions right (fraction 0.5 >= 0.5) -> 350 + 300 speed bonus = 650
    const halfRightFast = gradeAnswer(
      q,
      { orderedIds: ['r1', 'r2', 'r4', 'r3'] },
      0,
      settingsSpeedOn
    );
    expect(halfRightFast.isCorrect).toBe(false);
    expect(halfRightFast.pointsAwarded).toBe(650);

    // 2 of 4 positions right with speed bonus off -> 350
    const halfRightNoSpeed = gradeAnswer(
      q,
      { orderedIds: ['r1', 'r2', 'r4', 'r3'] },
      0,
      settingsSpeedOff
    );
    expect(halfRightNoSpeed.pointsAwarded).toBe(350);

    // 1 of 4 right (fraction 0.25 < 0.5) -> no speed bonus -> 175
    const oneRightFast = gradeAnswer(
      q,
      { orderedIds: ['r1', 'r4', 'r2', 'r3'] },
      0,
      settingsSpeedOn
    );
    expect(oneRightFast.isCorrect).toBe(false);
    expect(oneRightFast.pointsAwarded).toBe(175);
  });

  it('7. pin_image: Euclidean distance in normalized 0..1 coordinates', () => {
    const q: Question = {
      id: 'q-pin',
      type: 'pin_image',
      prompt: 'Waar is Rovaniemi?',
      pinConfig: { targetX: 0.5, targetY: 0.5, radius: 0.1 },
      timeLimitSec: 30,
      basePoints: 1000,
    };

    const bullseye = gradeAnswer(
      q,
      { pin: { x: 0.5, y: 0.5 } },
      1000,
      settingsSpeedOn
    );
    expect(bullseye.isCorrect).toBe(true);
    expect(bullseye.pointsAwarded).toBe(1000);
    expect(bullseye.precisionScore).toBe(1);

    // Euclidean distance = hypot(0.03, 0.04) = 0.05 <= 0.1
    // closeness = 1 - 0.05/0.1 = 0.5 -> 0.6 + 0.4*0.5 = 0.8 -> 800 pts
    const inside = gradeAnswer(
      q,
      { pin: { x: 0.53, y: 0.54 } },
      1000,
      settingsSpeedOn
    );
    expect(inside.isCorrect).toBe(true);
    expect(inside.pointsAwarded).toBe(800);

    // Distance = 0.175 (<= 0.25) -> near credit
    const near = gradeAnswer(
      q,
      { pin: { x: 0.675, y: 0.5 } },
      1000,
      settingsSpeedOn
    );
    expect(near.isCorrect).toBe(false);
    expect(near.pointsAwarded).toBe(250);

    // Far away (dist = 0.5 > 0.25)
    const far = gradeAnswer(
      q,
      { pin: { x: 0.0, y: 0.5 } },
      1000,
      settingsSpeedOn
    );
    expect(far.isCorrect).toBe(false);
    expect(far.pointsAwarded).toBe(0);
  });

  it('8. word_cloud: awards participation bonus when non-empty and neutral isCorrect=null', () => {
    const q: Question = {
      id: 'q-wc',
      type: 'word_cloud',
      prompt: 'Kerstwoord?',
      timeLimitSec: 25,
      basePoints: 250,
    };

    const valid = gradeAnswer(q, { text: 'Glühwein' }, 4000, settingsSpeedOn);
    expect(valid.isCorrect).toBeNull();
    expect(valid.pointsAwarded).toBe(250);

    const empty = gradeAnswer(q, { text: '   ' }, 4000, settingsSpeedOn);
    expect(empty.isCorrect).toBeNull();
    expect(empty.pointsAwarded).toBe(0);
  });
});

describe('computeFamilyAwards & De Grootste Verliezer', () => {
  it('computes all family awards and identifies lastPlacePlayer (De Grootste Verliezer)', () => {
    const pFast = makePlayer({
      id: 'fast',
      name: 'Opa Piet',
      score: 3200,
      correctCount: 4,
      totalAnswerTimeMs: 4000,
      maxStreak: 2,
      rerollsUsed: 0,
      sliderPrecisionSum: 0.7,
      sliderCount: 1,
    });
    const pStreak = makePlayer({
      id: 'streak',
      name: 'Tante Truus',
      score: 4100,
      correctCount: 5,
      totalAnswerTimeMs: 15000,
      maxStreak: 4,
      rerollsUsed: 1,
      sliderPrecisionSum: 0.98,
      sliderCount: 1,
    });
    const pLast = makePlayer({
      id: 'last',
      name: 'Neef Bram',
      score: 400,
      correctCount: 1,
      totalAnswerTimeMs: 9000,
      maxStreak: 1,
      rerollsUsed: 3,
      sliderPrecisionSum: 0.2,
      sliderCount: 1,
    });

    const { awards, lastPlacePlayer } = computeFamilyAwards([
      pFast,
      pStreak,
      pLast,
    ]);

    expect(lastPlacePlayer?.id).toBe('last');
    expect(awards.find((a) => a.id === 'speed_demon')?.winnerPlayerId).toBe('fast');
    expect(awards.find((a) => a.id === 'streak_king')?.winnerPlayerId).toBe('streak');
    expect(awards.find((a) => a.id === 'chaos_elf')?.winnerPlayerId).toBe('last');
    expect(awards.find((a) => a.id === 'precision_reindeer')?.winnerPlayerId).toBe('streak');
    expect(awards.find((a) => a.id === 'christmas_genius')?.winnerPlayerId).toBe('streak');

    const redLantern = awards.find((a) => a.id === 'red_lantern');
    expect(redLantern).toBeDefined();
    expect(redLantern?.title).toBe('De Grootste Verliezer');
    expect(redLantern?.winnerPlayerId).toBe('last');
  });

  it('handles empty player list cleanly', () => {
    const res = computeFamilyAwards([]);
    expect(res.awards).toEqual([]);
    expect(res.lastPlacePlayer).toBeNull();
  });
});

describe('gradePlayerVoteRound (player_vote & player_ranking)', () => {
  const players = [
    makePlayer({ id: 'p1', name: 'Anna' }),
    makePlayer({ id: 'p2', name: 'Bram' }),
    makePlayer({ id: 'p3', name: 'Carla' }),
    makePlayer({ id: 'p4', name: 'Daan' }),
  ];

  it('player_vote consensus awards voters on top winner(s), including ties', () => {
    const q: Question = {
      id: 'q-pv',
      type: 'player_vote',
      prompt: 'Wie pleegt een bankoverval?',
      playerVoteConfig: { scoringMode: 'consensus', allowSelfVote: false },
      timeLimitSec: 30,
      basePoints: 1000,
    };

    const res = gradePlayerVoteRound(
      q,
      [
        { playerId: 'p1', payload: { votedPlayerId: 'p2' }, elapsedMs: 0 },
        { playerId: 'p3', payload: { votedPlayerId: 'p2' }, elapsedMs: 15000 },
        { playerId: 'p2', payload: { votedPlayerId: 'p4' }, elapsedMs: 0 },
      ],
      players,
      settingsSpeedOn
    );

    expect(res.winnerIds).toEqual(['p2']);
    expect(res.ranking[0].playerId).toBe('p2');
    expect(res.ranking[0].points).toBe(2);
    expect(res.gradedByPlayerId.get('p1')).toMatchObject({ isCorrect: true, pointsAwarded: 1000 });
    expect(res.gradedByPlayerId.get('p3')).toMatchObject({ isCorrect: true, pointsAwarded: 850 });
    expect(res.gradedByPlayerId.get('p2')).toMatchObject({ isCorrect: false, pointsAwarded: 0 });
  });

  it('player_vote supports fun_only and winner_gets_points modes', () => {
    const qFun: Question = {
      id: 'q-pv-fun',
      type: 'player_vote',
      prompt: 'Wie is grappigst?',
      playerVoteConfig: { scoringMode: 'fun_only', allowSelfVote: false },
      timeLimitSec: 30,
      basePoints: 1000,
    };
    const funRes = gradePlayerVoteRound(
      qFun,
      [
        { playerId: 'p1', payload: { votedPlayerId: 'p3' }, elapsedMs: 1000 },
        { playerId: 'p2', payload: { votedPlayerId: 'p3' }, elapsedMs: 1000 },
      ],
      players,
      settingsSpeedOn
    );
    expect(funRes.gradedByPlayerId.get('p1')).toMatchObject({ isCorrect: null, pointsAwarded: 0 });
    expect(funRes.winnerBonusByPlayerId.size).toBe(0);

    const qWinner: Question = {
      ...qFun,
      id: 'q-pv-win',
      playerVoteConfig: { scoringMode: 'winner_gets_points', allowSelfVote: false },
    };
    const winRes = gradePlayerVoteRound(
      qWinner,
      [
        { playerId: 'p1', payload: { votedPlayerId: 'p3' }, elapsedMs: 1000 },
        { playerId: 'p2', payload: { votedPlayerId: 'p3' }, elapsedMs: 1000 },
      ],
      players,
      settingsSpeedOn
    );
    expect(winRes.winnerBonusByPlayerId.get('p3')).toBe(700);
    expect(winRes.gradedByPlayerId.get('p1')).toMatchObject({ isCorrect: null, pointsAwarded: 0 });
  });

  it('player_ranking computes weighted 3/2/1 ranking and scores consensus against group Top-3', () => {
    const q: Question = {
      id: 'q-pr',
      type: 'player_ranking',
      prompt: 'Top 3 slimste?',
      playerVoteConfig: { scoringMode: 'consensus', allowSelfVote: false },
      timeLimitSec: 30,
      basePoints: 1000,
    };

    // Group votes: p3 gets 3+3+3=9, p2 gets 2+2+3=7, p4 gets 1+2+2=5, p1 gets 1+1+1=3
    // Group Top 3: #1 p3 (9), #2 p2 (7), #3 p4 (5)
    const res = gradePlayerVoteRound(
      q,
      [
        { playerId: 'p1', payload: { rankedPlayerIds: ['p3', 'p2', 'p4'] }, elapsedMs: 0 },
        { playerId: 'p4', payload: { rankedPlayerIds: ['p3', 'p2', 'p1'] }, elapsedMs: 0 },
        { playerId: 'p2', payload: { rankedPlayerIds: ['p3', 'p4', 'p1'] }, elapsedMs: 0 },
        { playerId: 'p3', payload: { rankedPlayerIds: ['p2', 'p4', 'p1'] }, elapsedMs: 0 },
      ],
      players,
      settingsSpeedOff
    );

    expect(res.ranking.map((r) => r.playerId)).toEqual(['p3', 'p2', 'p4', 'p1']);
    expect(res.ranking[0].points).toBe(9);
    expect(res.gradedByPlayerId.get('p1')).toMatchObject({ isCorrect: true, pointsAwarded: 700 });
  });

  it('gift_swap uses mutable points map and ignores duplicate mutual swaps', () => {
    const playerMap = new Map<string, Player>(players.map((p) => [p.id, p]));
    const graded = new Map<string, GradedAnswerRecord>([
      ['p1', { playerId: 'p1', playerName: 'Anna', playerAvatar: players[0].avatar, payload: {}, elapsedMs: 1000, isCorrect: true, pointsAwarded: 1000, streakCount: 1, streakBonus: 0 }],
      ['p2', { playerId: 'p2', playerName: 'Bram', playerAvatar: players[1].avatar, payload: {}, elapsedMs: 2000, isCorrect: false, pointsAwarded: 0, streakCount: 0, streakBonus: 0 }],
      ['p3', { playerId: 'p3', playerName: 'Claire', playerAvatar: players[2].avatar, payload: {}, elapsedMs: 2500, isCorrect: true, pointsAwarded: 500, streakCount: 1, streakBonus: 0 }],
    ]);

    // p2 swaps with p1 (p2 gets 1000, p1 gets 0); p1's mutual swap back with p2 is ignored;
    // then p3 swaps with p1 (who now has 0!) -> p3 gets 0 (-500), p1 gets 500 (+500).
    const { scoreDeltas, powerUpOutcomes } = resolveQuestionPowerUps({
      question: {
        id: 'q-swap',
        type: 'multiple_choice',
        prompt: 'Swap test',
        timeLimitSec: 20,
        basePoints: 1000,
      },
      usages: [
        { playerId: 'p2', powerUpId: 'gift_swap', targetPlayerId: 'p1' },
        { playerId: 'p1', powerUpId: 'gift_swap', targetPlayerId: 'p2' },
        { playerId: 'p3', powerUpId: 'gift_swap', targetPlayerId: 'p1' },
      ],
      players: playerMap,
      gradedAnswers: graded,
    });

    expect(powerUpOutcomes).toHaveLength(2);
    expect(scoreDeltas.get('p2')).toBe(1000);
    expect(scoreDeltas.get('p1')).toBe(-500);
    expect(scoreDeltas.get('p3')).toBe(-500);
  });
});
