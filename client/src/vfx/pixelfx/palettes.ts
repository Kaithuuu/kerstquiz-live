import type {
  PixelFxEventPayload,
  PixelFxSpawnCue,
  PixelFxSurface,
  PixelFxThemeVariant,
} from './types';

export interface ThemePixelPalettes {
  /** Primary ambient flame / core glow ramp (dark -> white-hot). */
  ambientPrimary: readonly string[];
  /** Secondary ambient accent ramp. */
  ambientAccent: readonly string[];
  /** Correct answer / coin pickup / gold reward ramp. */
  reward: readonly string[];
  /** Secondary sparkle / coin rim accent ramp. */
  rewardAccent: readonly string[];
  /** Wrong answer comic smoke / fizzle ramp. */
  wrong: readonly string[];
  /** Combo / streak fire or volt ramp. */
  streak: readonly string[];
  /** Offensive power-up slash / lightning attack ramp. */
  attack: readonly string[];
  /** Defensive power-up shield / holy / 50-50 dispel ramp. */
  shield: readonly string[];
  /** Reroll / arcane portal vortex ramp. */
  reroll: readonly string[];
  /** Player join pop-in sparkle ramp. */
  join: readonly string[];
  /** Urgent countdown spark ramp. */
  urgent: readonly string[];
  /** Multi-color firework ramps for podium & win celebrations. */
  fireworks: readonly (readonly string[])[];
}

