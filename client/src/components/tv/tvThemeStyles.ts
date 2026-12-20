import type { AppleColorMode, PowerUpId, QuizThemeId } from '@shared/types';
import type { PixelFxShowcasePreset } from '../../vfx/pixelfx';
import type { ThemeConfig } from '../../theme';

export type TvTone =
  | 'neutral'
  | 'accent'
  | 'emerald'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'power'
  | 'orange';

/**
 * Returns theme-bespoke card container classes so each of the 5 themes
 * (+ Apple Light/Dark) expresses its authentic material craft instead of one generic card.
 */
export function getTvCardClass(
  themeId: QuizThemeId,
  isLightMode: boolean,
  emphasis: 'default' | 'hero' | 'subtle' = 'default'
): string {
  if (themeId === 'apple_studio') {
    if (isLightMode) {
      return emphasis === 'subtle'
        ? 'rounded-2xl border border-black/[0.08] bg-white/70 shadow-[0_6px_22px_rgba(15,23,42,0.06)] backdrop-blur-2xl'
        : emphasis === 'hero'
        ? 'rounded-[2rem] apple-liquid-glass border-white/90 shadow-[0_20px_54px_rgba(15,23,42,0.10),0_1px_2px_rgba(15,23,42,0.06)]'
        : 'rounded-3xl apple-liquid-glass';
    }
    return emphasis === 'subtle'
      ? 'rounded-2xl border border-white/[0.12] bg-theme-card/72 shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-2xl'
      : emphasis === 'hero'
      ? 'rounded-[2rem] apple-liquid-glass border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.62)]'
      : 'rounded-3xl apple-liquid-glass';
  }

  if (themeId === 'pub_arcade') {
    return emphasis === 'subtle'
      ? 'rounded-xl border border-theme-reroll/30 bg-theme-card/85 shadow-[0_6px_20px_rgba(3,6,16,0.55)] backdrop-blur-md'
      : emphasis === 'hero'
      ? 'rounded-2xl theme-arcade-bevel shadow-arcade backdrop-blur-xl'
      : 'rounded-xl theme-arcade-bevel backdrop-blur-lg';
  }

  if (themeId === 'pub_chalkboard') {
    return emphasis === 'subtle'
      ? 'rounded-2xl border border-dashed border-[var(--border-strong)] bg-theme-card/80 backdrop-blur-sm'
      : emphasis === 'hero'
      ? 'rounded-2xl theme-chalkboard-surface ring-1 ring-theme-accent/25'
      : 'rounded-2xl theme-chalkboard-surface';
  }

  if (themeId === 'pub_tavern') {
    return emphasis === 'subtle'
      ? 'rounded-2xl border border-theme-accent/25 bg-theme-card/82 shadow-lg backdrop-blur-md'
      : emphasis === 'hero'
      ? 'rounded-3xl theme-tavern-wood ring-1 ring-theme-accent/30 shadow-2xl backdrop-blur-xl'
      : 'rounded-2xl theme-tavern-wood backdrop-blur-lg';
  }

  // christmas: illuminated storybook velvet & antique gold
  return emphasis === 'subtle'
    ? 'rounded-2xl border border-theme-accent/25 bg-theme-card/78 shadow-lg backdrop-blur-md'
    : emphasis === 'hero'
    ? 'rounded-3xl theme-storybook-card ring-1 ring-theme-accent/35 shadow-2xl backdrop-blur-xl'
    : 'rounded-3xl theme-storybook-card backdrop-blur-xl';
}

/**
 * Returns theme-aware sunken / inset panel classes with guaranteed contrast
 * across dark themes and Apple Studio Light Porcelain.
 */
export function getTvInsetClass(
  themeId: QuizThemeId,
  isLightMode: boolean
): string {
  if (isLightMode) {
    return 'rounded-2xl border border-black/[0.08] bg-[#F2F3F7]/90 text-theme-primary';
  }
  if (themeId === 'pub_arcade') {
    return 'rounded-xl border border-theme-reroll/25 bg-theme-sunken/85 text-theme-primary';
  }
  if (themeId === 'pub_chalkboard') {
    return 'rounded-xl border border-[var(--border-subtle)] bg-theme-deep/80 text-theme-primary';
  }
  return 'rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/80 text-theme-primary';
}

/**
 * Contrast-verified semantic pill classes for dark themes & Apple Studio Light Porcelain.
 */
