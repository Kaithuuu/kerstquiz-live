import type { AiModelId, NetworkInfo, QuestionType } from '@shared/types';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'Meerkeuze (1 antwoord)',
  multi_select: 'Meerkeuze (meerdere antwoorden)',
  true_false: 'Waar / Niet waar',
  open_text: 'Open tekstvraag',
  slider: 'Schatting (Slider)',
  ranking: 'Volgorde (Ranking)',
  word_cloud: 'Woordwolk (Word Cloud)',
  pin_image: 'Pin op afbeelding',
  player_vote: 'Stem op 1 speler (Wie is...)',
  player_ranking: 'Top-3 Speler-rangschikking',
  media_slide: 'Media- / Tussenslide (geen vraag)',
};

export const QUESTION_TYPE_SHORT_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'Meerkeuze',
  multi_select: 'Meerdere keuzes',
  true_false: 'Waar / Niet waar',
  open_text: 'Open vraag',
  slider: 'Schatting',
  ranking: 'Volgorde',
  word_cloud: 'Woordwolk',
  pin_image: 'Pin op foto',
  player_vote: 'Spelerstem',
  player_ranking: 'Top-3 Spelers',
  media_slide: 'Media-slide',
};

export const AI_MODEL_LABELS: Record<
  AiModelId,
  { title: string; subtitle: string }
> = {
  'gemini-4-hydrogen': {
    title: 'Snel & Vlot',
    subtitle: 'Gratis tier • aanbevolen standaard',
  },
  'gemini-4-neon': {
    title: 'Extra Slim & Creatief',
    subtitle: 'Alleen betaalde API-tier (niet gratis)',
  },
};

export function pluralizeNl(
  count: number,
  singular: string,
  plural: string
): string {
  return count === 1 ? singular : plural;
}

export function formatPlayerJoinUrl(
  networkInfo: Pick<NetworkInfo, 'tunnelUrl' | 'preferredLocalUrl'>,
  fallbackOrigin: string
): string {
  const origin =
    networkInfo.tunnelUrl || networkInfo.preferredLocalUrl || fallbackOrigin;
  return `${origin.replace(/\/$/, '')}/play`;
}

export const APP_BRAND_NAME = 'QuizLive';

export const diceLabel = (n: number) =>
  `${n} ${pluralizeNl(n, 'dobbelsteen', 'dobbelstenen')}`;
