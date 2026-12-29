import {
  ALL_POWER_UPS,
  DEFAULT_THEME_PREFERENCE,
  QUIZ_THEME_IDS,
  type AppleColorMode,
  type PowerUpDefinition,
  type PowerUpId,
  type QuizThemeId,
  type SoundboardSfxId,
} from '@shared/types';

export interface PresetAvatarDef {
  id: string;
  emoji: string;
  label: string;
  bg: string;
}

export type SakugaIntensityProfile = 'full' | 'stylized' | 'minimal';
export type ThemeVfxEngine = 'pixelfx' | 'huashu' | 'apple_glass';

export interface ThemedSoundboardSfxItem {
  id: SoundboardSfxId;
  label: string;
  emoji: string;
  style: string;
}

export interface ThemeSwatches {
  bg: string;
  surface: string;
  accent: string;
  secondary: string;
  text: string;
}

export interface ThemeCopy {
  lobbyBadge: string;
  lobbySubtitle: string;
  waitingForHost: string;
  roundLabel: string;
  rerollTitle: string;
  powerUpTitle: string;
  finaleTitle: string;
  joinCta: string;
  studioThemeBadge: string;
}

export interface ThemeConfig {
  id: QuizThemeId;
  name: string;
  shortName: string;
  brandTitle: string;
  brandSubtitle: string;
  tagline: string;
  badgeEmoji: string;
  supportsColorModeToggle: boolean;
  vfxEngine: ThemeVfxEngine;
  sakugaIntensity: SakugaIntensityProfile;
  themeColor: string;
  lightThemeColor?: string;
  darkThemeColor?: string;
  previewSwatches: ThemeSwatches;
  lightPreviewSwatches?: ThemeSwatches;
  darkPreviewSwatches?: ThemeSwatches;
  confettiColors: string[];
  darkConfettiColors?: string[];
  copy: ThemeCopy;
}