export function getTvTonePillClass(
  tone: TvTone,
  isLightMode: boolean
): string {
  if (isLightMode) {
    switch (tone) {
      case 'accent':
        return 'border-[#0071E3]/25 bg-[#0071E3]/[0.10] text-[#005BB5]';
      case 'emerald':
        return 'border-emerald-600/25 bg-emerald-500/[0.12] text-emerald-800';
      case 'sky':
        return 'border-sky-600/25 bg-sky-500/[0.12] text-sky-800';
      case 'amber':
        return 'border-amber-600/30 bg-amber-500/[0.14] text-amber-900';
      case 'rose':
        return 'border-rose-600/25 bg-rose-500/[0.12] text-rose-800';
      case 'power':
        return 'border-purple-600/25 bg-purple-500/[0.12] text-purple-800';
      case 'orange':
        return 'border-orange-600/30 bg-orange-500/[0.14] text-orange-900';
      default:
        return 'border-black/[0.10] bg-white/85 text-theme-primary shadow-sm';
    }
  }

  switch (tone) {
    case 'accent':
      return 'border-theme-accent/45 bg-theme-accent/15 text-theme-accent';
    case 'emerald':
      return 'border-emerald-400/40 bg-emerald-500/18 text-emerald-200';
    case 'sky':
      return 'border-theme-reroll/45 bg-theme-reroll/15 text-sky-100';
    case 'amber':
      return 'border-amber-400/50 bg-amber-500/20 text-amber-200';
    case 'rose':
      return 'border-rose-400/45 bg-rose-500/20 text-rose-200';
    case 'power':
      return 'border-theme-power/50 bg-theme-power/20 text-purple-100';
    case 'orange':
      return 'border-orange-400/50 bg-orange-500/22 text-orange-200';
    default:
      return 'border-[var(--border-subtle)] bg-theme-card/88 text-theme-primary';
  }
}

export function getThemeBeamColors(
  themeId: QuizThemeId,
  isLightMode: boolean
): { from: string; to: string } {
  switch (themeId) {
    case 'pub_arcade':
      return { from: '#00E5FF', to: '#FF3B8B' };
    case 'pub_tavern':
      return { from: '#F2B84B', to: '#D97D2B' };
    case 'pub_chalkboard':
      return { from: '#F3C969', to: '#7DCFE0' };
    case 'christmas':
      return { from: '#F5C451', to: '#D6303F' };
    case 'apple_studio':
      return isLightMode
        ? { from: '#0071E3', to: '#5AC8FA' }
        : { from: '#2997FF', to: '#BF5AF2' };
  }
}

export function getThemeSparkleColors(
  themeId: QuizThemeId,
  isLightMode: boolean
): { first: string; second: string } {
  switch (themeId) {
    case 'pub_arcade':
      return { first: '#FFD23F', second: '#00E5FF' };
    case 'pub_tavern':
      return { first: '#F2B84B', second: '#FDF5E8' };
    case 'pub_chalkboard':
      return { first: '#F3C969', second: '#F7F5EE' };
    case 'christmas':
      return { first: '#F5C451', second: '#FFF6E5' };
    case 'apple_studio':
      return isLightMode
        ? { first: '#0071E3', second: '#5AC8FA' }
        : { first: '#2997FF', second: '#64D2FF' };
  }
}

export function getMagicCardGradientColor(
  themeId: QuizThemeId,
  isLightMode: boolean
): string {
  if (themeId === 'apple_studio') {
    return isLightMode ? 'rgba(0, 113, 227, 0.10)' : 'rgba(41, 151, 255, 0.16)';
  }
  if (themeId === 'pub_arcade') {
    return 'rgba(0, 229, 255, 0.18)';
  }
  return 'rgb(var(--t-gold) / 0.18)';
}

export interface TvDisplayCopy {
  loadingLabel: string;
  emptyLobbyHint: string;
  awardsHeading: string;
  awardsSubtitle: string;
  podiumDrumroll: string;
  championSuffix: string;
  leaderboardDefaultSubtitle: string;
  finaleResultsTitle: string;
  finaleResultsSubtitle: string;
  lanternQuip: string;
  wordCloudPrompt: string;
  ambientToggleLabel: string;
}

