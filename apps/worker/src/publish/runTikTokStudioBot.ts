import '../loadApiEnv';
import fs from 'node:fs';
import { TikTokStudioBot } from './TikTokStudioBot';

function parseArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function emitResult(payload: Record<string, unknown>): void {
  console.log(`TIKTOK_BOT_RESULT:${JSON.stringify(payload)}`);
}

async function main() {
  const command = process.argv[2] || 'check';
  const payloadFile = parseArgValue('--payload-file');
  const bot = new TikTokStudioBot();

  if (command === 'login') {
    const fresh = hasFlag('--fresh');
    const waitForConfirm = hasFlag('--wait-confirm');
    const signalFile = parseArgValue('--signal-file');
    const result = await bot.loginInteractive({ fresh, waitForConfirm, signalFile });
    emitResult(result as unknown as Record<string, unknown>);
    process.exit(result.success ? 0 : 1);
  } else if (command === 'clear-session') {
    const cleared = bot.clearSession();
    emitResult({
      success: true,
      removed: cleared.removed,
      stateFile: cleared.stateFile,
      message: cleared.removed ? 'Đã xóa phiên đăng nhập TikTok Studio.' : 'Chưa có phiên đăng nhập TikTok Studio.',
    });
    process.exit(0);
  } else if (command === 'check') {
    const res = await bot.checkSession();
    emitResult({ ...res, stateFile: bot.getStateFile() });
    process.exit(res.isLoggedIn ? 0 : 1);
  } else if (command === 'upload-video') {
    if (!payloadFile) throw new Error('--payload-file is required for upload-video');
    const payload = JSON.parse(fs.readFileSync(payloadFile, 'utf8')) as {
      videoPath: string;
      caption: string;
      privacyLevel?: string;
      headless?: boolean;
    };
    const res = await bot.uploadVideo(payload);
    emitResult(res as unknown as Record<string, unknown>);
    process.exit(res.success ? 0 : 1);
  } else if (command === 'scan-comments') {
    const payload = payloadFile
      ? (JSON.parse(fs.readFileSync(payloadFile, 'utf8')) as { maxComments?: number; videoUrls?: string[]; headless?: boolean })
      : { headless: true };
    const res = await bot.scanComments(payload);
    emitResult(res as unknown as Record<string, unknown>);
    process.exit(res.success ? 0 : 1);
  } else if (command === 'reply-comment') {
    if (!payloadFile) throw new Error('--payload-file is required for reply-comment');
    const payload = JSON.parse(fs.readFileSync(payloadFile, 'utf8')) as {
      commentKey?: string;
      videoUrl?: string;
      authorName?: string;
      authorHandle?: string;
      commentSnippet?: string;
      replyText: string;
      headless?: boolean;
    };
    const res = await bot.replyToComment(payload);
    emitResult(res as unknown as Record<string, unknown>);
    process.exit(res.success ? 0 : 1);
  } else {
    emitResult({
      success: false,
      errorCode: 'INVALID_COMMAND',
      message: `Lệnh không hợp lệ "${command}". Hỗ trợ: login, check, clear-session, upload-video, scan-comments, reply-comment`,
    });
    process.exit(1);
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  emitResult({ success: false, errorCode: 'TIKTOK_BOT_FAILED', message });
  process.exit(1);
});
