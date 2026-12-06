import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Frame, type Locator, type Page } from 'playwright-core';

const TIKTOK_STUDIO_URL = 'https://www.tiktok.com/tiktokstudio';
const TIKTOK_STUDIO_UPLOAD_URL = 'https://www.tiktok.com/tiktokstudio/upload';
const TIKTOK_STUDIO_COMMENTS_URL = 'https://www.tiktok.com/tiktokstudio/comment';

export interface TikTokSessionInspection {
  hasAuthCookies: boolean;
  accountMask?: string;
  updatedAt?: string;
}

export interface TikTokSessionCheckResult {
  success: boolean;
  isLoggedIn: boolean;
  accountHandle?: string;
  accountMask?: string;
  detail: string;
}

export interface TikTokStudioLoginOptions {
  fresh?: boolean;
  waitForConfirm?: boolean;
  signalFile?: string;
  timeoutMs?: number;
}

export interface TikTokStudioUploadOptions {
  videoPath: string;
  caption: string;
  privacyLevel?: 'SELF_ONLY' | 'PUBLIC_TO_EVERYONE' | 'MUTUAL_FOLLOW_FRIENDS' | 'FOLLOWER_OF_CREATOR' | string;
  headless?: boolean;
}

export interface TikTokStudioUploadResult {
  success: boolean;
  externalPostId?: string;
  publishedUrl?: string;
  publishedAt?: string;
  errorCode?: string;
  message: string;
}

export interface ScannedTikTokComment {
  commentKey: string;
  videoUrl: string;
  videoTitle?: string;
  authorName: string;
  authorHandle?: string;
  text: string;
  alreadyReplied?: boolean;
}

export interface ScanTikTokCommentsOptions {
  maxComments?: number;
  videoUrls?: string[];
  headless?: boolean;
}

export interface ScanTikTokCommentsResult {
  success: boolean;
  creatorHandle?: string;
  comments: ScannedTikTokComment[];
  errorCode?: string;
  message?: string;
}

export interface ReplyTikTokCommentOptions {
  commentKey?: string;
  videoUrl?: string;
  authorName?: string;
  authorHandle?: string;
  commentSnippet?: string;
  replyText: string;
  headless?: boolean;
}

export interface ReplyTikTokCommentResult {
  success: boolean;
  verified?: boolean;
  alreadyReplied?: boolean;
  errorCode?: string;
  message: string;
}

