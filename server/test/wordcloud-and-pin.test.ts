import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GameManager } from '../src/gameManager.js';
import { DEFAULT_QUIZ_SETTINGS, type Question, type QuizData } from '../../shared/types.js';
import { formatWordCloudNames, layoutWordCloud } from '../../shared/wordCloudLayout.js';

function makeQuiz(questions: Question[]): QuizData {
  return {
    id: 'test-wc-pin',
    title: 'Test Quiz',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
    settings: { ...DEFAULT_QUIZ_SETTINGS },
    rounds: [
      {
        id: 'r1',
        title: 'Ronde 1',
        questions,
      },
    ],
    rerollPool: {},
  };
}

describe('Word Cloud attribution & 2D cloud layout', () => {
  it('populates playerNames in liveWordCloudCounts and revealData.wordCloudCounts and merges duplicates', () => {
    const wcQuestion: Question = {
      id: 'q-wc',
      type: 'word_cloud',
      prompt: 'Noem een kerstwoord',
      timeLimitSec: 30,
      basePoints: 250,
    };

    const gm = new GameManager({
      initialTheme: { theme: 'pub_tavern', appleColorMode: 'light' },
      onThemePersist: () => {},
    });
    gm.setQuiz(makeQuiz([wcQuestion]), false);

    const { player: p1 } = gm.joinPlayer({ name: 'Emma', avatar: { kind: 'preset', value: '🎅' } });
    const { player: p2 } = gm.joinPlayer({ name: 'Lucas', avatar: { kind: 'preset', value: '🦌' } });
    const { player: p3 } = gm.joinPlayer({ name: 'Sophie', avatar: { kind: 'preset', value: '⛄' } });

    gm.startGame();
    gm.startQuestion();

    gm.submitAnswer(p1.id, 'q-wc', { text: 'Glühwein' });
    gm.submitAnswer(p2.id, 'q-wc', { text: 'glühwein' });

    const liveState = gm.getPublicState();
    expect(liveState.phase).toBe('QUESTION_ACTIVE');
    expect(liveState.liveWordCloudCounts).toEqual([
      {
        text: 'Glühwein',
        count: 2,
        playerNames: ['Emma', 'Lucas'],
      },
    ]);

    gm.submitAnswer(p3.id, 'q-wc', { text: 'Kerstboom' });
    // All 3 players answered -> GameManager auto-advances to QUESTION_REVEAL
    const revealState = gm.getPublicState();
    expect(revealState.phase).toBe('QUESTION_REVEAL');
    expect(revealState.revealData?.wordCloudCounts).toEqual([
      {
        text: 'Glühwein',
        count: 2,
        playerNames: ['Emma', 'Lucas'],
      },
      {
        text: 'Kerstboom',
        count: 1,
        playerNames: ['Sophie'],
      },
    ]);
  });

  it('lays out word cloud entries in a non-overlapping 2D spiral and formats player names', () => {
    expect(layoutWordCloud([])).toEqual({ items: [], width: 0, height: 0, scale: 1 });

    expect(formatWordCloudNames(['Emma', 'Lucas', 'Sophie', 'Noah', 'Mila'])).toBe(
      'Emma • Lucas • Sophie +2'
    );

    const single = layoutWordCloud([{ text: 'Kerst', count: 1, playerNames: ['Emma'] }]);
    expect(single.items).toHaveLength(1);
    expect(single.items[0].cx).toBeCloseTo(single.width / 2, 1);
    expect(single.items[0].cy).toBeCloseTo(single.height / 2, 1);

    const entries = Array.from({ length: 12 }, (_, i) => ({
      text: `Woord${i + 1}`,
      count: 12 - i,
      playerNames: [`Speler${i + 1}`, `Speler${i + 2}`],
    }));

    const layout = layoutWordCloud(entries, { maxWidth: 880, maxHeight: 360 });
    expect(layout.items).toHaveLength(12);
    expect(layout.width * layout.scale).toBeLessThanOrEqual(880.5);
    expect(layout.height * layout.scale).toBeLessThanOrEqual(360.5);

    const xs = new Set(layout.items.map((item) => Math.round(item.cx)));
    const ys = new Set(layout.items.map((item) => Math.round(item.cy)));
    expect(xs.size).toBeGreaterThan(3);
    expect(ys.size).toBeGreaterThan(3);

    for (let i = 0; i < layout.items.length; i++) {
      for (let j = i + 1; j < layout.items.length; j++) {
        const a = layout.items[i];
        const b = layout.items[j];
        const overlapX = Math.abs(a.cx - b.cx) < (a.width + b.width) * 0.5;
        const overlapY = Math.abs(a.cy - b.cy) < (a.height + b.height) * 0.5;
        expect(overlapX && overlapY).toBe(false);
      }
    }
  });
});

describe('Map pin (pin_image) reveal & SVG intrinsic dimensions', () => {
  it('preserves imageUrl, pinTarget, and player pin coordinates in TV & Host reveal state', () => {
    const pinQuestion: Question = {
      id: 'q-pin',
      type: 'pin_image',
      prompt: 'Waar ligt Rovaniemi?',
      media: { imageUrl: '/assets/kerst-wereldkaart.svg' },
      pinConfig: { targetX: 0.68, targetY: 0.24, radius: 0.09 },
      timeLimitSec: 30,
      basePoints: 1000,
    };

    const gm = new GameManager({
      initialTheme: { theme: 'pub_tavern', appleColorMode: 'light' },
      onThemePersist: () => {},
    });
    gm.setQuiz(makeQuiz([pinQuestion]), false);

    const { player: p1 } = gm.joinPlayer({ name: 'Emma', avatar: { kind: 'preset', value: '🎅' } });
    gm.startGame();
    gm.startQuestion();
    gm.submitAnswer(p1.id, 'q-pin', { pin: { x: 0.67, y: 0.25 } });

    const pub = gm.getPublicState();
    const host = gm.getHostState(pub);

    expect(pub.phase).toBe('QUESTION_REVEAL');
    expect(pub.question?.media?.imageUrl).toBe('/assets/kerst-wereldkaart.svg');
    expect(pub.revealData?.pinTarget).toEqual({ x: 0.68, y: 0.24, radius: 0.09 });
    expect(pub.revealData?.gradedAnswers[0]?.payload.pin).toEqual({ x: 0.67, y: 0.25 });
    expect(host.fullQuestion?.media?.imageUrl).toBe('/assets/kerst-wereldkaart.svg');
    expect(host.revealData?.gradedAnswers[0]?.payload.pin).toEqual({ x: 0.67, y: 0.25 });
  });

  it('ensures built-in SVG map/scene assets declare explicit width and height attributes', () => {
    const assetsDir = path.resolve(process.cwd(), '../client/public/assets');
    for (const file of ['kerst-wereldkaart.svg', 'kerst-woonkamer.svg']) {
      const content = fs.readFileSync(path.join(assetsDir, file), 'utf-8');
      const rootTag = content.match(/<svg\b[^>]*>/i)?.[0] ?? '';
      expect(rootTag).toMatch(/\bwidth="\d+"/i);
      expect(rootTag).toMatch(/\bheight="\d+"/i);
    }
  });
});
