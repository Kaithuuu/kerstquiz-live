import {
  forwardRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react';

export interface ShimmerButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
  shimmerSize?: string;
  borderRadius?: string;
  shimmerDuration?: string;
  background?: string;
  children: ReactNode;
}

export const ShimmerButton = forwardRef<HTMLButtonElement, ShimmerButtonProps>(
  function ShimmerButton(
    {
      shimmerColor = 'rgb(var(--t-snow))',
      shimmerSize = '0.09em',
      shimmerDuration = '3s',
      borderRadius = '0.9rem',
      background = 'rgb(var(--t-gold))',
      className = '',
      children,
      type = 'button',
      style,
      ...props
    },
    ref
  ) {
    const customVars = {
      '--spread': '90deg',
      '--shimmer-color': shimmerColor,
      '--radius': borderRadius,
      '--speed': shimmerDuration,
      '--cut': shimmerSize,
      '--bg': background,
      ...style,
    } as CSSProperties;

    return (
      <button
        ref={ref}
        type={type}
        style={customVars}
        className={[
          'group relative z-0 inline-flex cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap',
          'border border-white/20 px-6 py-3 font-bold text-theme-on-accent',
          '[background:var(--bg)] [border-radius:var(--radius)]',
          'shadow-glow transition-transform duration-200 ease-out active:translate-y-px',
          'disabled:pointer-events-none disabled:opacity-50',
          className,
        ].join(' ')}
        {...props}
      >
        {/* Rotating shimmer track */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-30 overflow-visible blur-[2px] [container-type:size] motion-reduce:hidden [[data-tv-stage='true']_&]:block"
        >
          <div className="absolute inset-0 h-[100cqh] animate-shimmer-slide [aspect-ratio:1] [border-radius:0] [mask:none]">
            <div className="absolute -inset-full w-auto rotate-0 animate-spin-around [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))] [translate:0_0]" />
          </div>
        </div>

        {/* Button foreground content */}
        <span className="relative z-10 inline-flex items-center justify-center gap-2">
          {children}
        </span>

        {/* Specular highlight sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full rounded-[inherit] shadow-[inset_0_-6px_12px_rgba(255,255,255,0.18)] transition-all duration-300 ease-in-out group-hover:shadow-[inset_0_-6px_14px_rgba(255,255,255,0.34)] group-active:shadow-[inset_0_-8px_14px_rgba(0,0,0,0.22)]"
        />

        {/* Inner cutout backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -z-20 [background:var(--bg)] [border-radius:var(--radius)] [inset:var(--cut)]"
        />
      </button>
    );
  }
);

export default ShimmerButton;
