import crypto from 'node:crypto';
import { z } from 'zod';
import { levenshteinDistance, normalizeText } from '../../../shared/scoring.js';
import type {
  ImportPreviewResult,
  PlayerVoteScoringMode,
  Question,
  QuestionOption,
  QuestionType,
  Round,
} from '../../../shared/types.js';

export const AI_QUESTION_TYPES = [
  'multiple_choice',
  'multi_select',
  'true_false',
  'open_text',
  'slider',
  'ranking',
  'word_cloud',
  'player_vote',
  'player_ranking',
] as const;

export const QUESTION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    type: {
      type: 'string',
      enum: [...AI_QUESTION_TYPES],
      description: 'Het vraagtype uit KerstQuiz Live.',
    },
    prompt: {
      type: 'string',
      description: 'Duidelijke, leuke Nederlandse quizvraag.',
    },
    category: {
      type: 'string',
      description: 'Korte categorienaam.',
    },
    options: {
      type: 'array',
      description: 'Antwoordopties (verplicht bij multiple_choice en multi_select, 4 opties met id a/b/c/d).',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['id', 'text'],
      },
    },
    correctOptionIds: {
      type: 'array',
      description:
        'IDs van de juiste optie(s). Voor true_false: ["true"] of ["false"]. Voor ranking: geordende item IDs.',
      items: { type: 'string' },
    },
    acceptedAnswers: {
      type: 'array',
      description: 'Geaccepteerde antwoorden bij open_text (1 of meer variaties).',
      items: { type: 'string' },
    },
    sliderConfig: {
      type: 'object',
      description: 'Configuratie bij slider (schatvraag).',
      properties: {
        min: { type: 'number' },
        max: { type: 'number' },
        step: { type: 'number' },
        correctValue: { type: 'number' },
        tolerance: { type: 'number' },
        unit: { type: 'string' },
      },
      required: ['min', 'max', 'step', 'correctValue', 'tolerance'],
    },
    rankingItems: {
      type: 'array',
      description: '4 items in de JUISTE volgorde van boven (#1) naar beneden (#4) bij ranking.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['id', 'text'],
      },
    },
    playerVoteScoringMode: {
      type: 'string',
      enum: ['consensus', 'fun_only', 'winner_gets_points'],
      description: 'Alleen voor player_vote of player_ranking.',
    },
    allowSelfVote: {
      type: 'boolean',
      description: 'Alleen voor player_vote of player_ranking (standaard false).',
    },
    timeLimitSec: {
      type: 'number',
      description: 'Tijdlimiet in seconden (15-45).',
    },
    basePoints: {
      type: 'number',
      description: 'Basispunten (standaard 1000, bij word_cloud 250).',
    },
    explanation: {
      type: 'string',
      description: 'Korte, vlotte toelichting of leuk weetje bij het antwoord.',
    },
  },
  required: ['type', 'prompt', 'timeLimitSec', 'basePoints'],
};

export const QUIZ_GENERATION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Pakkende Nederlandse quiztitel.' },
    description: { type: 'string', description: 'Korte omschrijving.' },
    rounds: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          subtitle: { type: 'string' },
          questions: {
            type: 'array',
            items: QUESTION_JSON_SCHEMA,
          },
        },
        required: ['title', 'questions'],
      },
    },
    rerollCategories: {
      type: 'array',
      description: 'Optionele reserve-categorieën voor de Reroll-pool.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          questions: {
            type: 'array',
            items: QUESTION_JSON_SCHEMA,
          },
        },
        required: ['name', 'questions'],
      },
    },
  },
  required: ['title', 'rounds'],
};

export const QUESTIONS_LIST_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: QUESTION_JSON_SCHEMA,
    },
  },
  required: ['questions'],
};

export const REROLL_CATEGORIES_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    categories: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          questions: {
            type: 'array',
            items: QUESTION_JSON_SCHEMA,
          },
        },
        required: ['name', 'questions'],
      },
    },
  },
  required: ['categories'],
};

export const SINGLE_QUESTION_WRAPPER_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    question: QUESTION_JSON_SCHEMA,
  },
  required: ['question'],
};

export const OPEN_GRADING_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    judgments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          playerId: { type: 'string' },
          recommendedCorrect: { type: 'boolean' },
          confidence: {
            type: 'number',
            description: 'Zekerheid van 0 tot 100.',
          },
          reason: {
            type: 'string',
            description: 'Korte Nederlandse motivatie (max 1 zin).',
          },
        },
        required: ['playerId', 'recommendedCorrect', 'confidence', 'reason'],
      },
    },
  },
  required: ['judgments'],
};

const ZodOptionSchema = z.object({
  id: z.string().optional(),
  text: z.string(),
});