export const PIXELFX_THEME_PALETTES: Record<PixelFxThemeVariant, ThemePixelPalettes> = {
  pub_tavern: {
    ambientPrimary: ['#2a0d07', '#6a1f0e', '#b23b15', '#e66c1c', '#ffa32e', '#ffd466', '#fff3b8', '#ffffff'],
    ambientAccent: ['#261306', '#5e320b', '#9f5d14', '#d99524', '#ffc748', '#ffea94', '#ffffff'],
    reward: ['#2b1506', '#6b3808', '#b46810', '#e8a41e', '#ffd64a', '#fff3a6', '#ffffff'],
    rewardAccent: ['#2e1008', '#752910', '#c24d18', '#f08224', '#ffbe4a', '#fff0a8', '#ffffff'],
    wrong: ['#1b1518', '#33292d', '#54464b', '#7c6a70', '#a8969b', '#d4c6c9', '#f2ebec'],
    streak: ['#2b0b0c', '#6e1916', '#b83218', '#eb661b', '#ffa42e', '#ffe06b', '#fff8d4', '#ffffff'],
    attack: ['#300c0a', '#7c1a12', '#c83a18', '#f57622', '#ffbc42', '#fff09c', '#ffffff'],
    shield: ['#261a08', '#5e4212', '#a87a22', '#e0b238', '#ffe066', '#fff5b8', '#ffffff'],
    reroll: ['#1f110a', '#4f2818', '#8a4822', '#cc7a2a', '#f8b848', '#ffe696', '#ffffff'],
    join: ['#2c1808', '#6b3e12', '#b8761c', '#f0b22c', '#ffdc64', '#fff6c2', '#ffffff'],
    urgent: ['#330808', '#7a1212', '#c9241c', '#f55628', '#ffa23c', '#ffe285', '#ffffff'],
    fireworks: [
      ['#3d1806', '#8a3a0c', '#d47018', '#ffb02c', '#ffe06e', '#fff6c4', '#ffffff'],
      ['#36080d', '#7c121e', '#c42432', '#f24e4c', '#ff9282', '#ffd2c8', '#ffffff'],
      ['#0d2614', '#1d522a', '#2e8842', '#52c45e', '#94ee8e', '#d6ffd2', '#ffffff'],
    ],
  },
  pub_arcade: {
    ambientPrimary: ['#041326', '#0a3268', '#1264b8', '#1aa8f0', '#58e4ff', '#c2fbff', '#ffffff'],
    ambientAccent: ['#1f0624', '#520e5c', '#981aa0', '#e02ed4', '#ff70eb', '#ffc8f8', '#ffffff'],
    reward: ['#241606', '#663c08', '#b8720c', '#f2b018', '#ffe03c', '#fff69e', '#ffffff'],
    rewardAccent: ['#061c2e', '#0c4678', '#1680c8', '#28c4ff', '#7ceeff', '#d8fcff', '#ffffff'],
    wrong: ['#1b0a1f', '#421646', '#782670', '#b83c92', '#e872b8', '#f7b4dc', '#ffffff'],
    streak: ['#081434', '#143484', '#2264dc', '#38a8ff', '#82e2ff', '#d6f8ff', '#ffffff'],
    attack: ['#1e0422', '#540c5c', '#9c18a6', '#ec30d8', '#ff7af0', '#ffd0fa', '#ffffff'],
    shield: ['#041c20', '#0a4852', '#12828e', '#20c4c8', '#68f2e8', '#c8fff8', '#ffffff'],
    reroll: ['#160830', '#361478', '#6028c8', '#964cf8', '#c888ff', '#ecd0ff', '#ffffff'],
    join: ['#05201a', '#0c523c', '#169262', '#2cd688', '#7cf8b4', '#d2ffe4', '#ffffff'],
    urgent: ['#2c0612', '#6e0e28', '#be1c42', '#ff3458', '#ff7e90', '#ffd0d8', '#ffffff'],
    fireworks: [
      ['#061830', '#0e4080', '#1878d4', '#2cc4ff', '#7ceeff', '#d6fcff', '#ffffff'],
      ['#240626', '#600e62', '#ad1cb0', '#f53cd1', '#ff8ae8', '#ffd4f7', '#ffffff'],
      ['#241806', '#66400a', '#b87610', '#f5b81e', '#ffe44c', '#fff7a8', '#ffffff'],
    ],
  },
  pub_chalkboard: {
    ambientPrimary: ['#24201a', '#524634', '#8a7652', '#c8ae78', '#ebd8a8', '#f7f1de', '#ffffff'],
    ambientAccent: ['#241a0d', '#543c1c', '#926b2e', '#cca046', '#f2cf70', '#fcf0c2', '#ffffff'],
    reward: ['#282012', '#5c4924', '#9e803c', '#d8b658', '#f8df84', '#fcf4cb', '#ffffff'],
    rewardAccent: ['#202420', '#404842', '#707d72', '#a8b8a8', '#dce6dc', '#f5f8f2', '#ffffff'],
    wrong: ['#1b1e20', '#32373b', '#525a60', '#7e8890', '#aeb7be', '#dbe0e4', '#f7f9fa'],
    streak: ['#2a1a0c', '#663d18', '#b06e28', '#e6a43e', '#ffd468', '#fff1b0', '#ffffff'],
    attack: ['#2a1c10', '#664222', '#b07436', '#e6ad52', '#ffd984', '#fff4cc', '#ffffff'],
    shield: ['#12241c', '#24523c', '#3c8862', '#66c08c', '#a2e8b8', '#dcfce4', '#ffffff'],
    reroll: ['#1e1c24', '#464254', '#7a7490', '#b4aec8', '#dedae8', '#f5f4fa', '#ffffff'],
    join: ['#242016', '#564b30', '#968452', '#d2bc7c', '#f4e6b2', '#fcf8e4', '#ffffff'],
    urgent: ['#2c120e', '#68281c', '#b4482e', '#ea7848', '#ffb074', '#ffe2c2', '#ffffff'],
    fireworks: [
      ['#282012', '#644e22', '#ab8638', '#e8be56', '#ffe48c', '#fff7cc', '#ffffff'],
      ['#182620', '#305444', '#508c70', '#7ec49e', '#b6ebca', '#e6fcf0', '#ffffff'],
      ['#281816', '#5e342e', '#a4584c', '#dc8878', '#f8beb2', '#fce6e0', '#ffffff'],
    ],
  },
};

export function getThemePalettes(variant: PixelFxThemeVariant): ThemePixelPalettes {
  return PIXELFX_THEME_PALETTES[variant];
}

function clampNorm(v: number | undefined, fallback: number): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return fallback;
  return Math.max(0.06, Math.min(0.94, v));
}

/**
 * Choreograph concrete PixelFX cues (effects and/or full character `createAct` animations)
 * for any QuizLive game event, adapted to the active theme palette and TV vs Mobile surface.
 */