export const THEMES: Record<QuizThemeId, ThemeConfig> = {
  pub_tavern: {
    id: 'pub_tavern',
    name: 'Pixel-Tavern Pub',
    shortName: 'Tavern',
    brandTitle: 'QuizLive',
    brandSubtitle: 'Pixel-Tavern PubQuiz',
    tagline: 'Donker mahonie, koperen glans, warme haardvlammen & pixel-sfeer',
    badgeEmoji: '🍺',
    supportsColorModeToggle: false,
    vfxEngine: 'pixelfx',
    sakugaIntensity: 'full',
    themeColor: '#140B08',
    previewSwatches: {
      bg: '#140B08',
      surface: '#2C1A12',
      accent: '#F2B84B',
      secondary: '#D97D2B',
      text: '#FDF5E8',
    },
    confettiColors: ['#F2B84B', '#D97D2B', '#D94841', '#5EC4D4', '#FDF5E8'],
    copy: {
      lobbyBadge: 'De Tap Staat Open',
      lobbySubtitle: 'Scan de QR-code en schuif aan aan de stamtafel!',
      waitingForHost: 'De quizmaster tapt de eerste ronde in...',
      roundLabel: 'Ronde aan de Bar',
      rerollTitle: 'Rondje nieuwe vraag',
      powerUpTitle: 'Kroeg-Troefkaarten',
      finaleTitle: 'De Grote Kroeg-Finale',
      joinCta: 'Schuif aan!',
      studioThemeBadge: 'Pixel-Tavern',
    },
  },
  pub_arcade: {
    id: 'pub_arcade',
    name: '16-Bit Arcade Show',
    shortName: 'Arcade',
    brandTitle: 'QuizLive',
    brandSubtitle: '16-Bit Arcade Show',
    tagline: 'Retro neon CRT-podium, LED-scorebord & voluit Sakuga-actie',
    badgeEmoji: '🕹️',
    supportsColorModeToggle: false,
    vfxEngine: 'pixelfx',
    sakugaIntensity: 'full',
    themeColor: '#090B14',
    previewSwatches: {
      bg: '#090B14',
      surface: '#161E38',
      accent: '#FFD23F',
      secondary: '#00E5FF',
      text: '#F4F8FF',
    },
    confettiColors: ['#FFD23F', '#00E5FF', '#FF3B8B', '#22E584', '#B96EFF'],
    copy: {
      lobbyBadge: 'INSERT COIN • PLAYER JOIN',
      lobbySubtitle: 'Scan de QR-code en claim jouw speler-slot op het podium!',
      waitingForHost: 'READY PLAYER ONE — Wachten op de quizmaster...',
      roundLabel: 'Stage',
      rerollTitle: 'Warp naar nieuwe vraag',
      powerUpTitle: 'Arcade Power-Ups',
      finaleTitle: 'HIGH SCORE FINALE',
      joinCta: 'Start Spel!',
      studioThemeBadge: '16-Bit Arcade',
    },
  },
  pub_chalkboard: {
    id: 'pub_chalkboard',
    name: 'Chalkboard Pub',
    shortName: 'Krijtbord',
    brandTitle: 'QuizLive',
    brandSubtitle: 'De KroegQuiz',
    tagline: 'Diep leisteen krijtbord, warm kroeglicht & haarscherp krijtwit',
    badgeEmoji: '🖍️',
    supportsColorModeToggle: false,
    vfxEngine: 'pixelfx',
    sakugaIntensity: 'stylized',
    themeColor: '#141A18',
    previewSwatches: {
      bg: '#141A18',
      surface: '#242E2B',
      accent: '#F3C969',
      secondary: '#7DCFE0',
      text: '#F7F5EE',
    },
    confettiColors: ['#F3C969', '#F7F5EE', '#E06660', '#7DCFE0', '#A7D7A9'],
    copy: {
      lobbyBadge: 'Krijtje Klaar',
      lobbySubtitle: 'Scan de QR-code en schrijf je naam op het bord!',
      waitingForHost: 'De quizmaster veegt het krijtbord schoon...',
      roundLabel: 'Krijtbord-Ronde',
      rerollTitle: 'Nieuwe Vraag op het Bord',
      powerUpTitle: 'Krijtbord-Jokers',
      finaleTitle: 'Eindstand op het Bord',
      joinCta: 'Schrijf je in!',
      studioThemeBadge: 'Chalkboard Pub',
    },
  },
  christmas: {
    id: 'christmas',
    name: 'Kerst (Storybook)',
    shortName: 'Kerst',
    brandTitle: 'QuizLive',
    brandSubtitle: 'KerstQuiz Live',
    tagline: 'Ghibli-aquarel winternacht, antiek kaarsgoud & hulst-karmozijn',
    badgeEmoji: '🎄',
    supportsColorModeToggle: false,
    vfxEngine: 'huashu',
    sakugaIntensity: 'stylized',
    themeColor: '#0B211B',
    previewSwatches: {
      bg: '#0B211B',
      surface: '#173E31',
      accent: '#F5C451',
      secondary: '#D6303F',
      text: '#FFF6E5',
    },
    confettiColors: ['#F5C451', '#D6303F', '#2F9E6E', '#FFF6E5', '#63C5DA'],
    copy: {
      lobbyBadge: 'Winternacht Editie',
      lobbySubtitle: 'Scan de QR-code met je telefoon om gezellig mee te spelen!',
      waitingForHost: 'De haard knispert — wachten op de quizmaster...',
      roundLabel: 'Feestronde',
      rerollTitle: 'Andere vraag',
      powerUpTitle: 'Kerst Power-Ups',
      finaleTitle: 'Grote Kerstfinale',
      joinCta: 'Doe mee!',
      studioThemeBadge: 'Kerst Storybook',
    },
  },
  apple_studio: {
    id: 'apple_studio',
    name: 'Apple Studio',
    shortName: 'Apple Studio',
    brandTitle: 'QuizLive',
    brandSubtitle: 'Quiz Studio',
    tagline: 'Licht porselein & Liquid Glass — of schakel naar Obsidian Titanium',
    badgeEmoji: '✨',
    supportsColorModeToggle: true,
    vfxEngine: 'apple_glass',
    sakugaIntensity: 'minimal',
    themeColor: '#F5F5F7',
    lightThemeColor: '#F5F5F7',
    darkThemeColor: '#0A0A0C',
    previewSwatches: {
      bg: '#F5F5F7',
      surface: '#FFFFFF',
      accent: '#0071E3',
      secondary: '#64D2FF',
      text: '#1D1D1F',
    },
    lightPreviewSwatches: {
      bg: '#F5F5F7',
      surface: '#FFFFFF',
      accent: '#0071E3',
      secondary: '#5AC8FA',
      text: '#1D1D1F',
    },
    darkPreviewSwatches: {
      bg: '#0A0A0C',
      surface: '#1C1C22',
      accent: '#2997FF',
      secondary: '#64D2FF',
      text: '#F5F5F7',
    },
    confettiColors: ['#0071E3', '#34C759', '#FF9F0A', '#AF52DE', '#5AC8FA'],
    darkConfettiColors: ['#2997FF', '#30D158', '#FFD60A', '#BF5AF2', '#64D2FF'],
    copy: {
      lobbyBadge: 'Studio Sessie Open',
      lobbySubtitle: 'Scan de QR-code met je camera om direct deel te nemen.',
      waitingForHost: 'Klaar voor de start — wachten op de quizmaster...',
      roundLabel: 'Ronde',
      rerollTitle: 'Vraag Wisselen',
      powerUpTitle: 'Studio Boosters',
      finaleTitle: 'Studio Finale',
      joinCta: 'Deelnemen',
      studioThemeBadge: 'Apple Studio',
    },
  },
};

export const THEME_LIST: ThemeConfig[] = QUIZ_THEME_IDS.map((id) => THEMES[id]);

// ============================================================================
// Theme-Specific Preset Avatar Packs (12 curated presets per theme = 60 total)
// Christmas IDs are preserved 100% identically for backward compatibility.
// ============================================================================

