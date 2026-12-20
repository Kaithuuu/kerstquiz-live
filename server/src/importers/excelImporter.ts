import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import type {
  ImportPreviewResult,
  Question,
  QuestionOption,
  QuestionType,
  Round,
} from '../../../shared/types.js';

const TEMPLATE_HEADERS = [
  'Ronde',
  'Categorie',
  'Type',
  'Vraag',
  'Optie A',
  'Optie B',
  'Optie C',
  'Optie D',
  'Goed Antwoord',
  'Tijd (sec)',
  'Punten',
  'Uitleg',
  'Min',
  'Max',
  'Stap',
  'Eenheid',
  'Tolerantie',
  'Afbeelding URL',
  'Blur Reveal',
  'Audio URL',
];

function normalizeKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  ronde: 'round',
  round: 'round',
  roundtitle: 'round',
  rondetitel: 'round',

  categorie: 'category',
  category: 'category',
  cat: 'category',

  type: 'type',
  vraagtype: 'type',
  questiontype: 'type',

  vraag: 'prompt',
  question: 'prompt',
  prompt: 'prompt',
  stelling: 'prompt',

  optiea: 'optA',
  optiona: 'optA',
  optie1: 'optA',
  option1: 'optA',
  a: 'optA',

  optieb: 'optB',
  optionb: 'optB',
  optie2: 'optB',
  option2: 'optB',
  b: 'optB',

  optiec: 'optC',
  optionc: 'optC',
  optie3: 'optC',
  option3: 'optC',
  c: 'optC',

  optied: 'optD',
  optiond: 'optD',
  optie4: 'optD',
  option4: 'optD',
  d: 'optD',

  goedantwoord: 'answer',
  antwoord: 'answer',
  juistantwoord: 'answer',
  juisteantwoord: 'answer',
  correct: 'answer',
  correctanswer: 'answer',
  answer: 'answer',
  oplossing: 'answer',

  tijdsec: 'timeLimitSec',
  tijd: 'timeLimitSec',
  seconden: 'timeLimitSec',
  time: 'timeLimitSec',
  timesec: 'timeLimitSec',
  timelimit: 'timeLimitSec',
  timelimitsec: 'timeLimitSec',

  punten: 'basePoints',
  points: 'basePoints',
  basepoints: 'basePoints',
  score: 'basePoints',

  uitleg: 'explanation',
  toelichting: 'explanation',
  explanation: 'explanation',

  min: 'min',
  minimum: 'min',

  max: 'max',
  maximum: 'max',

  stap: 'step',
  step: 'step',

  eenheid: 'unit',
  unit: 'unit',

  tolerantie: 'tolerance',
  tolerance: 'tolerance',
  marge: 'tolerance',
  radius: 'tolerance',
  straal: 'tolerance',

  afbeeldingurl: 'imageUrl',
  afbeelding: 'imageUrl',
  plaatje: 'imageUrl',
  imageurl: 'imageUrl',
  image: 'imageUrl',

  blurreveal: 'blurReveal',
  blur: 'blurReveal',
  vervaagd: 'blurReveal',

  audiourl: 'audioUrl',
  audio: 'audioUrl',
  geluid: 'audioUrl',
};

const TYPE_ALIASES: Record<string, QuestionType> = {
  multiplechoice: 'multiple_choice',
  mc: 'multiple_choice',
  meerkeuze: 'multiple_choice',
  meerkeuzevraag: 'multiple_choice',

  multiselect: 'multi_select',
  ms: 'multi_select',
  meerdere: 'multi_select',
  meerdereantwoorden: 'multi_select',
  checkbox: 'multi_select',

  truefalse: 'true_false',
  tf: 'true_false',
  waarnietwaar: 'true_false',
  waaronwaar: 'true_false',
  juistonjuist: 'true_false',
  boolean: 'true_false',

  opentext: 'open_text',
  open: 'open_text',
  openvraag: 'open_text',
  tekst: 'open_text',
  text: 'open_text',

  slider: 'slider',
  schatten: 'slider',
  schatting: 'slider',
  schuifbalk: 'slider',
  getal: 'slider',

  ranking: 'ranking',
  volgorde: 'ranking',
  rangschikken: 'ranking',
  sorteer: 'ranking',

  wordcloud: 'word_cloud',
  woordwolk: 'word_cloud',

  pinimage: 'pin_image',
  pin: 'pin_image',
  kaart: 'pin_image',
  prikker: 'pin_image',
  afbeeldingpin: 'pin_image',

  playervote: 'player_vote',
  stemopspeler: 'player_vote',
  spelerstemmen: 'player_vote',
  wieis: 'player_vote',
  stemmen: 'player_vote',

  playerranking: 'player_ranking',
  spelerrangschikking: 'player_ranking',
  spelerranglijst: 'player_ranking',
  top3spelers: 'player_ranking',
};

