/** @type {import('tailwindcss').Config} */
const withRgb = (cssVar) => `rgb(var(${cssVar}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // Tailwind only knows steps of 5 and silently drops classes like bg-white/92
      opacity: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [i, String(i / 100)])),
      colors: {
        // Legacy festive.* tokens mapped dynamically to RGB CSS custom properties
        // so all existing classes seamlessly re-skin across all 5 themes + Host Studio.
        festive: {
          canvas: withRgb('--t-canvas'),
          night: withRgb('--t-night'),
          evergreen: withRgb('--t-evergreen'),
          card: withRgb('--t-card'),
          pine: withRgb('--t-pine'),
          spruce: withRgb('--t-spruce'),
          raised: withRgb('--t-raised'),
          sunken: withRgb('--t-sunken'),
          crimson: withRgb('--t-crimson'),
          holly: withRgb('--t-holly'),
          gold: withRgb('--t-gold'),
          amber: withRgb('--t-amber'),
          champagne: withRgb('--t-champagne'),
          secondary: withRgb('--t-secondary'),
          muted: withRgb('--t-muted'),
          reroll: withRgb('--t-reroll'),
          power: withRgb('--t-power'),
          snow: withRgb('--t-snow'),
        },
        // Semantic theme.* color utilities for new/upgraded components
        theme: {
          canvas: withRgb('--t-canvas'),
          deep: withRgb('--t-night'),
          surface: withRgb('--t-evergreen'),
          card: withRgb('--t-card'),
          elevated: withRgb('--t-pine'),
          hover: withRgb('--t-spruce'),
          raised: withRgb('--t-raised'),
          sunken: withRgb('--t-sunken'),
          primary: withRgb('--t-champagne'),
          secondary: withRgb('--t-secondary'),
          muted: withRgb('--t-muted'),
          accent: withRgb('--t-gold'),
          accent2: withRgb('--t-amber'),
          'on-accent': withRgb('--t-accent-contrast'),
          danger: withRgb('--t-crimson'),
          highlight: withRgb('--t-holly'),
          reroll: withRgb('--t-reroll'),
          power: withRgb('--t-power'),
          'studio-accent': withRgb('--theme-accent-rgb'),
        },
      },
      fontFamily: {
        display: [
          'var(--font-display)',
          '"Fraunces Variable"',
          '"Fraunces"',
          'Georgia',
          'serif',
        ],
        sans: [
          'var(--font-sans)',
          '"Plus Jakarta Sans Variable"',
          '"Plus Jakarta Sans"',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          'var(--font-mono)',
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
        arcade: ['"Chakra Petch"', '"Silkscreen"', 'system-ui', 'sans-serif'],
        pixel: ['"Silkscreen"', '"Chakra Petch"', 'monospace'],
        chalk: ['"Caveat"', '"Bricolage Grotesque"', 'cursive'],
        apple: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"Plus Jakarta Sans Variable"',
          'system-ui',
          'sans-serif',
        ],
      },
      boxShadow: {
        glow: '0 0 30px rgb(var(--t-gold) / 0.28)',
        crimsonGlow: '0 0 30px rgb(var(--t-crimson) / 0.36)',
        rerollGlow: '0 0 28px rgb(var(--t-reroll) / 0.32)',
        glass: 'var(--theme-glass-shadow)',
        arcade:
          '0 0 0 1px rgb(var(--t-reroll) / 0.38), 0 0 28px rgb(var(--t-reroll) / 0.22)',
      },
      keyframes: {
        'border-beam': {
          '100%': {
            'offset-distance': '100%',
          },
        },
        'border-beam-spin': {
          from: { transform: 'translate(-50%, -50%) rotate(0deg) scale(4)' },
          to: { transform: 'translate(-50%, -50%) rotate(360deg) scale(4)' },
        },
        'shimmer-slide': {
          to: {
            transform: 'translate(calc(100cqw - 100%), 0)',
          },
        },
        'spin-around': {
          '0%': {
            transform: 'translateZ(0) rotate(0)',
          },
          '15%, 35%': {
            transform: 'translateZ(0) rotate(90deg)',
          },
          '65%, 85%': {
            transform: 'translateZ(0) rotate(270deg)',
          },
          '100%': {
            transform: 'translateZ(0) rotate(360deg)',
          },
        },
        marquee: {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(calc(-100% - var(--gap, 1rem)))' },
        },
        'marquee-vertical': {
          from: { transform: 'translateY(0)' },
          to: { transform: 'translateY(calc(-100% - var(--gap, 1rem)))' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.72', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.03)' },
        },
        'grid-scroll': {
          '0%': { transform: 'translateY(-50%)' },
          '100%': { transform: 'translateY(0)' },
        },
        'sparkle-pop': {
          '0%, 100%': { opacity: '0', transform: 'scale(0) rotate(0deg)' },
          '38%': { opacity: '1', transform: 'scale(var(--sparkle-scale, 1)) rotate(75deg)' },
          '76%': { opacity: '0', transform: 'scale(0) rotate(150deg)' },
        },
      },
      animation: {
        'border-beam': 'border-beam calc(var(--duration, 12) * 1s) infinite linear',
        'border-beam-spin':
          'border-beam-spin calc(var(--duration, 12) * 1s) linear infinite',
        'shimmer-slide':
          'shimmer-slide var(--speed, 3s) ease-in-out infinite alternate',
        'spin-around': 'spin-around calc(var(--speed, 3s) * 2) infinite linear',
        marquee: 'marquee var(--duration, 36s) linear infinite',
        'marquee-vertical':
          'marquee-vertical var(--duration, 36s) linear infinite',
        'pulse-soft': 'pulse-soft 3.2s ease-in-out infinite',
        'grid-scroll': 'grid-scroll 15s linear infinite',
        'sparkle-pop': 'sparkle-pop 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
