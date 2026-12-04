import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';

const mockQuery = vi.fn<(...args: any[]) => Promise<any>>(async () => ({ rows: [], rowCount: 0 }));
const mockDb = {
  query: mockQuery,
  withTransaction: vi.fn<(fn: (client: any) => Promise<any>) => Promise<any>>(async (fn) =>
    fn({ query: mockQuery }),
  ),
};

vi.mock('../../src/lib/db', () => ({
  default: {
    query: (...args: any[]) => mockDb.query(...args),
  },
  query: (...args: any[]) => mockDb.query(...args),
  withTransaction: (fn: (client: any) => Promise<any>) => mockDb.withTransaction(fn),
}));

import { receiveMessageInputSchema } from '../../src/modules/community/schemas';
import { processReceivedCommunityMessages } from '../../src/modules/community/service';
import { persistCommunityLead } from '../../src/modules/community/leads';
import {
  getTikTokConnectionSummary,
  publishOrRetryTikTokVideo,
} from '../../src/modules/integrations/tiktok';

const WORKSPACE_ID = '10000000-0000-4000-8000-000000000001';
const ACTOR_ID = '11111111-1111-4000-8000-000000000001';
const SNAPSHOT_ID = 'a1000000-0000-4000-8000-000000000001';

describe('TikTok comments end-to-end & dual-mode publishing recovery', () => {
  const originalSessionFile = process.env.TIKTOK_SESSION_FILE;
  const originalTikTokToken = process.env.TIKTOK_ACCESS_TOKEN;
  const originalClientKey = process.env.TIKTOK_CLIENT_KEY;
  const originalClientSecret = process.env.TIKTOK_CLIENT_SECRET;
  let tmpSessionFile = '';
  let tmpMp4File = '';

  beforeEach(() => {
    tmpSessionFile = path.join(os.tmpdir(), `tt-sess-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    tmpMp4File = path.join(os.tmpdir(), `tt-vid-${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`);
    process.env.TIKTOK_SESSION_FILE = tmpSessionFile;
    delete process.env.TIKTOK_ACCESS_TOKEN;
    delete process.env.TIKTOK_CLIENT_KEY;
    delete process.env.TIKTOK_CLIENT_SECRET;
    mockDb.query.mockReset().mockResolvedValue({ rows: [], rowCount: 0 });
    mockDb.withTransaction.mockReset().mockImplementation(async (fn: (client: any) => Promise<any>) =>
      fn({ query: mockQuery }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalSessionFile === undefined) delete process.env.TIKTOK_SESSION_FILE;
    else process.env.TIKTOK_SESSION_FILE = originalSessionFile;
    if (originalTikTokToken === undefined) delete process.env.TIKTOK_ACCESS_TOKEN;
    else process.env.TIKTOK_ACCESS_TOKEN = originalTikTokToken;
    if (originalClientKey === undefined) delete process.env.TIKTOK_CLIENT_KEY;
    else process.env.TIKTOK_CLIENT_KEY = originalClientKey;
    if (originalClientSecret === undefined) delete process.env.TIKTOK_CLIENT_SECRET;
    else process.env.TIKTOK_CLIENT_SECRET = originalClientSecret;
    fs.rmSync(tmpSessionFile, { force: true });
    fs.rmSync(tmpMp4File, { force: true });
  });

  it('receiveMessageInputSchema accepts tiktok_comment platform', () => {
    const parsed = receiveMessageInputSchema.parse({
      platform: 'tiktok_comment',
      external_id: 'tt_cmt_123',
      author_name: 'Minh Anh',
      content: 'Quán mở cửa tới mấy giờ vậy ạ?',
      post_url: 'https://www.tiktok.com/@tripc/video/740001',
    });
    expect(parsed.platform).toBe('tiktok_comment');
  });

  it('processReceivedCommunityMessages applies spam/crisis guardrails and queues valid tiktok_comment', async () => {
    const savedTgToken = process.env.TELEGRAM_BOT_TOKEN;
    process.env.TELEGRAM_BOT_TOKEN = 'test-tg-token-tiktok-alert';
    const updates: Array<{ status?: string; sql: string; params: unknown[] }> = [];
    const alertsSent: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.body) alertsSent.push(String(init.body));
        return new Response(JSON.stringify({ ok: true, result: { message_id: 901 } }), { status: 200 });
      }),
    );

    const pendingRows = [
      {
        id: 'cmt-tt-spam',
        platform: 'tiktok_comment',
        content: 'Inbox nhận lộc free vip bet link bio kiếm tiền tại nhà ngay',
        author_contact: '@spammer',
        author_name: 'Spam Bot',
        post_url: 'https://www.tiktok.com/@tripc/video/1',
        metadata: { comment_source: 'tiktok' },
      },
      {
        id: 'cmt-tt-crisis',
        platform: 'tiktok_comment',
        content: 'Lừa đảo tệ hại quá, ăn vào đau bụng tẩy chay ngay!',
        author_contact: '@angry',
        author_name: 'Khách B',
        post_url: 'https://www.tiktok.com/@tripc/video/2',
        metadata: { comment_source: 'tiktok' },
      },
      {
        id: 'cmt-tt-ok',
        platform: 'tiktok_comment',
        content: 'Quán mình có chỗ đậu ô tô và phòng máy lạnh không shop?',
        author_contact: '@minhanh',
        author_name: 'Minh Anh',
        post_url: 'https://www.tiktok.com/@tripc/video/3',
        metadata: { comment_source: 'tiktok' },
      },
    ];

    const poolQuery = vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('SELECT auto_reply_comments FROM community_hub_settings')) {
        return { rows: [{ auto_reply_comments: true }] };
      }
      if (sql.includes('SELECT id, content, platform, author_contact')) {
        return { rows: pendingRows };
      }
      if (sql.includes('FROM workspaces w') && sql.includes('merchant_onboarding')) {
        return {
          rows: [
            {
              workspace_name: 'TripC',
              company_name: 'TripC',
              settings: { business_name: 'TripC', telegram_chat_id: '123456' },
            },
          ],
        };
      }
      if (sql.includes('SELECT role FROM memberships')) {
        return { rows: [{ role: 'owner' }] };
      }
      if (sql.includes('SELECT snapshot_id FROM knowledge_contexts')) {
        return { rows: [{ snapshot_id: SNAPSHOT_ID }] };
      }
      if (sql.includes('SELECT workspace_id,context_snapshot_id,payload FROM workflow_tasks')) {
        return { rows: [] };
      }
      if (sql.includes("UPDATE community_messages SET status = 'ignored'")) {
        updates.push({ status: 'ignored', sql, params });
      } else if (sql.includes("UPDATE community_messages SET status = 'escalated'")) {
        updates.push({ status: 'escalated', sql, params });
      } else if (sql.includes('INSERT INTO plan_task_outbox')) {
        updates.push({ status: 'queued_task', sql, params });
      }
      return { rows: [], rowCount: 1 };
    });

    const pool = {
      query: poolQuery,
      connect: vi.fn(async () => ({
        query: poolQuery,
        release: vi.fn(),
      })),
    } as unknown as Pool;

    try {
      const queued = await processReceivedCommunityMessages(pool, WORKSPACE_ID, ACTOR_ID, SNAPSHOT_ID, 10);
      expect(queued).toBe(1);
      expect(updates.find((u) => u.params[1] === 'cmt-tt-spam')?.status).toBe('ignored');
      expect(updates.find((u) => u.params[1] === 'cmt-tt-crisis')?.status).toBe('escalated');
      expect(updates.some((u) => u.status === 'queued_task')).toBe(true);
      expect(alertsSent.some((b) => b.includes('(TikTok)'))).toBe(true);
    } finally {
      if (savedTgToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = savedTgToken;
    }
  });

  it('persistCommunityLead queues concise (<=145 chars) tiktok_comment outbox reply with video_url & author_handle', async () => {
    const outboxPayloads: Array<Record<string, unknown>> = [];
    const client = {
      query: vi.fn(async (sql: string, params: unknown[] = []) => {
        if (sql.includes('FROM content_artifacts')) {
          return {
            rows: [
              {
                id: 'art-1',
                role: 'community',
                task_id: 'task-1',
                payload: {
                  result: {
                    reply:
                      'Dạ chào bạn Minh Anh! Quán mình mở cửa từ 07:00 sáng đến 22:30 tối hàng ngày, có khu vực bãi đỗ xe ô tô miễn phí và điều hòa mát mẻ cho gia đình rất thoải mái ạ. Mời bạn ghé thử món đặc sản nhé!',
                    lead_proposal: null,
                  },
                },
              },
            ],
          };
        }
        if (sql.includes('FROM community_messages WHERE workspace_id = $1 AND task_id = $2')) {
          expect(sql).toContain("'tiktok_comment'");
          return {
            rows: [
              {
                id: 'msg-tt-1',
                platform: 'tiktok_comment',
                author_contact: '@minhanh',
                author_name: 'Minh Anh',
                post_url: 'https://www.tiktok.com/@tripc/video/740001',
                content: 'Quán mở tới mấy giờ ạ?',
                metadata: {
                  comment_id: 'tt_cmt_740001_1',
                  comment_source: 'tiktok',
                  video_url: 'https://www.tiktok.com/@tripc/video/740001',
                  author_handle: '@minhanh',
                },
              },
            ],
          };
        }
        if (sql.includes('FROM community_hub_settings')) {
          return { rows: [{ auto_reply_comments: true, community_name: 'TripC', group_url: 'https://fb.com/groups/1' }] };
        }
        if (sql.includes('INSERT INTO outbox_events')) {
          outboxPayloads.push(JSON.parse(String(params[2])) as Record<string, unknown>);
          return { rows: [{ id: 'ob-1' }], rowCount: 1 };
        }
        return { rows: [{ count: '0' }], rowCount: 1 };
      }),
    } as any;

    await persistCommunityLead(client, WORKSPACE_ID, 'art-1', ACTOR_ID);
    expect(outboxPayloads).toHaveLength(1);
    const p = outboxPayloads[0];
    expect(p.platform).toBe('tiktok_comment');
    expect(p.comment_source).toBe('tiktok');
    expect(p.video_url).toBe('https://www.tiktok.com/@tripc/video/740001');
    expect(p.author_handle).toBe('@minhanh');
    expect(String(p.text).length).toBeLessThanOrEqual(145);
  });

  it('getTikTokConnectionSummary reports browser_session connected when valid .tiktok-session.json exists', async () => {
    fs.writeFileSync(
      tmpSessionFile,
      JSON.stringify({
        cookies: [
          { name: 'sessionid', value: 'valid_tt_sess_9876', domain: '.tiktok.com', expires: Math.floor(Date.now() / 1000) + 3600 },
          { name: 'uid_tt', value: '7123456789', domain: '.tiktok.com', expires: Math.floor(Date.now() / 1000) + 3600 },
        ],
      }),
    );

    const summary = await getTikTokConnectionSummary(WORKSPACE_ID);
    expect(summary.connected).toBe(true);
    expect(summary.auth_mode).toBe('browser_session');
    expect(summary.browser_session_connected).toBe(true);
    expect(summary.browser_account_mask).toBe('***6789');
  });

  it('publishOrRetryTikTokVideo re-queues a failed local video into publishing_jobs & outbox_events', async () => {
    fs.writeFileSync(
      tmpSessionFile,
      JSON.stringify({
        cookies: [{ name: 'sessionid', value: 'valid_tt_sess_9999', domain: '.tiktok.com', expires: Math.floor(Date.now() / 1000) + 3600 }],
      }),
    );
    fs.writeFileSync(tmpMp4File, Buffer.alloc(2048, 1));

    const dbQueries: Array<{ sql: string; params: unknown[] }> = [];
    mockDb.query.mockImplementation(async (sql: string, params: unknown[] = []) => {
      dbQueries.push({ sql, params });
      if (sql.includes('FROM tiktok_oauth_tokens')) return { rows: [] };
      if (sql.includes('FROM tiktok_videos') && sql.includes('FOR UPDATE')) {
        return {
          rows: [
            {
              id: 'vid-retry-1',
              workspace_id: WORKSPACE_ID,
              title: 'Review Đà Nẵng',
              caption: 'Review Đà Nẵng #TripC',
              hashtags: ['#TripC'],
              source_artifact_id: null,
              video_source_type: 'file_upload',
              file_path: tmpMp4File,
              file_size_bytes: 2048,
              media_url: null,
              privacy_level: 'SELF_ONLY',
              is_aigc: true,
              status: 'failed',
              artifact_id: 'art-existing-1',
              publishing_job_id: 'job-existing-1',
              tiktok_publish_id: null,
              error_message: 'Prior OAuth error',
              created_by: ACTOR_ID,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (sql.includes('FROM channels')) return { rows: [{ id: 'chan-tt-1' }] };
      if (sql.includes('FROM approvals')) return { rows: [{ id: 'appr-1' }] };
      if (sql.includes('FROM tiktok_videos WHERE id = $1') || sql.includes('FROM tiktok_videos tv')) {
        return {
          rows: [{ id: 'vid-retry-1', workspace_id: WORKSPACE_ID, status: 'scheduled', publishing_job_id: 'job-existing-1' }],
        };
      }
      return { rows: [], rowCount: 1 };
    });

    const out = await publishOrRetryTikTokVideo({
      workspaceId: WORKSPACE_ID,
      videoId: 'vid-retry-1',
      actorUserId: ACTOR_ID,
      actorRole: 'owner',
    });

    expect(out.job_id).toBe('job-existing-1');
    expect(out.video.status).toBe('scheduled');
    expect(dbQueries.some((q) => q.sql.includes('UPDATE publishing_jobs') && q.sql.includes("status = 'scheduled'"))).toBe(true);
    expect(dbQueries.some((q) => q.sql.includes('INSERT INTO outbox_events') && q.sql.includes('DO UPDATE'))).toBe(true);
  });
});