let cachedTemplateBuffer: Buffer | null = null;

export function generateExcelTemplateBuffer(): Buffer {
  if (cachedTemplateBuffer) {
    return cachedTemplateBuffer;
  }
  const wb = XLSX.utils.book_new();

  const hoofdquizRows: Array<Array<string | number | boolean>> = [
    TEMPLATE_HEADERS,
    [
      'Ronde 1: Kerstklassiekers',
      'Tradities',
      'multiple_choice',
      'Welk land stuurt elk jaar de kerstboom voor Trafalgar Square in Londen?',
      'Zweden',
      'Noorwegen',
      'Finland',
      'Canada',
      'B',
      25,
      1000,
      'Sinds 1947 schenkt Oslo jaarlijks een spar als dankbetuiging.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Ronde 1: Kerstklassiekers',
      'Rendieren',
      'multi_select',
      'Welke drie namen zijn echte rendieren van de Kerstman?',
      'Dasher',
      'Olaf',
      'Comet',
      'Blitzen',
      'A, C, D',
      30,
      1000,
      'Olaf is de sneeuwpop uit Frozen!',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Ronde 1: Kerstklassiekers',
      'Muziek',
      'true_false',
      'Jingle Bells werd oorspronkelijk geschreven voor Thanksgiving.',
      'Waar',
      'Niet waar',
      '',
      '',
      'Waar',
      20,
      1000,
      'James Lord Pierpont schreef het lied in 1857 voor Thanksgiving.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Ronde 1: Kerstklassiekers',
      'Historie',
      'slider',
      'In welk jaar werd de eerste commerciële kerstkaart gedrukt?',
      '',
      '',
      '',
      '',
      '1843',
      25,
      1000,
      'Sir Henry Cole liet de eerste kerstkaart in 1843 drukken in Londen.',
      1800,
      1940,
      1,
      '',
      15,
      '',
      false,
      '',
    ],
    [
      'Ronde 2: Gezelligheid & Geografie',
      'IJsbreker',
      'word_cloud',
      'Welk woord of lekkernij hoort voor jou onmisbaar bij Kerstavond?',
      '',
      '',
      '',
      '',
      '',
      25,
      250,
      'Iedereen ontvangt punten voor deelname aan de woordwolk!',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Ronde 2: Gezelligheid & Geografie',
      'Literatuur',
      'open_text',
      'Hoe heet de gierige hoofdpersoon uit A Christmas Carol?',
      '',
      '',
      '',
      '',
      'Ebenezer Scrooge | Scrooge',
      25,
      1000,
      'Geldwolf Ebenezer Scrooge wordt bezocht door drie kerstgeesten.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Ronde 2: Gezelligheid & Geografie',
      'Geografie',
      'pin_image',
      'Waar op de kaart ligt Rovaniemi (Fins Lapland)?',
      '',
      '',
      '',
      '',
      '0.68, 0.24',
      30,
      1000,
      'Rovaniemi ligt op de Poolcirkel in Noord-Finland.',
      '',
      '',
      '',
      '',
      0.09,
      '/assets/kerst-wereldkaart.svg',
      false,
      '',
    ],
    [
      'Ronde 2: Gezelligheid & Geografie',
      'Kerstfilms',
      'ranking',
      'Zet deze kerstfilms van oudst (boven) naar nieuwst (onder).',
      "It's a Wonderful Life",
      'Home Alone',
      'Love Actually',
      'Klaus',
      'A, B, C, D',
      35,
      1000,
      '1946 → 1990 → 2003 → 2019.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Ronde 3: De Kerstfinale',
      'Scherpe Ogen',
      'multiple_choice',
      'Hoeveel kerstsokken hangen er aan de schoorsteenmantel?',
      '2 kerstsokken',
      '3 kerstsokken',
      '4 kerstsokken',
      '5 kerstsokken',
      'C',
      25,
      1200,
      'Er hangen 4 gekleurde sokken op een rij.',
      '',
      '',
      '',
      '',
      '',
      '/assets/kerst-woonkamer.svg',
      true,
      '',
    ],
    [
      'Ronde 3: De Kerstfinale',
      'Familie-Stemming',
      'player_vote',
      'Wie aan tafel eet stiekem de meeste kerstkransjes op?',
      '',
      '',
      '',
      '',
      'consensus',
      30,
      1000,
      'Laat "Goed Antwoord" op consensus (of gebruik fun_only / winner_gets_points).',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Ronde 3: De Kerstfinale',
      'Familie-Ranglijst',
      'player_ranking',
      'Wie zijn volgens jou de Top 3 grappigste mensen aan tafel?',
      '',
      '',
      '',
      '',
      'consensus',
      35,
      1000,
      'Spelers kiezen hun #1, #2 en #3 uit alle deelnemers.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
  ];

  const rerollRows: Array<Array<string | number | boolean>> = [
    TEMPLATE_HEADERS,
    [
      'Reroll',
      '🎬 Kerstfilms & Muziek',
      'multiple_choice',
      'In welke stad verdwaalt Kevin in Home Alone 2?',
      'Chicago',
      'New York City',
      'Boston',
      'Miami',
      'B',
      20,
      1000,
      'Home Alone 2: Lost in New York (1992).',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Reroll',
      '🍽️ Kerstdiner & Drank',
      'multiple_choice',
      'Uit welk land komt het hoge kerstbrood Panettone oorspronkelijk?',
      'Spanje',
      'Italië',
      'Frankrijk',
      'Oostenrijk',
      'B',
      20,
      1000,
      'Panettone komt uit Milaan, Italië.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Reroll',
      '🌍 Kerst Over De Wereld',
      'true_false',
      'In Japan is het populair om op Kerstavond kip bij KFC te eten.',
      'Waar',
      'Niet waar',
      '',
      '',
      'Waar',
      20,
      1000,
      'Miljoenen Japanse families bestellen weken vooraf een kerst-emmer bij KFC.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
    [
      'Reroll',
      '❄️ Winter & Familie-Trivia',
      'open_text',
      'Welk rendier heeft een bekende lichtgevende rode neus?',
      '',
      '',
      '',
      '',
      'Rudolph | Rudolf',
      20,
      1000,
      'Rudolph the Red-Nosed Reindeer ontstond in 1939.',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '',
    ],
  ];

  const wsMain = XLSX.utils.aoa_to_sheet(hoofdquizRows);
  const wsReroll = XLSX.utils.aoa_to_sheet(rerollRows);

  const colWidths = [
    { wch: 28 },
    { wch: 24 },
    { wch: 16 },
    { wch: 52 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 22 },
    { wch: 11 },
    { wch: 10 },
    { wch: 42 },
    { wch: 8 },
    { wch: 8 },
    { wch: 8 },
    { wch: 10 },
    { wch: 11 },
    { wch: 28 },
    { wch: 12 },
    { wch: 22 },
  ];
  wsMain['!cols'] = colWidths;
  wsReroll['!cols'] = colWidths;

  XLSX.utils.book_append_sheet(wb, wsMain, 'Hoofdquiz');
  XLSX.utils.book_append_sheet(wb, wsReroll, 'RerollPool');

  const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  cachedTemplateBuffer = Buffer.from(out);
  return cachedTemplateBuffer;
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function cellToNumber(value: unknown): number | null {
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return value;
  }
  const str = cellToString(value).replace(',', '.');
  if (!str) return null;
  const num = Number(str);
  return Number.isNaN(num) ? null : num;
}

function cellToBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  const norm = normalizeKey(cellToString(value));
  return norm === 'true' || norm === 'waar' || norm === 'ja' || norm === '1' || norm === 'yes';
}

function mapRawRow(raw: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const alias = HEADER_ALIASES[normalizeKey(k)];
    if (alias && mapped[alias] === undefined) {
      mapped[alias] = v;
    }
  }
  return mapped;
}

