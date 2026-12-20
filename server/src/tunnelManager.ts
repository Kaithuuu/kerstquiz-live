import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { getRepoRoot } from './quizStore.js';

export interface TunnelStatus {
  tunnelUrl: string | null;
  tunnelRunning: boolean;
  tunnelError: string | null;
}

const TRYCLOUDFLARE_URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

export function scanTryCloudflareChunk(
  prevTail: string,
  chunk: string | Buffer,
  maxTailLength = 4096
): { tail: string; url: string | null } {
  const combined = prevTail + (typeof chunk === 'string' ? chunk : chunk.toString('utf-8'));
  const match = combined.match(TRYCLOUDFLARE_URL_RE);
  const tail =
    combined.length > maxTailLength
      ? combined.slice(combined.length - maxTailLength)
      : combined;
  return { tail, url: match ? match[0] : null };
}

export class TunnelManager {
  private child: ChildProcess | null = null;
  private tunnelUrl: string | null = null;
  private tunnelRunning = false;
  private tunnelError: string | null = null;
  private onStatusChange?: (status: TunnelStatus) => void;
  private exitHandlerRegistered = false;

  constructor(onStatusChange?: (status: TunnelStatus) => void) {
    this.onStatusChange = onStatusChange;
  }

  getStatus(): TunnelStatus {
    return {
      tunnelUrl: this.tunnelUrl,
      tunnelRunning: this.tunnelRunning,
      tunnelError: this.tunnelError,
    };
  }

  private emitStatus(): void {
    this.onStatusChange?.(this.getStatus());
  }

  resolveCloudflaredBinary(): string | null {
    const repoTool = path.join(
      getRepoRoot(),
      '.tools',
      'cloudflared',
      process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared'
    );
    if (fs.existsSync(repoTool)) {
      return repoTool;
    }

    const pathEnv = process.env.PATH ?? '';
    const exeName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
    for (const dir of pathEnv.split(path.delimiter)) {
      if (!dir) continue;
      const candidate = path.join(dir, exeName);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    if (process.platform === 'win32') {
      const candidates = [
        'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
        'C:\\Program Files\\cloudflared\\cloudflared.exe',
      ];
      if (process.env.LOCALAPPDATA) {
        candidates.push(
          path.join(
            process.env.LOCALAPPDATA,
            'Microsoft',
            'WinGet',
            'Links',
            'cloudflared.exe'
          )
        );
      }
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }

    return null;
  }

  async start(port = 3000): Promise<string> {
    if (this.tunnelRunning && this.tunnelUrl) {
      return this.tunnelUrl;
    }

    await this.stop();

    const binary = this.resolveCloudflaredBinary();
    if (!binary) {
      this.tunnelError =
        'cloudflared is niet gevonden. Installeer cloudflared of plaats cloudflared.exe in .tools/cloudflared/.';
      this.tunnelRunning = false;
      this.tunnelUrl = null;
      this.emitStatus();
      throw new Error(this.tunnelError);
    }

    this.tunnelError = null;
    this.tunnelUrl = null;
    this.tunnelRunning = true;
    this.emitStatus();

    if (!this.exitHandlerRegistered) {
      this.exitHandlerRegistered = true;
      process.on('exit', () => {
        if (this.child && !this.child.killed) {
          try {
            this.child.kill();
          } catch {
            // ignore on exit
          }
        }
      });
    }

    return new Promise<string>((resolve, reject) => {
      let settled = false;
      const timeoutMs = 25000;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.tunnelError =
            'Time-out bij het opzetten van de Cloudflare Quick Tunnel (geen URL ontvangen binnen 25s).';
          this.tunnelRunning = false;
          this.tunnelUrl = null;
          void this.killChild();
          this.emitStatus();
          reject(new Error(this.tunnelError));
        }
      }, timeoutMs);

      const child = spawn(
        binary,
        ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate'],
        {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        }
      );
      this.child = child;

      let stdoutTail = '';
      let stderrTail = '';
      const makeChunkHandler = (stream: 'stdout' | 'stderr') => (chunk: Buffer) => {
        const prev = stream === 'stdout' ? stdoutTail : stderrTail;
        const { tail, url } = scanTryCloudflareChunk(prev, chunk);
        if (stream === 'stdout') stdoutTail = tail;
        else stderrTail = tail;
        if (url && !settled) {
          settled = true;
          clearTimeout(timer);
          this.tunnelUrl = url;
          this.tunnelRunning = true;
          this.tunnelError = null;
          this.emitStatus();
          resolve(url);
        }
      };

      child.stdout?.on('data', makeChunkHandler('stdout'));
      child.stderr?.on('data', makeChunkHandler('stderr'));

      child.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          this.tunnelError = `Kon cloudflared niet starten: ${err.message}`;
          this.tunnelRunning = false;
          this.tunnelUrl = null;
          this.child = null;
          this.emitStatus();
          reject(new Error(this.tunnelError));
        }
      });

      child.on('exit', (code, signal) => {
        const wasSettled = settled;
        this.child = null;
        this.tunnelRunning = false;
        this.tunnelUrl = null;

        if (!wasSettled) {
          settled = true;
          clearTimeout(timer);
          this.tunnelError = `Cloudflare tunnel onverwacht gestopt (code ${code ?? signal ?? 'onbekend'}).`;
          this.emitStatus();
          reject(new Error(this.tunnelError));
        } else {
          this.emitStatus();
        }
      });
    });
  }

  private async killChild(): Promise<void> {
    const proc = this.child;
    this.child = null;
    if (!proc) return;

    await new Promise<void>((resolve) => {
      if (proc.exitCode !== null || proc.killed) {
        resolve();
        return;
      }
      const forceKillTimer = setTimeout(() => {
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve();
      }, 2000);

      proc.once('exit', () => {
        clearTimeout(forceKillTimer);
        resolve();
      });

      try {
        proc.kill('SIGTERM');
      } catch {
        clearTimeout(forceKillTimer);
        resolve();
      }
    });
  }

  async stop(): Promise<void> {
    await this.killChild();
    this.tunnelRunning = false;
    this.tunnelUrl = null;
    this.tunnelError = null;
    this.emitStatus();
  }
}
