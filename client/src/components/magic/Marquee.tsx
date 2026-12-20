import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

export interface MarqueeProps extends HTMLAttributes<HTMLDivElement> {
  className?: string;
  reverse?: boolean;
  pauseOnHover?: boolean;
  paused?: boolean;
  children: ReactNode;
  vertical?: boolean;
  repeat?: number;
  durationSec?: number;
  gap?: string;
}

export function Marquee({
  className = '',
  reverse = false,
  pauseOnHover = true,
  paused = false,
  children,
  vertical = false,
  repeat = 4,
  durationSec = 32,
  gap = '1rem',
  style,
  ...props
}: MarqueeProps): JSX.Element {
  const safeRepeat = Math.max(2, Math.min(8, repeat));
  const customStyle = {
    '--duration': `${durationSec}s`,
    '--gap': gap,
    ...style,
  } as CSSProperties;

  return (
    <div
      {...props}
      style={customStyle}
      className={[
        'group flex overflow-hidden p-2 [gap:var(--gap)]',
        vertical ? 'flex-col' : 'flex-row',
        className,
      ].join(' ')}
    >
      {Array.from({ length: safeRepeat }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden={idx > 0 ? true : undefined}
          className={[
            'flex shrink-0 justify-around [gap:var(--gap)]',
            vertical
              ? 'animate-marquee-vertical flex-col'
              : 'animate-marquee flex-row',
            pauseOnHover ? 'group-hover:[animation-play-state:paused]' : '',
            paused ? '[animation-play-state:paused]' : '',
            reverse ? '[animation-direction:reverse]' : '',
          ].join(' ')}
        >
          {children}
        </div>
      ))}
    </div>
  );
}

export default Marquee;
