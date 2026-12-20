import { afterEach, describe, expect, it } from 'vitest';
import { GameManager } from '../src/gameManager.js';
import { buildFiftyFiftyHint } from '../../shared/scoring.js';
import {
  ALL_POWER_UPS,
  DEFAULT_QUIZ_SETTINGS,
  type PlayerPrivatePowerUpState,
  type PowerUpId,
  type Question,
  type QuizData,
} from '../../shared/types.js';

function makeMcQuestion(id: string, correctId = 'b'): Question {
  return {
    id,
    type: 'multiple_choice',
    category: 'Algemeen',
    prompt: `Vraag ${id}`,
    options: [
      { id: 'a', text: 'Optie A' },
      { id: 'b', text: 'Optie B' },
      { id: 'c', text: 'Optie C' },
      { id: 'd', text: 'Optie D' },
    ],
    correctOptionIds: [correctId],
    timeLimitSec: 30,
    basePoints: 1000,
  };
}

function makePowerUpQuiz(draftMode: 'draft_3' | 'all_7' = 'all_7'): QuizData {
  return {
    id: 'test-pu-quiz',
    title: 'Power-Up Test Quiz',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    settings: {
      ...DEFAULT_QUIZ_SETTINGS,
      defaultRerolls: 3,
      leaderboardInterval: 0,
      speedBonusEnabled: false,
      powerUpsEnabled: true,
      powerUpDraftMode: draftMode,
    },
    rounds: [
      {
        id: 'r1',
        title: 'Ronde 1',
        questions: [
          makeMcQuestion('r1-q1'),
          makeMcQuestion('r1-q2'),
          {
            id: 'r1-q3-vote',
            type: 'player_vote',
            prompt: 'Wie is het slimst?',
            playerVoteConfig: { scoringMode: 'consensus', allowSelfVote: false },
            timeLimitSec: 30,
            basePoints: 1000,
          },
        ],
      },
      {
        id: 'r2',
        title: 'Ronde 2',
        questions: [makeMcQuestion('r2-q1')],
      },
    ],
    rerollPool: {
      Reserve: [makeMcQuestion('rr-1')],
    },
  };
}

