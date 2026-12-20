import type { CSSProperties } from 'react';

export interface RetroGridProps {
  className?: string;
  angle?: number;
  cellSize?: number;
  opacity?: number;
  lineColor?: string;
  fadeColor?: string;
}

export function RetroGrid({
  className = '',
  angle = 65,
  cellSize = 56,
  opacity = 0.45,
  lineColor = 'rgb(var(--t-reroll) / 0.42)',
  fadeColor = 'rgb(var(--t-canvas))',
}: RetroGridProps): JSX.Element {
  const style = {
    '--grid-angle': `${angle}deg`,
    '--cell-size': `${cellSize}px`,
    '--line-color': lineColor,
    opacity,
  } as CSSProperties;

  return (
    <div
      aria-hidden="true"
      style={style}
      className={`pointer-events-none absolute inset-0 overflow-hidden [perspective:220px] ${className}`}
    >
      <div className="absolute inset-0 [transform:rotateX(var(--grid-angle))]">
        <div
          className="animate-grid-scroll [height:300vh] [inset:0%_0px] [margin-left:-50%] [transform-origin:100%_0_0] [width:600vw]"
          style={{
            backgroundRepeat: 'repeat',
            backgroundSize: `${cellSize}px ${cellSize}px`,
            backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 0), linear-gradient(to bottom, ${lineColor} 1px, transparent 0)`,
          }}
        />
      </div>

      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(to top, ${fadeColor} 0%, transparent 88%)`,
        }}
      />
    </div>
  );
}

export default RetroGrid;
