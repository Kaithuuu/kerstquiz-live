import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import type {
  ImportPreviewResult,
  Question,
  QuestionOption,
  Round,
} from '../../../shared/types.js';

const require = createRequire(import.meta.url);
// CRITICAL: load internal implementation directly so pdf-parse never executes its index.js test-file self-check.
const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
  dataBuffer: Uint8Array
) => Promise<{ text: string; numpages?: number }>;

interface ParsedBlock {
  roundTitle: string;
  category: string;
  isReroll: boolean;
  lines: string[];
  questionNumberLabel: string;
}

const ROUND_HEADER_RE = /^(?:ronde|round)(?:\s+(\d+)\s*[:\-–.]?\s*(.*)|\s*:\s*(.*))$/i;
const REROLL_HEADER_RE = /^(?:reroll(?:\s*pool)?|reserve(?:\s*vragen)?)(?:\s+(\d+)\s*[:\-–.]?\s*(.*)|\s*:\s*(.*))$/i;
const CATEGORY_HEADER_RE = /^(?:categorie|category)\s*[:\-–]\s*(.+)$/i;
const QUESTION_START_RE = /^(?:(?:vraag|question|q)\s*)?(\d{1,3})\s*[.):\-]\s*(.+)$/i;
const INLINE_OPTION_RE = /(?:^|\s)(\*?[A-D])\s*[.)]\s+(.+?)(?=(?:\s+\*?[A-D]\s*[.)]\s+)|$)/gi;
const SINGLE_OPTION_RE = /^(\*?)\s*([A-D])\s*[.)]\s*(.+)$/i;
const ANSWER_LINE_RE = /^(?:antwoord|juiste?\s*antwoord|juist|oplossing|answer|correct)\s*[:\-–]\s*(.+)$/i;
const EXPLANATION_LINE_RE = /^(?:uitleg|toelichting|explanation|weetje)\s*[:\-–]\s*(.+)$/i;