export const ZodAiQuestionSchema = z.object({
  type: z.string(),
  prompt: z.string(),
  category: z.string().optional(),
  options: z.array(ZodOptionSchema).optional(),
  correctOptionIds: z.array(z.string()).optional(),
  acceptedAnswers: z.array(z.string()).optional(),
  sliderConfig: z
    .object({
      min: z.number(),
      max: z.number(),
      step: z.number().optional(),
      correctValue: z.number(),
      tolerance: z.number().optional(),
      unit: z.string().optional(),
    })
    .optional(),
  rankingItems: z.array(ZodOptionSchema).optional(),
  pinConfig: z
    .object({
      targetX: z.number(),
      targetY: z.number(),
      radius: z.number(),
    })
    .optional(),
  playerVoteScoringMode: z.string().optional(),
  allowSelfVote: z.boolean().optional(),
  timeLimitSec: z.number().optional(),
  basePoints: z.number().optional(),
  explanation: z.string().optional(),
});

export const ZodQuizGenerationSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  rounds: z.array(
    z.object({
      title: z.string().min(1),
      subtitle: z.string().optional(),
      questions: z.array(ZodAiQuestionSchema),
    })
  ),
  rerollCategories: z
    .array(
      z.object({
        name: z.string().min(1),
        questions: z.array(ZodAiQuestionSchema),
      })
    )
    .optional(),
});

export const ZodQuestionsListSchema = z.object({
  questions: z.array(ZodAiQuestionSchema),
});

export const ZodRerollCategoriesSchema = z.object({
  categories: z.array(
    z.object({
      name: z.string().min(1),
      questions: z.array(ZodAiQuestionSchema),
    })
  ),
});

export const ZodSingleQuestionSchema = z.object({
  question: ZodAiQuestionSchema,
});

export const ZodOpenGradingSchema = z.object({
  judgments: z.array(
    z.object({
      playerId: z.string(),
      recommendedCorrect: z.boolean(),
      confidence: z.number(),
      reason: z.string(),
    })
  ),
});

export type RawAiQuestion = z.infer<typeof ZodAiQuestionSchema>;

function isDuplicatePrompt(candidate: string, seenNormalized: string[]): boolean {
  const norm = normalizeText(candidate);
  if (!norm) return true;
  for (const prev of seenNormalized) {
    if (norm === prev) return true;
    const maxLen = Math.max(norm.length, prev.length);
    if (maxLen >= 16) {
      const dist = levenshteinDistance(norm, prev);
      if (dist / maxLen < 0.2) return true;
    }
  }
  return false;
}

function coerceQuestionType(rawType: string): QuestionType {
  const norm = rawType.trim().toLowerCase();
  if ((AI_QUESTION_TYPES as readonly string[]).includes(norm)) {
    return norm as QuestionType;
  }
  if (norm === 'pin_image') {
    return 'multiple_choice';
  }
  return 'multiple_choice';
}