export const THEME_AVATAR_PACKS: Record<QuizThemeId, PresetAvatarDef[]> = {
  christmas: [
    {
      id: 'santa',
      emoji: '🎅',
      label: 'Kerstman',
      bg: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
    },
    {
      id: 'elf',
      emoji: '🧝',
      label: 'Kerstelf',
      bg: 'linear-gradient(135deg, #10B981 0%, #047857 100%)',
    },
    {
      id: 'reindeer',
      emoji: '🦌',
      label: 'Rendier',
      bg: 'linear-gradient(135deg, #D97706 0%, #78350F 100%)',
    },
    {
      id: 'snowman',
      emoji: '⛄',
      label: 'Sneeuwpop',
      bg: 'linear-gradient(135deg, #38BDF8 0%, #0369A1 100%)',
    },
    {
      id: 'tree',
      emoji: '🎄',
      label: 'Kerstboom',
      bg: 'linear-gradient(135deg, #22C55E 0%, #14532D 100%)',
    },
    {
      id: 'gift',
      emoji: '🎁',
      label: 'Cadeau',
      bg: 'linear-gradient(135deg, #EC4899 0%, #9D174D 100%)',
    },
    {
      id: 'gingerbread',
      emoji: '🍪',
      label: 'Koekmannetje',
      bg: 'linear-gradient(135deg, #F59E0B 0%, #92400E 100%)',
    },
    {
      id: 'star',
      emoji: '🌟',
      label: 'Kerstster',
      bg: 'linear-gradient(135deg, #FACC15 0%, #CA8A04 100%)',
    },
    {
      id: 'bell',
      emoji: '🔔',
      label: 'Kerstbel',
      bg: 'linear-gradient(135deg, #FBBF24 0%, #B45309 100%)',
    },
    {
      id: 'penguin',
      emoji: '🐧',
      label: 'Pinguïn',
      bg: 'linear-gradient(135deg, #6366F1 0%, #312E81 100%)',
    },
    {
      id: 'grinch',
      emoji: '👾',
      label: 'Kerstgrinch',
      bg: 'linear-gradient(135deg, #84CC16 0%, #3F6212 100%)',
    },
    {
      id: 'hotcocoa',
      emoji: '☕',
      label: 'Chocomel',
      bg: 'linear-gradient(135deg, #A855F7 0%, #581C87 100%)',
    },
  ],
  pub_tavern: [
    {
      id: 'tavern_pint',
      emoji: '🍺',
      label: 'Tapbiertje',
      bg: 'linear-gradient(135deg, #F59E0B 0%, #92400E 100%)',
    },
    {
      id: 'tavern_pretzel',
      emoji: '🥨',
      label: 'Krakeling',
      bg: 'linear-gradient(135deg, #D97706 0%, #7C2D12 100%)',
    },
    {
      id: 'tavern_darts',
      emoji: '🎯',
      label: 'Bullseye',
      bg: 'linear-gradient(135deg, #DC2626 0%, #7F1D1D 100%)',
    },
    {
      id: 'tavern_owl',
      emoji: '🦉',
      label: 'Nachtuil',
      bg: 'linear-gradient(135deg, #8B5E3C 0%, #3E2723 100%)',
    },
    {
      id: 'tavern_fox',
      emoji: '🦊',
      label: 'Kroegvos',
      bg: 'linear-gradient(135deg, #EA580C 0%, #9A3412 100%)',
    },
    {
      id: 'tavern_guitar',
      emoji: '🎸',
      label: 'Barde',
      bg: 'linear-gradient(135deg, #B91C1C 0%, #450A0A 100%)',
    },
    {
      id: 'tavern_lantern',
      emoji: '🏮',
      label: 'Lantaarn',
      bg: 'linear-gradient(135deg, #F97316 0%, #991B1B 100%)',
    },
    {
      id: 'tavern_dice',
      emoji: '🎲',
      label: 'Dobbelsteen',
      bg: 'linear-gradient(135deg, #14B8A6 0%, #115E59 100%)',
    },
    {
      id: 'tavern_crown',
      emoji: '👑',
      label: 'Stamgast',
      bg: 'linear-gradient(135deg, #EAB308 0%, #854D0E 100%)',
    },
    {
      id: 'tavern_clover',
      emoji: '🍀',
      label: 'Geluksklaver',
      bg: 'linear-gradient(135deg, #16A34A 0%, #14532D 100%)',
    },
    {
      id: 'tavern_whiskey',
      emoji: '🥃',
      label: 'Eikenvat',
      bg: 'linear-gradient(135deg, #C2410C 0%, #431407 100%)',
    },
    {
      id: 'tavern_coffee',
      emoji: '☕',
      label: 'Ierse Koffie',
      bg: 'linear-gradient(135deg, #78350F 0%, #29150B 100%)',
    },
  ],
  pub_arcade: [
    {
      id: 'arcade_joystick',
      emoji: '🕹️',
      label: 'Speler 1',
      bg: 'linear-gradient(135deg, #FF2E88 0%, #7A0E4B 100%)',
    },
    {
      id: 'arcade_alien',
      emoji: '👾',
      label: 'Pixel Alien',
      bg: 'linear-gradient(135deg, #A855F7 0%, #3B0764 100%)',
    },
    {
      id: 'arcade_robot',
      emoji: '🤖',
      label: 'Mecha Bot',
      bg: 'linear-gradient(135deg, #00E5FF 0%, #0E4B68 100%)',
    },
    {
      id: 'arcade_rocket',
      emoji: '🚀',
      label: 'Hyper Raket',
      bg: 'linear-gradient(135deg, #F97316 0%, #9A1B32 100%)',
    },
    {
      id: 'arcade_volt',
      emoji: '⚡',
      label: 'Volt',
      bg: 'linear-gradient(135deg, #FFD23F 0%, #B45309 100%)',
    },
    {
      id: 'arcade_ghost',
      emoji: '👻',
      label: 'Spookje',
      bg: 'linear-gradient(135deg, #38BDF8 0%, #1D4ED8 100%)',
    },
    {
      id: 'arcade_trophy',
      emoji: '🏆',
      label: 'Highscore',
      bg: 'linear-gradient(135deg, #FACC15 0%, #A16207 100%)',
    },
    {
      id: 'arcade_gem',
      emoji: '💎',
      label: 'Kristal',
      bg: 'linear-gradient(135deg, #22D3EE 0%, #4338CA 100%)',
    },
    {
      id: 'arcade_dragon',
      emoji: '🐉',
      label: '16-Bit Draak',
      bg: 'linear-gradient(135deg, #22E584 0%, #065F46 100%)',
    },
    {
      id: 'arcade_fire',
      emoji: '🔥',
      label: 'Combo Vuur',
      bg: 'linear-gradient(135deg, #FB7185 0%, #BE123C 100%)',
    },
    {
      id: 'arcade_gamepad',
      emoji: '🎮',
      label: 'Controller',
      bg: 'linear-gradient(135deg, #6366F1 0%, #1E1B4B 100%)',
    },
    {
      id: 'arcade_bomb',
      emoji: '💣',
      label: 'Boss Bom',
      bg: 'linear-gradient(135deg, #475569 0%, #0F172A 100%)',
    },
  ],
  pub_chalkboard: [
    {
      id: 'chalk_bulb',
      emoji: '💡',
      label: 'Bolleboos',
      bg: 'linear-gradient(135deg, #F3C969 0%, #9A6B1E 100%)',
    },
    {
      id: 'chalk_brain',
      emoji: '🧠',
      label: 'Quizbrein',
      bg: 'linear-gradient(135deg, #E06660 0%, #8C2F39 100%)',
    },
    {
      id: 'chalk_quill',
      emoji: '✒️',
      label: 'Krijtje',
      bg: 'linear-gradient(135deg, #64748B 0%, #1E293B 100%)',
    },
    {
      id: 'chalk_wine',
      emoji: '🍷',
      label: 'Wijnkenner',
      bg: 'linear-gradient(135deg, #BE123C 0%, #4C0519 100%)',
    },
    {
      id: 'chalk_cheese',
      emoji: '🧀',
      label: 'Borrelplank',
      bg: 'linear-gradient(135deg, #EAB308 0%, #854D0E 100%)',
    },
    {
      id: 'chalk_compass',
      emoji: '🧭',
      label: 'Wereldreiziger',
      bg: 'linear-gradient(135deg, #0EA5E9 0%, #1E3A5F 100%)',
    },
    {
      id: 'chalk_vinyl',
      emoji: '🎵',
      label: 'Muziekkenner',
      bg: 'linear-gradient(135deg, #8B5CF6 0%, #3B0764 100%)',
    },
    {
      id: 'chalk_book',
      emoji: '📚',
      label: 'Boekenwurm',
      bg: 'linear-gradient(135deg, #10B981 0%, #064E3B 100%)',
    },
    {
      id: 'chalk_cat',
      emoji: '🐱',
      label: 'Kroegkat',
      bg: 'linear-gradient(135deg, #D97706 0%, #78350F 100%)',
    },
    {
      id: 'chalk_medal',
      emoji: '🏅',
      label: 'Kampioen',
      bg: 'linear-gradient(135deg, #F59E0B 0%, #92400E 100%)',
    },
    {
      id: 'chalk_tea',
      emoji: '🍵',
      label: 'Theeleut',
      bg: 'linear-gradient(135deg, #22C55E 0%, #166534 100%)',
    },
    {
      id: 'chalk_globe',
      emoji: '🌍',
      label: 'Atlas',
      bg: 'linear-gradient(135deg, #14B8A6 0%, #0F4C5C 100%)',
    },
  ],
  apple_studio: [
    {
      id: 'studio_spark',
      emoji: '✨',
      label: 'Vonk',
      bg: 'linear-gradient(135deg, #0071E3 0%, #004999 100%)',
    },
    {
      id: 'studio_orbit',
      emoji: '🪐',
      label: 'Orbit',
      bg: 'linear-gradient(135deg, #5856D6 0%, #2E2B85 100%)',
    },
    {
      id: 'studio_wave',
      emoji: '🌊',
      label: 'Golf',
      bg: 'linear-gradient(135deg, #32ADE6 0%, #006B9E 100%)',
    },
    {
      id: 'studio_leaf',
      emoji: '🌿',
      label: 'Natuur',
      bg: 'linear-gradient(135deg, #34C759 0%, #1A7F37 100%)',
    },
    {
      id: 'studio_sun',
      emoji: '☀️',
      label: 'Zonlicht',
      bg: 'linear-gradient(135deg, #FF9F0A 0%, #C76A00 100%)',
    },
    {
      id: 'studio_moon',
      emoji: '🌙',
      label: 'Maanlicht',
      bg: 'linear-gradient(135deg, #3A3A4A 0%, #16161D 100%)',
    },
    {
      id: 'studio_palette',
      emoji: '🎨',
      label: 'Ontwerper',
      bg: 'linear-gradient(135deg, #FF375F 0%, #B3193A 100%)',
    },
    {
      id: 'studio_mic',
      emoji: '🎙️',
      label: 'Studio',
      bg: 'linear-gradient(135deg, #AF52DE 0%, #6D2699 100%)',
    },
    {
      id: 'studio_camera',
      emoji: '📷',
      label: 'Lens',
      bg: 'linear-gradient(135deg, #636366 0%, #2C2C2E 100%)',
    },
    {
      id: 'studio_diamond',
      emoji: '💠',
      label: 'Prisma',
      bg: 'linear-gradient(135deg, #5AC8FA 0%, #007AFF 100%)',
    },
    {
      id: 'studio_compass',
      emoji: '🧭',
      label: 'Kompas',
      bg: 'linear-gradient(135deg, #30B0C7 0%, #0F6678 100%)',
    },
    {
      id: 'studio_bolt',
      emoji: '⚡',
      label: 'Focus',
      bg: 'linear-gradient(135deg, #FFCC00 0%, #D98200 100%)',
    },
  ],
};

