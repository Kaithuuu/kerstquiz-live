import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameManager } from '../src/gameManager.js';
import type { Question, QuizData } from '../../shared/types.js';

function makeTestQuiz(overrides: Partial<QuizData> = {}): QuizData {
  const q1: Question = {
    id: 'q1',
    type: 'multiple_choice',
    prompt: 'Vraag 1 MC',
    category: 'Tradities',
    options: [
      { id: 'a', text: 'Optie A' },
      { id: 'b', text: 'Optie B' },
    ],
    correctOptionIds: ['b'],
    timeLimitSec: 20,
    basePoints: 1000,
  };

  const q2: Question = {
    id: 'q2',
    type: 'open_text',
    prompt: 'Vraag 2 Open',
    category: 'Literatuur',
    acceptedAnswers: ['Scrooge'],
    timeLimitSec: 20,
    basePoints: 1000,
  };

  const q3: Question = {
    id: 'q3',
    type: 'slider',
    prompt: 'Vraag 3 Slider',
    category: 'Historie',
    sliderConfig: {
      min: 1800,
      max: 1950,
      step: 1,
      correctValue: 1843,
      tolerance: 10,
    },
    timeLimitSec: 25,
    basePoints: 1000,
  };

  const q4: Question = {
    id: 'q4',
    type: 'pin_image',
    prompt: 'Vraag 4 Pin',
    category: 'Geografie',
    pinConfig: { targetX: 0.68, targetY: 0.24, radius: 0.09 },
    media: { imageUrl: '/assets/kerst-wereldkaart.svg' },
    timeLimitSec: 30,
    basePoints: 1000,
  };

  return {
    id: 'test-quiz',
    title: 'Test KerstQuiz',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    settings: {
      defaultRerolls: 3,
      leaderboardInterval: 3,
      speedBonusEnabled: true,
      wordCloudBonusPoints: 250,
    },
    rounds: [
      {
        id: 'r1',
        title: 'Ronde 1',
        questions: [q1, q2, q3, q4],
      },
    ],
    rerollPool: {
      Films: [
        {
          id: 'rr-films-1',
          type: 'multiple_choice',
          prompt: 'Film reroll 1',
          options: [
            { id: 'a', text: 'Chicago' },
            { id: 'b', text: 'New York' },
          ],
          correctOptionIds: ['b'],
          timeLimitSec: 20,
          basePoints: 1000,
        },
        {
          id: 'rr-films-2',
          type: 'slider',
          prompt: 'Film reroll 2 slider',
          sliderConfig: {
            min: 1980,
            max: 2020,
            step: 1,
            correctValue: 1990,
            tolerance: 3,
          },
          timeLimitSec: 20,
          basePoints: 1000,
        },
      ],
      Diner: [
        {
          id: 'rr-diner-1',
          type: 'open_text',
          prompt: 'Diner reroll 1',
          acceptedAnswers: ['Panettone'],
          timeLimitSec: 20,
          basePoints: 1000,
        },
      ],
      Wereld: [
        {
          id: 'rr-wereld-1',
          type: 'pin_image',
          prompt: 'Wereld reroll 1',
          pinConfig: { targetX: 0.25, targetY: 0.75, radius: 0.1 },
          timeLimitSec: 20,
          basePoints: 1000,
        },
      ],
    },
    ...overrides,
  };
}