function resolveOptionIdsFromAnswer(
  answerStr: string,
  options: QuestionOption[]
): string[] {
  if (!answerStr.trim()) return [];
  const tokens = answerStr
    .split(/[,;|]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const ids: string[] = [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    const byId = options.find((opt) => opt.id.toLowerCase() === lower);
    if (byId) {
      ids.push(byId.id);
      continue;
    }
    const numIdx = ['1', '2', '3', '4'].indexOf(token);
    if (numIdx >= 0 && options[numIdx]) {
      ids.push(options[numIdx].id);
      continue;
    }
    const normToken = normalizeKey(token);
    const byText = options.find((opt) => normalizeKey(opt.text) === normToken);
    if (byText) {
      ids.push(byText.id);
    }
  }
  return Array.from(new Set(ids));
}

function parsePinCoordinates(
  answerStr: string,
  toleranceVal: number | null
): { targetX: number; targetY: number; radius: number } | null {
  const raw = answerStr.trim();
  if (!raw) return null;

  // Support "0.68, 0.24", "0,68; 0,24", or "0.68, 0.24, 0.09"
  const parts = raw.includes(';')
    ? raw
        .split(';')
        .map((p) => p.trim())
        .filter(Boolean)
    : raw
        .split(/[\s]+|,(?=\s*\d)/)
        .map((p) => p.trim())
        .filter(Boolean);

  let nums = parts
    .map((p) => Number(p.replace(',', '.')))
    .filter((n) => !Number.isNaN(n));

  if (nums.length < 2 && !raw.includes(';')) {
    // Try splitting by any comma
    nums = raw
      .split(',')
      .map((p) => Number(p.trim()))
      .filter((n) => !Number.isNaN(n));
  }

  if (nums.length < 2) return null;

  const targetX = Math.max(0, Math.min(1, nums[0]));
  const targetY = Math.max(0, Math.min(1, nums[1]));
  const radius =
    nums[2] && nums[2] > 0
      ? nums[2]
      : toleranceVal && toleranceVal > 0
        ? toleranceVal
        : 0.09;

  return { targetX, targetY, radius };
}

function parseRowToQuestion(
  mapped: Record<string, unknown>,
  rowLabel: string,
  warnings: string[]
): { roundName: string; category: string; question: Question } | null {
  const prompt = cellToString(mapped.prompt);
  if (!prompt) {
    return null;
  }

  const roundName = cellToString(mapped.round) || 'Ronde 1';
  const category = cellToString(mapped.category) || 'Algemeen';

  const rawType = cellToString(mapped.type);
  const normType = normalizeKey(rawType);
  let qType: QuestionType = TYPE_ALIASES[normType] ?? 'multiple_choice';
  if (rawType && !TYPE_ALIASES[normType]) {
    warnings.push(
      `${rowLabel}: Onbekend vraagtype "${rawType}", standaard ingesteld op multiple_choice.`
    );
  }

  const rawOptions = [
    cellToString(mapped.optA),
    cellToString(mapped.optB),
    cellToString(mapped.optC),
    cellToString(mapped.optD),
  ];
  const optionLetters = ['a', 'b', 'c', 'd'];
  const options: QuestionOption[] = [];
  rawOptions.forEach((txt, idx) => {
    if (txt) {
      options.push({ id: optionLetters[idx], text: txt });
    }
  });

  // Infer open_text if no options were given and type wasn't explicitly set to non-option type
  if (
    !rawType &&
    options.length === 0 &&
    cellToString(mapped.answer) &&
    cellToNumber(mapped.min) === null
  ) {
    qType = 'open_text';
  }

  const answerStr = cellToString(mapped.answer);
  const timeVal = cellToNumber(mapped.timeLimitSec);
  const timeLimitSec =
    timeVal && timeVal > 0 ? Math.round(timeVal) : qType === 'ranking' ? 35 : 25;

  const pointsVal = cellToNumber(mapped.basePoints);
  const basePoints =
    pointsVal && pointsVal > 0
      ? Math.round(pointsVal)
      : qType === 'word_cloud'
        ? 250
        : 1000;

  const explanation = cellToString(mapped.explanation) || undefined;
  const imageUrl = cellToString(mapped.imageUrl) || undefined;
  const blurReveal = cellToBoolean(mapped.blurReveal);
  const audioUrl = cellToString(mapped.audioUrl) || undefined;

  const question: Question = {
    id: `imp-${crypto.randomUUID().slice(0, 8)}`,
    type: qType,
    prompt,
    category,
    roundTitle: roundName,
    timeLimitSec,
    basePoints,
    explanation,
    media:
      imageUrl || audioUrl || blurReveal
        ? {
            imageUrl,
            blurReveal: blurReveal || undefined,
            audioUrl,
          }
        : undefined,
  };

  switch (qType) {
    case 'multiple_choice':
    case 'multi_select': {
      if (options.length < 2) {
        warnings.push(
          `${rowLabel}: Minder dan 2 antwoordopties voor "${prompt.slice(0, 40)}...".`
        );
      }
      question.options = options;
      const correctIds = resolveOptionIdsFromAnswer(answerStr, options);
      if (correctIds.length === 0) {
        warnings.push(
          `${rowLabel}: Geen geldig goed antwoord gevonden ("${answerStr || 'leeg'}") voor "${prompt.slice(0, 40)}...".`
        );
      }
      question.correctOptionIds =
        correctIds.length > 0 ? correctIds : options[0] ? [options[0].id] : [];
      break;
    }

    case 'true_false': {
      question.options = [
        { id: 'true', text: options[0]?.text || 'Waar' },
        { id: 'false', text: options[1]?.text || 'Niet waar' },
      ];
      const normAns = normalizeKey(answerStr);
      if (
        normAns === 'waar' ||
        normAns === 'true' ||
        normAns === 'ja' ||
        normAns === '1' ||
        normAns === 'a' ||
        normAns === 'juist'
      ) {
        question.correctOptionIds = ['true'];
      } else if (
        normAns === 'nietwaar' ||
        normAns === 'onwaar' ||
        normAns === 'false' ||
        normAns === 'nee' ||
        normAns === '0' ||
        normAns === 'b' ||
        normAns === 'onjuist'
      ) {
        question.correctOptionIds = ['false'];
      } else {
        warnings.push(
          `${rowLabel}: Onbekend Waar/Niet waar antwoord ("${answerStr || 'leeg'}"), standaard op Waar gezet.`
        );
        question.correctOptionIds = ['true'];
      }
      break;
    }

    case 'open_text': {
      const accepted = answerStr
        .split(/[|;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (accepted.length === 0) {
        warnings.push(
          `${rowLabel}: Open vraag "${prompt.slice(0, 40)}..." heeft geen automatisch geaccepteerd antwoord (host kan handmatig nakijken).`
        );
      }
      question.acceptedAnswers = accepted;
      break;
    }

    case 'slider': {
      const min = cellToNumber(mapped.min) ?? 0;
      const max = cellToNumber(mapped.max) ?? 100;
      const step = cellToNumber(mapped.step) ?? 1;
      const correctValue = cellToNumber(answerStr);
      const tolerance =
        cellToNumber(mapped.tolerance) ?? Math.max(1, Math.round((max - min) * 0.1));
      const unit = cellToString(mapped.unit) || undefined;

      if (correctValue === null) {
        warnings.push(
          `${rowLabel}: Geen numeriek goed antwoord voor slider "${prompt.slice(0, 40)}...", gemiddelde gekozen.`
        );
      }

      question.sliderConfig = {
        min,
        max: max > min ? max : min + 100,
        step: step > 0 ? step : 1,
        correctValue: correctValue ?? Math.round((min + max) / 2),
        tolerance: tolerance >= 0 ? tolerance : 0,
        unit,
      };
      break;
    }

    case 'ranking': {
      if (options.length < 2) {
        warnings.push(
          `${rowLabel}: Ranking-vraag "${prompt.slice(0, 40)}..." heeft minimaal 2 items nodig.`
        );
      }
      const rankItems = options.map((opt, idx) => ({
        id: `rank-${idx + 1}`,
        text: opt.text,
      }));
      question.rankingItems = rankItems;
      const letterOrder = resolveOptionIdsFromAnswer(answerStr, options);
      if (letterOrder.length === options.length) {
        question.correctOptionIds = letterOrder.map((letter) => {
          const idx = optionLetters.indexOf(letter);
          return rankItems[idx]?.id ?? rankItems[0].id;
        });
      } else {
        question.correctOptionIds = rankItems.map((i) => i.id);
      }
      break;
    }

    case 'word_cloud': {
      // No correct answers needed
      break;
    }

    case 'pin_image': {
      const tol = cellToNumber(mapped.tolerance);
      const pinCfg = parsePinCoordinates(answerStr, tol);
      if (!pinCfg) {
        warnings.push(
          `${rowLabel}: Ongeldige pin-coördinaten ("${answerStr || 'leeg'}") voor "${prompt.slice(0, 40)}...", standaard op midden (0.5, 0.5) gezet.`
        );
      }
      if (!imageUrl) {
        warnings.push(
          `${rowLabel}: Pin-vraag "${prompt.slice(0, 40)}..." mist een Afbeelding URL.`
        );
      }
      question.pinConfig = pinCfg ?? { targetX: 0.5, targetY: 0.5, radius: 0.09 };
      break;
    }

    case 'player_vote':
    case 'player_ranking': {
      const normMode = normalizeKey(answerStr);
      const scoringMode =
        normMode.includes('fun') || normMode.includes('lol')
          ? 'fun_only'
          : normMode.includes('winner') || normMode.includes('winnaar')
            ? 'winner_gets_points'
            : 'consensus';
      const allowSelfVote = normMode.includes('zelf') || normMode.includes('self');
      question.playerVoteConfig = {
        scoringMode,
        allowSelfVote,
      };
      break;
    }
  }

  return { roundName, category, question };
}

export function parseExcelBuffer(
  buffer: Buffer,
  fallbackTitle = 'Geïmporteerde KerstQuiz'
): ImportPreviewResult {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const warnings: string[] = [];

  if (wb.SheetNames.length === 0) {
    return {
      title: fallbackTitle,
      rounds: [],
      rerollPool: {},
      warnings: ['Het geüploade bestand bevat geen tabbladen.'],
      totalQuestions: 0,
      rerollQuestionsCount: 0,
    };
  }

  const roundsMap = new Map<string, Round>();
  const rerollPool: Record<string, Question[]> = {};

  const isRerollSheetName = (name: string): boolean => {
    const lower = name.toLowerCase();
    return (
      lower.includes('reroll') ||
      lower.includes('reserve') ||
      lower.includes('categorie')
    );
  };

  wb.SheetNames.forEach((sheetName, sheetIdx) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;

    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: '',
    });

    const sheetIsReroll = isRerollSheetName(sheetName);

    rawRows.forEach((rawRow, rowIdx) => {
      const mapped = mapRawRow(rawRow);
      const rowLabel = `Tabblad "${sheetName}", rij ${rowIdx + 2}`;
      const parsed = parseRowToQuestion(mapped, rowLabel, warnings);
      if (!parsed) return;

      const roundLower = parsed.roundName.toLowerCase();
      const rowIsReroll =
        sheetIsReroll ||
        roundLower.startsWith('reroll') ||
        roundLower.startsWith('reserve');

      if (rowIsReroll) {
        const cat = parsed.category || 'Algemeen';
        if (!rerollPool[cat]) {
          rerollPool[cat] = [];
        }
        rerollPool[cat].push({
          ...parsed.question,
          category: cat,
          roundTitle: undefined,
        });
      } else {
        const roundKey = parsed.roundName;
        let round = roundsMap.get(roundKey);
        if (!round) {
          round = {
            id: `round-${roundsMap.size + 1}`,
            title: parsed.roundName,
            questions: [],
          };
          roundsMap.set(roundKey, round);
        }
        round.questions.push(parsed.question);
      }
    });
  });

  const rounds = Array.from(roundsMap.values());
  const totalQuestions = rounds.reduce((sum, r) => sum + r.questions.length, 0);
  const rerollQuestionsCount = Object.values(rerollPool).reduce(
    (sum, list) => sum + list.length,
    0
  );

  if (totalQuestions === 0 && rerollQuestionsCount === 0) {
    warnings.push(
      'Geen geldige vragen gevonden. Controleer of de kolomkoppen (zoals "Vraag", "Type", "Optie A", "Goed Antwoord") overeenkomen met het Excel-sjabloon.'
    );
  }

  return {
    title: fallbackTitle,
    rounds,
    rerollPool,
    warnings,
    totalQuestions,
    rerollQuestionsCount,
  };
}