function normalizeSimple(val: string): string {
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function buildQuestionFromBlock(
  block: ParsedBlock,
  warnings: string[]
): Question | null {
  if (block.lines.length === 0) return null;

  const promptParts: string[] = [];
  const options: QuestionOption[] = [];
  const markedCorrectLetters = new Set<string>();
  let explicitAnswerText = '';
  let explanation: string | undefined;

  const optionIds = ['a', 'b', 'c', 'd'];

  for (const rawLine of block.lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const ansMatch = line.match(ANSWER_LINE_RE);
    if (ansMatch) {
      explicitAnswerText = ansMatch[1].trim();
      continue;
    }

    const expMatch = line.match(EXPLANATION_LINE_RE);
    if (expMatch) {
      explanation = expMatch[1].trim();
      continue;
    }

    // Check if multiple inline options appear on the same line (e.g. "A) Rood  B) Groen")
    const inlineMatches = Array.from(line.matchAll(INLINE_OPTION_RE));
    if (inlineMatches.length >= 2) {
      for (const m of inlineMatches) {
        const rawTag = m[1];
        const letter = rawTag.replace('*', '').toLowerCase();
        let text = m[2].trim();
        const hasStar = rawTag.includes('*') || /\*\s*$/.test(text) || /\(juist\)|\[x\]/i.test(text);
        text = text.replace(/\*+$/, '').replace(/\(juist\)|\[x\]/gi, '').trim();
        if (optionIds.includes(letter) && text) {
          if (!options.some((o) => o.id === letter)) {
            options.push({ id: letter, text });
          }
          if (hasStar) {
            markedCorrectLetters.add(letter);
          }
        }
      }
      continue;
    }

    const optMatch = line.match(SINGLE_OPTION_RE);
    if (optMatch) {
      const leadingStar = optMatch[1] === '*';
      const letter = optMatch[2].toLowerCase();
      let text = optMatch[3].trim();
      const trailingMark = /\*\s*$/.test(text) || /\(juist\)|\[x\]/i.test(text);
      text = text.replace(/\*+$/, '').replace(/\(juist\)|\[x\]/gi, '').trim();
      if (!options.some((o) => o.id === letter)) {
        options.push({ id: letter, text });
      }
      if (leadingStar || trailingMark) {
        markedCorrectLetters.add(letter);
      }
      continue;
    }

    // Still part of the prompt (before options/answer appear)
    if (options.length === 0 && !explicitAnswerText) {
      promptParts.push(line);
    }
  }

  const prompt = promptParts.join(' ').replace(/\s+/g, ' ').trim();
  if (!prompt) return null;

  const baseId = `pdf-${crypto.randomUUID().slice(0, 8)}`;

  // 1. Multiple choice / Multi select / True-False if options exist
  if (options.length >= 2) {
    const optTextsNorm = options.map((o) => normalizeSimple(o.text));
    const isTrueFalseOpts =
      options.length === 2 &&
      ((optTextsNorm.includes('waar') && optTextsNorm.includes('niet waar')) ||
        (optTextsNorm.includes('juist') && optTextsNorm.includes('onjuist')) ||
        (optTextsNorm.includes('true') && optTextsNorm.includes('false')));

    if (isTrueFalseOpts) {
      const normAns = normalizeSimple(explicitAnswerText);
      let correctId = 'true';
      if (markedCorrectLetters.size === 1) {
        const chosen = Array.from(markedCorrectLetters)[0];
        const chosenOpt = options.find((o) => o.id === chosen);
        const normChosen = normalizeSimple(chosenOpt?.text ?? '');
        correctId =
          normChosen === 'niet waar' || normChosen === 'onjuist' || normChosen === 'false'
            ? 'false'
            : 'true';
      } else if (
        normAns === 'niet waar' ||
        normAns === 'onwaar' ||
        normAns === 'onjuist' ||
        normAns === 'false' ||
        normAns === 'nee' ||
        normAns === 'b'
      ) {
        correctId = 'false';
      } else if (
        !normAns &&
        markedCorrectLetters.size === 0
      ) {
        warnings.push(
          `Vraag ${block.questionNumberLabel} ("${prompt.slice(0, 38)}..."): Geen goed antwoord gevonden; standaard op "Waar" gezet.`
        );
      }

      return {
        id: baseId,
        type: 'true_false',
        prompt,
        category: block.category,
        roundTitle: block.isReroll ? undefined : block.roundTitle,
        options: [
          { id: 'true', text: 'Waar' },
          { id: 'false', text: 'Niet waar' },
        ],
        correctOptionIds: [correctId],
        timeLimitSec: 20,
        basePoints: 1000,
        explanation,
      };
    }

    // Extract letters from explicitAnswerText
    const correctIds = new Set<string>(markedCorrectLetters);
    if (explicitAnswerText) {
      const parts = explicitAnswerText
        .split(/[,;&+/]+|\ben\b/i)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const p of parts) {
        const singleLetter = p.match(/^([A-D])(?:\s*[.)].*)?$/i);
        if (singleLetter) {
          const lid = singleLetter[1].toLowerCase();
          if (options.some((o) => o.id === lid)) {
            correctIds.add(lid);
            continue;
          }
        }
        const normP = normalizeSimple(p);
        const byText = options.find((o) => normalizeSimple(o.text) === normP);
        if (byText) {
          correctIds.add(byText.id);
        }
      }
    }

    if (correctIds.size === 0) {
      warnings.push(
        `Vraag ${block.questionNumberLabel} ("${prompt.slice(0, 38)}..."): Geen juist antwoord gemarkeerd (* of Antwoord:). Controleer het juiste antwoord in de wizard.`
      );
    }

    const finalCorrect =
      correctIds.size > 0 ? Array.from(correctIds) : [options[0].id];

    return {
      id: baseId,
      type: finalCorrect.length > 1 ? 'multi_select' : 'multiple_choice',
      prompt,
      category: block.category,
      roundTitle: block.isReroll ? undefined : block.roundTitle,
      options,
      correctOptionIds: finalCorrect,
      timeLimitSec: finalCorrect.length > 1 ? 30 : 25,
      basePoints: 1000,
      explanation,
    };
  }

  // 2. Check Waar / Niet waar without explicit A/B options
  const normAns = normalizeSimple(explicitAnswerText);
  if (
    normAns === 'waar' ||
    normAns === 'niet waar' ||
    normAns === 'onwaar' ||
    normAns === 'juist' ||
    normAns === 'onjuist' ||
    normAns === 'true' ||
    normAns === 'false' ||
    /^(?:waar\s*of\s*niet\s*waar|stelling)\s*:/i.test(prompt)
  ) {
    const isFalse =
      normAns === 'niet waar' ||
      normAns === 'onwaar' ||
      normAns === 'onjuist' ||
      normAns === 'false';
    if (!normAns) {
      warnings.push(
        `Vraag ${block.questionNumberLabel} ("${prompt.slice(0, 38)}..."): Waar/Niet waar zonder Antwoord:-regel; standaard op "Waar" gezet.`
      );
    }
    return {
      id: baseId,
      type: 'true_false',
      prompt,
      category: block.category,
      roundTitle: block.isReroll ? undefined : block.roundTitle,
      options: [
        { id: 'true', text: 'Waar' },
        { id: 'false', text: 'Niet waar' },
      ],
      correctOptionIds: [isFalse ? 'false' : 'true'],
      timeLimitSec: 20,
      basePoints: 1000,
      explanation,
    };
  }

  // 3. Numeric slider heuristic if answer is purely numeric or prompt mentions "hoeveel / welk jaar" + numeric answer
  if (explicitAnswerText && /^-?\d+(?:[.,]\d+)?$/.test(explicitAnswerText.trim())) {
    const val = Number(explicitAnswerText.trim().replace(',', '.'));
    if (!Number.isNaN(val)) {
      const isYear = val >= 1500 && val <= 2100 && Number.isInteger(val);
      const rawMin = isYear ? Math.max(1000, val - 80) : Math.min(0, Math.floor(val * 0.5));
      const rawMax = isYear ? Math.min(2050, val + 50) : Math.max(100, Math.ceil(val * 2));
      const min = Math.min(rawMin, val);
      const max = Math.max(rawMax, val);
      const tolerance = Math.max(1, Math.round((max - min) * 0.1));
      return {
        id: baseId,
        type: 'slider',
        prompt,
        category: block.category,
        roundTitle: block.isReroll ? undefined : block.roundTitle,
        sliderConfig: {
          min,
          max,
          step: 1,
          correctValue: val,
          tolerance,
        },
        timeLimitSec: 25,
        basePoints: 1000,
        explanation,
      };
    }
  }

  // 4. Fallback to open_text
  const acceptedAnswers = explicitAnswerText
    ? explicitAnswerText
        .split(/[|;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  if (acceptedAnswers.length === 0) {
    warnings.push(
      `Vraag ${block.questionNumberLabel} ("${prompt.slice(0, 38)}..."): Geen "Antwoord:" gevonden; geïmporteerd als open vraag.`
    );
  }

  return {
    id: baseId,
    type: 'open_text',
    prompt,
    category: block.category,
    roundTitle: block.isReroll ? undefined : block.roundTitle,
    acceptedAnswers,
    timeLimitSec: 25,
    basePoints: 1000,
    explanation,
  };
}

export function parsePdfText(
  rawText: string,
  title = 'Geïmporteerde PDF KerstQuiz'
): ImportPreviewResult {
  const warnings: string[] = [];
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim());

  let currentRound = 'Ronde 1';
  let currentCategory = 'Algemeen';
  let inRerollSection = false;
  let currentBlock: ParsedBlock | null = null;
  const blocks: ParsedBlock[] = [];

  const flushBlock = () => {
    if (currentBlock && currentBlock.lines.length > 0) {
      blocks.push(currentBlock);
    }
    currentBlock = null;
  };

  for (const line of lines) {
    if (!line) continue;

    // Check Reroll header
    const rerollMatch = line.match(REROLL_HEADER_RE);
    if (rerollMatch) {
      flushBlock();
      inRerollSection = true;
      const cat = (rerollMatch[2] ?? rerollMatch[3])?.trim();
      if (cat) {
        currentCategory = cat;
      }
      continue;
    }

    // Check Round header
    const roundMatch = line.match(ROUND_HEADER_RE);
    if (roundMatch && line.length < 90) {
      flushBlock();
      inRerollSection = false;
      const num = roundMatch[1];
      const subtitle = (roundMatch[2] ?? roundMatch[3])?.trim();
      currentRound = subtitle
        ? num
          ? `Ronde ${num}: ${subtitle}`
          : subtitle
        : num
          ? `Ronde ${num}`
          : line;
      continue;
    }

    // Check Category header
    const catMatch = line.match(CATEGORY_HEADER_RE);
    if (catMatch) {
      flushBlock();
      currentCategory = catMatch[1].trim();
      continue;
    }

    // Check Question start
    const qMatch = line.match(QUESTION_START_RE);
    if (qMatch) {
      flushBlock();
      currentBlock = {
        roundTitle: currentRound,
        category: currentCategory,
        isReroll: inRerollSection,
        questionNumberLabel: qMatch[1],
        lines: [qMatch[2].trim()],
      };
      continue;
    }

    if (currentBlock) {
      currentBlock.lines.push(line);
    }
  }
  flushBlock();

  const roundsMap = new Map<string, Round>();
  const rerollPool: Record<string, Question[]> = {};

  for (const block of blocks) {
    const q = buildQuestionFromBlock(block, warnings);
    if (!q) continue;

    if (block.isReroll) {
      const cat = block.category || 'Algemeen';
      if (!rerollPool[cat]) {
        rerollPool[cat] = [];
      }
      rerollPool[cat].push(q);
    } else {
      let round = roundsMap.get(block.roundTitle);
      if (!round) {
        round = {
          id: `round-${roundsMap.size + 1}`,
          title: block.roundTitle,
          questions: [],
        };
        roundsMap.set(block.roundTitle, round);
      }
      round.questions.push(q);
    }
  }

  const rounds = Array.from(roundsMap.values());
  const totalQuestions = rounds.reduce((sum, r) => sum + r.questions.length, 0);
  const rerollQuestionsCount = Object.values(rerollPool).reduce(
    (sum, list) => sum + list.length,
    0
  );

  if (totalQuestions === 0 && rerollQuestionsCount === 0) {
    warnings.push(
      'Geen genummerde vragen herkend in de PDF (gebruik bijv. "1. Vraagtekst", "A) ...", "Antwoord: A").'
    );
  }

  return {
    title,
    rounds,
    rerollPool,
    warnings,
    totalQuestions,
    rerollQuestionsCount,
  };
}

export async function parsePdfBuffer(
  buffer: Uint8Array,
  title = 'Geïmporteerde PDF KerstQuiz'
): Promise<ImportPreviewResult> {
  const parsed = await pdfParse(new Uint8Array(buffer));
  return parsePdfText(parsed.text ?? '', title);
}