export const ALL_PRESET_AVATARS: PresetAvatarDef[] = QUIZ_THEME_IDS.flatMap(
  (themeId) => THEME_AVATAR_PACKS[themeId]
);

const AVATAR_BY_ID = new Map<string, PresetAvatarDef>(
  ALL_PRESET_AVATARS.map((preset) => [preset.id, preset])
);

export function getThemeConfig(themeId: QuizThemeId): ThemeConfig {
  return THEMES[themeId] ?? THEMES[DEFAULT_THEME_PREFERENCE.theme];
}

export function getThemeAvatars(themeId: QuizThemeId): PresetAvatarDef[] {
  return THEME_AVATAR_PACKS[themeId] ?? THEME_AVATAR_PACKS.pub_tavern;
}

/**
 * Resolves ANY preset avatar ID across ALL 5 theme packs so mid-game theme
 * switches never break existing players' avatars.
 */
export function resolvePresetAvatar(
  id: string | undefined,
  fallbackTheme: QuizThemeId = DEFAULT_THEME_PREFERENCE.theme
): PresetAvatarDef {
  if (id) {
    const found = AVATAR_BY_ID.get(id);
    if (found) return found;
  }
  return getThemeAvatars(fallbackTheme)[0] ?? THEME_AVATAR_PACKS.christmas[0];
}

