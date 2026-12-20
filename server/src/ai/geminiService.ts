import { GoogleGenAI } from '@google/genai';
import type {
  AiGenerateQuizRequest,
  AiGenerateRerollCategoriesRequest,
  AiGradeOpenAnswersRequest,
  AiGradeOpenAnswersResponse,
  AiGroundingSource,
  AiModelId,
  AiPdfImportResponse,
  AiQuestionsSuggestionResponse,
  AiQuizGenerationResponse,
  AiRerollCategoriesResponse,
  AiRewriteQuestionRequest,
  AiRewriteQuestionResponse,
  AiSuggestQuestionsRequest,
  AiTokenUsage,
  Question,
  QuestionType,
} from '../../../shared/types.js';
import { getAiSettings, resolveGeminiApiKey } from './aiConfigStore.js';
import {
  AI_QUESTION_TYPES,
  OPEN_GRADING_JSON_SCHEMA,
  QUESTIONS_LIST_JSON_SCHEMA,
  QUIZ_GENERATION_JSON_SCHEMA,
  REROLL_CATEGORIES_JSON_SCHEMA,
  SINGLE_QUESTION_WRAPPER_JSON_SCHEMA,
  ZodOpenGradingSchema,
  ZodQuestionsListSchema,
  ZodQuizGenerationSchema,
  ZodRerollCategoriesSchema,
  ZodSingleQuestionSchema,
  sanitizeAiQuizGeneration,
  sanitizeAndValidateQuestions,
  sanitizeSingleAiQuestion,
} from './aiSchemas.js';

export interface InteractionsClientLike {
  interactions: {
    create: (
      params: Record<string, unknown>,
      options?: { timeout?: number; signal?: AbortSignal; retry_codes?: string[] }
    ) => Promise<Record<string, unknown>>;
  };
}

export interface GeminiQuizServiceDeps {
  clientFactory?: (apiKey: string) => InteractionsClientLike;
  getKey?: () => { apiKey: string | null; source: 'settings' | 'env' | 'none' };
  getDefaultModel?: () => AiModelId;
  getDefaultSearchGrounding?: () => boolean;
}

const SYSTEM_INSTRUCTION = `Je bent de creatieve Nederlandse KerstQuiz-architect van KerstQuiz Live.
Regels:
1. Schrijf altijd in natuurlijk, vlot en enthousiast Nederlands dat zowel Gen Z als oudere familieleden (opa/oma) aanspreekt.
2. Zorg voor feitelijk kloppende vragen en controleer jaartallen, namen en records zorgvuldig wanneer Google Search actief is.
3. Lever STRIKT geldige JSON volgens het opgegeven response_format schema — geen markdown, geen extra tekst.
4. Kies gevarieerde, originele vragen en herhaal NOOIT vragen uit de opgegeven lijst met bestaande vragen.
5. Let per vraagtype op:
   - multiple_choice: precies 4 opties (id "a","b","c","d") en 1 kloppend id in correctOptionIds.
   - multi_select: 4 opties en 2 of 3 kloppende ids in correctOptionIds.
   - true_false: options = Waar/Niet waar, correctOptionIds = ["true"] of ["false"].
   - open_text: acceptedAnswers bevat 1-3 duidelijke varianten.
   - slider: sliderConfig met min < max, realistische correctValue binnen [min, max], passende tolerance en optionele unit.
   - ranking: rankingItems (4 items) in de JUISTE volgorde van #1 naar #4, en correctOptionIds in diezelfde volgorde.
   - word_cloud: korte, prikkelende ijsbreker-vraag; basePoints 250.
   - player_vote / player_ranking: grappige, lieve of spannende "Wie aan tafel..." vragen (geen kwetsende inhoud!), playerVoteScoringMode meestal "consensus".
6. Geef altijd een korte, leuke "explanation" (1-2 zinnen) bij feitelijke vragen.`;

function extractOutputText(interaction: Record<string, unknown>): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  const chunks: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as Record<string, unknown>;
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const part of s.content) {
      if (part && typeof part === 'object') {
        const p = part as Record<string, unknown>;
        if (p.type === 'text' && typeof p.text === 'string') {
          chunks.push(p.text);
        }
      }
    }
  }
  return chunks.join('').trim();
}

