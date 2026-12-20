import { describe, it, expect } from 'vitest';
import { GameManager } from '../src/gameManager.js';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from '../../shared/types.js';

function makeQuizWithMediaSlide(): QuizData {
  return {
    id: 'test-media-slide',
    title: 'Media Slide Test Quiz',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    settings: {
      ...DEFAULT_QUIZ_SETTINGS,
      leaderboardInterval: 3,
      powerUpsEnabled: true,
    },
    rounds: [
      {
        id: 'r1',
        title: 'Ronde 1',
        questions: [
          {
            id: 'q1',
            type: 'true_false',
            prompt: 'Vraag 1',
            options: [
              { id: 'true', text: 'Waar' },
              { id: 'false', text: 'Niet waar' },
            ],
            correctOptionIds: ['true'],
            timeLimitSec: 20,
            basePoints: 1000,
          },
          {
            id: 'slide-1',
            type: 'media_slide',
            prompt: 'Pauze video',
            explanation: 'Even een filmpje tussendoor',
            media: {
              videoUrl: '/uploads/demo.mp4',
              embedUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            },
            timeLimitSec: 0,
            basePoints: 0,
          },
          {
            id: 'q2',
            type: 'true_false',
            prompt: 'Vraag 2',
            options: [
              { id: 'true', text: 'Waar' },
              { id: 'false', text: 'Niet waar' },
            ],
            correctOptionIds: ['false'],
            timeLimitSec: 20,
            basePoints: 1000,
          },
        ],
      },
    ],
    rerollPool: {
      Algemeen: [
        {
          id: 'rr1',
          type: 'true_false',
          prompt: 'Reroll vraag',
          options: [
            { id: 'true', text: 'Waar' },
            { id: 'false', text: 'Niet waar' },
          ],
          correctOptionIds: ['true'],
          timeLimitSec: 20,
          basePoints: 1000,
        },
      ],
    },
  };
}

describe('media_slide flow', () => {
  it('shows media_slide without timer, blocks player/timer actions, and skips reveal/scoring', () => {
    const gm = new GameManager(makeQuizWithMediaSlide());
    const joined = gm.joinPlayer({
      name: 'Alice',
      avatar: { kind: 'preset', value: '🎅' },
    });
    const playerId = joined.player.id;

    gm.startGame(); // -> ROUND_INTRO
    gm.startQuestion(); // -> q1 QUESTION_ACTIVE
    gm.submitAnswer(playerId, 'q1', { booleanValue: true });
    // Auto-ended because all players answered -> QUESTION_REVEAL
    expect(gm.getPublicState().phase).toBe('QUESTION_REVEAL');
    const scoreAfterQ1 = gm.getPublicState().players[0].score;
    expect(scoreAfterQ1).toBeGreaterThan(0);
    expect(gm.getPublicState().players[0].streak).toBe(1);
    expect(gm.getHostState().questionsSinceLeaderboard).toBe(1);

    // Advance to media_slide
    gm.nextStep();
    const slideState = gm.getPublicState();
    expect(slideState.phase).toBe('QUESTION_ACTIVE');
    expect(slideState.question?.type).toBe('media_slide');
    expect(slideState.questionEndsAt).toBeNull();
    expect(slideState.question?.media?.videoUrl).toBe('/uploads/demo.mp4');
    expect(slideState.question?.media?.embedUrl).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(slideState.question?.explanation).toBe('Even een filmpje tussendoor');

    // Guarded actions throw
    expect(() => gm.submitAnswer(playerId, 'slide-1', { text: 'hi' })).toThrow();
    expect(() => gm.triggerReroll(playerId)).toThrow();
    expect(() => gm.activatePowerUp(playerId, 'slide-1')).toThrow();
    expect(() => gm.togglePause()).toThrow();
    expect(() => gm.extendTimer(15)).toThrow();

    // Host clicks Next -> skips QUESTION_REVEAL and starts q2 directly
    gm.nextStep();
    const q2State = gm.getPublicState();
    expect(q2State.phase).toBe('QUESTION_ACTIVE');
    expect(q2State.question?.id).toBe('q2');
    expect(q2State.players[0].score).toBe(scoreAfterQ1);
    expect(q2State.players[0].streak).toBe(1);
    expect(gm.getHostState().questionsSinceLeaderboard).toBe(1);
  });
});