// ============================================================================
// Theme-Flavored Power-Up Display Overrides (all 7 existing PowerUpIds intact)
// ============================================================================

type PowerUpDisplayOverride = Pick<
  PowerUpDefinition,
  'name' | 'icon' | 'description' | 'accentColor'
>;

const POWERUP_OVERRIDES: Record<
  QuizThemeId,
  Record<PowerUpId, PowerUpDisplayOverride>
> = {
  christmas: {
    double_or_nothing: {
      name: 'Dubbel of Niets',
      icon: '✨',
      description: 'Goed = 2× punten op deze vraag. Fout = -300 punten!',
      accentColor: 'amber',
    },
    spy_copy: {
      name: 'Spiekbriefje',
      icon: '🕵️',
      description: 'Kies stiekem 1 speler en lift mee met hun antwoord en punten.',
      accentColor: 'sky',
    },
    christmas_heist: {
      name: 'Kerst-Roof',
      icon: '🎁',
      description: 'Heb jij goed en jouw doelwit fout? Steel 250 punten van hen!',
      accentColor: 'rose',
    },
    fifty_fifty: {
      name: '50/50 Hulplijn',
      icon: '✂️',
      description: 'Ontvang direct een geheime hint of streep foute opties weg.',
      accentColor: 'purple',
    },
    gift_swap: {
      name: 'Cadeautjesruil',
      icon: '🔄',
      description: 'Ruil na de vraag de gescoorde vraagpunten met 1 gekozen speler!',
      accentColor: 'emerald',
    },
    grinch_bet: {
      name: 'Grinch-Weddenschap',
      icon: '😈',
      description: 'Wed dat jouw doelwit het FOUT heeft (+300 pt, of +150 voor hen!).',
      accentColor: 'fuchsia',
    },
    christmas_ally: {
      name: 'Kerst-Bondgenoot',
      icon: '🤝',
      description: 'Hebben jij én je bondgenoot de vraag goed? Allebei +350 pt!',
      accentColor: 'teal',
    },
  },
  pub_tavern: {
    double_or_nothing: {
      name: 'Rondje Dubbel',
      icon: '🍺',
      description: 'Goed = 2× punten op deze vraag. Fout = -300 punten!',
      accentColor: 'amber',
    },
    spy_copy: {
      name: 'Afluisteren',
      icon: '🕵️',
      description: 'Luister stiekem mee bij 1 speler en lift mee met hun antwoord.',
      accentColor: 'sky',
    },
    christmas_heist: {
      name: 'Biertje Stelen',
      icon: '🏴‍☠️',
      description: 'Jij goed en je doelwit fout? Kaap 250 punten van hun rekening!',
      accentColor: 'rose',
    },
    fifty_fifty: {
      name: '50/50 Barman-Tip',
      icon: '✂️',
      description: 'De barman fluistert een hint in of streept foute opties weg.',
      accentColor: 'purple',
    },
    gift_swap: {
      name: 'Krukkenruil',
      icon: '🔄',
      description: 'Wissel na de vraag de gescoorde vraagpunten met 1 gekozen speler!',
      accentColor: 'emerald',
    },
    grinch_bet: {
      name: 'Kroegweddenschap',
      icon: '🎲',
      description: 'Wed dat jouw doelwit het FOUT heeft (+300 pt, of +150 voor hen!).',
      accentColor: 'fuchsia',
    },
    christmas_ally: {
      name: 'Stamgast-Duo',
      icon: '🍻',
      description: 'Hebben jij én je tafelmaatje het goed? Allebei +350 pt!',
      accentColor: 'teal',
    },
  },
  pub_arcade: {
    double_or_nothing: {
      name: '2× Combo Boost',
      icon: '⚡',
      description: 'Goed = 2× punten op deze vraag. Fout = -300 punten!',
      accentColor: 'amber',
    },
    spy_copy: {
      name: 'Mirror Hack',
      icon: '🕶️',
      description: 'Kopieer stiekem het antwoord en de score van 1 speler.',
      accentColor: 'sky',
    },
    christmas_heist: {
      name: 'Coin Heist',
      icon: '🪙',
      description: 'Jij goed en doelwit fout? Steel direct 250 punten van hen!',
      accentColor: 'rose',
    },
    fifty_fifty: {
      name: '50/50 Glitch',
      icon: '👾',
      description: 'Activeer een hint-glitch en schakel foute keuzes direct uit.',
      accentColor: 'purple',
    },
    gift_swap: {
      name: 'Score Swap',
      icon: '🔀',
      description: 'Wissel na de vraag jouw vraagscore met 1 gekozen speler!',
      accentColor: 'emerald',
    },
    grinch_bet: {
      name: 'Boss Bet',
      icon: '🔥',
      description: 'Wed dat jouw doelwit het FOUT heeft (+300 pt, of +150 voor hen!).',
      accentColor: 'fuchsia',
    },
    christmas_ally: {
      name: 'Co-Op Ally',
      icon: '🕹️',
      description: 'Scoor je samen met je Co-Op partner goed? Allebei +350 pt!',
      accentColor: 'teal',
    },
  },
  pub_chalkboard: {
    double_or_nothing: {
      name: "Dubbel op 't Bord",
      icon: '🖍️',
      description: 'Goed = 2× punten op deze vraag. Fout = -300 punten!',
      accentColor: 'amber',
    },
    spy_copy: {
      name: 'Afkijken',
      icon: '👀',
      description: 'Kijk stiekem af bij 1 speler en lift mee met hun antwoord.',
      accentColor: 'sky',
    },
    christmas_heist: {
      name: 'Puntenkaping',
      icon: '🎯',
      description: 'Jij goed en je doelwit fout? Streep 250 punten over naar jou!',
      accentColor: 'rose',
    },
    fifty_fifty: {
      name: '50/50 Krijttip',
      icon: '✂️',
      description: 'Veeg foute opties van het bord of krijg direct een slimme hint.',
      accentColor: 'purple',
    },
    gift_swap: {
      name: 'Bordwissel',
      icon: '🔄',
      description: 'Ruil na de vraag de gescoorde vraagpunten met 1 gekozen speler!',
      accentColor: 'emerald',
    },
    grinch_bet: {
      name: 'Tafelweddenschap',
      icon: '😏',
      description: 'Wed dat jouw doelwit het FOUT heeft (+300 pt, of +150 voor hen!).',
      accentColor: 'fuchsia',
    },
    christmas_ally: {
      name: 'Quizmaatje',
      icon: '🤝',
      description: 'Hebben jij én je quizmaatje de vraag goed? Allebei +350 pt!',
      accentColor: 'teal',
    },
  },
  apple_studio: {
    double_or_nothing: {
      name: '2× Vermenigvuldiger',
      icon: '✦',
      description: 'Goed = 2× punten op deze vraag. Fout = -300 punten.',
      accentColor: 'amber',
    },
    spy_copy: {
      name: 'Spiegelmodus',
      icon: '🪞',
      description: 'Kies discreet 1 speler en neem hun antwoord en score over.',
      accentColor: 'sky',
    },
    christmas_heist: {
      name: 'Punten-Transfer',
      icon: '↗️',
      description: 'Jij goed en doelwit fout? Verplaats 250 punten naar jouw score.',
      accentColor: 'rose',
    },
    fifty_fifty: {
      name: '50/50 Focus',
      icon: '◐',
      description: 'Filter foute opties weg of toon direct een gerichte aanwijzing.',
      accentColor: 'purple',
    },
    gift_swap: {
      name: 'Score-Wissel',
      icon: '⇄',
      description: 'Wissel na de vraag de behaalde vraagpunten met 1 speler.',
      accentColor: 'emerald',
    },
    grinch_bet: {
      name: 'Tegen-Inzet',
      icon: '⚖️',
      description: 'Zet in dat jouw doelwit het fout heeft (+300 pt, of +150 voor hen).',
      accentColor: 'fuchsia',
    },
    christmas_ally: {
      name: 'Synergie-Duo',
      icon: '◎',
      description: 'Beide spelers het juiste antwoord? Allebei +350 bonuspunten.',
      accentColor: 'teal',
    },
  },
};

