import { useMemo } from 'react';
import { motion } from 'framer-motion';
import type { WordCloudEntry } from '@shared/types';
import { layoutWordCloud } from '@shared/wordCloudLayout';
import { getWordCloudPalette } from './tvThemeStyles';

interface WordCloudDisplayProps {
  entries: WordCloudEntry[];
  isLightMode: boolean;
  prefersReducedMotion: boolean;
  compact?: boolean;
}

export function WordCloudDisplay({
  entries,
  isLightMode,
  prefersReducedMotion,
  compact = false,
}: WordCloudDisplayProps) {
  const layout = useMemo(
    () =>
      layoutWordCloud(
        entries,
        compact
          ? { maxWidth: 760, maxHeight: 250, compact: true }
          : { maxWidth: 880, maxHeight: 360 }
      ),
    [entries, compact]
  );

  const cloudColors = getWordCloudPalette(isLightMode);

  if (layout.items.length === 0) return null;

  const boxWidth = Math.max(240, Math.round(layout.width * layout.scale));
  const boxHeight = Math.max(110, Math.round(layout.height * layout.scale));

  return (
    <div className="relative flex w-full items-center justify-center py-1">
      {/* Soft radial cloud aura */}
      {!prefersReducedMotion && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-6 inset-y-2 rounded-[999px] blur-2xl ${
            isLightMode
              ? 'bg-radial from-[#0071E3]/10 via-sky-200/20 to-transparent'
              : 'bg-white/[0.04]'
          }`}
        />
      )}
      <div
        style={{
          width: boxWidth,
          height: boxHeight,
          maxWidth: '100%',
        }}
        className="relative mx-auto select-none"
      >
        {layout.items.map((item, idx) => {
          const leftPct = (item.cx / layout.width) * 100;
          const topPct = (item.cy / layout.height) * 100;
          const fontPx = Math.max(14, Math.round(item.fontSize * layout.scale));
          const namesTitle =
            item.entry.playerNames.length > 0
              ? item.entry.playerNames.join(', ')
              : undefined;

          return (
            <div
              key={item.entry.text.toLowerCase()}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2"
            >
              <motion.div
                initial={
                  prefersReducedMotion
                    ? false
                    : { scale: 0.35, opacity: 0, rotate: item.rotateDeg - 6 }
                }
                animate={{
                  scale: 1,
                  opacity: 1,
                  rotate: prefersReducedMotion ? 0 : item.rotateDeg,
                }}
                transition={{
                  delay: prefersReducedMotion ? 0 : idx * 0.045,
                  type: 'spring',
                  stiffness: 240,
                  damping: 20,
                }}
                className="flex flex-col items-center text-center"
              >
                <span
                  style={{ fontSize: `${fontPx}px` }}
                  className={`font-display font-extrabold leading-none whitespace-nowrap drop-shadow-sm ${
                    cloudColors[idx % cloudColors.length]
                  }`}
                >
                  {item.entry.text}
                  {item.entry.count > 1 && (
                    <sup className="ml-1 text-xs sm:text-sm font-bold text-theme-secondary tabular-nums">
                      ×{item.entry.count}
                    </sup>
                  )}
                </span>
                {item.namesLabel && (
                  <span
                    title={namesTitle}
                    className={`mt-1 inline-flex max-w-[220px] items-center truncate rounded-full border px-2.5 py-0.5 text-[11px] sm:text-xs font-bold shadow-sm ${
                      isLightMode
                        ? 'border-black/10 bg-white/88 text-[#1D1D1F]'
                        : 'border-white/15 bg-theme-deep/80 text-theme-secondary'
                    }`}
                  >
                    {item.namesLabel}
                  </span>
                )}
              </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