export function extractGroundingSources(
  interaction: Record<string, unknown>
): AiGroundingSource[] {
  const seen = new Set<string>();
  const sources: AiGroundingSource[] = [];
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as Record<string, unknown>;
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const part of s.content) {
      if (!part || typeof part !== 'object') continue;
      const p = part as Record<string, unknown>;
      const annotations = Array.isArray(p.annotations) ? p.annotations : [];
      for (const ann of annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as Record<string, unknown>;
        const url = typeof a.url === 'string' ? a.url.trim() : '';
        if (!url || seen.has(url)) continue;
        seen.add(url);
        sources.push({
          url,
          title:
            typeof a.title === 'string' && a.title.trim()
              ? a.title.trim()
              : url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] || 'Bron',
        });
      }
    }
  }

  return sources;
}

export function extractTokenUsage(interaction: Record<string, unknown>): AiTokenUsage {
  const u = interaction.usage;
  if (!u || typeof u !== 'object') return {};
  const obj = u as Record<string, unknown>;
  return {
    inputTokens:
      typeof obj.total_input_tokens === 'number'
        ? obj.total_input_tokens
        : typeof obj.input_tokens === 'number'
          ? obj.input_tokens
          : undefined,
    outputTokens:
      typeof obj.total_output_tokens === 'number'
        ? obj.total_output_tokens
        : typeof obj.output_tokens === 'number'
          ? obj.output_tokens
          : undefined,
    totalTokens:
      typeof obj.total_tokens === 'number' ? obj.total_tokens : undefined,
  };
}

function parseJsonResponse<T>(
  rawText: string,
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { message: string } } }
): T {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new Error('Gemini gaf geen geldige JSON terug. Probeer het nog een keer.');
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error(
      `AI-uitvoer week af van het quizschema: ${validated.error.message}`
    );
  }
  return validated.data;
}

function isZeroQuotaError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    lower.includes('limit: 0') ||
    lower.includes('limit:0') ||
    lower.includes('free_tier') ||
    lower.includes('free tier') ||
    lower.includes('not available') ||
    lower.includes('billing')
  );
}

function toFriendlyAiError(err: unknown, params?: Record<string, unknown>): Error {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied')
  ) {
    return new Error(
      'De ingestelde Gemini API-sleutel is ongeldig of geweigerd. Controleer je sleutel in AI Instellingen.'
    );
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    if (params?.model === 'gemini-4-neon') {
      return new Error(
        'Model gemini-4-neon is niet beschikbaar op de gratis Gemini API-tier (quota = 0). Kies "Snel & Vlot" (gemini-4-hydrogen) in AI Instellingen.'
      );
    }
    if (Array.isArray(params?.tools) && params.tools.length > 0) {
      return new Error(
        'Google Search Feitencheck is niet beschikbaar op de gratis Gemini API-tier (of je zoekquota is bereikt). Zet Google Search Feitencheck uit in AI Instellingen en probeer opnieuw.'
      );
    }
    if (isZeroQuotaError(err)) {
      return new Error(
        'Je Gemini API-sleutel heeft quota 0 voor dit model of deze functie (gratis tier of daglimiet bereikt). Controleer je model en AI Studio-limieten.'
      );
    }
    return new Error(
      'De Gemini API-limiet (rate-limit / quota) is even bereikt. Wacht een paar seconden en probeer opnieuw.'
    );
  }
  if (err instanceof Error) return err;
  return new Error(msg);
}

function formatAllowedTypes(allowed?: QuestionType[]): string {
  const filtered = (allowed ?? []).filter((t) =>
    (AI_QUESTION_TYPES as readonly string[]).includes(t)
  );
  if (filtered.length === 0) {
    return AI_QUESTION_TYPES.join(', ');
  }
  return filtered.join(', ');
}

export class GeminiQuizService {
  private clientFactory: (apiKey: string) => InteractionsClientLike;
  private getKey: () => { apiKey: string | null; source: 'settings' | 'env' | 'none' };
  private getDefaultModel: () => AiModelId;
  private getDefaultSearchGrounding: () => boolean;

  private readonly clientCache = new Map<string, InteractionsClientLike>();

