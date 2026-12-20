import type { WordCloudEntry } from './types.js';

export interface PlacedWordCloudItem {
  entry: WordCloudEntry;
  fontSize: number;
  namesLabel: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotateDeg: number;
}

export interface WordCloudLayoutResult {
  items: PlacedWordCloudItem[];
  width: number;
  height: number;
  scale: number;
}

const GOLDEN_ANGLE = 2.399963229728653;
const TILT_PATTERN = [-5, 4, -3, 5, 0, -4, 3] as const;

/** Formats player names for display under a cloud word, truncating beyond maxVisible. */
export function formatWordCloudNames(names: string[], maxVisible = 3): string {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length <= maxVisible) return clean.join(' • ');
  return `${clean.slice(0, maxVisible).join(' • ')} +${clean.length - maxVisible}`;
}

function boxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return (
    Math.abs(ax - bx) < (aw + bw) * 0.5 &&
    Math.abs(ay - by) < (ah + bh) * 0.5
  );
}

/**
 * Places word cloud entries in a deterministic, collision-free 2D elliptical spiral
 * with the highest-count word at the center and player attribution pills underneath.
 */
export function layoutWordCloud(
  entries: WordCloudEntry[],
  options: { maxWidth?: number; maxHeight?: number; compact?: boolean } = {}
): WordCloudLayoutResult {
  if (entries.length === 0) {
    return { items: [], width: 0, height: 0, scale: 1 };
  }

  const compact = Boolean(options.compact);
  const maxWidth = options.maxWidth ?? (compact ? 760 : 880);
  const maxHeight = options.maxHeight ?? (compact ? 250 : 360);

  const sorted = entries
    .map((entry, originalIndex) => ({ entry, originalIndex }))
    .sort(
      (a, b) =>
        b.entry.count - a.entry.count || a.originalIndex - b.originalIndex
    )
    .map((x) => x.entry);

  const maxCount = Math.max(1, sorted[0].count);
  const minCount = sorted[sorted.length - 1].count;
  const densityFactor = sorted.length > 10 ? Math.max(0.74, 1 - (sorted.length - 10) * 0.025) : 1;
  const minFont = (compact ? 20 : 24) * densityFactor;
  const maxFont = (compact ? 42 : 54) * densityFactor;

  const placed: PlacedWordCloudItem[] = [];

  for (let idx = 0; idx < sorted.length; idx++) {
    const entry = sorted[idx];
    const ratio =
      maxCount === minCount
        ? sorted.length === 1 || idx === 0
          ? 1
          : 0.45
        : (entry.count - minCount) / (maxCount - minCount);
    const fontSize = Math.round(minFont + ratio * (maxFont - minFont));
    const namesLabel = formatWordCloudNames(entry.playerNames ?? []);

    const textChars = Array.from(entry.text).length;
    const countBadgeW = entry.count > 1 ? fontSize * 0.95 : 0;
    const wordW = textChars * fontSize * 0.62 + countBadgeW;
    const namesW = namesLabel ? Array.from(namesLabel).length * 7.2 + 20 : 0;
    const width = Math.ceil(Math.max(wordW, namesW) + 18);
    const wordH = fontSize * 1.18;
    const namesH = namesLabel ? 24 : 0;
    const height = Math.ceil(wordH + namesH + 14);
    const rotateDeg = idx === 0 ? 0 : TILT_PATTERN[idx % TILT_PATTERN.length];

    let cx = 0;
    let cy = 0;

    if (idx > 0) {
      const baseAngle = idx * GOLDEN_ANGLE;
      for (let step = 1; step < 900; step++) {
        const radius = step * 5.5;
        const angle = baseAngle + step * 0.22;
        const candidateX = Math.cos(angle) * radius * 1.75;
        const candidateY = Math.sin(angle) * radius * 0.85;

        const collides = placed.some((other) =>
          boxesOverlap(
            candidateX,
            candidateY,
            width,
            height,
            other.cx,
            other.cy,
            other.width,
            other.height
          )
        );

        if (!collides) {
          cx = candidateX;
          cy = candidateY;
          break;
        }
      }
    }

    placed.push({
      entry,
      fontSize,
      namesLabel,
      cx,
      cy,
      width,
      height,
      rotateDeg,
    });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const item of placed) {
    minX = Math.min(minX, item.cx - item.width * 0.5);
    maxX = Math.max(maxX, item.cx + item.width * 0.5);
    minY = Math.min(minY, item.cy - item.height * 0.5);
    maxY = Math.max(maxY, item.cy + item.height * 0.5);
  }

  const margin = 16;
  const offsetX = -minX + margin;
  const offsetY = -minY + margin;

  for (const item of placed) {
    item.cx += offsetX;
    item.cy += offsetY;
  }

  const width = Math.max(1, Math.ceil(maxX - minX + margin * 2));
  const height = Math.max(1, Math.ceil(maxY - minY + margin * 2));
  const scale = Math.min(1, maxWidth / width, maxHeight / height);

  return { items: placed, width, height, scale };
}
