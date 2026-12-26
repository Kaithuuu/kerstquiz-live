import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import multer from 'multer';
import { Server as SocketIOServer } from 'socket.io';
import {
  DEFAULT_QUIZ_SETTINGS,
  isAppleColorMode,
  isQuizThemeId,
  type AiGenerateQuizRequest,
  type AiGenerateRerollCategoriesRequest,
  type AiGradeOpenAnswersRequest,
  type AiRewriteQuestionRequest,
  type AiSuggestQuestionsRequest,
  type AiUpdateSettingsRequest,
  type ClientToServerEvents,
  type NetworkInfo,
  type PlayerAvatar,
  type QuizData,
  type ServerToClientEvents,
} from '../../shared/types.js';
import {
  getPublicAiStatus,
  saveAiSettings,
} from './ai/aiConfigStore.js';
import { GeminiQuizService, geminiQuizService } from './ai/geminiService.js';
import { GameManager } from './gameManager.js';
import {
  generateExcelTemplateBuffer,
  parseExcelBuffer,
} from './importers/excelImporter.js';
import { parsePdfBuffer } from './importers/pdfImporter.js';
import {
  deleteQuiz,
  getActiveQuiz,
  getActiveQuizId,
  getQuiz,
  getRepoRoot,
  getUploadsDir,
  listQuizzes,
  saveQuiz,
  setActiveQuizId,
} from './quizStore.js';
import { TunnelManager } from './tunnelManager.js';

interface SocketData {
  playerId?: string;
  isHost?: boolean;
}

const VIRTUAL_IFACE_RE =
  /vethernet|wsl|docker|virtualbox|vmware|hyper-v|loopback|tailscale|zerotier|hamachi|vbox|tap|tun|bridge/i;
const PREFERRED_IFACE_RE = /wi-fi|wifi|wlan|ethernet|en0|eth0/i;

const LAN_IP_CACHE_TTL_MS = 20_000;
let cachedLanIps: { ips: string[]; expiresAt: number } | null = null;