export function getTvCopy(themeId: QuizThemeId, theme: ThemeConfig): TvDisplayCopy {
  switch (themeId) {
    case 'pub_tavern':
      return {
        loadingLabel: 'Pixel-Tavern TV-scherm wordt ingeschonken...',
        emptyLobbyHint:
          'Scan de QR-code links met je telefoon en pak een kruk aan de bar.',
        awardsHeading: 'Kroeg-Awards',
        awardsSubtitle: 'Speciale eretitels van achter de tap!',
        podiumDrumroll: 'Tromgeroffel aan de bar... Wie pakt de kroegbeker?',
        championSuffix: 'is de Kroegkampioen!',
        leaderboardDefaultSubtitle: 'De strijd om de stamtafel-trofee!',
        finaleResultsTitle: 'Eindstand Pixel-Tavern PubQuiz',
        finaleResultsSubtitle: 'Proost op een geweldige quizavond!',
        lanternQuip: 'De volgende ronde is op jou — proost!',
        wordCloudPrompt: 'Stuur jouw woord in voor de kroeg-woordwolk!',
        ambientToggleLabel: 'Haardvuur & pixel-sfeer',
      };
    case 'pub_arcade':
      return {
        loadingLabel: '16-Bit Arcade Stage wordt geladen...',
        emptyLobbyHint:
          'INSERT COIN — Scan de QR-code links met je smartphone om in te stappen!',
        awardsHeading: 'ARCADE BONUS AWARDS',
        awardsSubtitle: 'Speciale achievements voor legendarische runs!',
        podiumDrumroll: 'FINAL BOSS DRUMROLL... Wie pakt de High Score?',
        championSuffix: 'is de ARCADE CHAMPION!',
        leaderboardDefaultSubtitle: 'HIGH SCORE TABLE — Wie staat op #1?',
        finaleResultsTitle: 'FINAL HIGH SCORES',
        finaleResultsSubtitle: 'GG! Bedankt voor het spelen van de Arcade Show!',
        lanternQuip: 'INSERT COIN om het volgende potje te winnen!',
        wordCloudPrompt: 'Stuur jouw woord in voor de live arcade-woordwolk!',
        ambientToggleLabel: 'Neon grid & pixel-VFX',
      };
    case 'pub_chalkboard':
      return {
        loadingLabel: 'Het krijtbord wordt klaargezet...',
        emptyLobbyHint:
          'Scan de QR-code links met je telefoon en schrijf je naam op het bord.',
        awardsHeading: 'Krijtbord Eretitels',
        awardsSubtitle: 'De opvallendste prestaties op het scorebord!',
        podiumDrumroll: 'Even stilte in de kroeg... Wie wint de quiz?',
        championSuffix: 'wint De KroegQuiz!',
        leaderboardDefaultSubtitle: 'De actuele stand op het krijtbord!',
        finaleResultsTitle: 'Eindstand op het Krijtbord',
        finaleResultsSubtitle: 'Bedankt voor een scherpe en gezellige avond!',
        lanternQuip: 'Gelukkig tellen de gezelligheidspunten ook mee!',
        wordCloudPrompt: 'Schrijf een woord in voor de krijtbord-woordwolk!',
        ambientToggleLabel: 'Kaarslicht & krijtstof',
      };
    case 'christmas':
      return {
        loadingLabel: 'KerstQuiz TV-scherm wordt geladen...',
        emptyLobbyHint:
          'Scan de QR-code links met je smartphone om mee te doen aan de KerstQuiz.',
        awardsHeading: 'KerstQuiz Familie Awards',
        awardsSubtitle: 'Speciale eretitels voor onvergetelijke quizmomenten!',
        podiumDrumroll: 'Trommelgeroffel... Wie wint de KerstQuiz?',
        championSuffix: 'is de Kerstkampioen!',
        leaderboardDefaultSubtitle: 'De strijd om de Kersttrofee!',
        finaleResultsTitle: 'Einduitslag KerstQuiz Live',
        finaleResultsSubtitle: 'Bedankt voor het meespelen — Fijne Feestdagen!',
        lanternQuip: 'Meedoen is belangrijker dan winnen — volgend jaar beter!',
        wordCloudPrompt: 'Stuur een feestelijk woord in voor de Woordwolk!',
        ambientToggleLabel: 'Sfeer-aquarel & sneeuw',
      };
    case 'apple_studio':
      return {
        loadingLabel: `${theme.brandTitle} ${theme.brandSubtitle} wordt voorbereid...`,
        emptyLobbyHint:
          'Open je camera en scan de QR-code links om direct deel te nemen.',
        awardsHeading: 'Studio Onderscheidingen',
        awardsSubtitle: 'Bijzondere hoogtepunten uit deze sessie.',
        podiumDrumroll: 'De eindscore is binnen... Wie staat bovenaan?',
        championSuffix: 'wint de Quiz Studio!',
        leaderboardDefaultSubtitle: 'Actuele ranglijst van deze sessie.',
        finaleResultsTitle: `Einduitslag ${theme.brandTitle}`,
        finaleResultsSubtitle: 'Bedankt voor jullie deelname!',
        lanternQuip: 'Sterk meegedaan — op naar de volgende sessie!',
        wordCloudPrompt: 'Deel een woord voor de live woordwolk.',
        ambientToggleLabel: 'Studio licht-aura',
      };
  }
}

