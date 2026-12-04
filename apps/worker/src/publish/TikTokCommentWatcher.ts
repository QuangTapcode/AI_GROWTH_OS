import { TikTokStudioBot, type ScannedTikTokComment } from './TikTokStudioBot';

export interface TikTokCommentWatcherOptions {
  apiBase: string;
  token: string;
  pollMs?: number;
  maxComments?: number;
  scanComments?: () => Promise<{ success: boolean; comments: ScannedTikTokComment[] }>;
  onIngested?: () => void;
}

/**
 * Watches TikTok Studio comments periodically when a saved `.tiktok-session.json` exists
 * and notifies `/internal/community/tiktok-comments` whenever new comments arrive.
 */
export class TikTokCommentWatcher {
  private readonly pollMs: number;
  private readonly seenKeys = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private busy = false;
  private stopped = false;

  constructor(private readonly options: TikTokCommentWatcherOptions) {
    this.pollMs = Math.max(15_000, options.pollMs ?? 90_000);
  }

  async tick(): Promise<{ scanned: number; forwarded: number }> {
    if (this.busy || this.stopped) return { scanned: 0, forwarded: 0 };
    if (!this.options.scanComments && !TikTokStudioBot.hasSavedSession()) {
      return { scanned: 0, forwarded: 0 };
    }
    this.busy = true;
    try {
      const scanFn =
        this.options.scanComments ??
        (() => new TikTokStudioBot().scanComments({ maxComments: this.options.maxComments ?? 25 }));
      const scan = await scanFn();
      if (!scan.success || !scan.comments.length) {
        return { scanned: scan.comments.length, forwarded: 0 };
      }

      const fresh = scan.comments.filter((c) => !c.alreadyReplied && !this.seenKeys.has(c.commentKey));
      for (const item of fresh) {
        this.seenKeys.add(item.commentKey);
      }
      if (this.seenKeys.size > 500) {
        const recent = Array.from(this.seenKeys).slice(-250);
        this.seenKeys.clear();
        for (const k of recent) this.seenKeys.add(k);
      }
      if (!fresh.length) {
        return { scanned: scan.comments.length, forwarded: 0 };
      }

      const response = await fetch(`${this.options.apiBase}/internal/community/tiktok-comments`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.options.token}`,
        },
        body: JSON.stringify({ comments: fresh }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) {
        for (const item of fresh) this.seenKeys.delete(item.commentKey);
        return { scanned: scan.comments.length, forwarded: 0 };
      }
      this.options.onIngested?.();
      return { scanned: scan.comments.length, forwarded: fresh.length };
    } finally {
      this.busy = false;
    }
  }

  async start(): Promise<void> {
    if (this.timer || this.stopped) return;
    await this.tick().catch((err) => console.error('[tiktok-comment-watch]', (err as Error).message));
    this.timer = setInterval(() => {
      void this.tick().catch((err) => console.error('[tiktok-comment-watch]', (err as Error).message));
    }, this.pollMs);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
