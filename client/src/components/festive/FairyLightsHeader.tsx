import { memo, type CSSProperties } from 'react';
import { useOptionalTheme } from '../../theme';

interface FairyLightsHeaderProps {
  urgent?: boolean;
  rerollActive?: boolean;
  enabled?: boolean;
  className?: string;
}

const CHRISTMAS_PALETTE = [
  { color: '#F5C451', glow: 'rgba(245, 196, 81, 0.85)' }, // Antique Gold
  { color: '#D6303F', glow: 'rgba(214, 48, 63, 0.85)' }, // Holly Crimson
  { color: '#2F9E6E', glow: 'rgba(47, 158, 110, 0.85)' }, // Pine Emerald
  { color: '#FFF6E5', glow: 'rgba(255, 246, 229, 0.82)' }, // Candle Cream
];

const TAVERN_EDISON_PALETTE = [
  { color: '#F7C96B', glow: 'rgba(242, 184, 75, 0.90)' }, // Warm Brass Amber
  { color: '#E89535', glow: 'rgba(217, 125, 43, 0.88)' }, // Honey Filament
  { color: '#FFE3A3', glow: 'rgba(255, 227, 163, 0.85)' }, // Tungsten Glow
];

const ARCADE_LED_PALETTE = [
  { color: '#00E5FF', glow: 'rgba(0, 229, 255, 0.92)' }, // Laser Cyan
  { color: '#FFD23F', glow: 'rgba(255, 210, 63, 0.92)' }, // Coin Gold
  { color: '#FF3B8B', glow: 'rgba(255, 59, 139, 0.92)' }, // Neon Magenta
  { color: '#22E584', glow: 'rgba(34, 229, 132, 0.90)' }, // 1-UP Mint
];

const REROLL_PALETTE = [
  { color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.92)' },
  { color: '#F5C451', glow: 'rgba(245, 196, 81, 0.92)' },
  { color: '#FFF8EC', glow: 'rgba(255, 248, 236, 0.88)' },
  { color: '#22D3EE', glow: 'rgba(34, 211, 238, 0.90)' },
];

