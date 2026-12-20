import type {
  AiGenerateQuizRequest,
  AiGenerateRerollCategoriesRequest,
  AiGradeOpenAnswersRequest,
  AiGradeOpenAnswersResponse,
  AiPdfImportResponse,
  AiQuestionsSuggestionResponse,
  AiQuizGenerationResponse,
  AiRerollCategoriesResponse,
  AiRewriteQuestionRequest,
  AiRewriteQuestionResponse,
  AiStatusResponse,
  AiSuggestQuestionsRequest,
  AiUpdateSettingsRequest,
} from '@shared/types';

import { readStoredHostPin } from './hostPin';

function getHostHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const pin = readStoredHostPin();
  if (pin) {
    headers['x-host-pin'] = pin;
  }
  return headers;
}

async function aiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...getHostHeaders(),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !(init.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const resp = await fetch(url, { ...init, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(
      typeof data?.error === 'string' && data.error
        ? data.error
        : `AI-verzoek mislukt (HTTP ${resp.status}).`
    );
  }
  return data as T;
}

export function fetchAiStatus(): Promise<AiStatusResponse> {
  return aiFetch<AiStatusResponse>('/api/ai/status');
}

export function updateAiSettings(
  patch: AiUpdateSettingsRequest
): Promise<AiStatusResponse> {
  return aiFetch<AiStatusResponse>('/api/ai/settings', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export function testAiConnection(
  apiKey?: string
): Promise<{ ok: boolean; modelUsed: string; message: string }> {
  return aiFetch('/api/ai/test', {
    method: 'POST',
    body: JSON.stringify(apiKey ? { apiKey } : {}),
  });
}

export function aiGenerateFullQuiz(
  req: AiGenerateQuizRequest
): Promise<AiQuizGenerationResponse> {
  return aiFetch('/api/ai/generate-quiz', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export function aiSuggestQuestions(
  req: AiSuggestQuestionsRequest
): Promise<AiQuestionsSuggestionResponse> {
  return aiFetch('/api/ai/suggest-questions', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export function aiGenerateRerollCategories(
  req: AiGenerateRerollCategoriesRequest
): Promise<AiRerollCategoriesResponse> {
  return aiFetch('/api/ai/generate-reroll-categories', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export function aiRewriteQuestion(
  req: AiRewriteQuestionRequest
): Promise<AiRewriteQuestionResponse> {
  return aiFetch('/api/ai/rewrite-question', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export function aiImportPdf(file: File, title?: string): Promise<AiPdfImportResponse> {
  const form = new FormData();
  form.append('file', file);
  if (title) form.append('title', title);
  return aiFetch('/api/ai/import-pdf', {
    method: 'POST',
    body: form,
  });
}

export function aiGradeOpenAnswers(
  req: AiGradeOpenAnswersRequest
): Promise<AiGradeOpenAnswersResponse> {
  return aiFetch('/api/ai/grade-open-answers', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}