describe('GameManager rerolls, leaderboardInterval, and anti-cheat', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('grants default 3 rerolls and updates defaultRerolls in LOBBY', () => {
    const gm = new GameManager(makeTestQuiz());
    const { player: p1 } = gm.joinPlayer({
      name: 'Oma Nel',
      avatar: { kind: 'preset', value: '🤶' },
    });
    expect(p1.rerollsLeft).toBe(3);

    gm.updateSettings({ defaultRerolls: 5 });
    const lobbyState = gm.getPublicState();
    expect(lobbyState.settings.defaultRerolls).toBe(5);
    expect(lobbyState.players[0].rerollsLeft).toBe(5);

    const { player: p2 } = gm.joinPlayer({
      name: 'Oom Jan',
      avatar: { kind: 'preset', value: '🎅' },
    });
    expect(p2.rerollsLeft).toBe(5);

    gm.dispose();
  });

  it('adjusts rerolls live (+1 / -1) and clamps at 0', () => {
    const emitted: Array<{ playerId: string; event: string }> = [];
    const gm = new GameManager(makeTestQuiz(), {
      onEmitToPlayer: (playerId, event) => {
        emitted.push({ playerId, event });
      },
    });
    const { player } = gm.joinPlayer({
      name: 'Tante Truus',
      avatar: { kind: 'preset', value: '🎄' },
    });

    gm.adjustRerolls(player.id, 1);
    expect(gm.getPublicState().players[0].rerollsLeft).toBe(4);

    gm.adjustRerolls(player.id, -2);
    expect(gm.getPublicState().players[0].rerollsLeft).toBe(2);

    gm.adjustRerolls(player.id, -99);
    expect(gm.getPublicState().players[0].rerollsLeft).toBe(0);
    expect(emitted.some((e) => e.playerId === player.id && e.event === 'game:toast')).toBe(
      true
    );

    gm.dispose();
  });

  it('enforces escalating reroll cost (1 -> 2 -> 3) and rejects insufficient rerolls', () => {
    const gm = new GameManager(makeTestQuiz());
    const { player: rich } = gm.joinPlayer({
      name: 'Rijke Neef',
      avatar: { kind: 'preset', value: '🦌' },
    });
    const { player: poor } = gm.joinPlayer({
      name: 'Arme Nicht',
      avatar: { kind: 'preset', value: '⛄' },
    });

    gm.adjustRerolls(rich.id, 3); // 6 rerolls
    gm.adjustRerolls(poor.id, -2); // 1 reroll

    gm.startGame();
    gm.startQuestion();

    // 1st reroll on slot costs 1
    expect(gm.getPublicState().nextRerollCost).toBe(1);
    const r1 = gm.triggerReroll(rich.id);
    expect(r1.costPaid).toBe(1);
    expect(gm.getPublicState().players.find((p) => p.id === rich.id)?.rerollsLeft).toBe(5);
    gm.pickRerollCategory(rich.id, 'Films');

    // 2nd reroll on same slot costs 2; poor only has 1 left -> rejected
    expect(gm.getPublicState().nextRerollCost).toBe(2);
    expect(() => gm.triggerReroll(poor.id)).toThrow(/niet genoeg dobbelstenen/);

    // rich pays 2 (5 -> 3 left)
    const r2 = gm.triggerReroll(rich.id);
    expect(r2.costPaid).toBe(2);
    expect(gm.getPublicState().players.find((p) => p.id === rich.id)?.rerollsLeft).toBe(3);
    gm.pickRerollCategory(rich.id, 'Diner');

    // 3rd reroll on same slot costs 3 (3 -> 0 left)
    expect(gm.getPublicState().nextRerollCost).toBe(3);
    const r3 = gm.triggerReroll(rich.id);
    expect(r3.costPaid).toBe(3);
    expect(gm.getPublicState().players.find((p) => p.id === rich.id)?.rerollsLeft).toBe(0);
    gm.pickRerollCategory(rich.id, 'Wereld');

    gm.dispose();
  });

  it('prevents concurrent/simultaneous rerolls via atomic lock and phase check', () => {
    let reentrantError: string | null = null;
    let gm: GameManager;
    let p2Id = '';

    gm = new GameManager(makeTestQuiz(), {
      onStateChange: () => {
        // Attempt a simultaneous re-entrant trigger while rerollLock is held
        if (p2Id && !reentrantError) {
          try {
            gm.triggerReroll(p2Id);
          } catch (err) {
            reentrantError = err instanceof Error ? err.message : String(err);
          }
        }
      },
    });

    const { player: p1 } = gm.joinPlayer({
      name: 'Speler 1',
      avatar: { kind: 'preset', value: '🎅' },
    });
    const { player: p2 } = gm.joinPlayer({
      name: 'Speler 2',
      avatar: { kind: 'preset', value: '🤶' },
    });

    gm.startGame();
    gm.startQuestion();
    p2Id = p2.id;

    gm.triggerReroll(p1.id);
    expect(reentrantError).toMatch(/kiest al een andere vraag|actieve vraag/i);
    // Second player also rejected immediately afterwards while in REROLL_PICKING
    expect(() => gm.triggerReroll(p2.id)).toThrow(/actieve vraag/);

    gm.dispose();
  });

  it('draws unique unused questions from rerollPool and auto-picks on 15s timeout', () => {
    vi.useFakeTimers();
    const gm = new GameManager(makeTestQuiz());
    const { player } = gm.joinPlayer({
      name: 'Kerstman',
      avatar: { kind: 'preset', value: '🎅' },
    });

    gm.startGame();
    gm.startQuestion();

    // First reroll -> manual pick from Films -> gets rr-films-1
    gm.triggerReroll(player.id);
    const firstPick = gm.pickRerollCategory(player.id, 'Films');
    expect(firstPick.question.id).toBe('rr-films-1');

    // Second reroll -> manual pick from Films -> gets rr-films-2 (unique unused)
    gm.triggerReroll(player.id);
    const secondPick = gm.pickRerollCategory(player.id, 'Films');
    expect(secondPick.question.id).toBe('rr-films-2');
    expect(secondPick.question.id).not.toBe(firstPick.question.id);

    // Move to next question slot and trigger reroll -> let 15s timeout auto-pick
    gm.endQuestion();
    gm.nextStep();
    gm.adjustRerolls(player.id, 3);
    gm.triggerReroll(player.id);
    expect(gm.getPublicState().phase).toBe('REROLL_PICKING');

    vi.advanceTimersByTime(15000);
    const afterTimeout = gm.getPublicState();
    expect(afterTimeout.phase).toBe('QUESTION_ACTIVE');
    expect(afterTimeout.question).not.toBeNull();
    expect(['rr-diner-1', 'rr-wereld-1']).toContain(afterTimeout.question?.id);

    gm.dispose();
  });

  it('respects leaderboardInterval (default 3, custom 1/2/0), does not double-count rerolls, and resets on manual showLeaderboard()', () => {
    // Default interval = 3: 4 questions in 1 round -> leaderboard after Q3
    const gm3 = new GameManager(makeTestQuiz());
    const { player: p3 } = gm3.joinPlayer({
      name: 'Speler',
      avatar: { kind: 'preset', value: '🎄' },
    });
    gm3.startGame();
    gm3.startQuestion(); // Q1

    // Reroll Q1 before finishing it -> must NOT double-count toward questionsSinceLeaderboard
    gm3.triggerReroll(p3.id);
    gm3.pickRerollCategory(p3.id, 'Films');
    gm3.endQuestion();
    expect(gm3.getHostState().questionsSinceLeaderboard).toBe(1);
    expect(gm3.getHostState().nextIsLeaderboard).toBe(false);
    gm3.nextStep(); // Q2
    expect(gm3.getPublicState().phase).toBe('QUESTION_ACTIVE');

    gm3.endQuestion();
    expect(gm3.getHostState().questionsSinceLeaderboard).toBe(2);
    expect(gm3.getHostState().nextIsLeaderboard).toBe(false);
    gm3.nextStep(); // Q3
    expect(gm3.getPublicState().phase).toBe('QUESTION_ACTIVE');

    gm3.endQuestion();
    expect(gm3.getHostState().questionsSinceLeaderboard).toBe(3);
    expect(gm3.getHostState().nextIsLeaderboard).toBe(true);
    gm3.nextStep(); // -> LEADERBOARD
    expect(gm3.getPublicState().phase).toBe('LEADERBOARD');
    expect(gm3.getHostState().questionsSinceLeaderboard).toBe(0);
    gm3.dispose();

    // Custom interval = 1: leaderboard after every question
    const gm1 = new GameManager(
      makeTestQuiz({
        settings: {
          defaultRerolls: 3,
          leaderboardInterval: 1,
          speedBonusEnabled: true,
        },
      })
    );
    gm1.startGame();
    gm1.startQuestion();
    gm1.endQuestion();
    expect(gm1.getHostState().nextIsLeaderboard).toBe(true);
    gm1.nextStep();
    expect(gm1.getPublicState().phase).toBe('LEADERBOARD');
    gm1.dispose();

    // Custom interval = 2 + manual showLeaderboard() resets counter
    const gm2 = new GameManager(
      makeTestQuiz({
        settings: {
          defaultRerolls: 3,
          leaderboardInterval: 2,
          speedBonusEnabled: true,
        },
      })
    );
    gm2.startGame();
    gm2.startQuestion(); // Q1
    gm2.endQuestion();
    expect(gm2.getHostState().questionsSinceLeaderboard).toBe(1);
    gm2.showLeaderboard(); // manual leaderboard resets counter
    expect(gm2.getPublicState().phase).toBe('LEADERBOARD');
    expect(gm2.getHostState().questionsSinceLeaderboard).toBe(0);
    gm2.nextStep(); // Q2
    gm2.endQuestion();
    expect(gm2.getHostState().questionsSinceLeaderboard).toBe(1);
    expect(gm2.getHostState().nextIsLeaderboard).toBe(false);
    gm2.nextStep(); // Q3
    gm2.endQuestion();
    expect(gm2.getHostState().questionsSinceLeaderboard).toBe(2);
    expect(gm2.getHostState().nextIsLeaderboard).toBe(true);
    gm2.nextStep();
    expect(gm2.getPublicState().phase).toBe('LEADERBOARD');
    gm2.dispose();

    // Custom interval = 0: never auto-shows mid-round, only round-end/manual
    const baseQuiz = makeTestQuiz({
      settings: {
        defaultRerolls: 3,
        leaderboardInterval: 0,
        speedBonusEnabled: true,
      },
    });
    const gm0 = new GameManager({
      ...baseQuiz,
      rounds: [
        { id: 'r1', title: 'Ronde 1', questions: baseQuiz.rounds[0].questions.slice(0, 3) },
        { id: 'r2', title: 'Ronde 2', questions: baseQuiz.rounds[0].questions.slice(3, 4) },
      ],
    });
    gm0.startGame();
    gm0.startQuestion(); // R1 Q1
    gm0.endQuestion();
    expect(gm0.getHostState().nextIsLeaderboard).toBe(false);
    gm0.nextStep(); // R1 Q2
    gm0.endQuestion();
    expect(gm0.getHostState().nextIsLeaderboard).toBe(false);
    gm0.nextStep(); // R1 Q3 (end of round 1 -> shows leaderboard before round 2)
    gm0.endQuestion();
    expect(gm0.getHostState().nextIsLeaderboard).toBe(true);
    gm0.nextStep();
    expect(gm0.getPublicState().phase).toBe('LEADERBOARD');
    gm0.dispose();
  });

  it('anti-cheat: getPublicState() omits secret answer fields during QUESTION_ACTIVE and REROLL_PICKING', () => {
    const gm = new GameManager(makeTestQuiz());
    const { player } = gm.joinPlayer({
      name: 'Spion',
      avatar: { kind: 'preset', value: '🕵️' },
    });

    gm.startGame();

    // Check all 4 question types (MC, open_text, slider, pin_image) in QUESTION_ACTIVE
    for (let i = 0; i < 4; i++) {
      gm.jumpToQuestion(0, i);
      const state = gm.getPublicState();
      expect(state.phase).toBe('QUESTION_ACTIVE');
      const q = state.question as unknown as Record<string, unknown>;
      expect(q).not.toBeNull();
      expect('correctOptionIds' in q).toBe(false);
      expect('acceptedAnswers' in q).toBe(false);
      if (q.sliderConfig && typeof q.sliderConfig === 'object') {
        expect('correctValue' in q.sliderConfig).toBe(false);
      }
      if (q.pinConfig && typeof q.pinConfig === 'object') {
        expect('targetX' in q.pinConfig).toBe(false);
        expect('targetY' in q.pinConfig).toBe(false);
      }
      expect(state.revealData).toBeNull();
      const serialized = JSON.stringify(state);
      expect(serialized).not.toContain('correctOptionIds');
      expect(serialized).not.toContain('acceptedAnswers');
      expect(serialized).not.toContain('correctValue');
      expect(serialized).not.toContain('targetX');
      expect(serialized).not.toContain('targetY');
    }

    // Also verify during REROLL_PICKING
    gm.jumpToQuestion(0, 3); // pin_image
    gm.triggerReroll(player.id);
    const rerollPublic = gm.getPublicState();
    expect(rerollPublic.phase).toBe('REROLL_PICKING');
    const serializedReroll = JSON.stringify(rerollPublic);
    expect(serializedReroll).not.toContain('correctOptionIds');
    expect(serializedReroll).not.toContain('acceptedAnswers');
    expect(serializedReroll).not.toContain('correctValue');
    expect(serializedReroll).not.toContain('targetX');
    expect(serializedReroll).not.toContain('targetY');

    gm.dispose();
  });

  it('auto-ends QUESTION_ACTIVE as soon as all players have answered (including spy_copy and kick)', () => {
    const gm = new GameManager(
      makeTestQuiz({
        settings: {
          defaultRerolls: 0,
          leaderboardInterval: 0,
          speedBonusEnabled: false,
          powerUpsEnabled: true,
          powerUpDraftMode: 'all_7',
        },
      })
    );
    const { player: p1 } = gm.joinPlayer({
      name: 'Anna',
      avatar: { kind: 'preset', value: '🎅' },
    });
    const { player: p2 } = gm.joinPlayer({
      name: 'Bram',
      avatar: { kind: 'preset', value: '🤶' },
    });

    gm.startGame();
    gm.pickRoundPowerUp(p2.id, 'spy_copy');
    gm.startQuestion(); // q1 (MC)

    // 1 of 2 answered -> stays active
    gm.submitAnswer(p1.id, 'q1', { optionId: 'b' });
    expect(gm.getPublicState().phase).toBe('QUESTION_ACTIVE');

    // 2nd player activates spy_copy -> all answered -> immediately QUESTION_REVEAL
    gm.activatePowerUp(p2.id, 'q1', p1.id);
    expect(gm.getPublicState().phase).toBe('QUESTION_REVEAL');

    // Next question (q2 open_text): both submit -> immediately QUESTION_GRADING
    gm.nextStep();
    expect(gm.getPublicState().phase).toBe('QUESTION_ACTIVE');
    gm.submitAnswer(p1.id, 'q2', { text: 'Scrooge' });
    expect(gm.getPublicState().phase).toBe('QUESTION_ACTIVE');
    gm.submitAnswer(p2.id, 'q2', { text: 'Scrooge' });
    expect(gm.getPublicState().phase).toBe('QUESTION_GRADING');

    // Finish grading -> next question (q3 slider): p1 answers, p2 gets kicked -> immediately QUESTION_REVEAL
    gm.finishGrading();
    gm.nextStep();
    expect(gm.getPublicState().phase).toBe('QUESTION_ACTIVE');
    gm.submitAnswer(p1.id, 'q3', { numberValue: 1843 });
    expect(gm.getPublicState().phase).toBe('QUESTION_ACTIVE');
    gm.kickPlayer(p2.id);
    expect(gm.getPublicState().phase).toBe('QUESTION_REVEAL');

    gm.dispose();
  });
});
