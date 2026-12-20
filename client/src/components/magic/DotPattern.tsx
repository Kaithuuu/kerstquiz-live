import { useId, type SVGProps } from 'react';

export interface DotPatternProps extends SVGProps<SVGSVGElement> {
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  cx?: number;
  cy?: number;
  cr?: number;
  radialMask?: boolean;
}

export function DotPattern({
  width = 20,
  height = 20,
  x = 0,
  y = 0,
  cx = 1,
  cy = 1,
  cr = 1.15,
  radialMask = true,
  className = '',
  style,
  ...props
}: DotPatternProps): JSX.Element {
  const patternId = useId();

  const maskStyle = radialMask
    ? {
        maskImage:
          'radial-gradient(ellipse 75% 70% at 50% 45%, #000 35%, transparent 100%)',
        WebkitMaskImage:
          'radial-gradient(ellipse 75% 70% at 50% 45%, #000 35%, transparent 100%)',
        ...style,
      }
    : style;

  return (
    <svg
      aria-hidden="true"
      style={maskStyle}
      className={`pointer-events-none absolute inset-0 h-full w-full fill-current text-theme-primary/15 ${className}`}
      {...props}
    >
      <defs>
        <pattern
          id={patternId}
          width={width}
          height={height}
          patternUnits="userSpaceOnUse"
          patternContentUnits="userSpaceOnUse"
          x={x}
          y={y}
        >
          <circle cx={cx} cy={cy} r={cr} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${patternId})`} />
    </svg>
  );
}

export default DotPattern;