export function resolveEventCues(
  variant: PixelFxThemeVariant,
  event: PixelFxEventPayload,
  surface: PixelFxSurface,
  w: number,
  h: number,
  seed: number
): PixelFxSpawnCue[] {
  const pal = getThemePalettes(variant);
  const isMobile = surface === 'mobile';
  const intensity = Math.max(0.5, Math.min(2, event.intensity ?? 1));
  const lightScale = variant === 'pub_chalkboard' ? 0.78 : variant === 'pub_arcade' ? 1.05 : 0.92;
  const cx = Math.round(clampNorm(event.x, 0.5) * w);
  const cy = Math.round(clampNorm(event.y, 0.68) * h);
  const flip = !!event.flip;

  switch (event.type) {
    case 'correct': {
      const fxX = Math.round(clampNorm(event.x, 0.5) * w);
      const fxY = Math.round(clampNorm(event.y, isMobile ? 0.7 : 0.78) * h);
      if (event.style === 'coins') {
        return [
          {
            id: 'spawn/coin-drop',
            mode: 'fx',
            x: fxX,
            y: fxY,
            light: lightScale,
            seed,
            options: { palette: pal.reward },
          },
        ];
      }
      if (variant === 'pub_arcade' || event.style === 'jackpot') {
        return [
          {
            id: 'ui/arcade-jackpot',
            mode: 'fx',
            x: fxX,
            y: fxY,
            light: lightScale,
            seed,
            options: {
              palette: pal.rewardAccent,
              accent: pal.reward,
              count: isMobile ? 7 : 11,
            },
          },
        ];
      }
      if (variant === 'pub_tavern') {
        return [
          {
            id: 'spawn/coin-drop',
            mode: 'fx',
            x: fxX,
            y: fxY,
            light: lightScale,
            seed,
            options: { palette: pal.reward },
          },
          {
            id: 'pickups/collect-burst',
            mode: 'fx',
            x: fxX,
            y: Math.max(24, fxY - 10),
            light: lightScale * 0.95,
            seed: seed + 3,
            options: { palette: pal.reward },
          },
        ];
      }
      // pub_chalkboard: crisp, refined golden collect sparkle burst
      return [
        {
          id: 'pickups/collect-burst',
          mode: 'fx',
          x: fxX,
          y: fxY,
          light: lightScale,
          seed,
          options: { palette: pal.reward },
        },
        ...(isMobile
          ? []
          : [
              {
                id: 'ui/arcade-jackpot' as const,
                mode: 'fx' as const,
                delay: 0.06,
                x: fxX,
                y: fxY + 6,
                light: lightScale * 0.85,
                seed: seed + 5,
                options: { palette: pal.rewardAccent, accent: pal.reward, count: 6 },
              },
            ]),
      ];
    }

    case 'wrong': {
      return [
        {
          id: 'spawn/poof',
          mode: 'fx',
          x: cx,
          y: Math.round(clampNorm(event.y, 0.72) * h),
          light: lightScale * 0.8,
          seed,
          options: { palette: pal.wrong },
        },
      ];
    }

    case 'streak': {
      const fxX = Math.round(clampNorm(event.x, 0.5) * w);
      const fxY = Math.round(clampNorm(event.y, 0.82) * h);
      if (variant === 'pub_arcade') {
        return [
          {
            id: 'lightning/charge-up',
            mode: 'fx',
            x: fxX,
            y: fxY,
            light: lightScale * Math.min(1.25, intensity),
            seed,
            options: { palette: pal.streak },
          },
          ...(isMobile
            ? []
            : [
                {
                  id: 'ui/arcade-jackpot' as const,
                  mode: 'fx' as const,
                  delay: 0.22,
                  x: fxX,
                  y: fxY,
                  light: lightScale,
                  seed: seed + 11,
                  options: { palette: pal.ambientPrimary, accent: pal.reward, count: 10 },
                },
              ]),
        ];
      }
      return [
        {
          id: 'fire/fire-ring',
          mode: 'fx',
          x: fxX,
          y: fxY,
          light: lightScale * Math.min(1.2, intensity),
          seed,
          options: { palette: pal.streak },
        },
        ...(isMobile
          ? []
          : [
              {
                id: 'ui/arcade-jackpot' as const,
                mode: 'fx' as const,
                delay: 0.14,
                x: fxX,
                y: fxY,
                light: lightScale * 0.9,
                seed: seed + 7,
                options: { palette: pal.streak, accent: pal.reward, count: 8 },
              },
            ]),
      ];
    }

    case 'powerup_attack': {
      // Character ACT animations: wind-up, after-image dash / slash / lightning call, hit-stop freeze, recovery!
      const duelY = Math.round(clampNorm(event.y, 0.86) * h);
      const style =
        event.style === 'slash' || event.style === 'dash' || event.style === 'lightning'
          ? event.style
          : variant === 'pub_arcade'
            ? seed % 2 === 0
              ? 'lightning'
              : 'dash'
            : variant === 'pub_tavern'
              ? seed % 2 === 0
                ? 'dash'
                : 'slash'
              : 'slash';

      if (style === 'dash' && !isMobile) {
        const startX = event.x !== undefined ? Math.round(clampNorm(event.x, 0.25) * w) : flip ? Math.round(w * 0.78) : Math.round(w * 0.22);
        return [
          {
            id: 'moves/dash-strike',
            mode: 'act',
            x: startX,
            y: duelY,
            flip,
            light: lightScale * 1.05,
            seed,
            showBody: true,
            showTarget: true,
          },
        ];
      }

      if (style === 'lightning' && !isMobile) {
        const startX = event.x !== undefined ? Math.round(clampNorm(event.x, 0.3) * w) : flip ? Math.round(w * 0.72) : Math.round(w * 0.28);
        return [
          {
            id: 'moves/lightning-call',
            mode: 'act',
            x: startX,
            y: duelY,
            flip,
            light: lightScale * 1.1,
            seed,
            showBody: true,
            showTarget: true,
          },
        ];
      }

      // Compact, punchy double-slash character act (works great on both TV & Mobile!)
      const startX =
        event.x !== undefined
          ? Math.round(clampNorm(event.x, 0.42) * w)
          : flip
            ? Math.round(w * 0.62)
            : Math.round(w * 0.38);
      return [
        {
          id: 'melee/double-slash',
          mode: 'act',
          x: startX,
          y: duelY,
          flip,
          light: lightScale * 1.05,
          seed,
          showBody: true,
          showTarget: !isMobile,
          options: { palette: pal.attack },
        },
      ];
    }

    case 'powerup_shield': {
      const fxX = Math.round(clampNorm(event.x, 0.48) * w);
      const fxY = Math.round(clampNorm(event.y, 0.84) * h);
      if (event.style === 'divine') {
        return [
          {
            id: 'holy/divine-shield',
            mode: 'act',
            x: fxX,
            y: fxY,
            flip,
            light: lightScale,
            seed,
            showBody: !isMobile,
            showTarget: false,
            options: { palette: pal.shield },
          },
        ];
      }
      return [
        {
          id: 'impacts/shield-block',
          mode: 'act',
          x: fxX,
          y: fxY,
          flip,
          light: lightScale,
          seed,
          showBody: true,
          showTarget: false,
          options: { palette: pal.shield },
        },
      ];
    }

    case 'reroll': {
      return [
        {
          id: 'arcane/mana-burst',
          mode: 'fx',
          x: cx,
          y: Math.round(clampNorm(event.y, 0.72) * h),
          light: lightScale,
          seed,
          options: { palette: pal.reroll },
        },
      ];
    }

    case 'join': {
      const sideX = event.x !== undefined ? clampNorm(event.x, 0.5) : 0.24 + ((seed * 37) % 52) / 100;
      const sideY = event.y !== undefined ? clampNorm(event.y, 0.68) : 0.45 + ((seed * 29) % 34) / 100;
      return [
        {
          id: 'pickups/collect-burst',
          mode: 'fx',
          x: Math.round(sideX * w),
          y: Math.round(sideY * h),
          light: lightScale * 0.9,
          seed,
          options: { palette: pal.join },
        },
      ];
    }

    case 'podium': {
      const fws = pal.fireworks;
      if (isMobile) {
        return [
          {
            id: 'explosions/firework-burst',
            mode: 'fx',
            x: Math.round(w * 0.34),
            y: Math.round(h * 0.44),
            light: lightScale,
            seed,
            options: { palette: fws[0], core: pal.reward },
          },
          {
            id: 'explosions/firework-burst',
            mode: 'fx',
            delay: 0.38,
            x: Math.round(w * 0.68),
            y: Math.round(h * 0.38),
            light: lightScale,
            seed: seed + 13,
            options: { palette: fws[1], core: pal.reward },
          },
        ];
      }
      return [
        {
          id: 'explosions/firework-burst',
          mode: 'fx',
          x: Math.round(w * 0.24),
          y: Math.round(h * 0.42),
          light: lightScale,
          seed,
          options: { palette: fws[0], core: pal.reward },
        },
        {
          id: 'explosions/firework-burst',
          mode: 'fx',
          delay: 0.28,
          x: Math.round(w * 0.76),
          y: Math.round(h * 0.38),
          light: lightScale,
          seed: seed + 17,
          options: { palette: fws[1], core: pal.reward },
        },
        {
          id: 'ui/confetti',
          mode: 'fx',
          delay: 0.12,
          x: Math.round(w * 0.5),
          y: Math.round(h * 0.92),
          light: lightScale * 0.9,
          seed: seed + 29,
        },
      ];
    }

    case 'win': {
      const fws = pal.fireworks;
      if (isMobile) {
        return [
          {
            id: 'ui/arcade-jackpot',
            mode: 'fx',
            x: Math.round(w * 0.5),
            y: Math.round(h * 0.76),
            light: lightScale,
            seed,
            options: { palette: pal.ambientPrimary, accent: pal.reward, count: 8 },
          },
          {
            id: 'explosions/firework-burst',
            mode: 'fx',
            delay: 0.22,
            x: Math.round(w * 0.32),
            y: Math.round(h * 0.42),
            light: lightScale,
            seed: seed + 9,
            options: { palette: fws[0], core: pal.reward },
          },
          {
            id: 'explosions/firework-burst',
            mode: 'fx',
            delay: 0.55,
            x: Math.round(w * 0.7),
            y: Math.round(h * 0.36),
            light: lightScale,
            seed: seed + 23,
            options: { palette: fws[1], core: pal.reward },
          },
        ];
      }
      // Full grand TV victory salvo: central crown jackpot + 3 multi-color fireworks + dual party poppers!
      return [
        {
          id: 'ui/arcade-jackpot',
          mode: 'fx',
          x: Math.round(w * 0.5),
          y: Math.round(h * 0.8),
          light: lightScale * 1.05,
          seed,
          options: { palette: pal.ambientPrimary, accent: pal.reward, count: 14 },
        },
        {
          id: 'explosions/firework-burst',
          mode: 'fx',
          delay: 0.12,
          x: Math.round(w * 0.22),
          y: Math.round(h * 0.4),
          light: lightScale,
          seed: seed + 11,
          options: { palette: fws[0], core: pal.reward },
        },
        {
          id: 'explosions/firework-burst',
          mode: 'fx',
          delay: 0.42,
          x: Math.round(w * 0.78),
          y: Math.round(h * 0.36),
          light: lightScale,
          seed: seed + 23,
          options: { palette: fws[1], core: pal.reward },
        },
        {
          id: 'explosions/firework-burst',
          mode: 'fx',
          delay: 0.78,
          x: Math.round(w * 0.5),
          y: Math.round(h * 0.34),
          light: lightScale * 1.1,
          seed: seed + 37,
          options: { palette: fws[2], core: pal.reward },
        },
        {
          id: 'ui/confetti',
          mode: 'fx',
          delay: 0.2,
          x: Math.round(w * 0.5),
          y: Math.round(h * 0.94),
          light: lightScale,
          seed: seed + 41,
        },
      ];
    }

    case 'countdown_urgent': {
      const fromRight = event.flip ?? seed % 2 === 1;
      const edgeX = event.x !== undefined ? Math.round(clampNorm(event.x, 0.16) * w) : Math.round(w * (fromRight ? 0.84 : 0.16));
      const edgeY = event.y !== undefined ? Math.round(clampNorm(event.y, 0.24) * h) : Math.round(h * 0.24);
      return [
        {
          id: 'lightning/zap-hit',
          mode: 'fx',
          x: edgeX,
          y: edgeY,
          flip: fromRight,
          light: lightScale * 0.85,
          seed,
          options: { palette: pal.urgent },
        },
      ];
    }
  }
}
