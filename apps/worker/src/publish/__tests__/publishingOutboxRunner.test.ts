import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { PublishingOutboxRunner } from '../PublishingOutboxRunner';
import { FacebookGroupBot } from '../FacebookGroupBot';
import { CmsPublisher, type CmsPublishRequest, type CmsPublishResult } from '../CmsPublisher';
import { computeSha256Hex } from '../gateway_recheck';

/**
 * Mock Publisher ghi nhận số lần gọi publish và hỗ trợ mô phỏng timeout / reconcile
 */
class TrackableMockPublisher extends CmsPublisher {
  channel: 'Facebook' | 'TikTok';
  behavior: 'success' | 'timeout_reconciled' | 'timeout_not_reconciled';
  publishCalls: number = 0;
  reconcileCalls: number = 0;

  constructor(
    channel: 'Facebook' | 'TikTok' = 'Facebook',
    behavior: 'success' | 'timeout_reconciled' | 'timeout_not_reconciled' = 'success'
  ) {
    super();
    this.channel = channel;
    this.behavior = behavior;
  }

  async publish(req: CmsPublishRequest): Promise<CmsPublishResult> {
    this.publishCalls++;

    if (this.behavior === 'timeout_reconciled' || this.behavior === 'timeout_not_reconciled') {
      return {
        success: false,
        errorCode: 'CMS_TIMEOUT',
        errorMessage: 'Connection to platform timed out after 30000ms',
      };
    }

    return {
      success: true,
      externalPostId: `ext_post_${this.channel.toLowerCase()}_${Date.now()}`,
      publishedUrl: `https://${this.channel.toLowerCase()}.com/post/123`,
      publishedAt: new Date(),
    };
  }

  async reconcile(idempotencyKey: string): Promise<CmsPublishResult> {
    this.reconcileCalls++;

    if (this.behavior === 'timeout_reconciled') {
      // Đối soát: Platform xác nhận bài ĐÃ được tạo thành công!
      return {
        success: true,
        externalPostId: `reconciled_post_${this.channel.toLowerCase()}_999`,
        publishedUrl: `https://${this.channel.toLowerCase()}.com/post/reconciled_999`,
        publishedAt: new Date(),
      };
    }

    // Platform xác nhận bài chưa hề được tạo
    return {
      success: false,
      errorCode: 'POST_NOT_FOUND',
      errorMessage: 'Post with key not found on platform',
    };
  }
}

/** An approved artifact as the API stores it: content_hash = sha256 of {result, evidence}. */
function approvedArtifact(text: string) {
  const result = { facebook: { text } };
  return { artifact_payload: { result }, artifact_evidence: [], content_hash: computeSha256Hex({ result, evidence: [] }) };
}

