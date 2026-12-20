import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  generateExcelTemplateBuffer,
  parseExcelBuffer,
} from '../src/importers/excelImporter.js';
import { parsePdfBuffer, parsePdfText } from '../src/importers/pdfImporter.js';
import type { QuestionType } from '../../shared/types.js';

/**
 * Builds a minimal valid PDF 1.4 buffer containing the supplied ASCII lines
 * so pdf-parse/lib/pdf-parse.js extracts them as real PDF text.
 */
function buildMinimalPdfBuffer(lines: string[]): Buffer {
  const escapePdfText = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const textOps = lines
    .map((line, idx) => {
      const prefix = idx === 0 ? 'BT /F1 11 Tf 40 760 Td ' : '0 -16 Td ';
      return `${prefix}(${escapePdfText(line)}) Tj`;
    })
    .join('\n')
    .concat('\nET');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, 'latin1')} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'latin1');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, 'latin1');
}

describe('Excel & PDF importers', () => {
  it('round-trips generateExcelTemplateBuffer() -> parseExcelBuffer() with all 10 types, 4 reroll categories, and 0 warnings', () => {
    const buf = generateExcelTemplateBuffer();
    expect(buf.length).toBeGreaterThan(1000);

    const parsed = parseExcelBuffer(buf, 'Sjabloon KerstQuiz');
    expect(parsed.warnings).toEqual([]);
    expect(parsed.totalQuestions).toBe(11);
    expect(parsed.rerollQuestionsCount).toBe(4);
    expect(parsed.rounds).toHaveLength(3);

    const allMainQuestions = parsed.rounds.flatMap((r) => r.questions);
    const seenTypes = new Set<QuestionType>(allMainQuestions.map((q) => q.type));
    const expectedTypes: QuestionType[] = [
      'multiple_choice',
      'multi_select',
      'true_false',
      'open_text',
      'slider',
      'ranking',
      'word_cloud',
      'pin_image',
      'player_vote',
      'player_ranking',
    ];
    for (const t of expectedTypes) {
      expect(seenTypes.has(t)).toBe(true);
    }

    const rerollCategories = Object.keys(parsed.rerollPool);
    expect(rerollCategories).toHaveLength(4);
    for (const cat of rerollCategories) {
      expect(parsed.rerollPool[cat].length).toBe(1);
    }
  });

  it('parsePdfText() parses Dutch quiz text with rounds, reroll section, MC A/B/C/D, Antwoord:, and Waar/Niet waar', () => {
    const sampleText = `
Ronde 1: Hollandse Kerst
Categorie: Tradities
1. Welke boom staat jaarlijks op de Dam?
A) Den
B) Spar
C) Eik
D) Berk
Antwoord: B

2. Jingle Bells begon als Thanksgiving-lied.
A) Waar
B) Niet waar
Antwoord: Waar

Ronde 2: Kennis
3. Hoe heet het rendier met de rode neus?
Antwoord: Rudolph | Rudolf

Reroll: Muziek
4. Wie zong Last Christmas?
A) Wham!
B) Queen
C) ABBA
D) Slade
Antwoord: A
`;

    const res = parsePdfText(sampleText, 'Familie PDF Quiz');
    expect(res.warnings).toEqual([]);
    expect(res.rounds).toHaveLength(2);
    expect(res.totalQuestions).toBe(3);
    expect(res.rerollQuestionsCount).toBe(1);

    const q1 = res.rounds[0].questions[0];
    expect(q1.type).toBe('multiple_choice');
    expect(q1.correctOptionIds).toEqual(['b']);

    const q2 = res.rounds[0].questions[1];
    expect(q2.type).toBe('true_false');
    expect(q2.correctOptionIds).toEqual(['true']);

    const q3 = res.rounds[1].questions[0];
    expect(q3.type).toBe('open_text');
    expect(q3.acceptedAnswers).toEqual(['Rudolph', 'Rudolf']);

    expect(res.rerollPool['Muziek']).toHaveLength(1);
    expect(res.rerollPool['Muziek'][0].correctOptionIds).toEqual(['a']);
  });

  it('parsePdfBuffer() parses a real minimal PDF buffer without missing-testfile errors', async () => {
    const pdfBuf = buildMinimalPdfBuffer([
      'Ronde 1: Sneeuwpret',
      '1. Welke kleur heeft de neus van Rudolph?',
      'A) Blauw',
      'B) Rood',
      'C) Groen',
      'D) Geel',
      'Antwoord: B',
      '2. Kerst valt in december.',
      'Antwoord: Waar',
      'Reroll: Bonus',
      '3. Hoeveel rendieren trekken normaal de slee van de Kerstman (inclusief Rudolph)?',
      'Antwoord: 9',
    ]);

    const res = await parsePdfBuffer(pdfBuf, 'Echte PDF Test');
    expect(res.warnings).toEqual([]);
    expect(res.totalQuestions).toBe(2);
    expect(res.rerollQuestionsCount).toBe(1);
    expect(res.rounds[0].title).toBe('Ronde 1: Sneeuwpret');
    expect(res.rounds[0].questions[0].type).toBe('multiple_choice');
    expect(res.rounds[0].questions[0].correctOptionIds).toEqual(['b']);
    expect(res.rounds[0].questions[1].type).toBe('true_false');
    expect(res.rerollPool['Bonus'][0].type).toBe('slider');
    expect(res.rerollPool['Bonus'][0].sliderConfig?.correctValue).toBe(9);
  });

  it('handles Excel semicolon pin coords, non-reroll multi-sheets, and PDF header/slider edge cases', () => {
    const wb = XLSX.utils.book_new();
    const sheet1 = XLSX.utils.json_to_sheet([
      {
        Ronde: 'Ronde 1',
        Categorie: 'Kaart',
        Type: 'pin_image',
        Vraag: 'Wijs de kerstster aan',
        'Juiste Antwoord': '0,68; 0,24',
      },
    ]);
    const sheet2 = XLSX.utils.json_to_sheet([
      {
        Ronde: 'Ronde 2',
        Categorie: 'Algemeen',
        Type: 'multiple_choice',
        Vraag: 'Kies C',
        'Optie A': 'Een',
        'Optie C': 'Drie',
        'Juiste Antwoord': 'C',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, sheet1, 'Ronde 1');
    XLSX.utils.book_append_sheet(wb, sheet2, 'Ronde 2');
    const xlBuf = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);

    const xlParsed = parseExcelBuffer(xlBuf, 'Multi Sheet');
    expect(xlParsed.rounds).toHaveLength(2);
    expect(xlParsed.rerollQuestionsCount).toBe(0);
    expect(xlParsed.rounds[0].questions[0].pinConfig?.targetX).toBeCloseTo(0.68, 2);
    expect(xlParsed.rounds[0].questions[0].pinConfig?.targetY).toBeCloseTo(0.24, 2);

    const pdfRes = parsePdfText(
      `
Ronde 1: Start
1. Ronde van Vlaanderen is een wielerwedstrijd.
Antwoord: Waar

2. Reserveer een tafel voor hoeveel jaar?
Antwoord: 2080
`,
      'Edge PDF'
    );
    expect(pdfRes.rounds).toHaveLength(1);
    expect(pdfRes.rerollQuestionsCount).toBe(0);
    expect(pdfRes.rounds[0].questions).toHaveLength(2);
    const sliderCfg = pdfRes.rounds[0].questions[1].sliderConfig!;
    expect(sliderCfg.correctValue).toBe(2080);
    expect(sliderCfg.max).toBeGreaterThanOrEqual(2080);
    expect(sliderCfg.min).toBeLessThanOrEqual(2080);
  });
});
