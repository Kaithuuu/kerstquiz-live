import { describe, expect, it } from 'vitest';
import { maskApiKey } from '../src/ai/aiConfigStore.js';
import {
  sanitizeAiQuizGeneration,
  sanitizeAndValidateQuestions,
  sanitizeSingleAiQuestion,
} from '../src/ai/aiSchemas.js';
import {
  GeminiQuizService,
  type InteractionsClientLike,
} from '../src/ai/geminiService.js';
import { GameManager } from '../src/gameManager.js';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from '../../shared/types.js';

function createMockClient(
  handler: (
    params: Record<string, unknown>,
    callIndex: number,
    options?: Record<string, unknown>
  ) => Promise<Record<string, unknown>>
): {
  factory: (apiKey: string) => InteractionsClientLike;
  calls: Array<{
    apiKey: string;
    params: Record<string, unknown>;
    options?: Record<string, unknown>;
  }>;
} {
  const calls: Array<{
    apiKey: string;
    params: Record<string, unknown>;
    options?: Record<string, unknown>;
  }> = [];
  const factory = (apiKey: string): InteractionsClientLike => ({
    interactions: {
      create: async (params, options) => {
        const idx = calls.length;
        calls.push({ apiKey, params, options: options as Record<string, unknown> | undefined });
        return handler(params, idx, options as Record<string, unknown> | undefined);
      },
    },
  });
  return { factory, calls };
}

describe('AI Schemas, Domain Invariants & Anti-Duplication', () => {
  it('sanitizes and repairs domain invariants across all 9 AI question types', () => {
    const { questions, warnings } = sanitizeAndValidateQuestions([
      {
        type: 'multiple_choice',
        prompt: 'Welke kleur heeft de muts van de Kerstman?',
        options: [
          { id: 'a', text: 'Blauw' },
          { id: 'b', text: 'Rood' },
        ],
        correctOptionIds: ['nonexistent'], // should fallback cleanly
      },
      {
        type: 'slider',
        prompt: 'In welk jaar was de eerste kerstkaart?',
        sliderConfig: { min: 1800, max: 1900, step: 1, correctValue: 2050, tolerance: 10 }, // out of bounds -> clamped
      },
      {
        type: 'ranking',
        prompt: 'Oud naar nieuw',
        rankingItems: [
          { id: 'x', text: '1946' },
          { id: 'y', text: '1990' },
        ],
      },
      {
        type: 'open_text',
        prompt: 'Wie is gierig?',
        acceptedAnswers: [], // empty -> repaired with fallback + warning
      },
      {
        type: 'player_vote',
        prompt: 'Wie vergeet altijd zijn cadeautje?',
        playerVoteScoringMode: 'consensus',
      },
      {
        type: 'player_ranking',
        prompt: 'Top 3 koks',
        playerVoteScoringMode: 'fun_only',
        allowSelfVote: true,
      },
    ]);

    expect(questions).toHaveLength(6);
    expect(warnings.length).toBeGreaterThanOrEqual(3);

    expect(questions[0].correctOptionIds).toEqual(['a']);
    expect(questions[1].sliderConfig?.correctValue).toBe(1900);
    expect(questions[2].correctOptionIds).toEqual(['rank-1', 'rank-2']);
    expect(questions[3].acceptedAnswers?.length).toBeGreaterThan(0);
    expect(questions[4].playerVoteConfig).toEqual({
      scoringMode: 'consensus',
      allowSelfVote: false,
    });
    expect(questions[5].playerVoteConfig).toEqual({
      scoringMode: 'fun_only',
      allowSelfVote: true,
    });
  });

  it('filters exact and near-duplicate prompts against existing questions', () => {
    const existing = [
      'Welk land schenkt elk jaar de kerstboom voor Trafalgar Square in Londen?',
    ];

    const { questions, duplicatesRemoved } = sanitizeAndValidateQuestions(
      [
        {
          type: 'multiple_choice',
          prompt: 'Welk land schenkt elk jaar de kerstboom voor Trafalgar Square in Londen!',
          options: [
            { id: 'a', text: 'Noorwegen' },
            { id: 'b', text: 'Zweden' },
          ],
          correctOptionIds: ['a'],
        },
        {
          type: 'true_false',
          prompt: 'De Kerstman draagt in Nederland meestal klompen.',
          correctOptionIds: ['false'],
        },
      ],
      { existingPrompts: existing }
    );

    expect(duplicatesRemoved).toBe(1);
    expect(questions).toHaveLength(1);
    expect(questions[0].prompt).toContain('klompen');
  });

  it('coerces pin_image cleanly if returned without image', () => {
    const { question } = sanitizeSingleAiQuestion({
      type: 'pin_image',
      prompt: 'Waar ligt Lapland?',
      options: [
        { id: 'a', text: 'Finland' },
        { id: 'b', text: 'Spanje' },
      ],
      correctOptionIds: ['a'],
    });
    expect(question?.type).toBe('multiple_choice');
  });
});