export function normalizeTikTokMatchText(value: string | null | undefined): string {
  return (value || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function truncateTikTokReply(text: string, maxLen = 150): string {
  const clean = text.replace(/\r\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, Math.max(10, maxLen - 1));
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace >= Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${base.trim()}…`;
}

export function buildTikTokCommentKey(videoUrl: string, author: string, text: string): string {
  const norm = `${normalizeTikTokMatchText(videoUrl)}|${normalizeTikTokMatchText(author)}|${normalizeTikTokMatchText(text)}`;
  const hash = createHash('sha256').update(norm).digest('hex').slice(0, 20);
  return `tt_cmt_${hash}`;
}

export class TikTokStudioBot {
  private readonly stateFile: string;
  private readonly browserChannel: string;

  constructor(options?: { stateFile?: string; browserChannel?: string }) {
    this.stateFile = TikTokStudioBot.resolveStateFile(options?.stateFile);
    this.browserChannel = options?.browserChannel || process.env.TIKTOK_BROWSER_CHANNEL || process.env.FB_BROWSER_CHANNEL || 'msedge';
  }

  static resolveStateFile(customStateFile?: string): string {
    return (
      customStateFile?.trim() ||
      process.env.TIKTOK_SESSION_FILE?.trim() ||
      path.resolve(__dirname, '../../.tiktok-session.json')
    );
  }

  static inspectSessionFileSafe(filePath: string): TikTokSessionInspection {
    if (!filePath || !fs.existsSync(filePath)) return { hasAuthCookies: false };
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
      };
    } catch {
      return { hasAuthCookies: false };
    }
  }

  static hasAuthCookiesInFile(filePath: string): boolean {
    return TikTokStudioBot.inspectSessionFileSafe(filePath).hasAuthCookies;
  }

  static hasSavedSession(customStateFile?: string): boolean {
    return TikTokStudioBot.hasAuthCookiesInFile(TikTokStudioBot.resolveStateFile(customStateFile));
  }

  getStateFile(): string {
    return this.stateFile;
  }

  clearSession(): { removed: boolean; stateFile: string } {
    if (fs.existsSync(this.stateFile)) {
      fs.rmSync(this.stateFile, { force: true });
      return { removed: true, stateFile: this.stateFile };
    }
    return { removed: false, stateFile: this.stateFile };
  }

  async launchBrowser(headless: boolean): Promise<Browser> {
    const commonArgs = [
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      ...(headless ? [] : ['--start-maximized']),
    ];
    const channels = [this.browserChannel, 'msedge', 'chrome'].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i);
    for (const channel of channels) {
      try {
        return await chromium.launch({
          channel,
          headless,
          ignoreDefaultArgs: ['--enable-automation'],
          args: commonArgs,
        });
      } catch {
        // try next browser channel
      }
    }
    return await chromium.launch({
      headless,
      ignoreDefaultArgs: ['--enable-automation'],
      args: commonArgs,
    });
  }

  async createContext(browser: Browser, loadState = true): Promise<BrowserContext> {
    const useState = loadState && fs.existsSync(this.stateFile);
    return await browser.newContext({
      locale: 'vi-VN',
      viewport: null,
      ...(useState ? { storageState: this.stateFile } : {}),
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    });
  }

  private async saveContextState(context: BrowserContext): Promise<void> {
    fs.mkdirSync(path.dirname(this.stateFile), { recursive: true });
    const tmpPath = `${this.stateFile}.pending.tmp`;
    await context.storageState({ path: tmpPath });
    fs.renameSync(tmpPath, this.stateFile);
  }

  private async hasLiveSessionCookies(context: BrowserContext): Promise<boolean> {
    const cookies = await context.cookies('https://www.tiktok.com').catch(() => []);
    const nowSec = Math.floor(Date.now() / 1000);
    return cookies.some(
      (c) =>
        (c.name === 'sessionid' || c.name === 'sessionid_ss' || c.name === 'sid_tt') &&
        Boolean(c.value?.trim()) &&
        (!c.expires || c.expires < 0 || c.expires > nowSec),
    );
  }

  private async extractCreatorHandle(page: Page): Promise<string | undefined> {
    return await page
      .evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href*="/@"]'));
        for (const a of links) {
          const href = a.getAttribute('href') || '';
          const m = href.match(/\/@([A-Za-z0-9_.]+)/);
          if (m?.[1]) return `@${m[1]}`;
        }
        const textCandidates = Array.from(document.querySelectorAll('span, div, p'))
          .slice(0, 120)
          .map((el) => el.textContent?.trim() || '')
          .filter((t) => /^@[A-Za-z0-9_.]{2,32}$/.test(t));
        return textCandidates[0] || undefined;
      })
      .catch(() => undefined);
  }

  async loginInteractive(options: TikTokStudioLoginOptions = {}): Promise<TikTokSessionCheckResult> {
    const timeoutMs = options.timeoutMs ?? 240_000;
    const browser = await this.launchBrowser(false);
    const context = await this.createContext(browser, !options.fresh);
    try {
      const page = await context.newPage();
      await page.bringToFront().catch(() => {});
      await page.goto(`https://www.tiktok.com/login?redirect_url=${encodeURIComponent(TIKTOK_STUDIO_URL)}`, {
        waitUntil: 'domcontentloaded',
        timeout: 45_000,
      });
      await page.bringToFront().catch(() => {});

      const started = Date.now();
      let loggedIn = false;
      let handle: string | undefined;
      while (Date.now() - started < timeoutMs) {
        if (options.waitForConfirm && options.signalFile && fs.existsSync(options.signalFile)) {
          loggedIn = await this.hasLiveSessionCookies(context);
          if (loggedIn) break;
        }
        const hasCookies = await this.hasLiveSessionCookies(context);
        const curUrl = page.url();
        const notLoginPage = !/\/login/i.test(curUrl);
        if (hasCookies && notLoginPage && !options.waitForConfirm) {
          loggedIn = true;
          handle = await this.extractCreatorHandle(page);
          break;
        }
        if (hasCookies && notLoginPage) {
          loggedIn = true;
          handle = await this.extractCreatorHandle(page);
        }
        if (!browser.isConnected()) break;
        await page.waitForTimeout(1200).catch(() => {});
      }

      if (!loggedIn) {
        return {
          success: false,
          isLoggedIn: false,
          detail: 'Chưa hoàn tất đăng nhập TikTok Studio trong thời gian chờ.',
        };
      }

      await this.saveContextState(context);
      const info = TikTokStudioBot.inspectSessionFileSafe(this.stateFile);
      return {
        success: true,
        isLoggedIn: true,
        accountHandle: handle,
        accountMask: info.accountMask,
        detail: `Đã lưu phiên đăng nhập TikTok Studio thành công${handle ? ` (${handle})` : ''}.`,
      };
    } catch (err) {
      return {
        success: false,
        isLoggedIn: false,
        detail: err instanceof Error ? err.message : 'Lỗi khi mở trình duyệt đăng nhập TikTok Studio',
      };
    } finally {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    }
  }

  async checkSession(): Promise<TikTokSessionCheckResult> {
    const info = TikTokStudioBot.inspectSessionFileSafe(this.stateFile);
    if (!info.hasAuthCookies) {
      return {
        success: false,
        isLoggedIn: false,
        detail: 'Chưa có phiên đăng nhập TikTok Studio (.tiktok-session.json).',
      };
    }
    const browser = await this.launchBrowser(true);
    const context = await this.createContext(browser, true);
    try {
      const page = await context.newPage();
      await page.goto(TIKTOK_STUDIO_URL, { waitUntil: 'domcontentloaded', timeout: 35_000 });
      await page.waitForTimeout(2500);
      if (/\/login/i.test(page.url())) {
        return {
          success: false,
          isLoggedIn: false,
          accountMask: info.accountMask,
          detail: 'Phiên TikTok Studio đã hết hạn (bị chuyển về trang đăng nhập). Hãy đăng nhập lại.',
        };
      }
      const handle = await this.extractCreatorHandle(page);
      await this.saveContextState(context).catch(() => {});
      return {
        success: true,
        isLoggedIn: true,
        accountHandle: handle,
        accountMask: info.accountMask,
        detail: `Phiên TikTok Studio đang hoạt động${handle ? ` (${handle})` : ''}.`,
      };
    } catch (err) {
      return {
        success: false,
        isLoggedIn: false,
        accountMask: info.accountMask,
        detail: err instanceof Error ? err.message : 'Không thể kiểm tra phiên TikTok Studio',
      };
    } finally {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    }
  }

  private async findLocatorInPageOrFrames(page: Page, selectors: string[]): Promise<{ scope: Page | Frame; locator: Locator } | null> {
    const scopes: Array<Page | Frame> = [page, ...page.frames()];
    for (const scope of scopes) {
      for (const sel of selectors) {
        try {
          const loc = scope.locator(sel).first();
          if ((await loc.count()) > 0) {
            return { scope, locator: loc };
          }
        } catch {
          // ignore invalid frame/selector during navigation
        }
      }
    }
    return null;
  }

  async uploadVideo(options: TikTokStudioUploadOptions): Promise<TikTokStudioUploadResult> {
    if (!options.videoPath || !fs.existsSync(options.videoPath) || fs.statSync(options.videoPath).size <= 0) {
      return {
        success: false,
        errorCode: 'TIKTOK_MEDIA_FILE_MISSING',
        message: `Không tìm thấy file video hợp lệ tại: ${options.videoPath}`,
      };
    }
    if (!TikTokStudioBot.hasSavedSession(this.stateFile)) {
      return {
        success: false,
        errorCode: 'TIKTOK_ACCOUNT_NOT_CONNECTED',
        message: 'Chưa có phiên đăng nhập TikTok Studio (.tiktok-session.json).',
      };
    }

    const browser = await this.launchBrowser(options.headless !== false);
    const context = await this.createContext(browser, true);
    try {
      const page = await context.newPage();
      await page.goto(TIKTOK_STUDIO_UPLOAD_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForTimeout(3000);
      if (/\/login/i.test(page.url())) {
        return {
          success: false,
          errorCode: 'TIKTOK_SESSION_EXPIRED',
          message: 'Phiên TikTok Studio đã hết hạn. Vui lòng bấm "Đăng nhập TikTok Studio (Trình duyệt)" để kết nối lại.',
        };
      }

      // Locate file input across page + embedded Studio iframes
      let fileInputFound = await this.findLocatorInPageOrFrames(page, ['input[type="file"][accept*="video"]', 'input[type="file"]']);
      for (let i = 0; i < 15 && !fileInputFound; i++) {
        await page.waitForTimeout(1000);
        fileInputFound = await this.findLocatorInPageOrFrames(page, ['input[type="file"][accept*="video"]', 'input[type="file"]']);
      }
      if (!fileInputFound) {
        return {
          success: false,
          errorCode: 'TIKTOK_STUDIO_UPLOAD_INPUT_MISSING',
          message: 'Không tìm thấy khung tải video trên TikTok Studio.',
        };
      }

      await fileInputFound.locator.setInputFiles(options.videoPath);

      // Wait for caption editor to appear after video attachment
      const editorSelectors = [
        '.public-DraftEditor-content[contenteditable="true"]',
        '[data-e2e="caption-input"] [contenteditable="true"]',
        '[contenteditable="true"]',
      ];
      let editor = await this.findLocatorInPageOrFrames(page, editorSelectors);
      for (let i = 0; i < 45 && !editor; i++) {
        await page.waitForTimeout(1000);
        editor = await this.findLocatorInPageOrFrames(page, editorSelectors);
      }

      const cleanCaption = options.caption.trim().slice(0, 2200);
      if (editor && cleanCaption) {
        await editor.locator.click({ force: true });
        await page.keyboard.press('Control+A').catch(() => {});
        await page.keyboard.press('Backspace').catch(() => {});
        await page.keyboard.insertText(cleanCaption);
      }

      // Optionally match privacy dropdown if requested and present
      if (options.privacyLevel) {
        const labelRegex =
          options.privacyLevel === 'SELF_ONLY'
            ? /chỉ mình tôi|only you|only me|private/i
            : options.privacyLevel === 'MUTUAL_FOLLOW_FRIENDS'
              ? /bạn bè|friends/i
              : /mọi người|everyone|public/i;
        try {
          const selectBtn = page.locator('[data-e2e="select_container"], button[role="combobox"], div[role="combobox"]').first();
          if (await selectBtn.isVisible().catch(() => false)) {
            await selectBtn.click();
            await page.waitForTimeout(400);
            const optionItem = page.locator('[role="option"], [role="menuitem"], li, div').filter({ hasText: labelRegex }).first();
            if (await optionItem.isVisible().catch(() => false)) {
              await optionItem.click();
            } else {
              await page.keyboard.press('Escape').catch(() => {});
            }
          }
        } catch {
          // Optional privacy dropdown; retain account default if UI differs
        }
      }

      // Wait until Post button is enabled (upload finished processing)
      const postBtnSelectors = [
        'button[data-e2e="post_video_button"]',
        'button:has-text("Đăng")',
        'button:has-text("Post")',
      ];
      let postBtn: { scope: Page | Frame; locator: Locator } | null = null;
      let postReady = false;
      for (let i = 0; i < 120; i++) {
        postBtn = await this.findLocatorInPageOrFrames(page, postBtnSelectors);
        if (postBtn) {
          const isVisible = await postBtn.locator.isVisible().catch(() => false);
          const isDisabled = await postBtn.locator.isDisabled().catch(() => true);
          const ariaDisabled = await postBtn.locator.getAttribute('aria-disabled').catch(() => null);
          if (isVisible && !isDisabled && ariaDisabled !== 'true') {
            postReady = true;
            break;
          }
        }
        await page.waitForTimeout(1000);
      }

      if (!postBtn || !postReady) {
        return {
          success: false,
          errorCode: 'TIKTOK_STUDIO_UPLOAD_TIMEOUT',
          message: 'Video tải lên TikTok Studio quá thời gian hoặc nút Đăng chưa sẵn sàng.',
        };
      }

      await postBtn.locator.click();
      await page.waitForTimeout(1500);

      // Confirm modal ("Đăng ngay" / "Post now") if TikTok shows content-check modal
      const confirmBtn = await this.findLocatorInPageOrFrames(page, [
        'button:has-text("Đăng ngay")',
        'button:has-text("Post now")',
        'button:has-text("Tiếp tục đăng")',
        'button:has-text("Continue")',
      ]);
      if (confirmBtn && (await confirmBtn.locator.isVisible().catch(() => false))) {
        await confirmBtn.locator.click();
      }

      // Verify post submission outcome
      let confirmedUrl: string | undefined;
      let externalPostId: string | undefined;
      for (let i = 0; i < 40; i++) {
        const cur = page.url();
        if (/\/tiktokstudio\/content/i.test(cur)) {
          confirmedUrl = cur;
          break;
        }
        const successVisible = await page
          .locator('text=/đã được tải lên|đã đăng|has been uploaded|your video is being uploaded|manage your posts/i')
          .first()
          .isVisible()
          .catch(() => false);
        if (successVisible) {
          confirmedUrl = cur;
          break;
        }
        await page.waitForTimeout(1000);
      }

      if (!confirmedUrl) {
        return {
          success: false,
          errorCode: 'TIKTOK_STUDIO_PUBLISH_UNCONFIRMED',
          message: 'Đã bấm Đăng trên TikTok Studio nhưng chưa nhận được xác nhận hoàn tất từ TikTok.',
        };
      }

      externalPostId = await page
        .evaluate(() => {
          const link = document.querySelector('a[href*="/video/"]') as HTMLAnchorElement | null;
          const m = link?.href.match(/\/video\/(\d+)/);
          return m?.[1];
        })
        .catch(() => undefined);

      await this.saveContextState(context).catch(() => {});
      return {
        success: true,
        externalPostId: externalPostId || `tt_studio_${Date.now()}`,
        publishedUrl: confirmedUrl,
        publishedAt: new Date().toISOString(),
        message: 'Đã đăng video lên TikTok thông qua TikTok Studio.',
      };
    } catch (err) {
      return {
        success: false,
        errorCode: 'TIKTOK_STUDIO_UPLOAD_FAILED',
        message: err instanceof Error ? err.message : 'Lỗi khi tải video lên TikTok Studio',
      };
    } finally {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    }
  }

  async scanComments(options: ScanTikTokCommentsOptions = {}): Promise<ScanTikTokCommentsResult> {
    if (!TikTokStudioBot.hasSavedSession(this.stateFile)) {
      return {
        success: false,
        comments: [],
        errorCode: 'TIKTOK_ACCOUNT_NOT_CONNECTED',
        message: 'Chưa có phiên đăng nhập TikTok Studio (.tiktok-session.json).',
      };
    }
    const maxComments = Math.max(1, Math.min(options.maxComments ?? 30, 100));
    const browser = await this.launchBrowser(options.headless !== false);
    const context = await this.createContext(browser, true);
    try {
      const page = await context.newPage();
      await page.goto(TIKTOK_STUDIO_COMMENTS_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForTimeout(3500);
      if (/\/login/i.test(page.url())) {
        return {
          success: false,
          comments: [],
          errorCode: 'TIKTOK_SESSION_EXPIRED',
          message: 'Phiên TikTok Studio đã hết hạn. Vui lòng đăng nhập lại.',
        };
      }

      const creatorHandle = await this.extractCreatorHandle(page);
      for (let i = 0; i < 3; i++) {
        await page.mouse.wheel(0, 800).catch(() => {});
        await page.waitForTimeout(700);
      }

      const extracted = await page.evaluate(
        ({ creator, cap }: { creator?: string; cap: number }) => {
          const items: Array<{
            videoUrl: string;
            videoTitle?: string;
            authorName: string;
            authorHandle?: string;
            text: string;
            alreadyReplied: boolean;
            explicitId?: string;
          }> = [];
          const rows = Array.from(
            document.querySelectorAll(
              '[data-e2e*="comment"], [class*="CommentItem"], [class*="comment-item"], tr, [role="listitem"]',
            ),
          );
          const creatorNorm = (creator || '').toLowerCase();
          for (const row of rows) {
            if (items.length >= cap) break;
            const rawText = (row.textContent || '').trim();
            if (!rawText || rawText.length < 2) continue;

            // Check that the row actually belongs to a comment card (has Reply/Trả lời action or comment-text node)
            const hasReplyBtn = Boolean(
              Array.from(row.querySelectorAll('button, span, a')).find((n) =>
                /^(trả lời|reply)$/i.test((n.textContent || '').trim()),
              ),
            );
            const commentTextNode = row.querySelector(
              '[data-e2e*="comment-level"], [data-e2e="comment-text"], [class*="comment-text"], [class*="CommentText"]',
            );
            if (!hasReplyBtn && !commentTextNode) continue;

            const authorEl = row.querySelector(
              'a[href*="/@"], [data-e2e*="user-name"], [class*="author"], [class*="username"]',
            );
            const href = authorEl?.getAttribute('href') || '';
            const handleMatch = href.match(/\/@([A-Za-z0-9_.]+)/);
            const authorHandle = handleMatch?.[1] ? `@${handleMatch[1]}` : undefined;
            const authorName = (authorEl?.textContent || authorHandle || 'Người dùng TikTok').trim().slice(0, 120);
            if (creatorNorm && (authorName.toLowerCase() === creatorNorm || authorHandle?.toLowerCase() === creatorNorm)) {
              continue;
            }

            let text = (commentTextNode?.textContent || '').trim();
            if (!text) {
              const pEls = Array.from(row.querySelectorAll('p, span'))
                .map((el) => (el.textContent || '').trim())
                .filter(
                  (t) =>
                    t.length >= 2 &&
                    t !== authorName &&
                    t !== authorHandle &&
                    !/^(trả lời|reply|thích|like|xóa|delete|\d+[smhdw]|vừa xong)$/i.test(t),
                );
              text = pEls.sort((a, b) => b.length - a.length)[0] || '';
            }
            if (!text) continue;

            const videoLinkEl = row.querySelector('a[href*="/video/"], a[href*="/tiktokstudio/content"]') as HTMLAnchorElement | null;
            const videoUrl = videoLinkEl?.href || 'https://www.tiktok.com/tiktokstudio/comment';
            const videoTitle = (row.querySelector('[class*="video-title"], [data-e2e*="video"]')?.textContent || '').trim() || undefined;
            const explicitId = row.getAttribute('data-comment-id') || row.getAttribute('data-id') || undefined;
            const alreadyReplied = /người sáng tạo đã trả lời|creator replied|đã trả lời|bạn đã trả lời/i.test(rawText);

            items.push({
              videoUrl,
              videoTitle,
              authorName,
              authorHandle,
              text: text.slice(0, 1500),
              alreadyReplied,
              explicitId,
            });
          }
          return items;
        },
        { creator: creatorHandle, cap: maxComments },
      );

      const comments: ScannedTikTokComment[] = [];
      const seen = new Set<string>();
      for (const item of extracted) {
        const key = item.explicitId || buildTikTokCommentKey(item.videoUrl, item.authorHandle || item.authorName, item.text);
        if (seen.has(key)) continue;
        seen.add(key);
        comments.push({
          commentKey: key,
          videoUrl: item.videoUrl,
          videoTitle: item.videoTitle,
          authorName: item.authorName,
          authorHandle: item.authorHandle,
          text: item.text,
          alreadyReplied: item.alreadyReplied,
        });
      }

      await this.saveContextState(context).catch(() => {});
      return {
        success: true,
        creatorHandle,
        comments,
        message: `Đã quét ${comments.length} bình luận trên TikTok Studio.`,
      };
    } catch (err) {
      return {
        success: false,
        comments: [],
        errorCode: 'TIKTOK_SCAN_COMMENTS_FAILED',
        message: err instanceof Error ? err.message : 'Quét bình luận TikTok thất bại',
      };
    } finally {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    }
  }

  async replyToComment(options: ReplyTikTokCommentOptions): Promise<ReplyTikTokCommentResult> {
    if (!TikTokStudioBot.hasSavedSession(this.stateFile)) {
      return {
        success: false,
        errorCode: 'TIKTOK_ACCOUNT_NOT_CONNECTED',
        message: 'Chưa có phiên đăng nhập TikTok Studio (.tiktok-session.json).',
      };
    }
    const cleanReply = truncateTikTokReply(options.replyText, 150);
    if (!cleanReply) {
      return { success: false, errorCode: 'EMPTY_REPLY', message: 'Nội dung trả lời không được để trống.' };
    }

    const targetUrl =
      options.videoUrl && /tiktok\.com\/@[^/]+\/video\/\d+/i.test(options.videoUrl)
        ? options.videoUrl
        : TIKTOK_STUDIO_COMMENTS_URL;
    const snippetNorm = normalizeTikTokMatchText(options.commentSnippet);
    const authorNorm = normalizeTikTokMatchText(options.authorHandle || options.authorName);
    const replyProbe = normalizeTikTokMatchText(cleanReply).slice(0, 32);

    const browser = await this.launchBrowser(options.headless !== false);
    const context = await this.createContext(browser, true);
    try {
      const page = await context.newPage();
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForTimeout(3500);
      if (/\/login/i.test(page.url())) {
        return {
          success: false,
          errorCode: 'TIKTOK_SESSION_EXPIRED',
          message: 'Phiên TikTok Studio đã hết hạn. Vui lòng đăng nhập lại.',
        };
      }

      const containerIdx = await page.evaluate(
        ({ snippet, author }: { snippet: string; author: string }) => {
          const norm = (s: string | null | undefined) => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
          const rows = Array.from(
            document.querySelectorAll(
              '[data-e2e*="comment"], [class*="CommentItem"], [class*="comment-item"], tr, [role="listitem"]',
            ),
          );
          for (let i = 0; i < rows.length; i++) {
            const text = norm(rows[i].textContent);
            if (!text) continue;
            if (snippet && !text.includes(snippet.slice(0, 40))) continue;
            if (author && !text.includes(author.replace(/^@/, ''))) continue;
            const hasReply = Array.from(rows[i].querySelectorAll('button, span, a')).some((n) =>
              /^(trả lời|reply)$/i.test((n.textContent || '').trim()),
            );
            if (hasReply) {
              rows[i].setAttribute('data-agos-target-cmt', String(i));
              return i;
            }
          }
          return -1;
        },
        { snippet: snippetNorm, author: authorNorm },
      );

      if (containerIdx < 0) {
        return {
          success: false,
          errorCode: 'TIKTOK_COMMENT_NOT_FOUND',
          message: 'Không tìm thấy bình luận mục tiêu trên TikTok để trả lời.',
        };
      }

      const container = page.locator(`[data-agos-target-cmt="${containerIdx}"]`).first();
      const containerTextNorm = normalizeTikTokMatchText(await container.innerText().catch(() => ''));
      if (replyProbe && containerTextNorm.includes(replyProbe)) {
        return {
          success: true,
          alreadyReplied: true,
          verified: true,
          message: 'Bình luận này đã có câu trả lời giống hệt trước đó.',
        };
      }

      const replyBtn = container.locator('button, span, a').filter({ hasText: /^(trả lời|reply)$/i }).first();
      await replyBtn.click();
      await page.waitForTimeout(800);

      let input = container.locator('textarea, [contenteditable="true"]').first();
      if (!(await input.isVisible().catch(() => false))) {
        input = page
          .locator(
            '[data-agos-target-cmt] textarea, [data-agos-target-cmt] [contenteditable="true"], [data-e2e="comment-input"] [contenteditable="true"], textarea[placeholder*="trả lời" i], textarea[placeholder*="reply" i], [contenteditable="true"]',
          )
          .last();
      }
      if (!(await input.isVisible().catch(() => false))) {
        return {
          success: false,
          errorCode: 'TIKTOK_REPLY_INPUT_MISSING',
          message: 'Đã bấm Trả lời nhưng không thấy ô nhập phản hồi trên TikTok.',
        };
      }

      await input.click({ force: true });
      await page.keyboard.insertText(cleanReply);
      await page.waitForTimeout(400);

      const sendBtn = page
        .locator('button:has-text("Đăng"), button:has-text("Gửi"), button:has-text("Post"), button:has-text("Reply"), [data-e2e="comment-post"]')
        .last();
      if (await sendBtn.isVisible().catch(() => false)) {
        await sendBtn.click();
      } else {
        await page.keyboard.press('Enter');
      }

      await page.waitForTimeout(2500);
      const bodyNorm = normalizeTikTokMatchText(await page.locator('body').innerText().catch(() => ''));
      const verified = Boolean(replyProbe && bodyNorm.includes(replyProbe));
      await this.saveContextState(context).catch(() => {});

      return {
        success: true,
        verified,
        message: verified ? 'Đã gửi và xác minh phản hồi bình luận trên TikTok.' : 'Đã gửi phản hồi bình luận lên TikTok.',
      };
    } catch (err) {
      return {
        success: false,
        errorCode: 'TIKTOK_COMMENT_REPLY_FAILED',
        message: err instanceof Error ? err.message : 'Trả lời bình luận TikTok thất bại',
      };
    } finally {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    }
  }
}
