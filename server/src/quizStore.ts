import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from '../../shared/types.js';
import { createDemoQuiz } from './demoQuiz.js';

function resolveServerRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const pkgPath = path.join(dir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

const SERVER_ROOT = resolveServerRoot();
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');
const DATA_DIR = path.join(SERVER_ROOT, 'data');
const QUIZZES_DIR = path.join(DATA_DIR, 'quizzes');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const ACTIVE_META_FILE = path.join(DATA_DIR, 'active-quiz.json');

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function normalizeQuiz(raw: QuizData): QuizData {
  return {
    ...raw,
    settings: {
      ...DEFAULT_QUIZ_SETTINGS,
      ...(raw.settings ?? {}),
    },
    rounds: Array.isArray(raw.rounds) ? raw.rounds : [],
    rerollPool:
      raw.rerollPool && typeof raw.rerollPool === 'object' ? raw.rerollPool : {},
  };
}

let dirsEnsured = false;

function ensureDirectories(): void {
  if (dirsEnsured) return;
  fs.mkdirSync(QUIZZES_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  dirsEnsured = true;
}

function ensureSeeded(): void {
  ensureDirectories();
  const existing = fs
    .readdirSync(QUIZZES_DIR)
    .filter((f) => f.endsWith('.json'));

  if (existing.length === 0) {
    const demo = createDemoQuiz();
    const filePath = path.join(QUIZZES_DIR, `${sanitizeId(demo.id)}.json`);
    fs.writeFileSync(filePath, JSON.stringify(demo, null, 2), 'utf-8');
    fs.writeFileSync(
      ACTIVE_META_FILE,
      JSON.stringify({ activeQuizId: demo.id }, null, 2),
      'utf-8'
    );
  }
}

export function getServerRoot(): string {
  return SERVER_ROOT;
}

export function getRepoRoot(): string {
  return REPO_ROOT;
}

export function getQuizzesDir(): string {
  ensureSeeded();
  return QUIZZES_DIR;
}

export function getUploadsDir(): string {
  ensureDirectories();
  return UPLOADS_DIR;
}

export function listQuizzes(): QuizData[] {
  ensureSeeded();
  const files = fs
    .readdirSync(QUIZZES_DIR)
    .filter((f) => f.endsWith('.json'));
  const quizzes: QuizData[] = [];

  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(QUIZZES_DIR, file), 'utf-8');
      const parsed = JSON.parse(raw) as QuizData;
      if (parsed && parsed.id && parsed.title) {
        quizzes.push(normalizeQuiz(parsed));
      }
    } catch {
      // Ignore malformed JSON files rather than crashing listing
    }
  }

  return quizzes.sort((a, b) => {
    if (a.id === 'demo-kerstquiz') return -1;
    if (b.id === 'demo-kerstquiz') return 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function getQuiz(id: string): QuizData | null {
  ensureSeeded();
  const filePath = path.join(QUIZZES_DIR, `${sanitizeId(id)}.json`);
  if (!fs.existsSync(filePath)) {
    const found = listQuizzes().find((q) => q.id === id);
    return found ?? null;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return normalizeQuiz(JSON.parse(raw) as QuizData);
  } catch {
    return null;
  }
}

export function saveQuiz(quiz: QuizData): QuizData {
  ensureDirectories();
  const now = new Date().toISOString();
  const normalized = normalizeQuiz({
    ...quiz,
    createdAt: quiz.createdAt || now,
    updatedAt: now,
  });
  const filePath = path.join(QUIZZES_DIR, `${sanitizeId(normalized.id)}.json`);
  fs.writeFileSync(filePath, JSON.stringify(normalized, null, 2), 'utf-8');
  return normalized;
}

export function deleteQuiz(id: string): boolean {
  ensureSeeded();
  const filePath = path.join(QUIZZES_DIR, `${sanitizeId(id)}.json`);
  if (!fs.existsSync(filePath)) {
    return false;
  }
  fs.unlinkSync(filePath);

  const remaining = listQuizzes();
  const currentActive = readRawActiveId();
  if (currentActive === id && remaining.length > 0) {
    setActiveQuizId(remaining[0].id);
  }
  return true;
}

function readRawActiveId(): string | null {
  if (!fs.existsSync(ACTIVE_META_FILE)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(ACTIVE_META_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as { activeQuizId?: string };
    return parsed.activeQuizId ?? null;
  } catch {
    return null;
  }
}

export function getActiveQuizId(): string {
  ensureSeeded();
  const rawId = readRawActiveId();
  if (rawId && getQuiz(rawId)) {
    return rawId;
  }
  const all = listQuizzes();
  const fallbackId = all[0]?.id ?? 'demo-kerstquiz';
  setActiveQuizId(fallbackId);
  return fallbackId;
}

export function setActiveQuizId(id: string): boolean {
  ensureSeeded();
  const exists = getQuiz(id);
  if (!exists) {
    return false;
  }
  fs.writeFileSync(
    ACTIVE_META_FILE,
    JSON.stringify({ activeQuizId: id }, null, 2),
    'utf-8'
  );
  return true;
}

export function getActiveQuiz(): QuizData {
  ensureSeeded();
  const rawId = readRawActiveId();
  if (rawId) {
    const existing = getQuiz(rawId);
    if (existing) return existing;
  }
  const all = listQuizzes();
  if (all[0]) {
    setActiveQuizId(all[0].id);
    return all[0];
  }
  return createDemoQuiz();
}
