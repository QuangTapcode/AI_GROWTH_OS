import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Pool } from 'pg';
import {
  TikTokStudioBot,
  buildTikTokCommentKey,
  truncateTikTokReply,
} from '../TikTokStudioBot';
import { TikTokPublisher } from '../TikTokPublisher';
import { MerchantTikTokCarouselRunner } from '../MerchantTikTokCarouselRunner';
import { PublishingOutboxRunner } from '../PublishingOutboxRunner';
import { PublisherRegistry } from '../CmsPublisher';
import { startGroupBotBridge } from '../GroupBotBridge';
import { CommunityReplyRunner } from '../CommunityReplyRunner';
import { computeSha256Hex } from '../gateway_recheck';

describe('TikTok Studio Bot, Video Publishing Fallbacks & Comment Replies', () => {
  const originalEnv = { ...process.env };
  let tmpDir = '';

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-worker-test-'));
  });

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.TIKTOK_PUBLISH_MODE;
    delete process.env.TIKTOK_VERIFY_PUBLISH_STATUS;
  });

  afterAll(() => {
    process.env = originalEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('TikTokStudioBot helpers inspect session cookies, truncate replies <=150 chars, and hash comment keys stably', () => {
    const validFile = path.join(tmpDir, 'valid-session.json');
    fs.writeFileSync(
      validFile,
      JSON.stringify({
        cookies: [
          { name: 'sessionid', value: 'tok_abc_1234', domain: '.tiktok.com', expires: Math.floor(Date.now() / 1000) + 3600 },
          { name: 'uid_tt', value: '888999', domain: '.tiktok.com', expires: Math.floor(Date.now() / 1000) + 3600 },
        ],
      }),
    );
    const expiredFile = path.join(tmpDir, 'expired-session.json');
    fs.writeFileSync(
      expiredFile,
      JSON.stringify({
        cookies: [{ name: 'sessionid', value: 'tok_old', domain: '.tiktok.com', expires: 1000 }],
      }),
    );

    const valid = TikTokStudioBot.inspectSessionFileSafe(validFile);
    expect(valid.hasAuthCookies).toBe(true);
    expect(valid.accountMask).toBe('***8999');

    expect(TikTokStudioBot.inspectSessionFileSafe(expiredFile).hasAuthCookies).toBe(false);
    expect(TikTokStudioBot.inspectSessionFileSafe(path.join(tmpDir, 'missing.json')).hasAuthCookies).toBe(false);

    const longReply = 'Cảm ơn bạn đã quan tâm! '.repeat(15);
    expect(truncateTikTokReply(longReply, 150).length).toBeLessThanOrEqual(150);

    const k1 = buildTikTokCommentKey('https://tiktok.com/@a/video/1', '@User', ' Xin   Chào ');
    const k2 = buildTikTokCommentKey('https://tiktok.com/@a/video/1', '@user', 'xin chào');
    expect(k1).toBe(k2);
    expect(k1.startsWith('tt_cmt_')).toBe(true);
  });

  it('TikTokPublisher falls back to Inbox Upload on scope_not_authorized, sends video/quicktime for .mov, and catches status/fetch FAILED', async () => {
    const movFile = path.join(tmpDir, 'clip.mov');
    fs.writeFileSync(movFile, Buffer.alloc(1024, 2));

    let uploadContentType = '';
    let mockStatus: 'PUBLISH_COMPLETE' | 'FAILED' = 'PUBLISH_COMPLETE';
    let initPaths: string[] = [];

    const server = http.createServer((req, res) => {
      const url = req.url || '';
      if (req.method === 'PUT' && url === '/upload-inbox') {
        uploadContentType = String(req.headers['content-type'] || '');
        req.resume();
        req.on('end', () => {
          res.writeHead(201, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        });
        return;
      }
      req.resume();
      req.on('end', () => {
        if (url.includes('/v2/post/publish/video/init/')) {
          initPaths.push(url);
          res.writeHead(403, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: { code: 'scope_not_authorized', message: 'Scope missing' } }));
          return;
        }
        if (url.includes('/v2/post/publish/inbox/video/init/')) {
          initPaths.push(url);
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(
            JSON.stringify({
              data: { publish_id: 'inbox_pub_1', upload_url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/upload-inbox` },
              error: { code: 'ok' },
            }),
          );
          return;
        }
        if (url.includes('/v2/post/publish/status/fetch/')) {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(
            JSON.stringify({
              data: mockStatus === 'FAILED' ? { status: 'FAILED', fail_reason: 'file_format_check_failed' } : { status: 'PUBLISH_COMPLETE' },
              error: { code: 'ok' },
            }),
          );
          return;
        }
        res.writeHead(404).end();
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      const pub = new TikTokPublisher('tok_1', 'open_1', 'SELF_ONLY', base);
      const okRes = await pub.publish({
        contentId: 'c1',
        workspaceId: 'ws_1',
        channel: 'TikTok',
        bodyMarkdown: 'Clip .mov #TripC',
        mediaPath: movFile,
        mediaType: 'video',
        idempotencyKey: 'k-mov-1',
      });
      expect(okRes.success).toBe(true);
      expect(initPaths).toEqual(['/v2/post/publish/video/init/', '/v2/post/publish/inbox/video/init/']);
      expect(uploadContentType).toBe('video/quicktime');

      mockStatus = 'FAILED';
      const failedRes = await pub.publish({
        contentId: 'c2',
        workspaceId: 'ws_1',
        channel: 'TikTok',
        bodyMarkdown: 'Clip fail',
        mediaPath: movFile,
        mediaType: 'video',
        idempotencyKey: 'k-mov-2',
      });
      expect(failedRes.success).toBe(false);
      expect(failedRes.errorCode).toBe('TIKTOK_PUBLISH_FAILED');
      expect(failedRes.errorMessage).toContain('file_format_check_failed');
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it('MerchantTikTokCarouselRunner does not mark isManualFallback as published without bot, and falls back to uploadViaBot when provided', async () => {
    const outboxUpdates: Array<{ sql: string; params: unknown[] }> = [];
    const pool = {
      query: vi.fn(async (sql: string, params: unknown[] = []) => {
        if (sql.includes('UPDATE outbox_events SET status = \'processing\'')) {
          return {
            rows: [
              {
                id: 'evt-car-1',
                workspace_id: 'ws-car-1',
                retry_count: 1,
                payload: {
                  calendar_entry_id: 'cal-1',
                  image_urls: ['https://example.com/1.jpg', 'https://example.com/2.jpg', 'https://example.com/3.jpg'],
                  caption: 'Carousel video',
                  title: 'Carousel',
                  brand: 'TripC',
                },
              },
            ],
          };
        }
        outboxUpdates.push({ sql, params });
        return { rows: [], rowCount: 1 };
      }),
    } as unknown as Pool;

    const noBotRunner = new MerchantTikTokCarouselRunner(
      pool,
      async (_p, out) => {
        fs.writeFileSync(out, Buffer.alloc(512, 1));
      },
      async () => ({
        success: true,
        isManualFallback: true,
        errorCode: 'TIKTOK_PERMISSION_DENIED',
        errorMessage: 'App review pending',
      }),
      tmpDir,
    );
    expect(await noBotRunner.runOnce()).toBe('retry');
    expect(outboxUpdates.some((q) => q.sql.includes("status = 'published'"))).toBe(false);

    outboxUpdates.length = 0;
    const withBotRunner = new MerchantTikTokCarouselRunner(
      pool,
      async (_p, out) => {
        fs.writeFileSync(out, Buffer.alloc(512, 1));
      },
      async () => ({
        success: true,
        isManualFallback: true,
        errorCode: 'TIKTOK_PERMISSION_DENIED',
        errorMessage: 'App review pending',
      }),
      tmpDir,
      async (opts) => ({
        success: true,
        externalPostId: 'tt_studio_car_99',
        publishedUrl: 'https://www.tiktok.com/@tripc/video/99',
        message: `Uploaded ${path.basename(opts.videoPath)}`,
      }),
    );
    expect(await withBotRunner.runOnce()).toBe('published');
    expect(outboxUpdates.some((q) => q.sql.includes("status = 'published'") && String(q.params[1]).includes('tt_studio_car_99'))).toBe(true);
  });

  it('PublishingOutboxRunner falls back to tikTokBotUploader when OAuth is missing or unaudited', async () => {
    const fakeMp4 = path.join(tmpDir, 'outbox-clip.mp4');
    fs.writeFileSync(fakeMp4, Buffer.alloc(1024, 3));
    const resultObj = { caption: 'Hello TikTok #TripC' };
    const evidence: unknown[] = [];
    const contentHash = computeSha256Hex({ result: resultObj, evidence });

    const sqlCalls: Array<{ sql: string; params: unknown[] }> = [];
    const pool = {
      query: vi.fn(async (sql: string, params: unknown[] = []) => {
        sqlCalls.push({ sql, params });
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt-tt-1', payload: { job_id: 'job-tt-1' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [
              {
                id: 'job-tt-1',
                workspace_id: 'ws-tt-1',
                content_id: 'cnt-tt-1',
                approval_id: 'appr-tt-1',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'live',
                media_url: null,
                media_path: fakeMp4,
                media_type: 'video',
                custom_caption: 'Hello TikTok #TripC',
                tiktok_video_id: 'ttvid-1',
                body_markdown: 'Hello TikTok #TripC',
                content_title: 'Hello TikTok',
                artifact_id: 'art-tt-1',
                artifact_version: 1,
                content_hash: contentHash,
                artifact_payload: { result: resultObj },
                artifact_evidence: evidence,
                channel_id: 'chan-tt-1',
                platform_name: 'tiktok',
                channel_identifier: null,
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        return { rows: [] };
      }),
    } as unknown as Pool;

    const registry = new PublisherRegistry();
    registry.register('TikTok', new TikTokPublisher('', undefined) as any);
    let botCalls = 0;
    const runner = new PublishingOutboxRunner(pool, registry, {
      tikTokBotUploader: async (opts) => {
        botCalls++;
        expect(opts.videoPath).toBe(fakeMp4);
        return {
          success: true,
          externalPostId: 'tt_studio_outbox_777',
          publishedUrl: 'https://www.tiktok.com/tiktokstudio/content',
          message: 'OK',
        };
      },
    });

    const outcome = await runner.runOnce();
    expect(outcome).toBe('published');
    expect(botCalls).toBe(1);
    expect(
      sqlCalls.some(
        (c) => c.sql.includes("UPDATE publishing_jobs SET status = 'published'") && c.params[2] === 'tt_studio_outbox_777',
      ),
    ).toBe(true);
  });

  it('GroupBotBridge serves /tiktok-bot/run with TIKTOK_SESSION_FILE and rejects bad token or disallowed commands', async () => {
    const spawns: Array<{ args: string[]; env: NodeJS.ProcessEnv }> = [];
    const server = await startGroupBotBridge({
      port: 0,
      token: 'secret-bridge-tok',
      workerDir: path.resolve(__dirname, '../../..'),
      spawn: (_cmd, args, opts) => {
        spawns.push({ args, env: opts.env });
        const listeners: Record<string, Function> = {};
        return {
          stdout: { on: (ev: string, fn: Function) => { if (ev === 'data') setTimeout(() => fn(Buffer.from('TIKTOK_BOT_RESULT:{"success":true}\n')), 5); } } as any,
          stderr: { on: () => {} } as any,
          kill: () => true,
          on: (ev: string, fn: Function) => {
            listeners[ev] = fn;
            if (ev === 'close') setTimeout(() => fn(0), 15);
          },
        } as any;
      },
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      const unauth = await fetch(`${base}/tiktok-bot/run`, { method: 'POST', body: JSON.stringify({ args: ['check'] }) });
      expect(unauth.status).toBe(401);

      const badCmd = await fetch(`${base}/tiktok-bot/run`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret-bridge-tok', 'content-type': 'application/json' },
        body: JSON.stringify({ args: ['rm-rf'] }),
      });
      expect(badCmd.status).toBe(400);

      const okRes = await fetch(`${base}/tiktok-bot/run`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret-bridge-tok', 'content-type': 'application/json' },
        body: JSON.stringify({ args: ['scan-comments'], sessionFile: 'C:/tmp/sess.json' }),
      });
      expect(okRes.status).toBe(200);
      const body = (await okRes.json()) as { code: number; stdout: string };
      expect(body.code).toBe(0);
      expect(body.stdout).toContain('TIKTOK_BOT_RESULT');
      expect(spawns[0].args.some((a) => a.includes('runTikTokStudioBot.ts'))).toBe(true);
      expect(spawns[0].env.TIKTOK_SESSION_FILE).toBe('C:/tmp/sess.json');
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it('CommunityReplyRunner dispatches tiktok_comment replies via sendTikTokComment handler and marks message replied', async () => {
    const queries: Array<{ sql: string; params: unknown[] }> = [];
    const pool = {
      query: vi.fn(async (sql: string, params: unknown[] = []) => {
        queries.push({ sql, params });
        if (sql.includes("UPDATE outbox_events SET status = 'processing'")) {
          return {
            rows: [
              {
                id: 'evt-cmt-tt-1',
                workspace_id: 'ws-tt-1',
                payload: {
                  message_id: 'msg-tt-99',
                  recipient: '@khach1',
                  text: 'Dạ quán mở từ 7h sáng tới 22h tối mỗi ngày ạ!',
                  platform: 'tiktok_comment',
                  comment_id: 'tt_cmt_abc',
                  comment_source: 'tiktok',
                  video_url: 'https://www.tiktok.com/@tripc/video/740001',
                  author_name: 'Khách 1',
                  author_handle: '@khach1',
                  comment_snippet: 'Quán mở tới mấy giờ?',
                },
              },
            ],
          };
        }
        if (sql.includes('SELECT status FROM community_messages')) {
          return { rows: [{ status: 'queued' }] };
        }
        return { rows: [], rowCount: 1 };
      }),
    } as unknown as Pool;

    let handled: any = null;
    const runner = new CommunityReplyRunner(pool, undefined, undefined, {
      sendTikTokComment: async (params) => {
        handled = params;
        return { success: true, message_id: 'tt_reply_1', verified: true, message: 'OK' };
      },
    });

    const outcome = await runner.runOnce();
    expect(outcome).toBe('sent');
    expect(handled).toMatchObject({
      commentKey: 'tt_cmt_abc',
      videoUrl: 'https://www.tiktok.com/@tripc/video/740001',
      authorHandle: '@khach1',
      replyText: 'Dạ quán mở từ 7h sáng tới 22h tối mỗi ngày ạ!',
    });
    expect(queries.some((q) => q.sql.includes("UPDATE community_messages SET status = 'replied'"))).toBe(true);
    expect(queries.some((q) => q.sql.includes("UPDATE outbox_events SET status = 'published'"))).toBe(true);
  });
});