describe('GameManager strategic round power-ups & player voting', () => {
  let gm: GameManager | null = null;

  afterEach(() => {
    gm?.dispose();
    gm = null;
  });

  it('draft_3 offers 3 unique cards + random from all 7, stays secret in public state, auto-assigns if missed, and resets next round', () => {
    const emittedPowerUps = new Map<string, PlayerPrivatePowerUpState>();
    gm = new GameManager(makePowerUpQuiz('draft_3'), {
      onEmitToPlayer: (pid, ev, data) => {
        if (ev === 'player:powerup_state') {
          emittedPowerUps.set(pid, data as PlayerPrivatePowerUpState);
        }
      },
    });

    const p1 = gm.joinPlayer({ name: 'Anna', avatar: { kind: 'preset', value: 'santa' } }).player.id;
    const p2 = gm.joinPlayer({ name: 'Bram', avatar: { kind: 'preset', value: 'elf' } }).player.id;

    gm.startGame();

    const pu1 = emittedPowerUps.get(p1)!;
    expect(pu1.draftOptions).toHaveLength(3);
    expect(new Set(pu1.draftOptions).size).toBe(3);
    expect(pu1.chosenPowerUp).toBeNull();

    // Random pick picks from ALL 7 and marks wasRandomPick
    const picked = gm.pickRoundPowerUp(p1, 'random');
    expect(picked.wasRandomPick).toBe(true);
    expect(ALL_POWER_UPS.some((c) => c.id === picked.chosenPowerUp)).toBe(true);

    // Public state leaks nothing about which power-up Anna picked
    const pub = gm.getPublicState();
    const pubAnna = pub.players.find((p) => p.id === p1)!;
    expect(pubAnna.hasPickedRoundPowerUp).toBe(true);
    expect(JSON.stringify(pub)).not.toContain('"wasRandomPick"');

    // Start Q1: Bram didn't pick, so auto-assigned from his draftOptions
    gm.startQuestion();
    const pu2 = gm.getPlayerPowerUpState(p2)!;
    expect(pu2.chosenPowerUp).not.toBeNull();
    expect(pu2.draftOptions).toContain(pu2.chosenPowerUp);

    // Jump to round 2 resets draft cleanly
    gm.jumpToQuestion(1, 0);
    const pu1R2 = gm.getPlayerPowerUpState(p1)!;
    expect(pu1R2.roundIndex).toBe(1);
    expect(pu1R2.usedInRound).toBe(false);
  });

  it('supports double_or_nothing (2x on right, -300 clamped >= 0 on wrong) & reroll refund', () => {
    const toasts: string[] = [];
    gm = new GameManager(makePowerUpQuiz('all_7'), {
      onEmitToPlayer: (_pid, ev, data) => {
        if (ev === 'game:toast') {
          toasts.push((data as { message: string }).message);
        }
      },
    });

    const p1 = gm.joinPlayer({ name: 'Anna', avatar: { kind: 'preset', value: 'santa' } }).player.id;
    const p2 = gm.joinPlayer({ name: 'Bram', avatar: { kind: 'preset', value: 'elf' } }).player.id;

    gm.startGame();
    gm.pickRoundPowerUp(p1, 'double_or_nothing');
    gm.pickRoundPowerUp(p2, 'double_or_nothing');
    gm.startQuestion();

    gm.activatePowerUp(p1, 'r1-q1');
    // Reroll refunds Anna's power-up
    gm.triggerReroll(p2);
    expect(gm.getPlayerPowerUpState(p1)?.activeOnQuestionId).toBeNull();
    expect(gm.getPlayerPowerUpState(p1)?.usedInRound).toBe(false);
    expect(toasts.some((t) => t.includes('teruggegeven'))).toBe(true);

    // Pick replacement category and test double_or_nothing resolution
    gm.pickRerollCategory(p2, 'Reserve');
    gm.activatePowerUp(p1, 'rr-1');
    gm.activatePowerUp(p2, 'rr-1');

    gm.submitAnswer(p1, 'rr-1', { optionId: 'b' }); // 700 -> doubled to 1400
    gm.submitAnswer(p2, 'rr-1', { optionId: 'a' }); // wrong -> -300 clamped to 0
    gm.endQuestion();

    const state = gm.getPublicState();
    const anna = state.players.find((p) => p.id === p1)!;
    const bram = state.players.find((p) => p.id === p2)!;
    expect(anna.score).toBe(1400);
    expect(bram.score).toBe(0);
    expect(state.revealData?.powerUpOutcomes).toHaveLength(2);
  });

  it('resolves spy_copy, christmas_heist, gift_swap, grinch_bet, and christmas_ally accurately', () => {
    gm = new GameManager(makePowerUpQuiz('all_7'));
    const pSpy = gm.joinPlayer({ name: 'Spy', avatar: { kind: 'preset', value: 'santa' } }).player.id;
    const pHeist = gm.joinPlayer({ name: 'Heist', avatar: { kind: 'preset', value: 'elf' } }).player.id;
    const pSwap = gm.joinPlayer({ name: 'Swap', avatar: { kind: 'preset', value: 'star' } }).player.id;
    const pGrinch = gm.joinPlayer({ name: 'Grinch', avatar: { kind: 'preset', value: 'grinch' } }).player.id;
    const pAlly1 = gm.joinPlayer({ name: 'Ally1', avatar: { kind: 'preset', value: 'bell' } }).player.id;
    const pAlly2 = gm.joinPlayer({ name: 'Ally2', avatar: { kind: 'preset', value: 'tree' } }).player.id;

    gm.startGame();
    gm.pickRoundPowerUp(pSpy, 'spy_copy');
    gm.pickRoundPowerUp(pHeist, 'christmas_heist');
    gm.pickRoundPowerUp(pSwap, 'gift_swap');
    gm.pickRoundPowerUp(pGrinch, 'grinch_bet');
    gm.pickRoundPowerUp(pAlly1, 'christmas_ally');
    gm.pickRoundPowerUp(pAlly2, 'christmas_ally');

    gm.startQuestion();

    // Spy copies Heist (who answers right = 700)
    gm.activatePowerUp(pSpy, 'r1-q1', pHeist);
    expect(() => gm.submitAnswer(pSpy, 'r1-q1', { optionId: 'a' })).toThrow();

    // Heist targets Swap (Swap answers wrong = 0), so Heist steals 250 from Swap (if Swap had >0)
    // Wait: Swap swaps question points with Ally1 (who answers right = 700)!
    // Note: gift_swap swaps earned points on question -> Swap gets +700, Ally1 loses -700,
    // and Heist checks Swap's base isCorrect (false) -> steals 250 from Swap!
    gm.activatePowerUp(pHeist, 'r1-q1', pSwap);
    gm.activatePowerUp(pSwap, 'r1-q1', pAlly1);
    gm.activatePowerUp(pGrinch, 'r1-q1', pAlly2); // Grinch bets Ally2 is wrong, but Ally2 is right (+150 to Ally2!)
    gm.activatePowerUp(pAlly1, 'r1-q1', pAlly2); // Both right -> +350 each!

    gm.submitAnswer(pHeist, 'r1-q1', { optionId: 'b' }); // right (700)
    gm.submitAnswer(pSwap, 'r1-q1', { optionId: 'a' }); // wrong (0)
    gm.submitAnswer(pAlly1, 'r1-q1', { optionId: 'b' }); // right (700)
    gm.submitAnswer(pAlly2, 'r1-q1', { optionId: 'b' }); // right (700)

    gm.endQuestion();
    const state = gm.getPublicState();
    const byId = new Map(state.players.map((p) => [p.id, p]));

    expect(byId.get(pSpy)?.score).toBe(700); // copied Heist
    expect(byId.get(pHeist)?.score).toBe(700 + 250); // own 700 + stolen 250 from Swap
    expect(byId.get(pSwap)?.score).toBe(700 - 250); // swapped 700 from Ally1 minus 250 stolen
    expect(byId.get(pAlly1)?.score).toBe(0 + 350); // gave 700 to Swap, got +350 ally bonus
    expect(byId.get(pAlly2)?.score).toBe(700 + 150 + 350); // own 700 + 150 failed Grinch bet + 350 ally
    expect(byId.get(pGrinch)?.score).toBe(0);
  });

  it('builds 50/50 hints for MC, slider, open_text, and ranking', () => {
    const mcHint = buildFiftyFiftyHint(makeMcQuestion('mc1', 'c'));
    expect(mcHint?.eliminatedOptionIds).toHaveLength(2);
    expect(mcHint?.eliminatedOptionIds).not.toContain('c');

    const sliderHint = buildFiftyFiftyHint({
      id: 'sl1',
      type: 'slider',
      prompt: 'Jaar?',
      sliderConfig: { min: 1900, max: 2000, step: 1, correctValue: 1980, tolerance: 5 },
      timeLimitSec: 20,
      basePoints: 1000,
    });
    expect(sliderHint?.sliderRange?.min).toBeLessThanOrEqual(1980);
    expect(sliderHint?.sliderRange?.max).toBeGreaterThanOrEqual(1980);

    const openHint = buildFiftyFiftyHint({
      id: 'op1',
      type: 'open_text',
      prompt: 'Wie?',
      acceptedAnswers: ['Scrooge'],
      timeLimitSec: 20,
      basePoints: 1000,
    });
    expect(openHint?.openTextHint).toContain('"S"');

    const rankHint = buildFiftyFiftyHint({
      id: 'rk1',
      type: 'ranking',
      prompt: 'Volgorde',
      rankingItems: [
        { id: '1', text: 'Eerste' },
        { id: '2', text: 'Tweede' },
      ],
      correctOptionIds: ['1', '2'],
      timeLimitSec: 20,
      basePoints: 1000,
    });
    expect(rankHint?.revealedRankingFirstItem?.text).toBe('Eerste');
  });

  it('blocks self-voting on player_vote when allowSelfVote is false', () => {
    gm = new GameManager(makePowerUpQuiz('all_7'));
    const p1 = gm.joinPlayer({ name: 'Anna', avatar: { kind: 'preset', value: 'santa' } }).player.id;
    const p2 = gm.joinPlayer({ name: 'Bram', avatar: { kind: 'preset', value: 'elf' } }).player.id;

    gm.jumpToQuestion(0, 2); // player_vote question
    expect(() =>
      gm!.submitAnswer(p1, 'r1-q3-vote', { votedPlayerId: p1 })
    ).toThrow(/niet op jezelf/i);

    const res = gm.submitAnswer(p1, 'r1-q3-vote', { votedPlayerId: p2 });
    expect(res.accepted).toBe(true);
    gm.endQuestion();

    const state = gm.getPublicState();
    expect(state.revealData?.playerVoteWinnerIds).toEqual([p2]);
    expect(state.players.find((p) => p.id === p1)?.score).toBe(700);
  });
});