export function getThemedPowerUp(
  powerUpId: PowerUpId,
  themeId: QuizThemeId
): PowerUpDefinition {
  const base =
    ALL_POWER_UPS.find((p) => p.id === powerUpId) ?? ALL_POWER_UPS[0];
  const override = POWERUP_OVERRIDES[themeId]?.[powerUpId];
  if (!override) return base;
  return {
    ...base,
    ...override,
  };
}

export function getThemedPowerUps(themeId: QuizThemeId): PowerUpDefinition[] {
  return ALL_POWER_UPS.map((base) => getThemedPowerUp(base.id, themeId));
}

// ============================================================================
// Theme-Flavored Soundboard Display Overrides (all 6 existing SoundboardSfxIds)
// ============================================================================

const SOUNDBOARD_OVERRIDES: Record<QuizThemeId, ThemedSoundboardSfxItem[]> = {
  christmas: [
    {
      id: 'hohoho',
      emoji: '🎅',
      label: 'Ho-Ho-Ho',
      style: 'from-rose-600/80 to-red-700/80 border-rose-400/50',
    },
    {
      id: 'airhorn',
      emoji: '📯',
      label: 'Airhorn',
      style: 'from-amber-500/80 to-orange-600/80 border-amber-300/50',
    },
    {
      id: 'sad_trombone',
      emoji: '🎺',
      label: 'Sad Trombone',
      style: 'from-sky-600/80 to-indigo-700/80 border-sky-400/50',
    },
    {
      id: 'drumroll',
      emoji: '🥁',
      label: 'Drumroll',
      style: 'from-purple-600/80 to-fuchsia-700/80 border-purple-400/50',
    },
    {
      id: 'vine_boom',
      emoji: '💥',
      label: 'Vine Boom',
      style: 'from-slate-700/90 to-zinc-800/90 border-white/30',
    },
    {
      id: 'jingle_bell',
      emoji: '🔔',
      label: 'Jingle Bell',
      style: 'from-emerald-600/80 to-teal-700/80 border-emerald-400/50',
    },
  ],
  pub_tavern: [
    {
      id: 'hohoho',
      emoji: '🍻',
      label: 'Proost!',
      style: 'from-amber-600/85 to-yellow-700/85 border-amber-300/55',
    },
    {
      id: 'airhorn',
      emoji: '📯',
      label: 'Kroegtoeter',
      style: 'from-orange-600/85 to-red-700/85 border-orange-300/50',
    },
    {
      id: 'sad_trombone',
      emoji: '🎺',
      label: 'Helaas Pindakaas',
      style: 'from-sky-700/85 to-slate-800/85 border-sky-400/45',
    },
    {
      id: 'drumroll',
      emoji: '🥁',
      label: 'Tromgeroffel',
      style: 'from-rose-700/85 to-red-900/85 border-rose-400/45',
    },
    {
      id: 'vine_boom',
      emoji: '💥',
      label: 'Klap op de Bar',
      style: 'from-stone-700/90 to-neutral-900/90 border-amber-200/35',
    },
    {
      id: 'jingle_bell',
      emoji: '🔔',
      label: 'Laatste Ronde!',
      style: 'from-emerald-700/85 to-teal-800/85 border-emerald-300/45',
    },
  ],
  pub_arcade: [
    {
      id: 'hohoho',
      emoji: '🕹️',
      label: '1-UP Fanfare',
      style: 'from-emerald-500/85 to-teal-700/85 border-emerald-300/60',
    },
    {
      id: 'airhorn',
      emoji: '📢',
      label: 'Mega Horn',
      style: 'from-amber-400/85 to-orange-600/85 border-yellow-300/60',
    },
    {
      id: 'sad_trombone',
      emoji: '👾',
      label: 'Game Over',
      style: 'from-fuchsia-600/85 to-purple-800/85 border-fuchsia-400/55',
    },
    {
      id: 'drumroll',
      emoji: '🥁',
      label: 'Boss Drumroll',
      style: 'from-indigo-600/85 to-blue-800/85 border-cyan-300/55',
    },
    {
      id: 'vine_boom',
      emoji: '💥',
      label: 'K.O. Impact',
      style: 'from-rose-600/85 to-pink-800/85 border-rose-300/55',
    },
    {
      id: 'jingle_bell',
      emoji: '🪙',
      label: 'Coin Pickup',
      style: 'from-cyan-500/85 to-sky-700/85 border-cyan-300/60',
    },
  ],
  pub_chalkboard: [
    {
      id: 'hohoho',
      emoji: '👏',
      label: 'Kroegapplaus',
      style: 'from-amber-600/80 to-amber-800/85 border-amber-300/50',
    },
    {
      id: 'airhorn',
      emoji: '📯',
      label: 'Quiztoeter',
      style: 'from-orange-600/80 to-rose-700/85 border-orange-300/45',
    },
    {
      id: 'sad_trombone',
      emoji: '🎺',
      label: 'Foutje Bedankt',
      style: 'from-slate-600/85 to-slate-800/90 border-sky-300/40',
    },
    {
      id: 'drumroll',
      emoji: '🥁',
      label: 'Spanning!',
      style: 'from-teal-700/85 to-emerald-900/90 border-teal-300/45',
    },
    {
      id: 'vine_boom',
      emoji: '💥',
      label: 'Plot Twist',
      style: 'from-zinc-700/90 to-neutral-900/90 border-white/30',
    },
    {
      id: 'jingle_bell',
      emoji: '🔔',
      label: 'Barbel',
      style: 'from-yellow-600/80 to-stone-700/85 border-yellow-300/50',
    },
  ],
  apple_studio: [
    {
      id: 'hohoho',
      emoji: '✨',
      label: 'Triomf Chime',
      style: 'from-blue-600/85 to-indigo-700/85 border-blue-300/50',
    },
    {
      id: 'airhorn',
      emoji: '📣',
      label: 'Spotlight Pulse',
      style: 'from-amber-500/85 to-orange-600/85 border-amber-300/50',
    },
    {
      id: 'sad_trombone',
      emoji: '📉',
      label: 'Zachte Misser',
      style: 'from-slate-600/85 to-slate-700/85 border-slate-300/40',
    },
    {
      id: 'drumroll',
      emoji: '🥁',
      label: 'Build-Up',
      style: 'from-violet-600/85 to-purple-700/85 border-violet-300/50',
    },
    {
      id: 'vine_boom',
      emoji: '🔊',
      label: 'Sub Drop',
      style: 'from-zinc-700/90 to-neutral-800/90 border-white/25',
    },
    {
      id: 'jingle_bell',
      emoji: '🔔',
      label: 'Glass Ping',
      style: 'from-cyan-600/85 to-sky-700/85 border-cyan-300/50',
    },
  ],
};

