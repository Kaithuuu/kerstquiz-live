import fs from 'node:fs';
import path from 'node:path';
import type {
  AiModelId,
  AiStatusResponse,
  AiUpdateSettingsRequest,
} from '../../../shared/types.js';
import { getRepoRoot, getServerRoot } from '../quizStore.js';

export interface StoredAiSettings {
  apiKey?: string;
  defaultModel: AiModelId;
  defaultUseSearchGrounding: boolean;
  autoGradeOpenAnswers: boolean;
}

const DEFAULT_AI_SETTINGS: StoredAiSettings = {
  defaultModel: 'gemini-4-hydrogen',
  defaultUseSearchGrounding: false,
  autoGradeOpenAnswers: false,
};

function getSettingsFilePath(): string {
  return path.join(getServerRoot(), 'data', 'ai-settings.json');
}

function readDotEnvKey(): string | null {
  const candidates = [
    path.join(getRepoRoot(), '.env'),
    path.join(getServerRoot(), '.env'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    try {
      const content = fs.readFileSync(envPath, 'utf-8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1).trim();
        }
        if ((key === 'GEMINI_API_KEY' || key === 'GOOGLE_API_KEY') && val) {
          return val;
        }
      }
    } catch {
      // Ignore unreadable .env
    }
  }
  return null;
}

export function maskApiKey(apiKey: string | null): string | null {
  if (!apiKey) return null;
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

let cachedAiSettings: StoredAiSettings | null = null;

export function getAiSettings(): StoredAiSettings {
  if (cachedAiSettings) {
    return { ...cachedAiSettings };
  }
  const filePath = getSettingsFilePath();
  if (!fs.existsSync(filePath)) {
    cachedAiSettings = { ...DEFAULT_AI_SETTINGS };
    return { ...cachedAiSettings };
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAiSettings>;
    const model: AiModelId =
      parsed.defaultModel === 'gemini-4-neon'
        ? 'gemini-4-neon'
        : 'gemini-4-hydrogen';
    cachedAiSettings = {
      apiKey: typeof parsed.apiKey === 'string' && parsed.apiKey.trim()
        ? parsed.apiKey.trim()
        : undefined,
      defaultModel: model,
      defaultUseSearchGrounding:
        typeof parsed.defaultUseSearchGrounding === 'boolean'
          ? parsed.defaultUseSearchGrounding
          : false,
      autoGradeOpenAnswers:
        typeof parsed.autoGradeOpenAnswers === 'boolean'
          ? parsed.autoGradeOpenAnswers
          : false,
    };
    return { ...cachedAiSettings };
  } catch {
    cachedAiSettings = { ...DEFAULT_AI_SETTINGS };
    return { ...cachedAiSettings };
  }
}

export function saveAiSettings(patch: AiUpdateSettingsRequest): StoredAiSettings {
  const current = getAiSettings();
  const next: StoredAiSettings = {
    ...current,
  };

  if (typeof patch.apiKey === 'string') {
    const trimmed = patch.apiKey.trim();
    if (trimmed === '') {
      delete next.apiKey;
    } else {
      next.apiKey = trimmed;
    }
  }

  if (patch.defaultModel === 'gemini-4-hydrogen' || patch.defaultModel === 'gemini-4-neon') {
    next.defaultModel = patch.defaultModel;
  }

  if (typeof patch.defaultUseSearchGrounding === 'boolean') {
    next.defaultUseSearchGrounding = patch.defaultUseSearchGrounding;
  }

  if (typeof patch.autoGradeOpenAnswers === 'boolean') {
    next.autoGradeOpenAnswers = patch.autoGradeOpenAnswers;
  }

  const filePath = getSettingsFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf-8');
  cachedAiSettings = null;
  return next;
}

export function resolveGeminiApiKey(): {
  apiKey: string | null;
  source: 'settings' | 'env' | 'none';
} {
  const stored = getAiSettings();
  if (stored.apiKey && stored.apiKey.trim()) {
    return { apiKey: stored.apiKey.trim(), source: 'settings' };
  }
  const envKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    readDotEnvKey();
  if (envKey) {
    return { apiKey: envKey, source: 'env' };
  }
  return { apiKey: null, source: 'none' };
}

export function getPublicAiStatus(): AiStatusResponse {
  const settings = getAiSettings();
  const { apiKey, source } = resolveGeminiApiKey();
  return {
    configured: Boolean(apiKey),
    keySource: source,
    maskedKey: maskApiKey(apiKey),
    defaultModel: settings.defaultModel,
    defaultUseSearchGrounding: settings.defaultUseSearchGrounding,
    autoGradeOpenAnswers: settings.autoGradeOpenAnswers,
  };
}