  constructor(deps: GeminiQuizServiceDeps = {}) {
    this.clientFactory =
      deps.clientFactory ??
      ((apiKey: string) =>
        new GoogleGenAI({ apiKey }) as unknown as InteractionsClientLike);
    this.getKey = deps.getKey ?? resolveGeminiApiKey;
    this.getDefaultModel =
      deps.getDefaultModel ?? (() => getAiSettings().defaultModel);
    this.getDefaultSearchGrounding =
      deps.getDefaultSearchGrounding ??
      (() => getAiSettings().defaultUseSearchGrounding);
  }

  private getClient(overrideKey?: string): InteractionsClientLike {
    const key = overrideKey?.trim() || this.getKey().apiKey;
    if (!key) {
      throw new Error(
        'Er is nog geen Gemini API-sleutel ingesteld. Vul je sleutel in bij ✨ AI Studio → API Instellingen (of zet GEMINI_API_KEY in je omgeving).'
      );
    }
    const cached = this.clientCache.get(key);
    if (cached) return cached;
    const client = this.clientFactory(key);
    this.clientCache.set(key, client);
    return client;
  }

  private async runInteraction(
    params: Record<string, unknown>,
    overrideKey?: string,
    timeoutMs = 90_000
  ): Promise<Record<string, unknown>> {
    const client = this.getClient(overrideKey);
    const makeOptions = () => ({
      timeout: timeoutMs,
      signal: AbortSignal.timeout(timeoutMs),
      // Prevent SDK from silently retrying 429s 4x (which multiplies quota hits).
      retry_codes: ['408', '409', '5XX'],
    });
    try {
      return await client.interactions.create(params, makeOptions());
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if ((msg.includes('429') || msg.includes('resource_exhausted')) && !isZeroQuotaError(err)) {
        await new Promise((r) => setTimeout(r, 900));
        try {
          return await client.interactions.create(params, makeOptions());
        } catch (retryErr) {
          throw toFriendlyAiError(retryErr, params);
        }
      }
      throw toFriendlyAiError(err, params);
    }
  }

  async testConnection(overrideKey?: string): Promise<{
    ok: boolean;
    modelUsed: string;
    message: string;
  }> {
    const model = this.getDefaultModel();
    const res = await this.runInteraction(
      {
        model,
        input: 'Antwoord uitsluitend met het woord: OK',
        store: false,
      },
      overrideKey,
      15_000
    );
    const text = extractOutputText(res);
    return {
      ok: true,
      modelUsed: model,
      message: text
        ? `Verbinding met ${model} gelukt!`
        : `Verbonden met ${model}.`,
    };
  }

  async generateFullQuiz(
    req: AiGenerateQuizRequest
  ): Promise<AiQuizGenerationResponse> {
    const model = req.model ?? this.getDefaultModel();
    const useSearch = req.useSearchGrounding ?? this.getDefaultSearchGrounding();
    const roundCount = Math.max(1, Math.min(5, req.roundCount ?? 3));
    const qPerRound = Math.max(2, Math.min(8, req.questionsPerRound ?? 4));
    const includeReroll = req.includeRerollPool ?? true;
    const rerollCatCount = Math.max(1, Math.min(6, req.rerollCategoryCount ?? 4));
    const rerollQPerCat = Math.max(2, Math.min(6, req.rerollQuestionsPerCategory ?? 4));

    const promptText = req.previousInteractionId && req.refineInstruction?.trim()
      ? `Pas het vorige quizvoorstel aan volgens deze feedback van de quizmaster:
"${req.refineInstruction.trim()}"
Geef de volledige bijgewerkte quiz terug in exact hetzelfde JSON-formaat.`
      : `Maak een complete, superleuke quiz op basis van deze wensen:
- Onderwerp / Prompt: "${(req.prompt ?? '').trim()}"
- Doelgroep: ${req.audience?.trim() || 'Familie met Gen Z & ouders/grootouders'}
- Moeilijkheidsgraad: ${req.difficulty ?? 'gemiddeld'}
- Aantal rondes: ${roundCount} met elk ${qPerRound} gevarieerde vragen
- Toegestane vraagtypes (mix ze leuk): ${formatAllowedTypes(req.allowedTypes)}
- ${
          includeReroll
            ? `Maak ook ${rerollCatCount} thematische Reroll-categorieën in "rerollCategories" met elk ${rerollQPerCat} unieke reservevragen (ook gevarieerde types!).`
            : 'Laat "rerollCategories" leeg ([]).'
        }`;

    const interaction = await this.runInteraction({
      model,
      input: promptText,
      system_instruction: SYSTEM_INSTRUCTION,
      ...(req.previousInteractionId
        ? { previous_interaction_id: req.previousInteractionId }
        : {}),
      ...(useSearch ? { tools: [{ type: 'google_search' }] } : {}),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUIZ_GENERATION_JSON_SCHEMA,
      },
    });