export function getThemedSoundboardItems(
  themeId: QuizThemeId
): ThemedSoundboardSfxItem[] {
  return SOUNDBOARD_OVERRIDES[themeId] ?? SOUNDBOARD_OVERRIDES.pub_tavern;
}

export function getThemeConfettiColors(
  themeId: QuizThemeId,
  appleColorMode: AppleColorMode = 'light'
): string[] {
  const cfg = getThemeConfig(themeId);
  if (themeId === 'apple_studio' && appleColorMode === 'dark' && cfg.darkConfettiColors) {
    return cfg.darkConfettiColors;
  }
  return cfg.confettiColors;
}

export function getThemeMetaColor(
  themeId: QuizThemeId,
  appleColorMode: AppleColorMode = 'light'
): string {
  const cfg = getThemeConfig(themeId);
  if (themeId === 'apple_studio') {
    return appleColorMode === 'dark'
      ? (cfg.darkThemeColor ?? '#0A0A0C')
      : (cfg.lightThemeColor ?? '#F5F5F7');
  }
  return cfg.themeColor;
}

export function getThemePreviewSwatches(
  themeId: QuizThemeId,
  appleColorMode: AppleColorMode = 'light'
): ThemeSwatches {
  const cfg = getThemeConfig(themeId);
  if (themeId === 'apple_studio') {
    return appleColorMode === 'dark'
      ? (cfg.darkPreviewSwatches ?? cfg.previewSwatches)
      : (cfg.lightPreviewSwatches ?? cfg.previewSwatches);
  }
  return cfg.previewSwatches;
}