export function getOptionCardStyles(
  themeId: QuizThemeId,
  isLightMode: boolean
): Array<{ letter: string; card: string; badge: string; text: string }> {
  if (themeId === 'apple_studio' && isLightMode) {
    return [
      {
        letter: 'A',
        card: 'apple-liquid-glass border-rose-500/25 bg-white/82 hover:border-rose-500/40 shadow-[0_10px_28px_rgba(225,29,72,0.08)]',
        badge: 'bg-[#FF3B30] text-white shadow-sm',
        text: 'text-[#1D1D1F]',
      },
      {
        letter: 'B',
        card: 'apple-liquid-glass border-emerald-500/25 bg-white/82 hover:border-emerald-500/40 shadow-[0_10px_28px_rgba(16,185,129,0.08)]',
        badge: 'bg-[#34C759] text-white shadow-sm',
        text: 'text-[#1D1D1F]',
      },
      {
        letter: 'C',
        card: 'apple-liquid-glass border-amber-500/30 bg-white/82 hover:border-amber-500/45 shadow-[0_10px_28px_rgba(245,158,11,0.09)]',
        badge: 'bg-[#FF9F0A] text-white shadow-sm',
        text: 'text-[#1D1D1F]',
      },
      {
        letter: 'D',
        card: 'apple-liquid-glass border-[#0071E3]/25 bg-white/82 hover:border-[#0071E3]/45 shadow-[0_10px_28px_rgba(0,113,227,0.09)]',
        badge: 'bg-[#0071E3] text-white shadow-sm',
        text: 'text-[#1D1D1F]',
      },
    ];
  }

  if (themeId === 'apple_studio') {
    return [
      {
        letter: 'A',
        card: 'apple-liquid-glass border-[#FF453A]/35 bg-[#241B1D]/80',
        badge: 'bg-[#FF453A] text-white',
        text: 'text-[#F5F5F7]',
      },
      {
        letter: 'B',
        card: 'apple-liquid-glass border-[#30D158]/35 bg-[#18261E]/80',
        badge: 'bg-[#30D158] text-[#0A0A0C]',
        text: 'text-[#F5F5F7]',
      },
      {
        letter: 'C',
        card: 'apple-liquid-glass border-[#FF9F0A]/35 bg-[#262016]/80',
        badge: 'bg-[#FF9F0A] text-[#0A0A0C]',
        text: 'text-[#F5F5F7]',
      },
      {
        letter: 'D',
        card: 'apple-liquid-glass border-[#2997FF]/40 bg-[#17212E]/80',
        badge: 'bg-[#2997FF] text-[#0A0A0C]',
        text: 'text-[#F5F5F7]',
      },
    ];
  }

  if (themeId === 'pub_arcade') {
    return [
      {
        letter: 'A',
        card: 'border-2 border-[#FF3B8B]/70 bg-gradient-to-br from-[#5A1138]/90 to-[#240B24]/92 shadow-[0_0_24px_rgba(255,59,139,0.22)]',
        badge: 'bg-[#FF3B8B] text-[#090B14] font-pixel',
        text: 'text-[#F4F8FF]',
      },
      {
        letter: 'B',
        card: 'border-2 border-[#22E584]/65 bg-gradient-to-br from-[#0F4A36]/90 to-[#0B2222]/92 shadow-[0_0_24px_rgba(34,229,132,0.20)]',
        badge: 'bg-[#22E584] text-[#090B14] font-pixel',
        text: 'text-[#F4F8FF]',
      },
      {
        letter: 'C',
        card: 'border-2 border-[#FFD23F]/70 bg-gradient-to-br from-[#5A420E]/90 to-[#271C0B]/92 shadow-[0_0_24px_rgba(255,210,63,0.20)]',
        badge: 'bg-[#FFD23F] text-[#090B14] font-pixel',
        text: 'text-[#F4F8FF]',
      },
      {
        letter: 'D',
        card: 'border-2 border-[#00E5FF]/70 bg-gradient-to-br from-[#0C445D]/90 to-[#0B1E35]/92 shadow-[0_0_24px_rgba(0,229,255,0.22)]',
        badge: 'bg-[#00E5FF] text-[#090B14] font-pixel',
        text: 'text-[#F4F8FF]',
      },
    ];
  }

  if (themeId === 'pub_chalkboard') {
    return [
      {
        letter: 'A',
        card: 'theme-chalkboard-surface border-rose-300/45 bg-[#2A2223]/92',
        badge: 'border border-rose-300/50 bg-rose-400/20 text-rose-200',
        text: 'text-[#F7F5EE]',
      },
      {
        letter: 'B',
        card: 'theme-chalkboard-surface border-emerald-300/45 bg-[#202D27]/92',
        badge: 'border border-emerald-300/50 bg-emerald-400/20 text-emerald-200',
        text: 'text-[#F7F5EE]',
      },
      {
        letter: 'C',
        card: 'theme-chalkboard-surface border-amber-300/50 bg-[#2E2A1E]/92',
        badge: 'border border-amber-300/55 bg-amber-300/20 text-amber-200',
        text: 'text-[#F7F5EE]',
      },
      {
        letter: 'D',
        card: 'theme-chalkboard-surface border-sky-300/45 bg-[#1F2A30]/92',
        badge: 'border border-sky-300/50 bg-sky-300/20 text-sky-200',
        text: 'text-[#F7F5EE]',
      },
    ];
  }

  // pub_tavern & christmas: warm jewel-toned rich cards
  return [
    {
      letter: 'A',
      card: 'border-rose-400/50 bg-gradient-to-br from-rose-700/85 to-red-950/90 shadow-xl',
      badge: 'bg-rose-950/75 text-rose-100 ring-1 ring-rose-300/35',
      text: 'text-[#FFF8EC]',
    },
    {
      letter: 'B',
      card: 'border-emerald-400/50 bg-gradient-to-br from-emerald-700/85 to-teal-950/90 shadow-xl',
      badge: 'bg-emerald-950/75 text-emerald-100 ring-1 ring-emerald-300/35',
      text: 'text-[#FFF8EC]',
    },
    {
      letter: 'C',
      card: 'border-amber-300/55 bg-gradient-to-br from-amber-600/85 to-yellow-900/90 shadow-xl',
      badge: 'bg-amber-950/75 text-amber-100 ring-1 ring-amber-300/35',
      text: 'text-[#FFF8EC]',
    },
    {
      letter: 'D',
      card: 'border-sky-400/50 bg-gradient-to-br from-sky-700/85 to-indigo-950/90 shadow-xl',
      badge: 'bg-sky-950/75 text-sky-100 ring-1 ring-sky-300/35',
      text: 'text-[#FFF8EC]',
    },
  ];
}