    const parsed = parseJsonResponse(
      extractOutputText(interaction),
      ZodQuizGenerationSchema
    );
    const { preview, warnings } = sanitizeAiQuizGeneration(parsed);
    return {
      interactionId: String(interaction.id ?? ''),
      preview,
      sources: extractGroundingSources(interaction),
      usage: extractTokenUsage(interaction),
      modelUsed: model,
      warnings,
    };
  }

  async suggestQuestions(
    req: AiSuggestQuestionsRequest
  ): Promise<AiQuestionsSuggestionResponse> {
    const model = req.model ?? this.getDefaultModel();
    const useSearch = req.useSearchGrounding ?? this.getDefaultSearchGrounding();
    const count = Math.max(1, Math.min(8, req.count ?? 3));
    const existing = (req.existingPrompts ?? []).slice(0, 40);

    const promptText = req.previousInteractionId && req.refineInstruction?.trim()
      ? `Pas de vorige voorgestelde vragen aan volgens deze feedback: "${req.refineInstruction.trim()}". Lever exact ${count} vragen in JSON terug.`
      : `Bedenk ${count} gloednieuwe, originele vragen voor ${
          req.targetKind === 'reroll' ? 'de Reroll-categorie' : 'de ronde'
        } "${req.targetTitle?.trim() || 'Algemeen'}".
- Prompt / Thema: "${(req.prompt ?? '').trim()}"
- Doelgroep: ${req.audience?.trim() || 'Familie + Gen Z'}
- Moeilijkheidsgraad: ${req.difficulty ?? 'gemiddeld'}
- Toegestane vraagtypes: ${formatAllowedTypes(req.allowedTypes)}
${
  existing.length > 0
    ? `- Bestaande vragen die je ABSOLUUT NIET mag herhalen of parafraseren:\n${existing
        .map((p, i) => `  ${i + 1}. ${p}`)
        .join('\n')}`
    : ''
}`;

    const interaction = await this.runInteraction({
      model,
      input: promptText,
      system_instruction: SYSTEM_INSTRUCTION,
      ...(req.previousInteractionId
        ? { previous_interaction_id: req.previousInteractionId }
        : {}),
      ...(useSearch ? { tools: [{ type: 'google_search' }] } : {}),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUESTIONS_LIST_JSON_SCHEMA,
      },
    });

    const parsed = parseJsonResponse(
      extractOutputText(interaction),
      ZodQuestionsListSchema
    );
    const { questions, warnings } = sanitizeAndValidateQuestions(parsed.questions, {
      existingPrompts: existing,
      fallbackCategory:
        req.targetKind === 'reroll' ? req.targetTitle?.trim() : undefined,
      roundTitle:
        req.targetKind === 'round' ? req.targetTitle?.trim() : undefined,
    });

    return {
      interactionId: String(interaction.id ?? ''),
      questions,
      sources: extractGroundingSources(interaction),
      usage: extractTokenUsage(interaction),
      modelUsed: model,
      warnings,
    };
  }

  async generateRerollCategories(
    req: AiGenerateRerollCategoriesRequest
  ): Promise<AiRerollCategoriesResponse> {
    const model = req.model ?? this.getDefaultModel();
    const useSearch = req.useSearchGrounding ?? this.getDefaultSearchGrounding();
    const catCount = Math.max(1, Math.min(6, req.categoryCount ?? 4));
    const qPerCat = Math.max(2, Math.min(6, req.questionsPerCategory ?? 4));
    const existingCats = req.existingCategories ?? [];
    const existingPrompts = (req.existingPrompts ?? []).slice(0, 40);

    const promptText = req.previousInteractionId && req.refineInstruction?.trim()
      ? `Pas de voorgestelde Reroll-categorieën aan volgens: "${req.refineInstruction.trim()}". Geef ${catCount} categorieën met elk ${qPerCat} vragen terug.`
      : `Bedenk ${catCount} creatieve, uitnodigende Reroll-categorieën (met passende emoji voorop, bijv. "🎬 ...", "🍔 ...") met elk ${qPerCat} vlotte reservevragen.
- Thema / Prompt: "${(req.prompt ?? '').trim()}"
- Doelgroep: ${req.audience?.trim() || 'Familie + Gen Z'}
- Moeilijkheidsgraad: ${req.difficulty ?? 'gemiddeld'}
- Toegestane vraagtypes: ${formatAllowedTypes(req.allowedTypes)}
${existingCats.length > 0 ? `- Vermijd reeds bestaande categorieën: ${existingCats.join(', ')}` : ''}
${
  existingPrompts.length > 0
    ? `- Bestaande vragen die niet herhaald mogen worden:\n${existingPrompts
        .map((p, i) => `  ${i + 1}. ${p}`)
        .join('\n')}`
    : ''
}`;

    const interaction = await this.runInteraction({
      model,
      input: promptText,
      system_instruction: SYSTEM_INSTRUCTION,
      ...(req.previousInteractionId
        ? { previous_interaction_id: req.previousInteractionId }
        : {}),
      ...(useSearch ? { tools: [{ type: 'google_search' }] } : {}),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: REROLL_CATEGORIES_JSON_SCHEMA,
      },
    });

    const parsed = parseJsonResponse(
      extractOutputText(interaction),
      ZodRerollCategoriesSchema
    );

    const seen = [...existingPrompts];
    const categories: Record<string, Question[]> = {};
    const warnings: string[] = [];

    for (const cat of parsed.categories) {
      const catName = cat.name.trim();
      if (!catName) continue;
      const res = sanitizeAndValidateQuestions(cat.questions, {
        existingPrompts: seen,
        fallbackCategory: catName,
      });
      warnings.push(...res.warnings);
      for (const q of res.questions) seen.push(q.prompt);
      if (res.questions.length > 0) {
        categories[catName] = res.questions;
      }
    }

    return {
      interactionId: String(interaction.id ?? ''),
      categories,
      sources: extractGroundingSources(interaction),
      usage: extractTokenUsage(interaction),
      modelUsed: model,
      warnings,
    };
  }

  async rewriteQuestion(
    req: AiRewriteQuestionRequest
  ): Promise<AiRewriteQuestionResponse> {
    const model = req.model ?? this.getDefaultModel();
    const useSearch = req.useSearchGrounding ?? this.getDefaultSearchGrounding();

    const actionPrompts: Record<AiRewriteQuestionRequest['action'], string> = {
      funnier:
        'Maak de vraag en antwoordopties/uitleg veel grappiger en speelser (Gen Z / gezellige familiestijl), terwijl het juiste antwoord feitelijk blijft kloppen.',
      easier:
        'Maak de vraag iets toegankelijker en makkelijker voor de hele familie (incl. opa/oma).',
      harder:
        'Maak de vraag uitdagender en scherper met overtuigendere afleiders.',
      add_explanation:
        'Behoud de vraag zelf, maar schrijf een verrassende, leuke 1-2 zinnen uitleg ("explanation").',
      change_type: `Zet deze vraag slim om naar het vraagtype "${req.targetType ?? 'multiple_choice'}" met bijpassende opties/config.`,
      custom:
        req.customInstruction?.trim() ||
        'Verbeter de formulering en duidelijkheid van deze vraag.',
    };

    const interaction = await this.runInteraction({
      model,
      input: `Herschrijf deze bestaande quizvraag:
${JSON.stringify(req.question, null, 2)}

Opdracht: ${actionPrompts[req.action]}
${req.customInstruction?.trim() && req.action !== 'custom' ? `Extra aanwijzing: ${req.customInstruction.trim()}` : ''}`,
      system_instruction: SYSTEM_INSTRUCTION,
      ...(useSearch ? { tools: [{ type: 'google_search' }] } : {}),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: SINGLE_QUESTION_WRAPPER_JSON_SCHEMA,
      },
    });

    const parsed = parseJsonResponse(
      extractOutputText(interaction),
      ZodSingleQuestionSchema
    );
    const { question } = sanitizeSingleAiQuestion(parsed.question, {
      preserveId: req.question.id,
      fallbackCategory: req.question.category,
      roundTitle: req.question.roundTitle,
    });

    if (!question) {
      throw new Error('De AI gaf geen geldige herschreven vraag terug.');
    }

    // Preserve any attached media and pinConfig from the original question
    if (req.question.media) {
      question.media = { ...req.question.media };
    }
    if (req.question.type === 'pin_image' && req.action !== 'change_type') {
      question.type = 'pin_image';
      delete question.options;
      delete question.correctOptionIds;
      if (req.question.pinConfig) {
        question.pinConfig = { ...req.question.pinConfig };
      }
    }

    return {
      question,
      sources: extractGroundingSources(interaction),
      usage: extractTokenUsage(interaction),
      modelUsed: model,
    };
  }

  async importPdfWithAi(
    pdfBuffer: Buffer,
    fallbackTitle = 'AI PDF KerstQuiz'
  ): Promise<AiPdfImportResponse> {
    const model = this.getDefaultModel();
    const base64Pdf = pdfBuffer.toString('base64');

    const interaction = await this.runInteraction({
      model,
      system_instruction: SYSTEM_INSTRUCTION,
      input: [
        {
          type: 'text',
          text: `Extraheer ALLE quizvragen, rondes en eventuele reroll/reserve-categorieën uit dit PDF-document (ook als het rommelig is opgemaakt of kolommen/tabellen heeft).
Zet ze om naar geldige quizvragen volgens het schema. Gebruik "${fallbackTitle}" als titel als het document zelf geen duidelijke titel heeft.`,
        },
        {
          type: 'document',
          data: base64Pdf,
          mime_type: 'application/pdf',
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUIZ_GENERATION_JSON_SCHEMA,
      },
    });

    const parsed = parseJsonResponse(
      extractOutputText(interaction),
      ZodQuizGenerationSchema
    );
    const { preview } = sanitizeAiQuizGeneration(parsed);
    return {
      preview,
      usage: extractTokenUsage(interaction),
      modelUsed: model,
    };
  }

  async gradeOpenAnswers(
    req: AiGradeOpenAnswersRequest
  ): Promise<AiGradeOpenAnswersResponse> {
    if (req.answers.length === 0) {
      return { judgments: [], usage: {}, modelUsed: 'gemini-3.5-flash-lite' };
    }

    const primaryModel = 'gemini-3.5-flash-lite';
    const fallbackModel = this.getDefaultModel();

    const inputPrompt = `Je bent de eerlijke maar gezellige jury-assistent bij een Nederlandse familiequiz.
Vraag: "${req.questionPrompt}"
Geaccepteerde antwoorden: ${
      req.acceptedAnswers.length > 0
        ? req.acceptedAnswers.join(' | ')
        : '(geen vooraf vastgelegde antwoorden — beoordeel op inhoudelijke juistheid)'
    }

Beoordeel elk ingezonden spelerantwoord. Wees tolerant voor spelfouten, synoniemen en duidelijke omschrijvingen die hetzelfde bedoelen (bijv. "gierige man uit Dickens" = Scrooge), maar keur foute gokken af.
Antwoorden om te beoordelen:
${req.answers
  .map((a) => `- playerId="${a.playerId}" (${a.playerName}): "${a.text}"`)
  .join('\n')}`;

    const buildParams = (model: string) => ({
      model,
      input: inputPrompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: OPEN_GRADING_JSON_SCHEMA,
      },
    });

    let usedModel = primaryModel;
    let interaction: Record<string, unknown>;
    try {
      interaction = await this.runInteraction(buildParams(primaryModel), undefined, 15_000);
    } catch (err) {
      // Fallback to default Gemini 4 model only if flash-lite model is unavailable
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('sleutel') || msg.includes('limiet')) {
        throw err;
      }
      usedModel = fallbackModel;
      interaction = await this.runInteraction(buildParams(fallbackModel), undefined, 15_000);
    }

    const parsed = parseJsonResponse(
      extractOutputText(interaction),
      ZodOpenGradingSchema
    );

    const validIds = new Set(req.answers.map((a) => a.playerId));
    const judgments = parsed.judgments
      .filter((j) => validIds.has(j.playerId))
      .map((j) => ({
        playerId: j.playerId,
        recommendedCorrect: Boolean(j.recommendedCorrect),
        confidence: Math.max(0, Math.min(100, Math.round(j.confidence))),
        reason: j.reason.trim(),
      }));

    return {
      judgments,
      usage: extractTokenUsage(interaction),
      modelUsed: usedModel,
    };
  }
}

export const geminiQuizService = new GeminiQuizService();