export function sanitizeSingleAiQuestion(
  raw: RawAiQuestion,
  opts: {
    fallbackCategory?: string;
    roundTitle?: string;
    preserveId?: string;
  } = {}
): { question: Question | null; warnings: string[] } {
  const warnings: string[] = [];
  const prompt = raw.prompt.trim();
  if (!prompt) {
    return { question: null, warnings: ['Lege vraag overgeslagen.'] };
  }

  const type =
    raw.type.trim().toLowerCase() === 'pin_image' && raw.pinConfig
      ? 'pin_image'
      : coerceQuestionType(raw.type);
  const timeLimitSec = Math.max(
    10,
    Math.min(120, Math.round(raw.timeLimitSec ?? (type === 'ranking' ? 35 : 25)))
  );
  const basePoints = Math.max(
    100,
    Math.min(5000, Math.round(raw.basePoints ?? (type === 'word_cloud' ? 250 : 1000)))
  );

  const q: Question = {
    id: opts.preserveId || `ai-q-${crypto.randomUUID().slice(0, 8)}`,
    type,
    prompt,
    category: raw.category?.trim() || opts.fallbackCategory,
    roundTitle: opts.roundTitle,
    timeLimitSec,
    basePoints,
    explanation: raw.explanation?.trim() || undefined,
  };

  if (type === 'multiple_choice' || type === 'multi_select') {
    const letters = ['a', 'b', 'c', 'd', 'e', 'f'];
    const rawOpts = (raw.options ?? [])
      .map((o) => ({ id: o.id?.trim() || '', text: o.text.trim() }))
      .filter((o) => o.text.length > 0);

    if (rawOpts.length < 2) {
      warnings.push(`Vraag "${prompt.slice(0, 35)}..." had te weinig opties en is aangevuld.`);
      while (rawOpts.length < 2) {
        rawOpts.push({
          id: letters[rawOpts.length],
          text: `Optie ${rawOpts.length + 1}`,
        });
      }
    }

    const usedIds = new Set<string>();
    const options: QuestionOption[] = rawOpts.slice(0, 6).map((o, idx) => {
      let id = (o.id || letters[idx] || `opt-${idx + 1}`).toLowerCase();
      if (usedIds.has(id)) {
        id = letters[idx] && !usedIds.has(letters[idx]) ? letters[idx] : `opt-${idx + 1}`;
      }
      usedIds.add(id);
      return { id, text: o.text };
    });

    const optionIdSet = new Set(options.map((o) => o.id));
    let correctIds = (raw.correctOptionIds ?? [])
      .map((id) => id.trim().toLowerCase())
      .filter((id) => optionIdSet.has(id));

    if (correctIds.length === 0) {
      // Try matching by option text if model placed option text inside correctOptionIds
      for (const rawCorrect of raw.correctOptionIds ?? []) {
        const matched = options.find(
          (o) => normalizeText(o.text) === normalizeText(rawCorrect)
        );
        if (matched) correctIds.push(matched.id);
      }
    }

    if (correctIds.length === 0) {
      correctIds = [options[0].id];
      warnings.push(
        `Vraag "${prompt.slice(0, 35)}..." miste een geldig correctOptionId; standaard op "${options[0].text}" gezet.`
      );
    }

    if (type === 'multiple_choice' && correctIds.length > 1) {
      correctIds = [correctIds[0]];
    }

    q.options = options;
    q.correctOptionIds = Array.from(new Set(correctIds));
  } else if (type === 'true_false') {
    q.options = [
      { id: 'true', text: 'Waar' },
      { id: 'false', text: 'Niet waar' },
    ];
    const first = (raw.correctOptionIds?.[0] ?? '').trim().toLowerCase();
    const isFalse =
      first === 'false' ||
      first === 'niet waar' ||
      first === 'onwaar' ||
      first === 'nee' ||
      first === 'b';
    q.correctOptionIds = [isFalse ? 'false' : 'true'];
  } else if (type === 'open_text') {
    const accepted = (raw.acceptedAnswers ?? [])
      .map((s) => s.trim())
      .filter(Boolean);
    if (accepted.length === 0) {
      accepted.push('Kerstmis');
      warnings.push(
        `Open vraag "${prompt.slice(0, 35)}..." had geen geaccepteerd antwoord; controleer in de editor.`
      );
    }
    q.acceptedAnswers = Array.from(new Set(accepted));
  } else if (type === 'slider') {
    const cfg = raw.sliderConfig;
    let min = cfg && Number.isFinite(cfg.min) ? cfg.min : 1900;
    let max = cfg && Number.isFinite(cfg.max) ? cfg.max : 2026;
    if (max <= min) {
      max = min + 100;
    }
    const step = cfg?.step && cfg.step > 0 ? cfg.step : 1;
    let correctValue =
      cfg && Number.isFinite(cfg.correctValue)
        ? cfg.correctValue
        : Math.round((min + max) / 2);
    if (correctValue < min || correctValue > max) {
      correctValue = Math.max(min, Math.min(max, correctValue));
      warnings.push(
        `Schatvraag "${prompt.slice(0, 35)}..." had correctValue buiten bereik [min, max]; gecorrigeerd.`
      );
    }
    const tolerance =
      cfg?.tolerance !== undefined && cfg.tolerance >= 0
        ? cfg.tolerance
        : Math.max(1, Math.round((max - min) * 0.1));

    q.sliderConfig = {
      min,
      max,
      step,
      correctValue,
      tolerance,
      unit: cfg?.unit?.trim() || undefined,
    };
  } else if (type === 'ranking') {
    const rawItems = (raw.rankingItems ?? raw.options ?? [])
      .map((o) => ({ id: (o.id ?? '').trim(), text: o.text.trim() }))
      .filter((o) => o.text.length > 0);
    const itemsSource =
      rawItems.length >= 2
        ? rawItems.slice(0, 6)
        : [
            { id: 'rank-1', text: 'Item 1' },
            { id: 'rank-2', text: 'Item 2' },
            { id: 'rank-3', text: 'Item 3' },
            { id: 'rank-4', text: 'Item 4' },
          ];
    if (rawItems.length < 2) {
      warnings.push(`Rankingvraag "${prompt.slice(0, 35)}..." had te weinig items.`);
    }
    const oldIdToNewId = new Map<string, string>();
    const rankingItems: QuestionOption[] = itemsSource.map((item, idx) => {
      const newId = `rank-${idx + 1}`;
      if (item.id) oldIdToNewId.set(item.id, newId);
      oldIdToNewId.set(newId, newId);
      return { id: newId, text: item.text };
    });
    const orderedIds = Array.from(
      new Set(
        (raw.correctOptionIds ?? [])
          .map((id) => oldIdToNewId.get(id.trim()))
          .filter((id): id is string => Boolean(id))
      )
    );
    for (const item of rankingItems) {
      if (!orderedIds.includes(item.id)) {
        orderedIds.push(item.id);
      }
    }
    q.rankingItems = rankingItems;
    q.correctOptionIds = orderedIds;
  } else if (type === 'pin_image') {
    const cfg = raw.pinConfig;
    const clamp01 = (v: number, fallback: number) =>
      Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
    q.pinConfig = {
      targetX: cfg ? clamp01(cfg.targetX, 0.5) : 0.5,
      targetY: cfg ? clamp01(cfg.targetY, 0.5) : 0.5,
      radius:
        cfg && Number.isFinite(cfg.radius)
          ? Math.max(0.03, Math.min(0.5, cfg.radius))
          : 0.12,
    };
  } else if (type === 'player_vote' || type === 'player_ranking') {
    const rawMode = raw.playerVoteScoringMode;
    const scoringMode: PlayerVoteScoringMode =
      rawMode === 'fun_only' || rawMode === 'winner_gets_points'
        ? rawMode
        : 'consensus';
    q.playerVoteConfig = {
      scoringMode,
      allowSelfVote: Boolean(raw.allowSelfVote ?? false),
    };
  }

  return { question: q, warnings };
}

