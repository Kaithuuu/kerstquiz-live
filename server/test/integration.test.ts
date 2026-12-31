import fs from 'node:fs';
import path from 'node:path';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ClientToServerEvents,
  PublicGameState,
  QuizData,
  ServerToClientEvents,
} from '../../shared/types.js';
import { createAppServer, type AppServerInstance } from '../src/index.js';
import { getActiveQuizId, getUploadsDir, saveQuiz, setActiveQuizId } from '../src/quizStore.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function emitAck<T>(
  socket: ClientSocket,
  event: keyof ClientToServerEvents,
  ...args: unknown[]
): Promise<T> {
  return new Promise((resolve) => {
    (socket.emit as (...a: unknown[]) => void)(event, ...args, (res: T) => resolve(res));
  });
}

describe('Server HTTP + Socket.IO integration', () => {
  let server: AppServerInstance;
  let baseUrl: string;
  const createdFilesToClean: string[] = [];

  beforeAll(async () => {
    server = createAppServer({ port: 0, hostPin: '1234' });
    const port = await server.start();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    for (const f of createdFilesToClean) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore cleanup error
      }
    }
    await server.stop();
  });

  it('handles drawn avatar upload, tv->players room leave, pause/resume, mid-question showLeaderboard refund, and quiz delete', async () => {
    const testQuiz: QuizData = {
      id: 'integration-test-quiz',
      title: 'Integration Test Quiz',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      settings: {
        speedBonusEnabled: true,
        streakBonusEnabled: false,
        powerUpsEnabled: true,
        powerUpDraftMode: 'all_7',
        rerollEnabled: false,
        leaderboardEveryNQuestions: 0,
        demoMode: false,
      },
      rounds: [
        {
          id: 'r1',
          title: 'Ronde 1',
          questions: [
            {
              id: 'q1',
              type: 'multiple_choice',
              prompt: 'Test vraag 1?',
              options: [
                { id: 'a', text: 'A' },
                { id: 'b', text: 'B' },
              ],
              correctOptionIds: ['a'],
              timeLimitSec: 30,
              basePoints: 1000,
            },
          ],
        },
      ],
      rerollPool: {},
    };
    saveQuiz(testQuiz);
    server.gameManager.setQuiz(testQuiz, false);

    const hostSocket: ClientSocket = createClient(baseUrl, { transports: ['websocket'] });
    const playerSocket: ClientSocket = createClient(baseUrl, { transports: ['websocket'] });

    await Promise.all([
      new Promise<void>((r) => hostSocket.on('connect', () => r())),
      new Promise<void>((r) => playerSocket.on('connect', () => r())),
    ]);

    try {
      const hostJoin = await emitAck<{ ok: boolean }>(hostSocket, 'host:join', { pin: '1234' });
      expect(hostJoin.ok).toBe(true);

      // Join 'tv' first, then 'player:join' — should leave 'tv' so only 1 game:state per broadcast
      const dispJoin = await emitAck<{ ok: boolean }>(playerSocket, 'display:join');
      expect(dispJoin.ok).toBe(true);

      let stateEvents = 0;
      let latestState: PublicGameState | null = null;
      playerSocket.on('game:state', (st) => {
        stateEvents += 1;
        latestState = st;
      });

      const tinyPng =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const joinRes = await emitAck<{
        ok: boolean;
        data?: { playerId: string; state: PublicGameState };
      }>(playerSocket, 'player:join', {
        name: 'Tester',
        avatar: { kind: 'drawing', value: tinyPng },
      });
      expect(joinRes.ok).toBe(true);
      const avatarVal = joinRes.data!.state.players[0].avatar.value;
      expect(avatarVal.startsWith('/uploads/avatar-')).toBe(true);
      createdFilesToClean.push(path.join(getUploadsDir(), path.basename(avatarVal)));

      // Start game -> should emit exactly 1 game:state to playerSocket
      stateEvents = 0;
      await emitAck(hostSocket, 'host:start_game');
      await new Promise((r) => setTimeout(r, 80));
      expect(stateEvents).toBe(1);
      expect(latestState?.serverNow).toBeTypeOf('number');

      // Pick power-up & start question (2nd player keeps question active after 1st answers)
      const playerId = joinRes.data!.playerId;
      await emitAck(playerSocket, 'player:pick_round_powerup', { powerUpId: 'double_or_nothing' });
      server.gameManager.joinPlayer({ name: 'Tester 2', avatar: { kind: 'preset', value: '🎅' } });
      await emitAck(hostSocket, 'host:start_question');
      await emitAck(playerSocket, 'player:activate_powerup', { questionId: 'q1' });

      const startedBeforePause = server.gameManager.getPublicState().questionStartedAt!;
      await emitAck(hostSocket, 'host:toggle_pause');
      await new Promise((r) => setTimeout(r, 120));
      await emitAck(hostSocket, 'host:toggle_pause');
      const startedAfterResume = server.gameManager.getPublicState().questionStartedAt!;
      expect(startedAfterResume).toBeGreaterThan(startedBeforePause);

      // Answer question
      const ansRes = await emitAck<{ ok: boolean }>(playerSocket, 'player:submit_answer', {
        questionId: 'q1',
        payload: { optionId: 'a' },
      });
      expect(ansRes.ok).toBe(true);

      // Mid-question showLeaderboard refunds active power-up
      await emitAck(hostSocket, 'host:show_leaderboard');
      const puAfter = server.gameManager.getPlayerPowerUpState(playerId);
      expect(puAfter?.activeOnQuestionId).toBeNull();
      expect(puAfter?.usedInRound).toBe(false);

      // HTTP DELETE /api/quizzes/:id: non-active quiz should NOT change active quiz
      const createRes = await fetch(`${baseUrl}/api/quizzes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'non-active-delete-test',
          title: 'Temp Quiz',
          rounds: [],
          activate: false,
        }),
      });
      expect(createRes.status).toBe(201);

      const beforeActiveId = getActiveQuizId();
      const delNonActive = await fetch(`${baseUrl}/api/quizzes/non-active-delete-test`, {
        method: 'DELETE',
      });
      expect(delNonActive.status).toBe(200);
      expect(getActiveQuizId()).toBe(beforeActiveId);
      expect(server.gameManager.getPublicState().phase).toBe('LEADERBOARD');

      // Now activate integration-test-quiz and DELETE it -> should reset to LOBBY on fallback quiz
      setActiveQuizId('integration-test-quiz');
      const delTest = await fetch(`${baseUrl}/api/quizzes/integration-test-quiz`, {
        method: 'DELETE',
      });
      expect(delTest.status).toBe(200);
      expect(getActiveQuizId()).not.toBe('integration-test-quiz');
      expect(server.gameManager.getPublicState().phase).toBe('LOBBY');
    } finally {
      hostSocket.disconnect();
      playerSocket.disconnect();
    }
  });

  it('coalesces burst same-phase broadcasts when 20 players answer simultaneously', async () => {
    const burstQuiz: QuizData = {
      id: 'burst-coalesce-test',
      title: 'Burst Test',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      settings: {
        speedBonusEnabled: true,
        streakBonusEnabled: false,
        powerUpsEnabled: false,
        powerUpDraftMode: 'draft_3',
        defaultRerolls: 0,
        leaderboardInterval: 0,
      },
      rounds: [
        {
          id: 'r1',
          title: 'Ronde 1',
          questions: [
            {
              id: 'q-burst',
              type: 'multiple_choice',
              prompt: 'Burst?',
              options: [
                { id: 'a', text: 'A' },
                { id: 'b', text: 'B' },
              ],
              correctOptionIds: ['a'],
              timeLimitSec: 30,
              basePoints: 1000,
            },
          ],
        },
      ],
      rerollPool: {},
    };
    server.gameManager.setQuiz(burstQuiz, false);
    server.gameManager.resetGame(false);

    const playerIds: string[] = [];
    for (let i = 0; i < 20; i++) {
      const { player } = server.gameManager.joinPlayer({
        name: `Speler ${i + 1}`,
        avatar: { kind: 'preset', value: '🎅' },
      });
      playerIds.push(player.id);
    }

    const tvSocket: ClientSocket = createClient(baseUrl, { transports: ['websocket'] });
    const hostSocket: ClientSocket = createClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => tvSocket.on('connect', () => r())),
      new Promise<void>((r) => hostSocket.on('connect', () => r())),
    ]);

    try {
      await emitAck(tvSocket, 'display:join');
      await emitAck(hostSocket, 'host:join', { pin: '1234' });
      await emitAck(hostSocket, 'host:start_game');
      await emitAck(hostSocket, 'host:start_question');
      await new Promise((r) => setTimeout(r, 80));

      let tvBroadcasts = 0;
      let hostBroadcasts = 0;
      let latestAnswered = 0;
      tvSocket.on('game:state', (st) => {
        tvBroadcasts += 1;
        latestAnswered = st.answeredPlayerIds.length;
      });
      hostSocket.on('host:state', () => {
        hostBroadcasts += 1;
      });

      // 19 of 20 players answer in a tight burst -> should coalesce into 1 broadcast (not 19)
      for (let i = 0; i < 19; i++) {
        server.gameManager.submitAnswer(playerIds[i], 'q-burst', { optionId: 'a' });
      }
      await new Promise((r) => setTimeout(r, 120));

      expect(tvBroadcasts).toBe(1);
      expect(hostBroadcasts).toBe(1);
      expect(latestAnswered).toBe(19);
    } finally {
      tvSocket.disconnect();
      hostSocket.disconnect();
    }
  });

  it('rejects duplicate player names and allows changing an answer while active', () => {
    const q = {
      id: 'q-change',
      type: 'multiple_choice' as const,
      prompt: 'Proost!',
      timeLimitSec: 30,
      basePoints: 1000,
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['b'],
    };
    const quiz = {
      id: 'change-quiz',
      title: 'Nieuwjaarstest',
      settings: {
        defaultRerolls: 1,
        speedBonusEnabled: true,
        streakBonusEnabled: false,
        leaderboardEveryNQuestions: 1,
        autoReveal: false,
        powerUpsEnabled: false,
      },
      rounds: [{ id: 'r1', title: 'R1', questions: [q] }],
      rerollPool: {},
    };

    server.gameManager.setQuiz(quiz, false);
    server.gameManager.resetGame(false);

    const { player: p1 } = server.gameManager.joinPlayer({
      name: 'Jan',
      avatar: { kind: 'preset', value: 'tavern_pint' },
    });
    expect(() =>
      server.gameManager.joinPlayer({
        name: 'jan',
        avatar: { kind: 'preset', value: 'tavern_pint' },
      })
    ).toThrow(/al in gebruik/i);

    server.gameManager.joinPlayer({
      name: 'Piet',
      avatar: { kind: 'preset', value: 'tavern_pint' },
    });

    server.gameManager.startGame();
    server.gameManager.startQuestion();

    expect(server.gameManager.submitAnswer(p1.id, 'q-change', { optionId: 'a' }).accepted).toBe(true);
    expect(server.gameManager.submitAnswer(p1.id, 'q-change', { optionId: 'b' }).accepted).toBe(true);

    server.gameManager.endQuestion();
    const state = server.gameManager.getPublicState();
    const p1Grade = state.revealData?.gradedAnswers.find((g) => g.playerId === p1.id);
    expect(p1Grade?.payload.optionId).toBe('b');
    expect(p1Grade?.isCorrect).toBe(true);
  });
});
