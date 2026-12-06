import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface TikTokSessionFileInspection {
  hasAuthCookies: boolean;
  accountMask?: string;
  updatedAt?: string;
  sessionFile: string;
}

export function resolveWorkerDir(startDir = process.cwd()): string {
  const candidates = [
    path.resolve(startDir, '../worker'),
    path.resolve(startDir, 'apps/worker'),
    path.resolve(startDir, '../../apps/worker'),
    startDir,
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'src', 'publish', 'runTikTokStudioBot.ts'))) {
      return dir;
    }
  }
  return path.resolve(startDir, '../worker');
}

export function resolveTikTokSessionFile(custom?: string): string {
  if (custom?.trim()) return custom.trim();
  if (process.env.TIKTOK_SESSION_FILE?.trim()) return process.env.TIKTOK_SESSION_FILE.trim();
  return path.join(resolveWorkerDir(), '.tiktok-session.json');
}

export function inspectTikTokSessionFileSafe(filePath = resolveTikTokSessionFile()): TikTokSessionFileInspection {
  if (!filePath || !fs.existsSync(filePath)) {
    return { hasAuthCookies: false, sessionFile: filePath };
  }
  try {
    const stat = fs.statSync(filePath);
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      cookies?: Array<{ name?: string; value?: string; domain?: string; expires?: number }>;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    const ttCookies = (raw.cookies ?? []).filter(
      (c) =>
        (!c?.domain || c.domain.toLowerCase().includes('tiktok.com')) &&
        (!c.expires || c.expires < 0 || c.expires > nowSec),
    );
    const sessionCookie = ttCookies.find(
      (c) => (c.name === 'sessionid' || c.name === 'sessionid_ss' || c.name === 'sid_tt') && Boolean(c.value?.trim()),
    );
    const uidCookie = ttCookies.find((c) => c.name === 'uid_tt' && Boolean(c.value?.trim()));
    const hasAuthCookies = Boolean(sessionCookie?.value?.trim());
    const idStr = uidCookie?.value?.trim() || sessionCookie?.value?.trim() || '';
    const accountMask = hasAuthCookies && idStr ? (idStr.length >= 4 ? `***${idStr.slice(-4)}` : '***') : undefined;
    return {
      hasAuthCookies,
      accountMask,
      updatedAt: stat.mtime.toISOString(),
      sessionFile: filePath,
    };
  } catch {
    return { hasAuthCookies: false, sessionFile: filePath };
  }
}

export function hasTikTokBotSessionSync(custom?: string): boolean {
  return inspectTikTokSessionFileSafe(resolveTikTokSessionFile(custom)).hasAuthCookies;
}

export function tiktokBotBridgeUrl(): string | null {
  const raw = process.env.GROUP_BOT_BRIDGE_URL?.trim();
  if (!raw) return null;
  const cleaned = raw.replace(/\/+$/, '').replace(/\/group-bot\/run$/i, '');
  return `${cleaned}/tiktok-bot/run`;
}

export function parseTikTokBotResultLine<T = Record<string, unknown>>(stdout: string): T | null {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('TIKTOK_BOT_RESULT:'));
  if (lines.length === 0) return null;
  const jsonPart = lines[lines.length - 1].slice('TIKTOK_BOT_RESULT:'.length).trim();
  try {
    return JSON.parse(jsonPart) as T;
  } catch {
    return null;
  }
}

export interface RunTikTokBotOptions {
  payload?: Record<string, unknown>;
  timeoutMs?: number;
  sessionFile?: string;
}

export interface RunTikTokBotOutput<T = Record<string, unknown>> {
  code: number | null;
  stdout: string;
  stderr: string;
  parsed: T | null;
}

export async function runTikTokBotCommand<T = Record<string, unknown>>(
  args: string[],
  options: RunTikTokBotOptions = {},
): Promise<RunTikTokBotOutput<T>> {
  const workerDir = resolveWorkerDir();
  const sessionFile = resolveTikTokSessionFile(options.sessionFile);
  const timeoutMs = options.timeoutMs ?? 90_000;

  let payloadFile: string | null = null;
  const finalArgs = [...args];
  if (options.payload) {
    const tmpDir = path.join(workerDir, '.tiktok-bot-tmp');
    fs.mkdirSync(tmpDir, { recursive: true });
    payloadFile = path.join(tmpDir, `payload-${Date.now()}-${randomUUID().slice(0, 8)}.json`);
    fs.writeFileSync(payloadFile, JSON.stringify(options.payload), 'utf8');
    finalArgs.push('--payload-file', payloadFile);
  }

  try {
    const bridgeUrl = tiktokBotBridgeUrl();
    const bridgeToken = process.env.GROUP_BOT_BRIDGE_TOKEN?.trim();
    if (bridgeUrl && bridgeToken) {
      const response = await fetch(bridgeUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${bridgeToken}`,
        },
        body: JSON.stringify({
          args: finalArgs,
          containerWorkerDir: workerDir,
          sessionFile,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const json = (await response.json().catch(() => ({}))) as {
        code?: number | null;
        stdout?: string;
        stderr?: string;
        error?: string;
      };
      if (!response.ok) {
        return {
          code: 1,
          stdout: json.stdout ?? '',
          stderr: json.stderr ?? json.error ?? `Bridge HTTP ${response.status}`,
          parsed: null,
        };
      }
      const stdout = json.stdout ?? '';
      return {
        code: json.code ?? null,
        stdout,
        stderr: json.stderr ?? '',
        parsed: parseTikTokBotResultLine<T>(stdout),
      };
    }

    const tsxCli = path.join(workerDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const script = path.join(workerDir, 'src', 'publish', 'runTikTokStudioBot.ts');
    const isInteractiveLogin = finalArgs[0] === 'login';
    const child = spawn(process.execPath, [tsxCli, script, ...finalArgs], {
      cwd: workerDir,
      env: { ...process.env, TIKTOK_SESSION_FILE: sessionFile },
      windowsHide: !isInteractiveLogin,
    });

    return await new Promise<RunTikTokBotOutput<T>>((resolve) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            child.kill();
          } catch {
            // Ignore cleanup failure
          }
          resolve({
            code: 1,
            stdout,
            stderr: `${stderr}\nTikTok bot timed out after ${timeoutMs}ms`.trim(),
            parsed: parseTikTokBotResultLine<T>(stdout),
          });
        }
      }, timeoutMs);

      child.stdout?.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });
      child.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ code: 1, stdout, stderr: err.message, parsed: null });
        }
      });
      child.on('close', (code) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({
            code,
            stdout,
            stderr,
            parsed: parseTikTokBotResultLine<T>(stdout),
          });
        }
      });
    });
  } finally {
    if (payloadFile) {
      try {
        fs.rmSync(payloadFile, { force: true });
      } catch {
        // Non-fatal temp file cleanup
      }
    }
  }
}