function detectLanIpv4Addresses(): string[] {
  const now = Date.now();
  if (cachedLanIps && now < cachedLanIps.expiresAt) {
    return cachedLanIps.ips;
  }

  const interfaces = os.networkInterfaces();
  const candidates: Array<{ address: string; score: number }> = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const info of addrs) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (info.address.startsWith('169.254.')) continue;

      let score = 0;
      if (PREFERRED_IFACE_RE.test(name)) score += 50;
      if (VIRTUAL_IFACE_RE.test(name)) score -= 100;
      if (info.address.startsWith('192.168.')) score += 20;
      else if (info.address.startsWith('10.')) score += 10;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(info.address)) score += 5;

      candidates.push({ address: info.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const ips = candidates.map((c) => c.address);
  cachedLanIps = { ips, expiresAt: now + LAN_IP_CACHE_TTL_MS };
  return ips;
}

function persistAvatarDrawing(
  avatar: PlayerAvatar | undefined,
  uploadsDir: string
): PlayerAvatar | undefined {
  if (!avatar || avatar.kind !== 'drawing' || !avatar.value.startsWith('data:image/')) {
    return avatar;
  }
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(
    avatar.value.trim()
  );
  if (!match) return avatar;

  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const filename = `avatar-${crypto.randomUUID()}.${ext}`;
  try {
    fs.writeFileSync(
      path.join(uploadsDir, filename),
      Buffer.from(match[2], 'base64')
    );
    return { kind: 'drawing', value: `/uploads/${filename}` };
  } catch {
    return avatar;
  }
}

function isLocalAddress(remoteAddr: string | undefined): boolean {
  if (!remoteAddr) return false;
  const cleaned = remoteAddr.replace(/^::ffff:/, '');
  return cleaned === '127.0.0.1' || cleaned === '::1' || cleaned === 'localhost';
}

export interface AppServerInstance {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >;
  gameManager: GameManager;
  tunnelManager: TunnelManager;
  hostPin: string;
  port: number;
  start: () => Promise<number>;
  stop: () => Promise<void>;
}

export function createAppServer(options?: {
  port?: number;
  hostPin?: string;
  aiService?: GeminiQuizService;
}): AppServerInstance {
  const port = options?.port ?? Number(process.env.PORT || 3000);
  const hostPin =
    options?.hostPin ?? String(crypto.randomInt(1000, 10000));
  const aiService = options?.aiService ?? geminiQuizService;

  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: { origin: true, credentials: true },
    maxHttpBufferSize: 2 * 1024 * 1024,
  });

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  const tunnelManager = new TunnelManager(() => {
    broadcastAllStates();
  });

  const buildNetworkInfo = (includePin: boolean): NetworkInfo => {
    const lanIps = detectLanIpv4Addresses();
    const localUrls =
      lanIps.length > 0
        ? lanIps.map((ip) => `http://${ip}:${port}`)
        : [`http://localhost:${port}`];
    const tunnelStatus = tunnelManager.getStatus();

    const info: NetworkInfo = {
      port,
      localUrls,
      preferredLocalUrl: localUrls[0] ?? `http://localhost:${port}`,
      tunnelUrl: tunnelStatus.tunnelUrl,
      tunnelRunning: tunnelStatus.tunnelRunning,
      tunnelError: tunnelStatus.tunnelError,
    };

    if (includePin) {
      info.hostPin = hostPin;
    }

    return info;
  };

  const initialQuiz = getActiveQuiz();
  const gameManager = new GameManager(initialQuiz, {
    isDemoMode: initialQuiz.id === 'demo-kerstquiz',
    networkInfoProvider: () => buildNetworkInfo(false),
    onStateChange: () => {
      broadcastAllStates();
    },
    onEmitToPlayer: (playerId, event, data) => {
      for (const [, socket] of io.sockets.sockets) {
        if (socket.data.playerId !== playerId) continue;
        if (event === 'game:player_kicked') {
          socket.emit(
            'game:player_kicked',
            data as Parameters<ServerToClientEvents['game:player_kicked']>[0]
          );
        } else if (event === 'game:toast') {
          socket.emit(
            'game:toast',
            data as Parameters<ServerToClientEvents['game:toast']>[0]
          );
        } else if (event === 'player:powerup_state') {
          socket.emit(
            'player:powerup_state',
            data as Parameters<ServerToClientEvents['player:powerup_state']>[0]
          );
        }
      }
    },
    onBroadcast: (event, data) => {
      if (event === 'game:reroll_notice') {
        io.emit(
          'game:reroll_notice',
          data as Parameters<ServerToClientEvents['game:reroll_notice']>[0]
        );
      }
    },
  });

  let broadcastTimer: ReturnType<typeof setTimeout> | null = null;
  let lastBroadcastKey = '';

  function flushAllStates(precomputedPublicState?: ReturnType<GameManager['getPublicState']>): void {
    if (broadcastTimer) {
      clearTimeout(broadcastTimer);
      broadcastTimer = null;
    }
    const publicState = precomputedPublicState ?? gameManager.getPublicState();
    lastBroadcastKey = `${publicState.phase}|${publicState.question?.id ?? ''}|${publicState.isPaused}|${publicState.questionEndsAt ?? ''}|${publicState.activeTheme}|${publicState.appleColorMode}|${publicState.podiumStep}`;
    const hostState: ReturnType<GameManager['getHostState']> = {
      ...gameManager.getHostState(publicState),
      networkInfo: buildNetworkInfo(true),
    };
    io.to('players').to('tv').emit('game:state', publicState);
    io.to('host').emit('host:state', hostState);
  }

  // Coalesce rapid same-phase updates (e.g. 20 players answering in a burst) within 50ms,
  // while flushing phase/question/pause/timer/theme transitions immediately.
  function broadcastAllStates(): void {
    const snapshot = gameManager.getPublicState();
    const key = `${snapshot.phase}|${snapshot.question?.id ?? ''}|${snapshot.isPaused}|${snapshot.questionEndsAt ?? ''}|${snapshot.activeTheme}|${snapshot.appleColorMode}|${snapshot.podiumStep}`;
    if (key !== lastBroadcastKey) {
      flushAllStates(snapshot);
      return;
    }
    if (broadcastTimer) return;
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      flushAllStates();
    }, 50);
  }

  // ---- Static assets & uploads ----
  const uploadsDir = getUploadsDir();
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d' }));

  const publicAssetsDir = path.join(getRepoRoot(), 'client', 'public', 'assets');
  if (fs.existsSync(publicAssetsDir)) {
    app.use('/assets', express.static(publicAssetsDir));
  }

  // ---- Multer storages ----
  const diskStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeBase = path
        .basename(file.originalname, ext)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40);
      cb(null, `${Date.now()}-${safeBase || 'bestand'}${ext}`);
    },
  });
  const uploadDisk = multer({
    storage: diskStorage,
    limits: { fileSize: 25 * 1024 * 1024 },
  });
  const uploadMemory = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 },
  });

  // ---- Network & Host PIN API ----
  app.get('/api/network', (req: Request, res: Response) => {
    const local = isLocalAddress(req.socket.remoteAddress);
    const info = buildNetworkInfo(local);
    res.json({
      ...info,
      isLocalRequest: local,
    });
  });

  app.post('/api/host/verify-pin', (req: Request, res: Response) => {
    const local = isLocalAddress(req.socket.remoteAddress);
    const pin = String(req.body?.pin ?? '').trim();
    if (local || pin === hostPin) {
      res.json({ ok: true });
      return;
    }
    res.status(401).json({ ok: false, error: 'Ongeldige Host-PIN.' });
  });

  const requireHostApi = (req: Request, res: Response, next: NextFunction) => {
    const local = isLocalAddress(req.socket.remoteAddress);
    const headerPin = String(req.header('x-host-pin') ?? '').trim();
    if (local || headerPin === hostPin) {
      next();
      return;
    }
    res.status(401).json({
      ok: false,
      error: 'Host-PIN vereist voor beheeracties vanaf een extern apparaat.',
    });
  };

  // ---- UI Theme API ----
  app.get('/api/theme', (_req: Request, res: Response) => {
    res.json(gameManager.getTheme());
  });

  app.put('/api/theme', requireHostApi, (req: Request, res: Response) => {
    const current = gameManager.getTheme();
    const rawTheme = req.body?.theme;
    const rawAppleMode = req.body?.appleColorMode;

    if (rawTheme !== undefined && !isQuizThemeId(rawTheme)) {
      res.status(400).json({ ok: false, error: 'Ongeldig thema opgegeven.' });
      return;
    }
    if (rawAppleMode !== undefined && !isAppleColorMode(rawAppleMode)) {
      res.status(400).json({
        ok: false,
        error: 'Ongeldige kleurmodus voor Apple Studio opgegeven.',
      });
      return;
    }

    const nextTheme = isQuizThemeId(rawTheme) ? rawTheme : current.theme;
    const nextAppleMode = isAppleColorMode(rawAppleMode)
      ? rawAppleMode
      : current.appleColorMode;

    const updated = gameManager.setTheme(nextTheme, nextAppleMode);
    res.json(updated);
  });

  // ---- Gemini AI Studio API (strictly host-protected, server-side key only) ----
  app.get('/api/ai/status', requireHostApi, (_req: Request, res: Response) => {
    res.json(getPublicAiStatus());
  });

  app.put('/api/ai/settings', requireHostApi, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as AiUpdateSettingsRequest;
    saveAiSettings(body);
    res.json(getPublicAiStatus());
  });

  app.post('/api/ai/test', requireHostApi, async (req: Request, res: Response) => {
    try {
      const overrideKey =
        typeof req.body?.apiKey === 'string' ? req.body.apiKey : undefined;
      const result = await aiService.testConnection(overrideKey);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Verbindingstest mislukt.',
      });
    }
  });

  app.post('/api/ai/generate-quiz', requireHostApi, async (req: Request, res: Response) => {
    try {
      const body = req.body as AiGenerateQuizRequest;
      if (!body?.prompt?.trim() && !body?.previousInteractionId) {
        res.status(400).json({ ok: false, error: 'Vul een prompt of thema in.' });
        return;
      }
      const data = await aiService.generateFullQuiz(body);
      res.json(data);
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Quiz genereren mislukt.',
      });
    }
  });

  app.post('/api/ai/suggest-questions', requireHostApi, async (req: Request, res: Response) => {
    try {
      const body = req.body as AiSuggestQuestionsRequest;
      if (!body?.prompt?.trim() && !body?.previousInteractionId) {
        res.status(400).json({ ok: false, error: 'Vul een prompt in voor vraagsuggesties.' });
        return;
      }
      const data = await aiService.suggestQuestions(body);
      res.json(data);
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Vraagsuggesties mislukt.',
      });
    }
  });

  app.post(
    '/api/ai/generate-reroll-categories',
    requireHostApi,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as AiGenerateRerollCategoriesRequest;
        if (!body?.prompt?.trim() && !body?.previousInteractionId) {
          res.status(400).json({
            ok: false,
            error: 'Vul een prompt in om Reroll-categorieën te bedenken.',
          });
          return;
        }
        const data = await aiService.generateRerollCategories(body);
        res.json(data);
      } catch (err) {
        res.status(400).json({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Reroll-categorieën genereren mislukt.',
        });
      }
    }
  );

  app.post('/api/ai/rewrite-question', requireHostApi, async (req: Request, res: Response) => {
    try {
      const body = req.body as AiRewriteQuestionRequest;
      if (!body?.question?.prompt) {
        res.status(400).json({ ok: false, error: 'Geen geldige vraag meegegeven.' });
        return;
      }
      const data = await aiService.rewriteQuestion(body);
      res.json(data);
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Vraag herschrijven mislukt.',
      });
    }
  });

  app.post(
    '/api/ai/import-pdf',
    requireHostApi,
    uploadMemory.single('file'),
    async (req: Request, res: Response) => {
      if (!req.file) {
        res.status(400).json({ ok: false, error: 'Geen PDF-bestand geüpload.' });
        return;
      }
      try {
        const baseName = path.basename(
          req.file.originalname,
          path.extname(req.file.originalname)
        );
        const title =
          typeof req.body?.title === 'string' && req.body.title.trim()
            ? req.body.title.trim()
            : baseName || 'AI PDF KerstQuiz';
        const data = await aiService.importPdfWithAi(req.file.buffer, title);
        res.json(data);
      } catch (err) {
        res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'AI PDF-import mislukt.',
        });
      }
    }
  );

  app.post(
    '/api/ai/grade-open-answers',
    requireHostApi,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as AiGradeOpenAnswersRequest;
        if (!body?.questionPrompt || !Array.isArray(body.answers)) {
          res.status(400).json({ ok: false, error: 'Ongeldige nakijk-aanvraag.' });
          return;
        }
        const data = await aiService.gradeOpenAnswers(body);
        res.json(data);
      } catch (err) {
        res.status(400).json({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'AI nakijkvoorstel ophalen mislukt.',
        });
      }
    }
  );

  // ---- Cloudflare Tunnel API ----
  app.post('/api/tunnel/start', async (_req: Request, res: Response) => {
    try {
      await tunnelManager.start(port);
      res.json(buildNetworkInfo(false));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Kon tunnel niet starten.';
      res.status(500).json({
        ...buildNetworkInfo(false),
        error: message,
      });
    }
  });

  app.post('/api/tunnel/stop', async (_req: Request, res: Response) => {
    await tunnelManager.stop();
    res.json(buildNetworkInfo(false));
  });

  // ---- Quiz CRUD API ----
  app.get('/api/quizzes', (_req: Request, res: Response) => {
    res.json(listQuizzes());
  });

  app.get('/api/quizzes/active', (_req: Request, res: Response) => {
    res.json({ quiz: getActiveQuiz() });
  });

  app.post('/api/quizzes/active', (req: Request, res: Response) => {
    const id = String(req.body?.quizId ?? req.body?.id ?? '').trim();
    const quiz = id ? getQuiz(id) : null;
    if (!quiz) {
      res.status(404).json({ ok: false, error: 'Quiz niet gevonden.' });
      return;
    }
    setActiveQuizId(quiz.id);
    gameManager.setQuiz(quiz, quiz.id === 'demo-kerstquiz');
    res.json({ quiz });
  });

  app.post('/api/quizzes', (req: Request, res: Response) => {
    const body = req.body as Partial<QuizData> & { activate?: boolean };
    if (!body || !body.title?.trim()) {
      res.status(400).json({ ok: false, error: 'Quiztitel is verplicht.' });
      return;
    }

    const now = new Date().toISOString();
    const quiz: QuizData = {
      id: body.id?.trim() || `quiz-${crypto.randomUUID().slice(0, 8)}`,
      title: body.title.trim(),
      description: body.description,
      createdAt: body.createdAt || now,
      updatedAt: now,
      settings: {
        ...DEFAULT_QUIZ_SETTINGS,
        ...(body.settings ?? {}),
      },
      rounds: Array.isArray(body.rounds) ? body.rounds : [],
      rerollPool:
        body.rerollPool && typeof body.rerollPool === 'object'
          ? body.rerollPool
          : {},
    };

    const saved = saveQuiz(quiz);
    if (body.activate) {
      setActiveQuizId(saved.id);
      gameManager.setQuiz(saved, saved.id === 'demo-kerstquiz');
    }
    res.status(201).json(saved);
  });

  app.put('/api/quizzes/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const existing = getQuiz(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Quiz niet gevonden.' });
      return;
    }
    const body = req.body as Partial<QuizData>;
    const updated = saveQuiz({
      ...existing,
      ...body,
      id,
      settings: {
        ...DEFAULT_QUIZ_SETTINGS,
        ...(existing.settings ?? {}),
        ...(body.settings ?? {}),
      },
    });

    if (getActiveQuizId() === id) {
      if (gameManager.getPublicState().phase === 'LOBBY') {
        gameManager.setQuiz(updated, id === 'demo-kerstquiz');
      } else {
        gameManager.updateSettings(updated.settings);
      }
    }
    res.json(updated);
  });

  app.delete('/api/quizzes/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const wasActive = getActiveQuizId() === id;
    const deleted = deleteQuiz(id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'Quiz niet gevonden.' });
      return;
    }
    if (wasActive) {
      const active = getActiveQuiz();
      gameManager.setQuiz(active, active.id === 'demo-kerstquiz');
    }
    res.json({ ok: true });
  });

  // ---- Media Uploads API ----
  app.post(
    '/api/uploads',
    uploadDisk.single('file'),
    (req: Request, res: Response) => {
      if (!req.file) {
        res.status(400).json({ ok: false, error: 'Geen bestand ontvangen.' });
        return;
      }
      res.json({
        ok: true,
        url: `/uploads/${req.file.filename}`,
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
      });
    }
  );

  // ---- Excel & PDF Importers API ----
  app.get('/api/import/template', (_req: Request, res: Response) => {
    const buf = generateExcelTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="KerstQuiz-Template.xlsx"'
    );
    res.send(buf);
  });

  app.post(
    '/api/import/excel',
    uploadMemory.single('file'),
    (req: Request, res: Response) => {
      if (!req.file) {
        res.status(400).json({ ok: false, error: 'Geen Excel/CSV-bestand geüpload.' });
        return;
      }
      try {
        const baseName = path.basename(
          req.file.originalname,
          path.extname(req.file.originalname)
        );
        const title =
          typeof req.body?.title === 'string' && req.body.title.trim()
            ? req.body.title.trim()
            : baseName || 'Geïmporteerde Excel KerstQuiz';
        const result = parseExcelBuffer(req.file.buffer, title);
        res.json(result);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Fout bij lezen van Excel-bestand.';
        res.status(400).json({ ok: false, error: msg });
      }
    }
  );

  app.post(
    '/api/import/pdf',
    uploadMemory.single('file'),
    async (req: Request, res: Response) => {
      if (!req.file) {
        res.status(400).json({ ok: false, error: 'Geen PDF-bestand geüpload.' });
        return;
      }
      try {
        const baseName = path.basename(
          req.file.originalname,
          path.extname(req.file.originalname)
        );
        const title =
          typeof req.body?.title === 'string' && req.body.title.trim()
            ? req.body.title.trim()
            : baseName || 'Geïmporteerde PDF KerstQuiz';
        const result = await parsePdfBuffer(req.file.buffer, title);
        res.json(result);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Fout bij lezen van PDF-bestand.';
        res.status(400).json({ ok: false, error: msg });
      }
    }
  );

  // ---- Built Client SPA fallback ----
  const clientDistDir = path.join(getRepoRoot(), 'client', 'dist');
  const clientIndexHtml = path.join(clientDistDir, 'index.html');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
  }
  app.get('*', (req: Request, res: Response, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/socket.io')
    ) {
      next();
      return;
    }
    if (fs.existsSync(clientIndexHtml)) {
      res.sendFile(clientIndexHtml);
      return;
    }
    res
      .status(404)
      .send('Client build niet gevonden. Draai "npm run build" of gebruik Vite dev server.');
  });

  // ---- Socket.IO Realtime Events ----
  io.on('connection', (socket) => {
    socket.on('player:join', (payload, cb) => {
      try {
        const normalizedPayload = payload.avatar
          ? {
              ...payload,
              avatar: persistAvatarDrawing(payload.avatar, uploadsDir) ?? payload.avatar,
            }
          : payload;
        const { player, state } = gameManager.joinPlayer(normalizedPayload);
        socket.data.playerId = player.id;
        void socket.leave('tv');
        void socket.join('players');
        cb?.({ ok: true, data: { playerId: player.id, state } });
        const pu = gameManager.getPlayerPowerUpState(player.id);
        if (pu) {
          socket.emit('player:powerup_state', pu);
        }
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Deelnemen mislukt.',
        });
      }
    });

    socket.on('player:reconnect', (payload, cb) => {
      try {
        const { player, state } = gameManager.reconnectPlayer(payload.playerId);
        socket.data.playerId = player.id;
        void socket.leave('tv');
        void socket.join('players');
        cb?.({ ok: true, data: { player, state } });
        const pu = gameManager.getPlayerPowerUpState(player.id);
        if (pu) {
          socket.emit('player:powerup_state', pu);
        }
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Opnieuw verbinden mislukt.',
        });
      }
    });

    socket.on('player:submit_answer', (payload, cb) => {
      const playerId = socket.data.playerId;
      if (!playerId) {
        cb?.({ ok: false, error: 'Je bent niet aangemeld als speler.' });
        return;
      }
      try {
        const res = gameManager.submitAnswer(
          playerId,
          payload.questionId,
          payload.payload
        );
        cb?.({ ok: true, data: res });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Antwoord insturen mislukt.',
        });
      }
    });

    socket.on('player:trigger_reroll', (cb) => {
      const playerId = socket.data.playerId;
      if (!playerId) {
        cb?.({ ok: false, error: 'Je bent niet aangemeld als speler.' });
        return;
      }
      try {
        const { costPaid } = gameManager.triggerReroll(playerId);
        cb?.({ ok: true, data: { costPaid } });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Reroll mislukt.',
        });
      }
    });

    socket.on('player:pick_reroll_category', (payload, cb) => {
      const playerId = socket.data.playerId;
      if (!playerId) {
        cb?.({ ok: false, error: 'Je bent niet aangemeld als speler.' });
        return;
      }
      try {
        const { chosenCategory } = gameManager.pickRerollCategory(
          playerId,
          payload.category
        );
        cb?.({ ok: true, data: { chosenCategory } });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Categorie kiezen mislukt.',
        });
      }
    });

    socket.on('player:pick_round_powerup', (payload, cb) => {
      const playerId = socket.data.playerId;
      if (!playerId) {
        cb?.({ ok: false, error: 'Je bent niet aangemeld als speler.' });
        return;
      }
      try {
        const data = gameManager.pickRoundPowerUp(playerId, payload.powerUpId);
        cb?.({ ok: true, data });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Power-up kiezen mislukt.',
        });
      }
    });

    socket.on('player:activate_powerup', (payload, cb) => {
      const playerId = socket.data.playerId;
      if (!playerId) {
        cb?.({ ok: false, error: 'Je bent niet aangemeld als speler.' });
        return;
      }
      try {
        const data = gameManager.activatePowerUp(
          playerId,
          payload.questionId,
          payload.targetPlayerId
        );
        cb?.({ ok: true, data });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Power-up activeren mislukt.',
        });
      }
    });

    socket.on('player:cancel_powerup', (payload, cb) => {
      const playerId = socket.data.playerId;
      if (!playerId) {
        cb?.({ ok: false, error: 'Je bent niet aangemeld als speler.' });
        return;
      }
      try {
        const data = gameManager.cancelPowerUp(playerId, payload.questionId);
        cb?.({ ok: true, data });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Power-up annuleren mislukt.',
        });
      }
    });

    socket.on('display:join', (cb) => {
      void socket.join('tv');
      cb?.({ ok: true, data: gameManager.getPublicState() });
    });

    socket.on('host:join', (dataOrCb, maybeCb) => {
      const cb = typeof dataOrCb === 'function' ? dataOrCb : maybeCb;
      const data =
        typeof dataOrCb === 'object' && dataOrCb !== null ? dataOrCb : {};

      const isLocal = isLocalAddress(socket.handshake.address);
      if (!isLocal && data.pin !== hostPin) {
        cb?.({ ok: false, error: 'Ongeldige Host-PIN.' });
        return;
      }

      socket.data.isHost = true;
      void socket.join('host');
      cb?.({
        ok: true,
        data: {
          ...gameManager.getHostState(),
          networkInfo: buildNetworkInfo(true),
        },
      });
    });

    const requireHost = (
      cb: ((res: { ok: boolean; error?: string }) => void) | undefined,
      fn: () => void
    ) => {
      if (!socket.data.isHost) {
        cb?.({ ok: false, error: 'Geen quizmaster-rechten.' });
        return;
      }
      try {
        fn();
        cb?.({ ok: true });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Actie mislukt.',
        });
      }
    };

    socket.on('host:start_game', (cb) =>
      requireHost(cb, () => gameManager.startGame())
    );
    socket.on('host:next_step', (cb) =>
      requireHost(cb, () => gameManager.nextStep())
    );
    socket.on('host:start_question', (cb) =>
      requireHost(cb, () => gameManager.startQuestion())
    );
    socket.on('host:end_question', (cb) =>
      requireHost(cb, () => gameManager.endQuestion())
    );
    socket.on('host:toggle_pause', (cb) =>
      requireHost(cb, () => gameManager.togglePause())
    );
    socket.on('host:extend_timer', (data, cb) =>
      requireHost(cb, () => gameManager.extendTimer(data.extraSec))
    );
    socket.on('host:grade_open_answer', (data, cb) =>
      requireHost(cb, () =>
        gameManager.gradeOpenAnswer(
          data.playerId,
          data.isCorrect,
          data.pointsAwarded
        )
      )
    );
    socket.on('host:finish_grading', (cb) =>
      requireHost(cb, () => gameManager.finishGrading())
    );
    socket.on('host:show_leaderboard', (cb) =>
      requireHost(cb, () => gameManager.showLeaderboard())
    );
    socket.on('host:skip_question', (cb) =>
      requireHost(cb, () => gameManager.skipQuestion())
    );
    socket.on('host:jump_to_question', (data, cb) =>
      requireHost(cb, () =>
        gameManager.jumpToQuestion(data.roundIndex, data.questionIndex)
      )
    );
    socket.on('host:trigger_finale', (cb) =>
      requireHost(cb, () => gameManager.triggerFinale())
    );
    socket.on('host:reset_game', (data, cb) =>
      requireHost(cb, () => gameManager.resetGame(data?.keepPlayers ?? true))
    );
    socket.on('host:update_settings', (data, cb) =>
      requireHost(cb, () => {
        gameManager.updateSettings(data);
        const current = getActiveQuiz();
        saveQuiz({
          ...current,
          settings: {
            ...current.settings,
            ...data,
          },
        });
      })
    );
    socket.on('host:kick_player', (data, cb) =>
      requireHost(cb, () => {
        gameManager.kickPlayer(data.playerId);
      })
    );
    socket.on('host:adjust_score', (data, cb) =>
      requireHost(cb, () => gameManager.adjustScore(data.playerId, data.delta))
    );
    socket.on('host:adjust_rerolls', (data, cb) =>
      requireHost(cb, () => gameManager.adjustRerolls(data.playerId, data.delta))
    );
    socket.on('host:audio_command', (data, cb) =>
      requireHost(cb, () => {
        if (data.type === 'music_toggle' && typeof data.muted === 'boolean') {
          gameManager.setAudioState({ muted: data.muted });
        } else if (data.type === 'volume' && typeof data.volume === 'number') {
          gameManager.setAudioState({ volume: data.volume });
        }
        io.to('tv').emit('game:audio', {
          ...data,
          theme: data.theme ?? gameManager.getTheme().theme,
        });
      })
    );
    socket.on('host:set_theme', (data, cb) => {
      if (!socket.data.isHost) {
        cb?.({ ok: false, error: 'Geen quizmaster-rechten.' });
        return;
      }
      try {
        const updated = gameManager.setTheme(data.theme, data.appleColorMode);
        cb?.({ ok: true, data: updated });
      } catch (err) {
        cb?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Thema wijzigen mislukt.',
        });
      }
    });

    socket.on('disconnect', () => {
      const pid = socket.data.playerId;
      if (!pid) return;
      const stillConnectedElsewhere = Array.from(io.sockets.sockets.values()).some(
        (s) => s.id !== socket.id && s.data.playerId === pid && s.connected
      );
      if (!stillConnectedElsewhere) {
        gameManager.disconnectPlayer(pid);
      }
    });
  });

  const start = async (): Promise<number> => {
    await new Promise<void>((resolve) => {
      httpServer.listen(port, '0.0.0.0', () => resolve());
    });
    const addr = httpServer.address();
    return typeof addr === 'object' && addr ? addr.port : port;
  };

  const stop = async (): Promise<void> => {
    if (broadcastTimer) {
      clearTimeout(broadcastTimer);
      broadcastTimer = null;
    }
    gameManager.dispose();
    await tunnelManager.stop();
    await new Promise<void>((resolve) => {
      io.close(() => {
        httpServer.close(() => resolve());
      });
    });
  };

  return {
    app,
    httpServer,
    io,
    gameManager,
    tunnelManager,
    hostPin,
    port,
    start,
    stop,
  };
}

const isEntryPoint =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntryPoint) {
  const server = createAppServer();
  void server.start().then((boundPort) => {
    const lanIps = detectLanIpv4Addresses();
    const lanUrl = lanIps[0]
      ? `http://${lanIps[0]}:${boundPort}`
      : `http://localhost:${boundPort}`;
    console.log('');
    console.log('✨ ==================================================');
    console.log(`   QuizLive server draait op poort ${boundPort}`);
    console.log(`   Host (lokaal) : http://localhost:${boundPort}/host`);
    console.log(`   TV / Beamer   : http://localhost:${boundPort}/tv`);
    console.log(`   Spelers (LAN) : ${lanUrl}`);
    console.log(`   Host-PIN      : ${server.hostPin}`);
    console.log('✨ ==================================================');
    console.log('');
  });

  const handleShutdown = () => {
    console.log('\n[KerstQuiz] Server afsluiten...');
    void server.stop().finally(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', handleShutdown);
  process.on('SIGTERM', handleShutdown);
}
