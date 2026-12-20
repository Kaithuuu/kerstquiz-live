import type { Question, QuizData } from '@shared/types';

export interface QuestionValidationResult {
  errors: string[];
  warnings: string[];
}

export function validateQuestion(q: Question): QuestionValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!q.prompt || !q.prompt.trim()) {
    errors.push(
      q.type === 'media_slide'
        ? 'Titel van de slide mag niet leeg zijn.'
        : 'Vraagtekst mag niet leeg zijn.'
    );
  }

  if (q.type === 'multiple_choice' || q.type === 'multi_select') {
    const options = q.options ?? [];
    if (options.length < 2) {
      errors.push('Voeg minimaal 2 antwoordopties toe.');
    } else if (options.some((opt) => !opt.text.trim())) {
      warnings.push('Een of meer antwoordopties hebben geen tekst.');
    }

    const validIds = new Set(options.map((opt) => opt.id));
    const correctCount = (q.correctOptionIds ?? []).filter((id) =>
      validIds.has(id)
    ).length;

    if (correctCount === 0) {
      errors.push('Selecteer minimaal 1 juist antwoord.');
    }
  } else if (q.type === 'true_false') {
    if (!q.correctOptionIds || q.correctOptionIds.length === 0) {
      errors.push('Kies of Waar of Niet waar juist is.');
    }
  } else if (q.type === 'slider') {
    const cfg = q.sliderConfig;
    if (!cfg) {
      errors.push('Slider-instellingen ontbreken.');
    } else {
      if (cfg.min >= cfg.max) {
        errors.push('Slider-minimum moet kleiner zijn dan het maximum.');
      }
      if (cfg.step <= 0) {
        errors.push('Slider-stapgrootte moet groter zijn dan 0.');
      }
      if (cfg.correctValue < cfg.min || cfg.correctValue > cfg.max) {
        errors.push('Het juiste antwoord moet tussen minimum en maximum liggen.');
      }
      if (cfg.tolerance < 0) {
        errors.push('De foutmarge (tolerantie) mag niet negatief zijn.');
      }
    }
  } else if (q.type === 'ranking') {
    const items = q.rankingItems ?? [];
    if (items.length < 2) {
      errors.push('Voeg minimaal 2 items toe om te rangschikken.');
    } else if (items.some((item) => !item.text.trim())) {
      warnings.push('Een of meer volgorde-items hebben geen tekst.');
    }
  } else if (q.type === 'pin_image') {
    if (!q.media?.imageUrl?.trim()) {
      errors.push('Een pin-op-afbeelding vraag heeft een afbeelding nodig.');
    }
  } else if (q.type === 'open_text') {
    const hasAccepted = (q.acceptedAnswers ?? []).some(
      (answer) => answer.trim().length > 0
    );
    if (!hasAccepted) {
      warnings.push(
        'Geen geaccepteerde antwoorden ingesteld; antwoorden worden handmatig nagekeken.'
      );
    }
  } else if (q.type === 'media_slide') {
    const embedUrl = q.media?.embedUrl?.trim();
    if (embedUrl && !/^(https|http):\/\//.test(embedUrl)) {
      errors.push('Embed-URL moet beginnen met https:// of http://.');
    }
    const hasContent =
      !!q.media?.imageUrl?.trim() ||
      !!q.media?.videoUrl?.trim() ||
      !!embedUrl ||
      !!q.media?.audioUrl?.trim() ||
      !!q.explanation?.trim();
    if (!hasContent) {
      warnings.push(
        'Voeg een afbeelding, video, embed-URL, audio of tekst toe aan deze slide.'
      );
    }
  }

  return { errors, warnings };
}

export function countQuizErrors(quiz: QuizData): number {
  let total = 0;

  for (const round of quiz.rounds) {
    for (const question of round.questions) {
      total += validateQuestion(question).errors.length;
    }
  }

  for (const questions of Object.values(quiz.rerollPool ?? {})) {
    for (const question of questions) {
      total += validateQuestion(question).errors.length;
    }
  }

  return total;
}