describe('CM-27: PublishingOutboxRunner (PgBoss) & TC-15', () => {
  it('1. TC-15 Idempotency: Gửi trùng cùng idempotency key chỉ ra một bài, trả cùng post_id (0 bài trùng)', async () => {
    const mockPublisher = new TrackableMockPublisher('Facebook', 'success');
    const registry = new Map<string, CmsPublisher>([['Facebook', mockPublisher]]);

    const publishedStore = new Map<string, any>();
    const executedQueries: string[] = [];

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        executedQueries.push(sql);

        // Claim event
        if (sql.includes('candidate AS')) {
          return {
            rows: [
              {
                id: 'evt_tc15_01',
                payload: { job_id: 'job_tc15_01' },
                retry_count: 1,
              },
            ],
          };
        }

        // Job query with FOR UPDATE
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [
              {
                id: 'job_tc15_01',
                workspace_id: 'ws_danang_01',
                content_id: 'pack_sontra_01',
                approval_id: 'appr_01',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: 'Khám phá bán đảo Sơn Trà tuyệt đẹp!',
                content_title: 'Sơn Trà 2026',
                artifact_id: 'art_01',
                artifact_version: 1,
                ...approvedArtifact('Khám phá bán đảo Sơn Trà tuyệt đẹp!'),
                platform_name: 'facebook',
                channel_identifier: 'page_danang',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }

        // Check existing published job for the same artifact and channel
        if (sql.includes('AND artifact_id = $2 AND channel_id = $3')) {
          const key = 'publish:ws_danang_01:pack_sontra_01:facebook:1';
          if (publishedStore.has(key)) {
            return { rows: [publishedStore.get(key)] };
          }
          return { rows: [] };
        }

        // Record published
        if (sql.includes("UPDATE publishing_jobs SET status = 'published'")) {
          const key = 'publish:ws_danang_01:pack_sontra_01:facebook:1';
          publishedStore.set(key, {
            external_post_id: params[2] || 'ext_post_first_run',
            published_at: new Date(),
          });
          return { rows: [] };
        }

        return { rows: [] };
      },
    };

    const runner = new PublishingOutboxRunner(mockPool as any, registry as any);

    // Lần 1: Xuất bản bài viết lần đầu
    const result1 = await runner.runOnce();
    assert.equal(result1, 'published');
    assert.equal(mockPublisher.publishCalls, 1);

    // Lần 2: Gửi trùng sự kiện với cùng idempotency key (publish:ws_danang_01:pack_sontra_01:facebook:1)
    const result2 = await runner.runOnce();
    assert.equal(result2, 'published');

    // Quan trọng nhất của TC-15: Không gọi publisher lần 2, không có bài trùng!
    assert.equal(mockPublisher.publishCalls, 1, 'TC-15 VIOLATION: Duplicate post created on remote platform!');
  });

  it('2. Chỉ nhận bản đã approved; chặn bản pending hoặc chưa duyệt', async () => {
    let failedEventRecorded = false;
    let failedReason = '';

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) {
          return {
            rows: [{ id: 'evt_unapproved_01', payload: { job_id: 'job_unapproved_01' }, retry_count: 1 }],
          };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [
              {
                id: 'job_unapproved_01',
                workspace_id: 'ws_danang_01',
                content_id: 'pack_02',
                approval_id: null, // Chưa có approval!
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: 'Bản nháp chưa duyệt',
                content_title: 'Draft',
                artifact_id: 'art_02',
                artifact_version: 1,
                content_hash: 'b'.repeat(64),
                artifact_payload: {},
                platform_name: 'facebook',
                channel_identifier: 'page_1',
                utm_url: null,
                approval_status: 'pending', // Trạng thái pending!
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes("UPDATE publishing_jobs SET status = 'failed'")) {
          failedEventRecorded = true;
          failedReason = params[1];
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const mockPublisher = new TrackableMockPublisher('Facebook');
    const runner = new PublishingOutboxRunner(mockPool as any, new Map([['Facebook', mockPublisher]]) as any);

    const outcome = await runner.runOnce();
    assert.equal(outcome, 'failed');
    assert.equal(mockPublisher.publishCalls, 0, 'CẤM xuất bản khi bài chưa được duyệt!');
    assert.equal(failedEventRecorded, true);
    assert.match(failedReason, /APPROVAL_NOT_APPROVED/);
  });

  it('3. Mô phỏng Timeout: Khi timeout phải gọi bước đối soát (reconcile); phát hiện bài ĐÃ lên -> không retry, trả cùng post_id', async () => {
    // Publisher mô phỏng mạng bị timeout lúc gọi, nhưng platform thực tế đã nhận bài
    const timeoutPublisher = new TrackableMockPublisher('Facebook', 'timeout_reconciled');
    const registry = new Map<string, CmsPublisher>([['Facebook', timeoutPublisher]]);

    let recordedExternalPostId = '';

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_timeout_01', payload: { job_id: 'job_timeout_01' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [
              {
                id: 'job_timeout_01',
                workspace_id: 'ws_danang_01',
                content_id: 'pack_timeout_01',
                approval_id: 'appr_01',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: 'Test timeout & reconcile',
                content_title: 'Timeout Test',
                artifact_id: 'art_01',
                artifact_version: 1,
                ...approvedArtifact('Test timeout & reconcile'),
                platform_name: 'facebook',
                channel_identifier: 'page_1',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes("UPDATE publishing_jobs SET status = 'published'")) {
          recordedExternalPostId = params[2];
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const runner = new PublishingOutboxRunner(mockPool as any, registry as any);
    const result = await runner.runOnce();

    assert.equal(result, 'published');
    assert.equal(timeoutPublisher.publishCalls, 1);
    assert.equal(timeoutPublisher.reconcileCalls, 1, 'Bắt buộc phải gọi reconcile khi gặp timeout!');
    assert.equal(recordedExternalPostId, 'reconciled_post_facebook_999');
  });

  it('4. Mô phỏng Timeout: Đối soát xác nhận bài CHƯA lên -> Thử lại theo Exponential Backoff (deferred)', async () => {
    // Publisher timeout và đối soát xác nhận bài chưa lên
    const timeoutPublisher = new TrackableMockPublisher('Facebook', 'timeout_not_reconciled');
    const registry = new Map<string, CmsPublisher>([['Facebook', timeoutPublisher]]);

    let retryScheduled = false;

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_retry_01', payload: { job_id: 'job_retry_01' }, retry_count: 2 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [
              {
                id: 'job_retry_01',
                workspace_id: 'ws_danang_01',
                content_id: 'pack_retry_01',
                approval_id: 'appr_01',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: 'Test exponential backoff',
                content_title: 'Retry Test',
                artifact_id: 'art_01',
                artifact_version: 1,
                ...approvedArtifact('Test exponential backoff'),
                platform_name: 'facebook',
                channel_identifier: 'page_1',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes('RETRY_EXPONENTIAL_BACKOFF') || params.some((p) => String(p).includes('RETRY_EXPONENTIAL_BACKOFF'))) {
          retryScheduled = true;
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const runner = new PublishingOutboxRunner(mockPool as any, registry as any);
    const result = await runner.runOnce();

    assert.equal(result, 'deferred');
    assert.equal(timeoutPublisher.publishCalls, 1);
    assert.equal(timeoutPublisher.reconcileCalls, 1);
    assert.equal(retryScheduled, true, 'Phải lập lịch retry theo Exponential Backoff!');
  });

  it('4b. Manual fallback (Meta chặn quyền) không được ghi là đã đăng', async () => {
    const fallbackPublisher = new TrackableMockPublisher('Facebook', 'success');
    fallbackPublisher.publish = async () => ({
      success: true,
      isManualFallback: true,
      externalPostId: 'manual_pack_facebook_pack_fb_01',
      errorCode: 'FACEBOOK_PERMISSION_DENIED',
      errorMessage: 'API access blocked. Fallback to Manual Pack generated.',
    });
    const registry = new Map<string, CmsPublisher>([['Facebook', fallbackPublisher]]);
    const updates: { sql: string; params: any[] }[] = [];

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) return { rows: [{ id: 'evt_fb_01', payload: { job_id: 'job_fb_01' }, retry_count: 1 }] };
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [{
              id: 'job_fb_01', workspace_id: 'ws_danang_01', content_id: 'pack_fb_01', approval_id: 'appr_01',
              scheduled_for: new Date(Date.now() - 1000).toISOString(), status: 'scheduled', mode: 'automated',
              body_markdown: 'Meta blocked', content_title: 'Blocked', artifact_id: 'art_01', artifact_version: 1,
              ...approvedArtifact('Meta blocked'),
              platform_name: 'facebook', channel_identifier: 'page_1', utm_url: null, approval_status: 'approved',
              external_post_id: null,
            }],
          };
        }
        if (sql.includes('UPDATE')) updates.push({ sql, params });
        return { rows: [] };
      },
    };

    const result = await new PublishingOutboxRunner(mockPool as any, registry as any).runOnce();

    assert.equal(result, 'failed');
    assert.ok(!updates.some((u) => u.sql.includes("status = 'published', published_at = COALESCE")), 'Không được đánh dấu published');
    const failed = updates.find((u) => u.sql.includes("SET status = 'failed'") && u.params[0] === 'job_fb_01');
    assert.ok(failed && String(failed.params[1]).includes('FACEBOOK_PERMISSION_DENIED'));
  });

  it('5. Hai Worker chạy song song cùng lúc: SKIP LOCKED chia đều công việc và không trùng lặp bài đăng', async () => {
    const publisher = new TrackableMockPublisher('TikTok', 'success');
    const registry = new Map<string, CmsPublisher>([['TikTok', publisher]]);

    // Mô phỏng 2 event độc lập trong hàng đợi
    const pendingEvents = [
      { id: 'evt_parallel_A', payload: { job_id: 'job_A' }, retry_count: 1 },
      { id: 'evt_parallel_B', payload: { job_id: 'job_B' }, retry_count: 1 },
    ];

    const claimedIds = new Set<string>();

    const makeMockPoolForWorker = (workerName: string) => ({
      query: async (sql: string, params: any[] = []) => {
        // Claim SKIP LOCKED: Worker chỉ lấy event chưa bị worker khác khóa
        if (sql.includes('candidate AS')) {
          const available = pendingEvents.find((e) => !claimedIds.has(e.id));
          if (available) {
            claimedIds.add(available.id);
            return { rows: [available] };
          }
          return { rows: [] };
        }

        if (sql.includes('FROM publishing_jobs j')) {
          const jobId = params[0];
          return {
            rows: [
              {
                id: jobId,
                workspace_id: 'ws_danang_01',
                content_id: `pack_${jobId}`,
                approval_id: 'appr_01',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: `Nội dung từ ${jobId}`,
                content_title: `Title ${jobId}`,
                artifact_id: `art_${jobId}`,
                artifact_version: 1,
                ...approvedArtifact(`Nội dung từ ${jobId}`),
                platform_name: 'tiktok',
                channel_identifier: '@tripc',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }

        return { rows: [] };
      },
    });

    const worker1 = new PublishingOutboxRunner(makeMockPoolForWorker('Worker_1') as any, registry as any);
    const worker2 = new PublishingOutboxRunner(makeMockPoolForWorker('Worker_2') as any, registry as any);

    // Chạy đồng thời cả 2 worker
    const [result1, result2] = await Promise.all([worker1.runOnce(), worker2.runOnce()]);

    assert.equal(result1, 'published');
    assert.equal(result2, 'published');
    assert.equal(claimedIds.size, 2, '2 Worker phải xử lý 2 event khác nhau nhờ SKIP LOCKED');
    assert.equal(publisher.publishCalls, 2, 'Mỗi job chỉ được xuất bản đúng 1 lần duy nhất');
  });

  it('6. Khi community_hub_settings.publish_target = "group", Outbox chặn job Fanpage với PUBLISH_TARGET_GROUP_ONLY', async () => {
    let publishCalled = 0;
    const mockFbPublisher = new TrackableMockPublisher('Facebook', 'success');
    mockFbPublisher.publish = async () => {
      publishCalled++;
      return { success: true };
    };
    let failedReason = '';

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_guard_1', payload: { job_id: 'job_guard_1' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [
              {
                id: 'job_guard_1',
                workspace_id: 'ws_1',
                content_id: 'c_1',
                approval_id: 'appr_1',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'live',
                body_markdown: 'Bài đăng test',
                content_title: 'Test Group Guard',
                artifact_id: 'art_1',
                artifact_version: 1,
                ...approvedArtifact('Bài đăng test'),
                platform_name: 'facebook',
                channel_identifier: 'page_1',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes('SELECT publish_target FROM community_hub_settings')) {
          return { rows: [{ publish_target: 'group' }] };
        }
        if (sql.includes("UPDATE publishing_jobs SET status = 'failed'")) {
          failedReason = String(params[1] ?? '');
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const outcome = await new PublishingOutboxRunner(
      mockPool as any,
      new Map([['Facebook', mockFbPublisher]]) as any,
    ).runOnce();

    assert.equal(outcome, 'failed');
    assert.equal(publishCalled, 0, 'KHÔNG được gọi FacebookPagePublisher khi workspace ở chế độ Group-only');
    assert.match(failedReason, /PUBLISH_TARGET_GROUP_ONLY/);
  });

  it('7. Job facebook_group gửi payload.result.facebook.text qua FacebookGroup và đồng bộ community_group_posts', async () => {
    let capturedBody = '';
    let groupPostSynced = false;
    const mockGroupPublisher = {
      channel: 'FacebookGroup' as const,
      async publish(req: CmsPublishRequest): Promise<CmsPublishResult> {
        capturedBody = req.bodyMarkdown;
        return {
          success: true,
          externalPostId: '9988776655',
          publishedUrl: 'https://www.facebook.com/groups/1134282109069209/posts/9988776655',
          publishedAt: new Date(),
        };
      },
      async reconcile(): Promise<CmsPublishResult> {
        return { success: false };
      },
    };

    const mockPool = {
      query: async (sql: string) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_grp_1', payload: { job_id: 'job_grp_1' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [
              {
                id: 'job_grp_1',
                workspace_id: 'ws_1',
                content_id: 'c_grp_1',
                approval_id: 'appr_grp_1',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'live',
                body_markdown: null,
                content_title: 'Group Post Title',
                artifact_id: 'art_grp_1',
                artifact_version: 1,
                ...approvedArtifact('Nội dung dành riêng cho Facebook Group'),
                platform_name: 'facebook_group',
                channel_identifier: '1134282109069209',
                utm_url: 'https://www.facebook.com/groups/1134282109069209',
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO community_group_posts')) {
          groupPostSynced = true;
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const outcome = await new PublishingOutboxRunner(
      mockPool as any,
      new Map([['FacebookGroup', mockGroupPublisher]]) as any,
    ).runOnce();

    assert.equal(outcome, 'published');
    assert.equal(capturedBody, 'Nội dung dành riêng cho Facebook Group');
    assert.equal(groupPostSynced, true);
  });

  it('9. Lấy đúng URL và cờ AI từ media_assets theo content_hash đã khóa lúc duyệt khi xuất bản', async () => {
    const lockedHash = '1234567890abcdef'.repeat(4);
    let capturedReq: CmsPublishRequest | undefined;
    const mockPublisher: CmsPublisher = {
      channel: 'Facebook',
      async publish(req: CmsPublishRequest): Promise<CmsPublishResult> {
        capturedReq = req;
        return {
          success: true,
          externalPostId: 'fb_post_with_asset_100',
          publishedUrl: 'https://facebook.com/posts/100',
          publishedAt: new Date(),
        };
      },
      async reconcile(): Promise<CmsPublishResult> {
        return { success: false };
      },
    };

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_asset_01', payload: { job_id: 'job_asset_01' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          const result = {
            facebook: { text: 'Khám phá căn hộ Studio view biển Đà Nẵng' },
            generated_image: {
              url: 'http://localhost:3000/uploads/generated/studio_preview.webp',
              content_hash: lockedHash,
              model_name: 'Juggernaut XL v9',
              is_ai_generated: true,
            },
          };
          return {
            rows: [
              {
                id: 'job_asset_01',
                workspace_id: 'ws_danang_01',
                content_id: 'pack_studio_01',
                approval_id: 'appr_01',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: 'Khám phá căn hộ Studio view biển Đà Nẵng',
                content_title: 'Studio TripC 2026',
                artifact_id: 'art_studio_01',
                artifact_version: 1,
                artifact_payload: { result, image_content_hash: lockedHash },
                artifact_evidence: [],
                content_hash: computeSha256Hex({ result, evidence: [] }),
                platform_name: 'facebook',
                channel_identifier: 'page_danang',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes('FROM media_assets')) {
          return {
            rows: [
              {
                id: 'media_asset_101',
                workspace_id: 'ws_danang_01',
                content_hash: lockedHash,
                url: 'https://cdn.tripc.vn/uploads/generated/studio_final_canonical.webp',
                storage_key: 'generated/studio_final_canonical.webp',
                is_ai_generated: true,
                source_type: 'ai_generated',
                status: 'approved',
                alt_text: '[Ảnh tạo bởi AI] Căn hộ Studio view biển',
              },
            ],
          };
        }
        if (sql.includes("UPDATE publishing_jobs SET status = 'published'")) {
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const outcome = await new PublishingOutboxRunner(
      mockPool as any,
      new Map([['Facebook', mockPublisher]]) as any
    ).runOnce();

    assert.equal(outcome, 'published');
    assert.ok(capturedReq);
    assert.equal((capturedReq as CmsPublishRequest).mediaUrl, 'https://cdn.tripc.vn/uploads/generated/studio_final_canonical.webp');
    assert.equal((capturedReq as CmsPublishRequest).imageContentHash, lockedHash);
    assert.equal((capturedReq as CmsPublishRequest).isAiGenerated, true);
    assert.equal((capturedReq as CmsPublishRequest).requiresImage, true);
  });

  it('10. Chặn xuất bản và báo lỗi MISSING_MEDIA_ASSET khi bài viết yêu cầu ảnh nhưng không có trong media_assets', async () => {
    const missingHash = 'deadbeef'.repeat(8);
    let failReason = '';
    let failedStatus = '';

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_missing_asset', payload: { job_id: 'job_missing_asset' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          const result = {
            facebook: { text: 'Mô tả phòng thực tế nhưng kho asset thiếu ảnh' },
            generated_image: {
              url: 'http://localhost:3000/uploads/generated/missing.webp',
              content_hash: missingHash,
            },
          };
          return {
            rows: [
              {
                id: 'job_missing_asset',
                workspace_id: 'ws_danang_01',
                content_id: 'pack_missing_01',
                approval_id: 'appr_02',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: 'Mô tả phòng thực tế nhưng kho asset thiếu ảnh',
                content_title: 'Missing Image Post',
                artifact_id: 'art_missing_01',
                artifact_version: 1,
                artifact_payload: { result, image_content_hash: missingHash },
                artifact_evidence: [],
                content_hash: computeSha256Hex({ result, evidence: [] }),
                platform_name: 'facebook',
                channel_identifier: 'page_danang',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes('FROM media_assets')) {
          // Trả về rỗng: không tìm thấy asset với hash đã khóa lúc duyệt
          return { rows: [] };
        }
        if (sql.includes("UPDATE publishing_jobs SET status = 'failed'")) {
          failedStatus = 'failed';
          failReason = params[1] || '';
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const outcome = await new PublishingOutboxRunner(mockPool as any).runOnce();

    assert.equal(outcome, 'failed');
    assert.equal(failedStatus, 'failed');
    assert.ok(failReason.includes('MISSING_MEDIA_ASSET'));
  });

  it('11. Chặn xuất bản và báo lỗi MEDIA_ASSET_FILE_NOT_FOUND khi file cục bộ của media_assets bị mất trên đĩa', async () => {
    const existingHash = '5555aaaa'.repeat(8);
    let failReason = '';
    let failedStatus = '';

    const mockPool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_file_lost', payload: { job_id: 'job_file_lost' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          const result = {
            facebook: { text: 'Căn hộ Studio có file bị xóa mất' },
            generated_image: {
              url: 'http://localhost:3000/uploads/generated/non_existent_file_on_disk.webp',
              content_hash: existingHash,
            },
          };
          return {
            rows: [
              {
                id: 'job_file_lost',
                workspace_id: 'ws_danang_01',
                content_id: 'pack_file_lost',
                approval_id: 'appr_03',
                scheduled_for: new Date(Date.now() - 1000).toISOString(),
                status: 'scheduled',
                mode: 'automated',
                body_markdown: 'Căn hộ Studio có file bị xóa mất',
                content_title: 'Lost File Post',
                artifact_id: 'art_file_lost',
                artifact_version: 1,
                artifact_payload: { result, image_content_hash: existingHash },
                artifact_evidence: [],
                content_hash: computeSha256Hex({ result, evidence: [] }),
                platform_name: 'facebook',
                channel_identifier: 'page_danang',
                utm_url: null,
                approval_status: 'approved',
                external_post_id: null,
              },
            ],
          };
        }
        if (sql.includes('FROM media_assets')) {
          // Trả về bản ghi có storage_key nhưng file cục bộ này hoàn toàn không tồn tại
          return {
            rows: [
              {
                id: 'media_asset_non_existent',
                workspace_id: 'ws_danang_01',
                content_hash: existingHash,
                url: 'http://localhost:3000/uploads/generated/definitely_not_on_disk_9999.webp',
                storage_key: 'generated/definitely_not_on_disk_9999.webp',
                is_ai_generated: true,
                source_type: 'ai_generated',
                status: 'approved',
                alt_text: 'Ảnh không có trên đĩa',
              },
            ],
          };
        }
        if (sql.includes("UPDATE publishing_jobs SET status = 'failed'")) {
          failedStatus = 'failed';
          failReason = params[1] || '';
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const outcome = await new PublishingOutboxRunner(mockPool as any).runOnce();

    assert.equal(outcome, 'failed');
    assert.equal(failedStatus, 'failed');
    assert.ok(failReason.includes('MEDIA_ASSET_FILE_NOT_FOUND'));
  });

  it('12. Sau khi bài Facebook lên, xếp hàng đúng một Reel cho video của chủ đề (nguồn đầu tiên bài trích dẫn)', async () => {
    const publisher = new TrackableMockPublisher('Facebook', 'success');
    const inserts: any[][] = [];
    const result = { facebook: { text: 'eSIM tips', hook: 'Need internet in Vietnam?' } };
    const evidence = [{ source_id: 'src-esim', chunk_id: 'c1' }];
    const pool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.includes('candidate AS')) return { rows: [{ id: 'evt_reel', payload: { job_id: 'job_reel' }, retry_count: 1 }] };
        if (sql.includes('FROM publishing_jobs j')) return { rows: [{
          id: 'job_reel', workspace_id: 'ws_1', content_id: 'content_1', approval_id: 'appr_1',
          scheduled_for: new Date(Date.now() - 1000).toISOString(), status: 'scheduled', mode: 'automated',
          body_markdown: 'eSIM tips', content_title: 'eSIM at the airport', artifact_id: 'art_1', artifact_version: 1,
          artifact_payload: { result }, artifact_evidence: evidence, content_hash: computeSha256Hex({ result, evidence }),
          platform_name: 'facebook', channel_identifier: 'page', utm_url: null, approval_status: 'approved', external_post_id: null }] };
        if (sql.includes("'publishing.reel'")) inserts.push(params);
        return { rows: [] };
      },
    };
    const runner = new PublishingOutboxRunner(pool as any, new Map([['Facebook', publisher]]) as any);
    assert.equal(await runner.runOnce(), 'published');
    assert.equal(inserts.length, 1);
    assert.equal(inserts[0][1], 'reel:job_reel');
    const payload = JSON.parse(inserts[0][2]);
    assert.equal(payload.source_id, 'src-esim');
    assert.ok(payload.description.startsWith('Need internet in Vietnam?'));
  });

  it('13. Job facebook_group thay link group cũ trong CTA bằng utm_url group mới mà không làm hỏng content_hash', async () => {
    let capturedBody = '';
    let capturedLinkUrl = '';
    const mockGroupPublisher = {
      channel: 'FacebookGroup' as const,
      async publish(req: CmsPublishRequest): Promise<CmsPublishResult> {
        capturedBody = req.bodyMarkdown;
        capturedLinkUrl = req.linkUrl ?? '';
        return {
          success: true,
          externalPostId: '9988776699',
          publishedUrl: 'https://www.facebook.com/groups/2204215513811022/posts/9988776699',
          publishedAt: new Date(),
        };
      },
      async reconcile(): Promise<CmsPublishResult> {
        return { success: false };
      },
    };
    const result = { facebook: { text: 'Mời tham gia: https://www.facebook.com/groups/1134282109069209' } };
    const evidence = [{ source_id: 'src-group-switch', chunk_id: 'c1' }];
    const mockPool = {
      query: async (sql: string) => {
        if (sql.includes('candidate AS')) return { rows: [{ id: 'evt_sw', payload: { job_id: 'job_sw' }, retry_count: 1 }] };
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [{
              id: 'job_sw',
              workspace_id: 'ws_1',
              content_id: 'c_sw',
              approval_id: 'appr_sw',
              scheduled_for: new Date(Date.now() - 1000).toISOString(),
              status: 'scheduled',
              mode: 'live',
              body_markdown: 'Mời tham gia: https://www.facebook.com/groups/1134282109069209',
              content_title: 'New Group Post',
              artifact_id: 'art_sw',
              artifact_version: 1,
              artifact_payload: { result },
              artifact_evidence: evidence,
              content_hash: computeSha256Hex({ result, evidence }),
              platform_name: 'facebook_group',
              channel_identifier: 'https://www.facebook.com/groups/2204215513811022',
              utm_url: 'https://www.facebook.com/groups/2204215513811022',
              approval_status: 'approved',
              external_post_id: null,
            }],
          };
        }
        return { rows: [] };
      },
    };

    const outcome = await new PublishingOutboxRunner(
      mockPool as any,
      new Map([['FacebookGroup', mockGroupPublisher]]) as any,
    ).runOnce();

    assert.equal(outcome, 'published');
    assert.equal(capturedLinkUrl, 'https://www.facebook.com/groups/2204215513811022');
    assert.equal(capturedBody, 'Mời tham gia: https://www.facebook.com/groups/2204215513811022');
  });

  it('14. Không bao giờ gắn tiêu đề rác "content" vào bài đăng Facebook Group', async () => {
    const built = FacebookGroupBot.buildPostText({
      title: 'content',
      body: 'Planning a trip to Vietnam? Staying connected is easier than ever with an eSIM!',
    });
    assert.equal(built.includes('[CẨM NANG CỘNG ĐỒNG] content'), false);
    assert.equal(built.startsWith('Planning a trip to Vietnam?'), true);

    let capturedTitle = '';
    const mockGroupPublisher: CmsPublisher = {
      channel: 'FacebookGroup',
      async publish(req: CmsPublishRequest): Promise<CmsPublishResult> {
        capturedTitle = req.metaTitle ?? '';
        return {
          success: true,
          externalPostId: 'https://www.facebook.com/groups/2204215513811022/posts/888',
          publishedUrl: 'https://www.facebook.com/groups/2204215513811022/posts/888',
          publishedAt: new Date(),
        };
      },
      async reconcile(): Promise<CmsPublishResult> {
        return { success: false };
      },
    };

    const result = { facebook: { text: 'An eSIM is a digital SIM for Vietnam travel.' } };
    const evidence = [{ source_id: 'src_esim_1', quote: 'eSIM guide' }];
    const mockPool = {
      query: async (sql: string) => {
        if (sql.includes('candidate AS')) {
          return { rows: [{ id: 'evt_gen_1', payload: { job_id: 'job_gen_1' }, retry_count: 1 }] };
        }
        if (sql.includes('FROM publishing_jobs j')) {
          return {
            rows: [{
              id: 'job_gen_1',
              workspace_id: 'ws_1',
              content_id: 'c_gen_1',
              approval_id: 'appr_gen_1',
              scheduled_for: new Date(Date.now() - 1000).toISOString(),
              status: 'scheduled',
              mode: 'live',
              body_markdown: 'An eSIM is a digital SIM for Vietnam travel.',
              content_title: 'content',
              artifact_id: 'art_gen_1',
              artifact_version: 1,
              artifact_payload: { result },
              artifact_evidence: evidence,
              content_hash: computeSha256Hex({ result, evidence }),
              platform_name: 'facebook_group',
              channel_identifier: 'https://www.facebook.com/groups/2204215513811022',
              utm_url: 'https://www.facebook.com/groups/2204215513811022',
              approval_status: 'approved',
              external_post_id: null,
            }],
          };
        }
        if (sql.includes('SELECT title FROM sources')) {
          return { rows: [{ title: 'eSIM or Local SIM in Vietnam: Which Should You Buy? (tripc.ai)' }] };
        }
        return { rows: [] };
      },
    };

    const outcome = await new PublishingOutboxRunner(
      mockPool as any,
      new Map([['FacebookGroup', mockGroupPublisher]]) as any,
    ).runOnce();

    assert.equal(outcome, 'published');
    assert.equal(capturedTitle, 'eSIM or Local SIM in Vietnam: Which Should You Buy?');
  });
});