describe('GeminiQuizService (Mocked Interactions API + Security)', () => {
  it('generates full quiz with Google Search citations, usage, stateful refinement, and plays cleanly in GameManager', async () => {
    const quizJson1 = {
      title: '🎄 AI Familie Kerstquiz 2026',
      description: 'Gen Z & familie editie',
      rounds: [
        {
          title: 'Ronde 1: Muziek & Trends',
          questions: [
            {
              type: 'multiple_choice',
              prompt: 'Wie zong "Last Christmas"?',
              options: [
                { id: 'a', text: 'Wham!' },
                { id: 'b', text: 'Queen' },
                { id: 'c', text: 'ABBA' },
                { id: 'd', text: 'Coldplay' },
              ],
              correctOptionIds: ['a'],
              timeLimitSec: 25,
              basePoints: 1000,
              explanation: 'George Michael & Andrew Ridgeley (Wham!) brachten het in 1984 uit.',
            },
          ],
        },
      ],
      rerollCategories: [
        {
          name: '🎬 Kerstfilms',
          questions: [
            {
              type: 'true_false',
              prompt: 'Home Alone speelt zich af in Chicago (deel 1).',
              correctOptionIds: ['true'],
              timeLimitSec: 20,
              basePoints: 1000,
            },
          ],
        },
      ],
    };

    const mock = createMockClient(async (_params, idx) => ({
      id: `inter-${idx + 1}`,
      usage: { total_input_tokens: 400, total_output_tokens: 600, total_tokens: 1000 },
      steps: [
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: JSON.stringify(quizJson1),
              annotations: [
                {
                  type: 'url_citation',
                  url: 'https://nl.wikipedia.org/wiki/Last_Christmas',
                  title: 'Wikipedia: Last Christmas',
                },
              ],
            },
          ],
        },
      ],
    }));

    const svc = new GeminiQuizService({
      clientFactory: mock.factory,
      getKey: () => ({ apiKey: 'AIza-secret-test-key-9999', source: 'env' }),
      getDefaultModel: () => 'gemini-4-hydrogen',
      getDefaultSearchGrounding: () => true,
    });

    // Turn 1: Initial generation
    const res1 = await svc.generateFullQuiz({
      prompt: 'Leuke familie kerstquiz',
      roundCount: 1,
      questionsPerRound: 1,
    });

    expect(res1.interactionId).toBe('inter-1');
    expect(res1.sources).toEqual([
      { url: 'https://nl.wikipedia.org/wiki/Last_Christmas', title: 'Wikipedia: Last Christmas' },
    ]);
    expect(res1.usage.totalTokens).toBe(1000);
    expect(mock.calls[0].params.tools).toEqual([{ type: 'google_search' }]);

    // Turn 2: Stateful refinement passes previous_interaction_id AND re-specifies tools & system_instruction
    const res2 = await svc.generateFullQuiz({
      prompt: 'Leuke familie kerstquiz',
      previousInteractionId: res1.interactionId,
      refineInstruction: 'Maak hem nog vlotter',
    });
    expect(res2.interactionId).toBe('inter-2');
    expect(mock.calls[1].params.previous_interaction_id).toBe('inter-1');
    expect(mock.calls[1].params.tools).toEqual([{ type: 'google_search' }]);
    expect(mock.calls[1].params.system_instruction).toBeTruthy();

    // Playability E2E: load generated quiz into GameManager and play + trigger Reroll!
    const aiQuiz: QuizData = {
      id: 'ai-quiz-1',
      title: res1.preview.title,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      settings: { ...DEFAULT_QUIZ_SETTINGS },
      rounds: res1.preview.rounds,
      rerollPool: res1.preview.rerollPool,
    };

    const gm = new GameManager(aiQuiz);
    const p1 = gm.joinPlayer({ name: 'Lisa', avatar: { kind: 'preset', value: 'elf' } }).player.id;
    gm.startGame();
    gm.startQuestion();
    const rr = gm.triggerReroll(p1);
    expect(rr.categories).toContain('🎬 Kerstfilms');
    gm.pickRerollCategory(p1, '🎬 Kerstfilms');
    gm.submitAnswer(p1, gm.getPublicState().question!.id, { booleanValue: true });
    gm.endQuestion();
    expect(gm.getPublicState().players[0].score).toBeGreaterThanOrEqual(700);
    // Security invariant: API key never appears in GameManager state
    expect(JSON.stringify(gm.getPublicState())).not.toContain('AIza-secret-test-key-9999');
    expect(JSON.stringify(gm.getHostState())).not.toContain('AIza-secret-test-key-9999');
    gm.dispose();
  });

  it('supports suggestQuestions, generateRerollCategories, rewriteQuestion, importPdfWithAi, and gradeOpenAnswers', async () => {
    const mock = createMockClient(async (params) => {
      const schema = (params.response_format as { schema?: Record<string, unknown> })?.schema;
      const props = (schema?.properties ?? {}) as Record<string, unknown>;

      if ('questions' in props) {
        return {
          id: 'sugg-1',
          output_text: JSON.stringify({
            questions: [
              {
                type: 'open_text',
                prompt: 'Welke drank warm je op met kruidnagel?',
                acceptedAnswers: ['Glühwein'],
                timeLimitSec: 25,
                basePoints: 1000,
              },
            ],
          }),
        };
      }
      if ('categories' in props) {
        return {
          id: 'cat-1',
          output_text: JSON.stringify({
            categories: [
              {
                name: '❄️ Winterpret',
                questions: [
                  {
                    type: 'true_false',
                    prompt: 'Geen enkele sneeuwvlok is exact gelijk.',
                    correctOptionIds: ['true'],
                    timeLimitSec: 20,
                    basePoints: 1000,
                  },
                ],
              },
            ],
          }),
        };
      }
      if ('question' in props) {
        return {
          id: 'rew-1',
          output_text: JSON.stringify({
            question: {
              type: 'multiple_choice',
              prompt: 'Grappigere kerstvraag!',
              options: [
                { id: 'a', text: 'Ja hoor' },
                { id: 'b', text: 'Echt niet' },
              ],
              correctOptionIds: ['a'],
              timeLimitSec: 25,
              basePoints: 1000,
              explanation: 'Leuk weetje!',
            },
          }),
        };
      }
      if ('judgments' in props) {
        return {
          id: 'grd-1',
          output_text: JSON.stringify({
            judgments: [
              {
                playerId: 'p1',
                recommendedCorrect: true,
                confidence: 96,
                reason: 'Bedoelt Ebenezer Scrooge uit Dickens.',
              },
            ],
          }),
        };
      }
      // PDF import (QUIZ_GENERATION_JSON_SCHEMA)
      return {
        id: 'pdf-1',
        output_text: JSON.stringify({
          title: 'PDF KerstQuiz',
          rounds: [
            {
              title: 'Ronde 1',
              questions: [
                {
                  type: 'true_false',
                  prompt: 'Kerst valt op 25 december.',
                  correctOptionIds: ['true'],
                  timeLimitSec: 20,
                  basePoints: 1000,
                },
              ],
            },
          ],
        }),
      };
    });

    const svc = new GeminiQuizService({
      clientFactory: mock.factory,
      getKey: () => ({ apiKey: 'AIzaTest12345', source: 'settings' }),
      getDefaultModel: () => 'gemini-4-hydrogen',
      getDefaultSearchGrounding: () => true,
    });

    const sugg = await svc.suggestQuestions({ prompt: 'Winterdrankjes', count: 1 });
    expect(sugg.questions).toHaveLength(1);

    const cats = await svc.generateRerollCategories({ prompt: 'Sneeuw', categoryCount: 1 });
    expect(Object.keys(cats.categories)).toEqual(['❄️ Winterpret']);

    const rew = await svc.rewriteQuestion({
      action: 'funnier',
      question: {
        id: 'orig-q-1',
        type: 'multiple_choice',
        prompt: 'Origineel',
        options: [
          { id: 'a', text: '1' },
          { id: 'b', text: '2' },
        ],
        correctOptionIds: ['a'],
        media: { imageUrl: '/uploads/test.png', blurReveal: true },
        timeLimitSec: 25,
        basePoints: 1000,
      },
    });
    expect(rew.question.id).toBe('orig-q-1');
    expect(rew.question.media?.imageUrl).toBe('/uploads/test.png');

    const pdfRes = await svc.importPdfWithAi(Buffer.from('%PDF-1.4 dummy'), 'Mijn PDF');
    expect(pdfRes.preview.totalQuestions).toBe(1);
    const pdfCallInput = mock.calls.find((c) => Array.isArray(c.params.input))?.params
      .input as Array<Record<string, unknown>>;
    expect(pdfCallInput.some((p) => p.type === 'document' && p.mime_type === 'application/pdf')).toBe(true);

    const gradeRes = await svc.gradeOpenAnswers({
      questionPrompt: 'Wie is gierig?',
      acceptedAnswers: ['Ebenezer Scrooge'],
      answers: [{ playerId: 'p1', playerName: 'Opa', text: 'Die vrek uit Dickens' }],
    });
    expect(gradeRes.judgments[0]).toMatchObject({
      playerId: 'p1',
      recommendedCorrect: true,
      confidence: 96,
    });
  });

  it('handles missing key, invalid JSON, 429 retry, and masks keys cleanly', async () => {
    expect(maskApiKey('AIzaSyD123456789XYZ')).toBe('AIza••••9XYZ');
    expect(maskApiKey(null)).toBeNull();

    const noKeySvc = new GeminiQuizService({
      getKey: () => ({ apiKey: null, source: 'none' }),
    });
    await expect(noKeySvc.generateFullQuiz({ prompt: 'Kerst' })).rejects.toThrow(/sleutel/i);

    const badJsonMock = createMockClient(async () => ({
      id: 'bad-1',
      output_text: 'geen json maar gewone tekst',
    }));
    const badJsonSvc = new GeminiQuizService({
      clientFactory: badJsonMock.factory,
      getKey: () => ({ apiKey: 'AIzaTest12345', source: 'env' }),
    });
    await expect(badJsonSvc.suggestQuestions({ prompt: 'Test' })).rejects.toThrow(/JSON/i);

    let attempt = 0;
    const retryMock = createMockClient(async () => {
      attempt += 1;
      if (attempt === 1) {
        throw new Error('429 RESOURCE_EXHAUSTED');
      }
      return { id: 'ok-after-retry', output_text: 'OK' };
    });
    const retrySvc = new GeminiQuizService({
      clientFactory: retryMock.factory,
      getKey: () => ({ apiKey: 'AIzaTest12345', source: 'env' }),
    });
    const conn = await retrySvc.testConnection();
    expect(conn.ok).toBe(true);
    expect(attempt).toBe(2);
    expect(retryMock.calls[0].options?.retry_codes).toEqual(['408', '409', '5XX']);
  });

  it('does not retry zero-quota 429s and surfaces actionable free-tier errors', async () => {
    let attempts = 0;
    const zeroQuotaMock = createMockClient(async () => {
      attempts += 1;
      throw new Error('429 RESOURCE_EXHAUSTED: Quota exceeded for quota metric, limit: 0');
    });
    const zeroQuotaSvc = new GeminiQuizService({
      clientFactory: zeroQuotaMock.factory,
      getKey: () => ({ apiKey: 'AQ.TestKey12345', source: 'settings' }),
      getDefaultModel: () => 'gemini-4-hydrogen',
      getDefaultSearchGrounding: () => false,
    });

    await expect(zeroQuotaSvc.testConnection()).rejects.toThrow(/quota 0/i);
    expect(attempts).toBe(1);

    const neonSvc = new GeminiQuizService({
      clientFactory: zeroQuotaMock.factory,
      getKey: () => ({ apiKey: 'AQ.TestKey12345', source: 'settings' }),
      getDefaultModel: () => 'gemini-4-neon',
      getDefaultSearchGrounding: () => false,
    });
    await expect(neonSvc.suggestQuestions({ prompt: 'Kerst' })).rejects.toThrow(
      /gemini-4-neon[\s\S]*gemini-4-hydrogen/i
    );

    const searchSvc = new GeminiQuizService({
      clientFactory: zeroQuotaMock.factory,
      getKey: () => ({ apiKey: 'AQ.TestKey12345', source: 'settings' }),
      getDefaultModel: () => 'gemini-4-hydrogen',
      getDefaultSearchGrounding: () => true,
    });
    await expect(searchSvc.suggestQuestions({ prompt: 'Kerst' })).rejects.toThrow(
      /Google Search Feitencheck/i
    );
  });

  it('sanitizeAiQuizGeneration builds a valid ImportPreviewResult', () => {
    const { preview } = sanitizeAiQuizGeneration({
      title: 'Preview Test',
      rounds: [
        {
          title: 'Ronde 1',
          questions: [
            {
              type: 'word_cloud',
              prompt: 'Noem 1 kerstwoord',
              timeLimitSec: 20,
              basePoints: 250,
            },
          ],
        },
      ],
    });
    expect(preview.totalQuestions).toBe(1);
    expect(preview.rounds[0].questions[0].type).toBe('word_cloud');
  });
});