export const FairyLightsHeader = memo(function FairyLightsHeader({
  urgent = false,
  rerollActive = false,
  enabled = true,
  className = '',
}: FairyLightsHeaderProps) {
  const themeCtx = useOptionalTheme();
  if (!enabled) return null;
  const themeId = themeCtx?.themeId ?? 'christmas';
  const isLightMode = themeCtx?.isLightMode ?? false;

  // 1. Apple Studio: razor-thin hairline translucent accent bar
  if (themeId === 'apple_studio') {
    const barGradient = urgent
      ? isLightMode
        ? 'linear-gradient(90deg, transparent 4%, #FF3B30 28%, #FF6961 50%, #FF3B30 72%, transparent 96%)'
        : 'linear-gradient(90deg, transparent 4%, #FF453A 28%, #FF6961 50%, #FF453A 72%, transparent 96%)'
      : rerollActive
      ? isLightMode
        ? 'linear-gradient(90deg, transparent 4%, #007AFF 25%, #32ADE6 50%, #007AFF 75%, transparent 96%)'
        : 'linear-gradient(90deg, transparent 4%, #2997FF 25%, #64D2FF 50%, #2997FF 75%, transparent 96%)'
      : isLightMode
      ? 'linear-gradient(90deg, transparent 6%, rgba(0,113,227,0.55) 30%, rgba(90,200,250,0.85) 50%, rgba(0,113,227,0.55) 70%, transparent 94%)'
      : 'linear-gradient(90deg, transparent 6%, rgba(41,151,255,0.6) 30%, rgba(100,210,255,0.85) 50%, rgba(191,90,242,0.45) 72%, transparent 94%)';

    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none relative z-30 h-2.5 w-full shrink-0 select-none ${className}`}
      >
        <div
          className={`h-[2px] w-full transition-all duration-500 ${
            isLightMode ? 'bg-black/[0.05]' : 'bg-white/[0.08]'
          }`}
        >
          <div
            className="h-full w-full transition-all duration-500"
            style={{
              background: barGradient,
              boxShadow: urgent
                ? '0 1px 14px rgba(255,59,48,0.45)'
                : rerollActive
                ? '0 1px 14px rgba(50,173,230,0.45)'
                : isLightMode
                ? '0 1px 8px rgba(0,113,227,0.18)'
                : '0 1px 12px rgba(41,151,255,0.32)',
            }}
          />
        </div>
      </div>
    );
  }

  // 2. Chalkboard Pub: clean subtle warm chalk border trim with brass pins
  if (themeId === 'pub_chalkboard') {
    const strokeColor = urgent
      ? '#E06660'
      : rerollActive
      ? '#7DCFE0'
      : 'rgba(247, 245, 238, 0.38)';
    const accentColor = urgent
      ? '#E06660'
      : rerollActive
      ? '#7DCFE0'
      : '#F3C969';

    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none relative z-30 flex h-5 w-full shrink-0 items-center px-6 select-none ${className}`}
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full shadow-sm"
          style={{ backgroundColor: accentColor }}
        />
        <div
          className="mx-3 flex-1 border-t border-dashed transition-colors duration-300"
          style={{ borderColor: strokeColor }}
        />
        <div className="flex items-center gap-2">
          <span
            className="h-1.5 w-1.5 rotate-45 transition-colors duration-300"
            style={{ backgroundColor: accentColor }}
          />
          <span
            className="h-2 w-2 rotate-45 border transition-colors duration-300"
            style={{ borderColor: accentColor }}
          />
          <span
            className="h-1.5 w-1.5 rotate-45 transition-colors duration-300"
            style={{ backgroundColor: accentColor }}
          />
        </div>
        <div
          className="mx-3 flex-1 border-t border-dashed transition-colors duration-300"
          style={{ borderColor: strokeColor }}
        />
        <span
          className="h-2 w-2 shrink-0 rounded-full shadow-sm"
          style={{ backgroundColor: accentColor }}
        />
      </div>
    );
  }

  // 3. 16-Bit Arcade Show: vibrant pixel LED marquee chaser strip
  if (themeId === 'pub_arcade') {
    const ledCount = 34;
    const palette = rerollActive ? REROLL_PALETTE : ARCADE_LED_PALETTE;
    const pulseDuration = urgent ? 0.55 : rerollActive ? 0.7 : 1.35;

    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none relative z-30 w-full shrink-0 overflow-hidden border-b bg-[#070912]/90 px-3 py-1.5 select-none transition-colors duration-300 ${
          urgent
            ? 'border-[#FF3B8B]/70'
            : rerollActive
            ? 'border-[#00E5FF]/70'
            : 'border-[#00E5FF]/25'
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          {Array.from({ length: ledCount }).map((_, idx) => {
            const item =
              urgent && idx % 2 === 0
                ? { color: '#FF3B8B', glow: 'rgba(255, 59, 139, 0.95)' }
                : palette[idx % palette.length];
            const ledStyle = {
              backgroundColor: item.color,
              boxShadow: `0 0 ${urgent || rerollActive ? '12px' : '8px'} ${item.glow}`,
              '--fairy-duration': `${pulseDuration}s`,
              '--fairy-delay': `${(idx % 6) * 0.14}s`,
            } as CSSProperties;

            return (
              <span
                key={idx}
                style={ledStyle}
                className="fairy-bulb h-2 w-2.5 rounded-[2px]"
              />
            );
          })}
        </div>
      </div>
    );
  }

  // 4. Pixel-Tavern Pub: warm brass Edison-bulb string lights
  if (themeId === 'pub_tavern') {
    const bulbCount = 20;
    const palette = rerollActive ? REROLL_PALETTE : TAVERN_EDISON_PALETTE;
    const pulseDuration = rerollActive ? 0.95 : urgent ? 0.8 : 2.4;

    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none relative z-30 h-7 w-full shrink-0 overflow-hidden select-none ${className}`}
      >
        <svg
          viewBox="0 0 1200 32"
          preserveAspectRatio="none"
          className="h-6 w-full opacity-85"
        >
          <path
            d="M0,4 Q150,25 300,6 T600,6 T900,6 T1200,4"
            fill="none"
            stroke={rerollActive ? '#5EC4D4' : '#4C2E1E'}
            strokeWidth="2.8"
          />
        </svg>

        <div className="absolute inset-x-0 top-0 flex justify-between px-4">
          {Array.from({ length: bulbCount }).map((_, idx) => {
            const item =
              urgent && idx % 2 === 0
                ? { color: '#D94841', glow: 'rgba(217, 72, 65, 0.92)' }
                : palette[idx % palette.length];
            const waveY = Math.round(
              Math.sin((idx / (bulbCount - 1)) * Math.PI * 4) * 4.5 + 5
            );
            const bulbStyle = {
              backgroundColor: item.color,
              boxShadow: `0 0 ${urgent || rerollActive ? '16px' : '12px'} ${item.glow}`,
              '--fairy-duration': `${pulseDuration}s`,
              '--fairy-delay': `${(idx % 5) * 0.28}s`,
            } as CSSProperties;

            return (
              <div
                key={idx}
                style={{ transform: `translateY(${waveY}px)` }}
                className="flex flex-col items-center"
              >
                {/* Vintage brass socket */}
                <div className="h-1.5 w-2 rounded-t-sm bg-[#8C6239]" />
                {/* Warm Edison bulb */}
                <div
                  style={bulbStyle}
                  className="fairy-bulb h-3.5 w-3 rounded-full"
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 5. Christmas: Illuminated Storybook fairy lights & golden garland
  const bulbCount = 26;
  const palette = rerollActive ? REROLL_PALETTE : CHRISTMAS_PALETTE;
  const pulseDuration = rerollActive ? 0.9 : urgent ? 0.85 : 2.1;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative z-30 h-7 w-full shrink-0 overflow-hidden select-none ${className}`}
    >
      {/* Draped gilded garland wire SVG */}
      <svg
        viewBox="0 0 1200 32"
        preserveAspectRatio="none"
        className="h-6 w-full opacity-80"
      >
        <path
          d="M0,4 Q150,26 300,6 T600,6 T900,6 T1200,4"
          fill="none"
          stroke={rerollActive ? '#63C5DA' : '#B58938'}
          strokeWidth="2.2"
        />
      </svg>

      {/* Glowing storybook bulbs */}
      <div className="absolute inset-x-0 top-0 flex justify-between px-3">
        {Array.from({ length: bulbCount }).map((_, idx) => {
          const item =
            urgent && idx % 2 === 0
              ? { color: '#D6303F', glow: 'rgba(214, 48, 63, 0.95)' }
              : palette[idx % palette.length];
          const phaseOffset = (idx % 4) * 0.24;
          const waveY = Math.round(
            Math.sin((idx / (bulbCount - 1)) * Math.PI * 4) * 5 + 6
          );

          const bulbStyle = {
            backgroundColor: item.color,
            boxShadow: `0 0 ${urgent || rerollActive ? '14px' : '11px'} ${item.glow}`,
            '--fairy-duration': `${pulseDuration}s`,
            '--fairy-delay': `${phaseOffset}s`,
          } as CSSProperties;

          return (
            <div
              key={idx}
              style={{ transform: `translateY(${waveY}px)` }}
              className="flex flex-col items-center"
            >
              <div className="h-1.5 w-1.5 rounded-t-sm bg-[#8B6B2E]" />
              <div
                style={bulbStyle}
                className="fairy-bulb h-3 w-2.5 rounded-full"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});