export function getWordCloudPalette(isLightMode: boolean): string[] {
  if (isLightMode) {
    return [
      'text-[#0071E3]',
      'text-emerald-700',
      'text-rose-600',
      'text-indigo-700',
      'text-amber-700',
      'text-[#1D1D1F]',
    ];
  }
  return [
    'text-theme-accent',
    'text-emerald-300',
    'text-rose-300',
    'text-sky-300',
    'text-amber-200',
    'text-theme-primary',
  ];
}

/**
 * Maps a PowerUpId to the most fitting PixelFX character duel preset & event type
 * so power-up reveals in Pub themes feel alive with fighting/shield choreography.
 */
export function resolvePowerUpPixelFx(
  powerUpId: PowerUpId,
  succeeded: boolean
): {
  eventType: 'powerup_attack' | 'powerup_shield';
  style: 'slash' | 'dash' | 'lightning' | 'shield' | 'divine';
  showcasePreset: PixelFxShowcasePreset;
} {
  if (!succeeded) {
    return {
      eventType: 'powerup_shield',
      style: 'shield',
      showcasePreset: 'shield',
    };
  }
  switch (powerUpId) {
    case 'christmas_heist':
      return {
        eventType: 'powerup_attack',
        style: 'slash',
        showcasePreset: 'duel_slash',
      };
    case 'gift_swap':
    case 'spy_copy':
      return {
        eventType: 'powerup_attack',
        style: 'dash',
        showcasePreset: 'duel_dash',
      };
    case 'grinch_bet':
    case 'double_or_nothing':
      return {
        eventType: 'powerup_attack',
        style: 'lightning',
        showcasePreset: 'duel_lightning',
      };
    case 'christmas_ally':
    case 'fifty_fifty':
    default:
      return {
        eventType: 'powerup_shield',
        style: 'divine',
        showcasePreset: 'shield',
      };
  }
}

export function getAppleStudioBadgeTone(appleColorMode: AppleColorMode): string {
  return appleColorMode === 'light'
    ? 'border-black/10 bg-white/80 text-[#1D1D1F]'
    : 'border-white/15 bg-white/10 text-[#F5F5F7]';
}