export function sanitizeAndValidateQuestions(
  rawList: RawAiQuestion[],
  opts: {
    existingPrompts?: string[];
    fallbackCategory?: string;
    roundTitle?: string;
  } = {}
): { questions: Question[]; warnings: string[]; duplicatesRemoved: number } {
  const seenNormalized = (opts.existingPrompts ?? [])
    .map((p) => normalizeText(p))
    .filter(Boolean);

  const questions: Question[] = [];
  const warnings: string[] = [];
  let duplicatesRemoved = 0;

  for (const raw of rawList) {
    if (isDuplicatePrompt(raw.prompt, seenNormalized)) {
      duplicatesRemoved += 1;
      continue;
    }

    const res = sanitizeSingleAiQuestion(raw, {
      fallbackCategory: opts.fallbackCategory,
      roundTitle: opts.roundTitle,
    });
    warnings.push(...res.warnings);
    if (res.question) {
      seenNormalized.push(normalizeText(res.question.prompt));
      questions.push(res.question);
    }
  }

  if (duplicatesRemoved > 0) {
    warnings.push(
      `${duplicatesRemoved} dubbele of sterk lijkende ${duplicatesRemoved === 1 ? 'vraag' : 'vragen'} automatisch overgeslagen.`
    );
  }

  return { questions, warnings, duplicatesRemoved };
}

export function sanitizeAiQuizGeneration(
  raw: z.infer<typeof ZodQuizGenerationSchema>,
  existingPrompts: string[] = []
): { preview: ImportPreviewResult; warnings: string[] } {
  const seenPrompts = [...existingPrompts];
  const warnings: string[] = [];
  const rounds: Round[] = [];

  raw.rounds.forEach((rawRound, rIdx) => {
    const { questions, warnings: rWarnings } = sanitizeAndValidateQuestions(
      rawRound.questions,
      {
        existingPrompts: seenPrompts,
        roundTitle: rawRound.title.trim() || `Ronde ${rIdx + 1}`,
      }
    );
    warnings.push(...rWarnings);
    for (const q of questions) {
      seenPrompts.push(q.prompt);
    }
    if (questions.length > 0) {
      rounds.push({
        id: `ai-round-${rIdx + 1}-${crypto.randomUUID().slice(0, 5)}`,
        title: rawRound.title.trim() || `Ronde ${rIdx + 1}`,
        subtitle: rawRound.subtitle?.trim() || undefined,
        questions,
      });
    }
  });

  const rerollPool: Record<string, Question[]> = {};
  for (const cat of raw.rerollCategories ?? []) {
    const catName = cat.name.trim();
    if (!catName) continue;
    const { questions, warnings: cWarnings } = sanitizeAndValidateQuestions(
      cat.questions,
      {
        existingPrompts: seenPrompts,
        fallbackCategory: catName,
      }
    );
    warnings.push(...cWarnings);
    for (const q of questions) {
      seenPrompts.push(q.prompt);
    }
    if (questions.length > 0) {
      rerollPool[catName] = [...(rerollPool[catName] ?? []), ...questions];
    }
  }

  const totalQuestions = rounds.reduce((sum, r) => sum + r.questions.length, 0);
  const rerollQuestionsCount = Object.values(rerollPool).reduce(
    (sum, list) => sum + list.length,
    0
  );

  return {
    preview: {
      title: raw.title.trim() || 'AI KerstQuiz',
      rounds,
      rerollPool,
      warnings,
      totalQuestions,
      rerollQuestionsCount,
    },
    warnings,
  };
}
