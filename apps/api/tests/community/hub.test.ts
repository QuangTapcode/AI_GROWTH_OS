import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Pool } from 'pg';
import {
  CommunityHubService,
  classifyMemberInterests,
  classifyVietnamCalendarWeek,
  getAllDistinctDiscussionAssets,
  getAllDistinctTopicAssets,
  getDiscussionImageAssets,
  getTopicImageAssets,
  matchAssetForTopic,
  normalizePublishTarget,
  sanitizeFbAdminName,
} from '../../src/modules/community/hub';
import {
  resolveDefaultFacebookGroupUrl,
  sanitizeFacebookGroupUrl,
} from '../../src/modules/community/groupUrl';

const WORKSPACE_ID = '10000000-0000-4000-8000-000000000001';
const ACTOR_ID = '11111111-1111-4000-8000-000000000001';
const GROUP_CHANNEL_ID = 'c2000000-0000-4000-8000-000000000002';
const FANPAGE_CHANNEL_ID = 'c1000000-0000-4000-8000-000000000002';
const SOURCE_ID = 's1000000-0000-4000-8000-000000000001';
const SNAPSHOT_ID = 'k1000000-0000-4000-8000-000000000001';

describe('CommunityHubService (Group-first publishing & honest state separation)', () => {
  const originalSessionFile = process.env.FB_SESSION_FILE;
  const originalCookie = process.env.FB_ADMIN_COOKIE;
  const originalPageToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;

  beforeEach(() => {
    delete process.env.FB_ADMIN_COOKIE;
    delete process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
    process.env.FB_SESSION_FILE = path.join(os.tmpdir(), 'vitest-no-fb-session.json');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalSessionFile === undefined) delete process.env.FB_SESSION_FILE;
    else process.env.FB_SESSION_FILE = originalSessionFile;
    if (originalCookie === undefined) delete process.env.FB_ADMIN_COOKIE;
    else process.env.FB_ADMIN_COOKIE = originalCookie;
    if (originalPageToken === undefined) delete process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
    else process.env.FACEBOOK_PAGE_ACCESS_TOKEN = originalPageToken;
  });

  it('normalizePublishTarget defaults unknown/empty values to group and accepts fanpage/both', () => {
    expect(normalizePublishTarget(undefined)).toBe('group');
    expect(normalizePublishTarget(null)).toBe('group');
    expect(normalizePublishTarget('invalid')).toBe('group');
    expect(normalizePublishTarget('group')).toBe('group');
    expect(normalizePublishTarget('fanpage')).toBe('fanpage');
    expect(normalizePublishTarget('both')).toBe('both');
  });

  it('getCommunitySettings initializes new workspaces with publish_target = "group"', async () => {
    const calls: { sql: string; params?: unknown[] }[] = [];
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params });
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return { rows: [] };
      }
      return { rows: [] };
    });

    const pool = { query, connect: vi.fn() } as unknown as Pool;
    const service = new CommunityHubService(pool);
    const settings = await service.getCommunitySettings(WORKSPACE_ID);

    expect(settings.publish_target).toBe('group');
    expect(settings.group_url).toBe('https://www.facebook.com/groups/2204215513811022');
    expect(
      calls.some((c) => c.sql.includes('INSERT INTO community_hub_settings') && c.sql.includes("'group'")),
    ).toBe(true);
  });

  it('migrateScheduledJobsToGroupChannel moves Fanpage scheduled jobs onto facebook_group and cancels duplicates', async () => {
    const calls: { sql: string; params?: unknown[] }[] = [];
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params });
      if (sql.includes("platform_name = 'facebook_group'")) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
            },
          ],
        };
      }
      if (sql.includes('UPDATE publishing_jobs j') && sql.includes('SET channel_id = $2')) {
        return { rows: [{ id: 'job-moved-1' }, { id: 'job-moved-2' }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const pool = { query, connect: vi.fn() } as unknown as Pool;
    const service = new CommunityHubService(pool);
    const movedCount = await service.migrateScheduledJobsToGroupChannel(
      WORKSPACE_ID,
      'https://www.facebook.com/groups/1134282109069209',
      'Cộng đồng Du lịch & Sống tại Việt Nam',
    );

    expect(movedCount).toBe(2);
    expect(
      calls.some(
        (c) =>
          c.sql.includes('UPDATE outbox_events') &&
          c.params?.[1] === GROUP_CHANNEL_ID &&
          c.params?.[2] === 'publish:job-moved-1',
      ),
    ).toBe(true);
    expect(
      calls.some(
        (c) => c.sql.includes("SET status = 'cancelled'") && c.sql.includes("ch.platform_name = 'facebook'"),
      ),
    ).toBe(true);
  });

  it('immediate publishFreshPlaybookPost fails closed when Group session is missing and never creates a Fanpage fallback job', async () => {
    const origExistsSync = fs.existsSync;
    vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
      if (String(p).endsWith('.fb-session.json')) return false;
      return origExistsSync(p);
    });

    const recordedQueries: { sql: string; params?: unknown[] }[] = [];

    const handleQuery = async (sql: string, params?: unknown[]) => {
      recordedQueries.push({ sql, params });

      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng du lịch Việt Nam',
              group_member_count: 10,
              week1_target: 5,
              week2_target: 50,
              week3_target: 150,
              week4_target: 300,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes("platform_name = 'facebook_group'")) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
            },
          ],
        };
      }
      if (sql.includes('SELECT count(*)::int AS n FROM community_hub_discussions')) {
        return { rows: [{ n: 4 }] };
      }
      if (sql.includes('FROM community_hub_discussions') && sql.includes('LIKE')) {
        return { rows: [{ n: 0 }] };
      }
      if (sql.includes('SELECT id, image_url FROM community_hub_discussions')) {
        return { rows: [] };
      }
      if (sql.includes("WHERE workspace_id = $1 AND role = 'content'")) {
        return { rows: [] };
      }
      if (sql.includes('FROM sources') && sql.includes("https://tripc.ai/blog/%")) {
        return {
          rows: [
            {
              id: SOURCE_ID,
              title: 'Apartment Viewing Checklist in Vietnam',
              source_url: 'https://tripc.ai/blog/apartment-viewing-checklist-vietnam',
              version: 1,
              license: 'TripC',
              attribution: 'TripC',
            },
          ],
        };
      }
      if (sql.includes('SELECT snapshot_id FROM knowledge_contexts')) {
        return { rows: [{ snapshot_id: SNAPSHOT_ID }] };
      }
      if (sql.includes('FROM source_chunks')) {
        return {
          rows: [
            {
              id: 'chunk-1',
              text_content: 'Check mobile signal and water pressure during daytime apartment viewing.',
              citation_locator: 'p1',
            },
          ],
        };
      }
      if (sql.includes('FROM contents c') && sql.includes("c.type = 'blog_post'")) {
        // Pretend Website blog post & approved content artifact already exist (no duplicate `-2` web post)
        return {
          rows: [
            {
              content_id: 'blog-existing-1',
              slug: 'apartment-viewing-checklist-vietnam',
              artifact_id: 'seo-existing-1',
            },
          ],
        };
      }
      if (sql.includes("a.role = 'content'") && sql.includes("ap.status = 'approved'")) {
        return {
          rows: [
            {
              artifact_id: 'content-existing-1',
              content_hash: 'hash-existing-1',
              approval_id: 'approval-existing-1',
              payload: {
                result: {
                  facebook: { text: 'Checklist thuê căn hộ tại Việt Nam' },
                  image_assets: [{ url: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267' }],
                  alt_text: 'Unsplash Apartment',
                },
              },
            },
          ],
        };
      }
      if (sql.includes("c.type = 'social_post'") || sql.includes("type = 'social_post'")) {
        return { rows: [{ id: 'social-existing-1' }] };
      }
      if (sql.includes('INSERT INTO publishing_jobs')) {
        return { rows: [{ id: 'group-job-1' }] };
      }
      return { rows: [], rowCount: 0 };
    };

    const client = { query: vi.fn(handleQuery), release: vi.fn() };
    const pool = {
      query: vi.fn(handleQuery),
      connect: vi.fn(async () => client),
    } as unknown as Pool;

    const service = new CommunityHubService(pool);
    const res = await service.publishFreshPlaybookPost(WORKSPACE_ID, ACTOR_ID, { source_id: SOURCE_ID });

    expect(res.status).toBe('group_session_required');
    expect((res as { error_code?: string }).error_code).toBe('FACEBOOK_GROUP_SESSION_MISSING');
    expect(res.website_slug).toBe('apartment-viewing-checklist-vietnam');
    expect(res.publishing_job_id).toBe('group-job-1');

    // Never queries/inserts a Fanpage ('facebook') channel job when publish_target === 'group'
    expect(
      recordedQueries.some(
        (q) => q.sql.includes("platform_name = 'facebook'") && q.sql.includes('SELECT id FROM channels'),
      ),
    ).toBe(false);
    // Inserts the publishing_jobs row onto the Group channel with 'publishing' before failing it closed
    expect(
      recordedQueries.some(
        (q) =>
          q.sql.includes('INSERT INTO publishing_jobs') &&
          q.params?.[1] === GROUP_CHANNEL_ID &&
          q.params?.[3] === 'publishing',
      ),
    ).toBe(true);
    // Marks the Group job and outbox_event as failed with FACEBOOK_GROUP_SESSION_MISSING
    expect(
      recordedQueries.some(
        (q) =>
          q.sql.includes("UPDATE publishing_jobs SET status = 'failed'") &&
          typeof q.params?.[1] === 'string' &&
          q.params[1].includes('FACEBOOK_GROUP_SESSION_MISSING'),
      ),
    ).toBe(true);
  });

  it('getHubData separates Group publishing state from historical Fanpage-only posts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 404,
        url: 'https://www.facebook.com/login',
        text: async () => '',
        json: async () => ({}),
      })) as unknown as typeof fetch,
    );

    const origExistsSync = fs.existsSync;
    vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
      if (String(p).endsWith('.fb-session.json')) return false;
      return origExistsSync(p);
    });

    const publishedAt = new Date('2026-11-06T07:52:00.000Z');
    const scheduledGroupAt = new Date('2026-11-10T02:00:00.000Z');

    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 10,
              week1_target: 5,
              week2_target: 50,
              week3_target: 150,
              week4_target: 300,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes("platform_name = 'facebook_group'")) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
            },
          ],
        };
      }
      if (sql.includes('SELECT count(*)::int AS n FROM community_hub_discussions')) {
        return { rows: [{ n: 1 }] };
      }
      if (sql.includes('FROM community_hub_discussions') && sql.includes('LIKE')) {
        return { rows: [{ n: 0 }] };
      }
      if (sql.includes('FROM sources') && sql.includes("https://tripc.ai/blog/%")) {
        return {
          rows: [
            {
              id: SOURCE_ID,
              title: 'Apartment Viewing Checklist in Vietnam',
              source_url: 'https://tripc.ai/blog/apartment-viewing-checklist-vietnam',
              version: 1,
            },
          ],
        };
      }
      if (sql.includes('FROM community_hub_members')) {
        return { rows: [] };
      }
      if (sql.includes('FROM community_hub_discussions') && sql.includes('ORDER BY created_at DESC')) {
        return { rows: [] };
      }
      if (sql.includes("ch.platform_name IN ('facebook_group', 'facebook')") && sql.includes("j.status IN ('published'")) {
        return {
          rows: [
            {
              source_id: SOURCE_ID,
              status: 'published',
              scheduled_for: publishedAt,
              platform_name: 'facebook',
            },
          ],
        };
      }
      if (sql.includes("j.status = 'published'") && sql.includes("ch.platform_name IN ('facebook_group', 'facebook')")) {
        // Published ONLY on legacy Fanpage, NOT in Group
        return {
          rows: [
            {
              job_id: FANPAGE_CHANNEL_ID,
              external_post_id: '1381196421750749_1220987777',
              published_at: publishedAt,
              platform_name: 'facebook',
              utm_url: null,
              source_id: SOURCE_ID,
              img_url: null,
            },
          ],
        };
      }
      if (sql.includes("j.status IN ('scheduled', 'publishing', 'failed')")) {
        // Active scheduled job waiting for Facebook Group
        return {
          rows: [
            {
              job_id: 'group-sched-1',
              scheduled_for: scheduledGroupAt,
              status: 'scheduled',
              error_message: null,
              platform_name: 'facebook_group',
              utm_url: 'https://www.facebook.com/groups/1134282109069209',
              source_id: SOURCE_ID,
              img_url: null,
            },
          ],
        };
      }
      if (sql.includes('FROM community_group_posts')) {
        return { rows: [] };
      }
      if (sql.includes('FROM contents c') && sql.includes("c.type = 'blog_post'")) {
        return {
          rows: [
            {
              id: 'blog-1',
              title: 'Apartment Viewing Checklist in Vietnam',
              slug: 'apartment-viewing-checklist-vietnam',
              published_at: publishedAt,
              artifact_id: 'seo-1',
              source_id: SOURCE_ID,
            },
          ],
        };
      }
      if (sql.includes('approved_sources') && sql.includes('embedded_chunks')) {
        return {
          rows: [
            {
              approved_sources: 25,
              total_chunks: 430,
              embedded_chunks: 430,
              inbound_messages: 6,
              grounded_replies: 6,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const pool = { query, connect: vi.fn() } as unknown as Pool;
    const service = new CommunityHubService(pool);
    const hub = await service.getHubData(WORKSPACE_ID);

    expect(hub.group.publish_target).toBe('group');
    expect(hub.group.group_bot_session).toEqual({ isLoggedIn: false, sessionSource: 'none' });
    expect(hub.stats.published_group_count).toBe(0);
    expect(hub.stats.published_fanpage_count).toBe(1);
    expect(hub.stats.published_topics_count).toBe(0);
    expect(hub.stats.scheduled_group_count).toBe(1);

    expect(hub.calendar.daily).toHaveLength(1);
    const card = hub.calendar.daily[0];
    expect(card.is_published_fanpage).toBe(true);
    expect(card.is_published_group).toBe(false);
    expect(card.group_status).toBe('scheduled');
    expect(card.status).toBe('ready_to_publish');
    expect(card.job_status).toBe('scheduled');
    expect(card.group_post_url).toBeNull();
    expect(card.fanpage_post_url).toBe('https://www.facebook.com/1381196421750749_1220987777');
  });

  it('classifyVietnamCalendarWeek isolates November weeks 1-4 from December week 5+', () => {
    expect(classifyVietnamCalendarWeek('2026-11-01').weekNumber).toBe(0);
    expect(classifyVietnamCalendarWeek('2026-11-02')).toEqual({
      weekNumber: 1,
      dateRange: '02/11/2026 – 08/11/2026',
      weekRangeLabel: 'Tuần 1 (02/11/2026 00:00 – 08/11/2026 23:59)',
    });
    expect(classifyVietnamCalendarWeek('2026-11-08').weekNumber).toBe(1);
    expect(classifyVietnamCalendarWeek('2026-11-10').weekNumber).toBe(2);
    expect(classifyVietnamCalendarWeek('2026-11-22').weekNumber).toBe(3);
    expect(classifyVietnamCalendarWeek('2026-11-30').weekNumber).toBe(4);
    expect(classifyVietnamCalendarWeek('2026-12-01')).toEqual({
      weekNumber: 5,
      dateRange: '01/12/2026 – 07/12/2026',
      weekRangeLabel: 'Tuần 5 (01/12/2026 00:00 – 07/12/2026 23:59)',
    });
    expect(classifyVietnamCalendarWeek('2026-12-07').weekNumber).toBe(5);
    expect(classifyVietnamCalendarWeek('2026-12-08').weekNumber).toBe(6);
  });

  it('provides 27 unique topic assets and 5 disjoint discussion assets with 0% overlap and accurate slug matching', () => {
    const topicAssets = getTopicImageAssets(WORKSPACE_ID);
    const discussionAssets = getDiscussionImageAssets(WORKSPACE_ID);

    expect(topicAssets).toHaveLength(27);
    expect(discussionAssets).toHaveLength(5);

    const topicUrls = new Set(topicAssets.map((a) => a.url));
    const discussionUrls = new Set(discussionAssets.map((a) => a.url));
    expect(topicUrls.size).toBe(27);
    expect(discussionUrls.size).toBe(5);
    for (const url of discussionUrls) {
      expect(topicUrls.has(url)).toBe(false);
    }

    const esimAsset = matchAssetForTopic(
      'eSIM or Local SIM in Vietnam: Which Should You Buy?',
      topicAssets,
      new Set(),
      'https://tripc.ai/blog/vietnam-esim-vs-sim-card',
    );
    expect(esimAsset.match_slug).toBe('vietnam-esim-vs-sim-card');
    expect(esimAsset.url).toContain('photo-1511707171634-5f897ff02aa9');

    const phoAsset = matchAssetForTopic(
      'Cẩm nang Ẩm thực & Quán Phở Ngon tại Đà Nẵng',
      topicAssets,
      new Set(),
      'https://tripc.ai/blog/da-nang-food-and-pho-guide',
    );
    expect(phoAsset.match_slug).toBe('da-nang-food-and-pho-guide');
    expect(phoAsset.url).toContain('photo-1582878826629-29b7ad1cdc43');

    const creditCardAsset = matchAssetForTopic(
      'Do Foreign Credit Cards Work in Vietnam?',
      topicAssets,
      new Set(),
      'https://tripc.ai/blog/credit-cards-in-vietnam',
    );
    expect(creditCardAsset.match_slug).toBe('credit-cards-in-vietnam');
    expect(creditCardAsset.url).toContain('photo-1563013544-824ae1b704d3');
  });

  it('classifyMemberInterests uses word boundaries so similar/simple do not trigger eSIM tags', () => {
    const similarRes = classifyMemberInterests('Looking for a similar place in Da Nang next month');
    expect(similarRes.interest_tags).not.toContain('eSIM & Kết nối Internet');

    const esimRes = classifyMemberInterests('Which eSIM or local SIM works best in Hanoi?');
    expect(esimRes.interest_tags).toContain('eSIM & Kết nối Internet');

    const phoRes = classifyMemberInterests('Xin gợi ý quán phở ngon ở Đà Nẵng');
    expect(phoRes.interest_tags).toContain('Ẩm thực Địa phương');
  });

  it('sendSafeCommunityInvites disables when auto_invite_enabled is false and enforces daily quota ceiling', async () => {
    const queryDisabled = vi.fn(async (sql: string) => {
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 5,
              week1_target: 5,
              week2_target: 10,
              week3_target: 18,
              week4_target: 30,
              auto_invite_enabled: false,
              daily_invite_limit: 12,
              updated_at: new Date(),
            },
          ],
        };
      }
      return { rows: [], rowCount: 0 };
    });

    const serviceDisabled = new CommunityHubService({ query: queryDisabled } as unknown as Pool);
    const disabledRes = await serviceDisabled.sendSafeCommunityInvites(WORKSPACE_ID);
    expect(disabledRes.disabled).toBe(true);
    expect(disabledRes.invited_count).toBe(0);

    // Now test daily cap reached (sent_today === daily_invite_limit = 12)
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const queryCapReached = vi.fn(async (sql: string) => {
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 5,
              week1_target: 5,
              week2_target: 10,
              week3_target: 18,
              week4_target: 30,
              auto_invite_enabled: true,
              daily_invite_limit: 12,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes('FROM community_invite_logs') && sql.includes('count(*)::int AS n')) {
        return { rows: [{ n: 12 }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const serviceCap = new CommunityHubService({ query: queryCapReached } as unknown as Pool);
    const capRes = await serviceCap.sendSafeCommunityInvites(WORKSPACE_ID);
    expect(capRes.cap_reached).toBe(true);
    expect(capRes.remaining_today).toBe(0);
    expect(capRes.invited_count).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('syncPageComments ingests real Fanpage comments while skipping self-comments from own Page ID', async () => {
    process.env.FACEBOOK_PAGE_ACCESS_TOKEN = 'test-page-token';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                id: 'post_1',
                permalink_url: 'https://www.facebook.com/1381196421750749/posts/1',
                comments: {
                  data: [
                    {
                      id: 'cmt_visitor_1',
                      message: 'Cho mình hỏi kinh nghiệm thuê studio ở An Thượng?',
                      created_time: '2026-11-10T08:00:00+0000',
                      from: { id: '999888777', name: 'Hoàng Nam' },
                    },
                    {
                      id: 'cmt_self_page',
                      message: 'Cảm ơn bạn đã quan tâm!',
                      from: { id: '1381196421750749', name: 'Dịch vụ hỗ trợ du lịch' },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    const insertedParams: unknown[][] = [];
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 5,
              week1_target: 5,
              week2_target: 10,
              week3_target: 18,
              week4_target: 30,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes('INSERT INTO community_messages')) {
        insertedParams.push(params ?? []);
        return { rows: [{ id: 'cm-new-1' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    });

    const service = new CommunityHubService({ query } as unknown as Pool);
    const res = await service.syncPageComments(WORKSPACE_ID);
    expect(res.ingested).toBe(1);
    expect(res.checked_posts).toBe(1);
    expect(insertedParams).toHaveLength(1);
    expect(insertedParams[0][1]).toBe('cmt_visitor_1');
    expect(insertedParams[0][2]).toBe('Hoàng Nam');
  });

  it('discoverSearxngCommunityOpportunities normalizes outside-FB demand opportunities gracefully', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                title: 'Kinh nghiệm thuê căn hộ Đà Nẵng 2026',
                url: 'https://www.reddit.com/r/VietNam/comments/abc123/danang',
                content: 'Mình sắp chuyển ra Đà Nẵng làm việc từ xa...',
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );
    const service = new CommunityHubService({ query: vi.fn() } as unknown as Pool);
    const opps = await service.discoverSearxngCommunityOpportunities();
    expect(opps.length).toBeGreaterThanOrEqual(1);
    expect(opps[0]).toMatchObject({
      title: 'Kinh nghiệm thuê căn hộ Đà Nẵng 2026',
      domain: 'reddit.com',
    });
  });

  it('getHubData returns post_metrics, engagement_snapshots, growth deltas, calendar engagement, and group recent_comments with rag_reply_text fallback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 404,
        url: 'https://www.facebook.com/login',
        text: async () => '',
        json: async () => ({}),
      })) as unknown as typeof fetch,
    );

    const publishedAt = new Date('2026-11-08T02:00:00.000Z');
    const capturedSqls: string[] = [];

    const query = vi.fn(async (sql: string) => {
      capturedSqls.push(sql);
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 7,
              week1_target: 5,
              week2_target: 18,
              week3_target: 33,
              week4_target: 53,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes("platform_name = 'facebook_group'")) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
            },
          ],
        };
      }
      if (sql.includes('SELECT count(*)::int AS n FROM community_hub_discussions')) {
        return { rows: [{ n: 1 }] };
      }
      if (sql.includes('FROM community_hub_discussions') && sql.includes('LIKE')) {
        return { rows: [{ n: 0 }] };
      }
      if (sql.includes('FROM sources') && sql.includes("https://tripc.ai/blog/%")) {
        return {
          rows: [
            {
              id: SOURCE_ID,
              title: 'Apartment Viewing Checklist in Vietnam',
              source_url: 'https://tripc.ai/blog/apartment-viewing-checklist-vietnam',
              version: 1,
            },
          ],
        };
      }
      if (sql.includes('FROM community_hub_members')) return { rows: [] };
      if (sql.includes('FROM community_hub_discussions') && sql.includes('ORDER BY created_at DESC')) return { rows: [] };
      if (sql.includes("ch.platform_name IN ('facebook_group', 'facebook')") && sql.includes("j.status IN ('published'")) {
        return {
          rows: [
            {
              source_id: SOURCE_ID,
              status: 'published',
              scheduled_for: publishedAt,
              platform_name: 'facebook_group',
            },
          ],
        };
      }
      if (sql.includes("j.status = 'published'") && sql.includes("ch.platform_name IN ('facebook_group', 'facebook')")) {
        return {
          rows: [
            {
              job_id: 'job-grp-1',
              external_post_id: 'https://www.facebook.com/groups/1134282109069209/posts/999',
              published_at: publishedAt,
              platform_name: 'facebook_group',
              utm_url: 'https://www.facebook.com/groups/1134282109069209',
              source_id: SOURCE_ID,
              img_url: null,
              body_text: 'Checklist xem căn hộ',
            },
          ],
        };
      }
      if (sql.includes('FROM community_group_posts')) {
        return {
          rows: [
            {
              id: 'gp-1',
              source_id: SOURCE_ID,
              publishing_job_id: 'job-grp-1',
              post_title: 'Apartment Viewing Checklist in Vietnam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              facebook_post_url: 'https://www.facebook.com/groups/1134282109069209/posts/999',
              image_url: null,
              body_text: 'Checklist xem căn hộ',
              status: 'published',
              error_message: null,
              published_at: publishedAt,
              updated_at: publishedAt,
            },
          ],
        };
      }
      if (sql.includes('FROM contents c') && sql.includes("c.type = 'blog_post'")) {
        return {
          rows: [
            {
              id: 'blog-1',
              title: 'Apartment Viewing Checklist in Vietnam',
              slug: 'apartment-viewing-checklist-vietnam',
              published_at: publishedAt,
              artifact_id: 'seo-1',
              source_id: SOURCE_ID,
            },
          ],
        };
      }
      if (sql.includes('FROM community_post_metrics')) {
        return {
          rows: [
            {
              id: 'pm-1',
              source_id: SOURCE_ID,
              channel: 'group',
              external_post_key: '999',
              post_title: 'Apartment Viewing Checklist in Vietnam',
              post_url: 'https://www.facebook.com/groups/1134282109069209/posts/999',
              likes_count: 12,
              comments_count: 4,
              shares_count: 2,
              sync_source: 'playwright_group_bot',
              published_at: publishedAt,
              last_synced_at: new Date('2026-11-10T10:00:00.000Z'),
            },
            {
              id: 'pm-2',
              source_id: SOURCE_ID,
              channel: 'fanpage',
              external_post_key: '1381196421750749_1220987777',
              post_title: 'Apartment Viewing Checklist in Vietnam (Page)',
              post_url: 'https://www.facebook.com/1381196421750749_1220987777',
              likes_count: 6,
              comments_count: 2,
              shares_count: 1,
              sync_source: 'meta_graph_api',
              published_at: publishedAt,
              last_synced_at: new Date('2026-11-10T10:00:00.000Z'),
            },
          ],
        };
      }
      if (sql.includes('FROM community_member_snapshots') && sql.includes('ORDER BY captured_at ASC')) {
        return {
          rows: [
            {
              id: 'ms-1',
              group_member_count: 5,
              page_followers_count: 10,
              identified_prospects_count: 3,
              invites_sent_count: 0,
              replies_sent_count: 2,
              campaign_week: 1,
              captured_at: new Date('2026-11-05T09:00:00.000Z'),
            },
            {
              id: 'ms-2',
              group_member_count: 7,
              page_followers_count: 14,
              identified_prospects_count: 6,
              invites_sent_count: 5,
              replies_sent_count: 8,
              campaign_week: 2,
              captured_at: new Date('2026-11-10T10:00:00.000Z'),
            },
          ],
        };
      }
      if (sql.includes('FROM community_member_snapshots') && sql.includes('ORDER BY captured_at DESC')) {
        return {
          rows: [{ group_member_count: 7, page_followers_count: 14, captured_at: new Date() }],
        };
      }
      if (sql.includes('FROM community_post_metric_snapshots')) {
        return {
          rows: [
            {
              id: 'es-1',
              total_posts_tracked: 1,
              total_likes: 4,
              total_comments: 1,
              total_shares: 0,
              group_likes: 3,
              group_comments: 1,
              group_shares: 0,
              page_likes: 1,
              page_comments: 0,
              page_shares: 0,
              group_members: 5,
              captured_at: new Date('2026-11-08T09:00:00.000Z'),
            },
            {
              id: 'es-2',
              total_posts_tracked: 2,
              total_likes: 18,
              total_comments: 6,
              total_shares: 3,
              group_likes: 12,
              group_comments: 4,
              group_shares: 2,
              page_likes: 6,
              page_comments: 2,
              page_shares: 1,
              group_members: 7,
              captured_at: new Date('2026-11-10T10:00:00.000Z'),
            },
          ],
        };
      }
      if (sql.includes('FROM community_messages m')) {
        return {
          rows: [
            {
              id: 'cm-grp-1',
              platform: 'facebook_comment',
              external_id: 'grpcmt:999:abc',
              author_name: 'Tuấn Trần',
              author_contact: 'grpcmt:999:abc',
              content: 'Khu nào thuê căn hộ tiện gần biển?',
              post_url: 'https://www.facebook.com/groups/1134282109069209/posts/999',
              status: 'replied',
              metadata: {
                comment_source: 'group',
                private_invite_sent: true,
                reply_text: 'An Thượng và Sơn Trà rất tiện gần biển.',
              },
              received_at: new Date('2026-11-10T09:00:00.000Z'),
              updated_at: new Date('2026-11-10T09:05:00.000Z'),
              rag_reply_text: 'An Thượng và Sơn Trà rất tiện gần biển.',
              reply_artifact_id: null,
            },
          ],
        };
      }
      if (sql.includes('comments_received_count') && sql.includes('FROM community_messages')) {
        return {
          rows: [
            {
              comments_received_count: 3,
              comments_replied_count: 2,
              messages_received_count: 1,
              messages_replied_count: 1,
              pending_questions_count: 0,
            },
          ],
        };
      }
      if (sql.includes('approved_sources') && sql.includes('embedded_chunks')) {
        return {
          rows: [{ approved_sources: 26, total_chunks: 430, embedded_chunks: 430, inbound_messages: 6, grounded_replies: 6 }],
        };
      }
      return { rows: [] };
    });

    const service = new CommunityHubService({ query, connect: vi.fn() } as unknown as Pool);
    const hub = await service.getHubData(WORKSPACE_ID);

    expect(hub.post_metrics).toHaveLength(2);
    expect(hub.engagement_snapshots).toHaveLength(2);
    expect(hub.stats.total_post_likes).toBe(18);
    expect(hub.stats.total_post_comments).toBe(6);
    expect(hub.stats.total_post_shares).toBe(3);
    expect(hub.stats.total_post_engagement).toBe(27);
    expect(hub.stats.member_growth_delta).toBe(2);
    expect(hub.stats.engagement_growth_delta).toBe(22);

    expect(hub.calendar.daily[0].engagement).toMatchObject({
      likes: 18,
      comments: 6,
      shares: 3,
      total_engagement: 27,
      group_likes: 12,
      page_likes: 6,
    });

    expect(
      capturedSqls.some((s) => s.includes("COALESCE(a.payload->'result'->>'reply', m.metadata->>'reply_text') AS rag_reply_text")),
    ).toBe(true);
    expect(hub.recent_comments[0]).toMatchObject({
      source_channel: 'group_comment',
      status: 'replied',
      rag_reply_text: 'An Thượng và Sơn Trà rất tiện gần biển.',
      invite_sent: true,
    });
  });

  it('syncPostEngagementStats syncs Graph API likes/comments/shares into community_post_metrics and captures snapshot', async () => {
    process.env.FACEBOOK_PAGE_ACCESS_TOKEN = 'test-page-token';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                id: '1381196421750749_111',
                message: 'Apartment Viewing Checklist in Vietnam',
                permalink_url: 'https://www.facebook.com/1381196421750749/posts/111',
                created_time: '2026-11-08T02:00:00+0000',
                reactions: { summary: { total_count: 14 } },
                comments: { summary: { total_count: 5 } },
                shares: { count: 2 },
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    const sqlCalls: { sql: string; params?: unknown[] }[] = [];
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      sqlCalls.push({ sql, params });
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 7,
              week1_target: 5,
              week2_target: 18,
              week3_target: 33,
              week4_target: 53,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes("platform_name = 'facebook_group'")) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
            },
          ],
        };
      }
      if (sql.includes('SELECT count(*)::int AS n FROM community_hub_discussions')) return { rows: [{ n: 1 }] };
      if (sql.includes('FROM community_hub_discussions') && sql.includes('LIKE')) return { rows: [{ n: 0 }] };
      if (sql.includes('FROM publishing_jobs j') && sql.includes("ch.platform_name = 'facebook'")) {
        return {
          rows: [
            {
              external_post_id: '1381196421750749_111',
              source_id: SOURCE_ID,
              title: 'Apartment Viewing Checklist in Vietnam',
              published_at: new Date('2026-11-08T02:00:00.000Z'),
            },
          ],
        };
      }
      if (sql.includes('FROM community_messages') && sql.includes('GROUP BY 1, 2')) return { rows: [] };
      if (sql.includes('total_posts_tracked') && sql.includes('FROM community_post_metrics')) {
        return {
          rows: [
            {
              total_posts_tracked: 1,
              total_likes: 14,
              total_comments: 5,
              total_shares: 2,
              group_likes: 0,
              group_comments: 0,
              group_shares: 0,
              page_likes: 14,
              page_comments: 5,
              page_shares: 2,
            },
          ],
        };
      }
      if (sql.includes('FROM community_post_metric_snapshots')) return { rows: [] };
      return { rows: [], rowCount: 1 };
    });

    const service = new CommunityHubService({ query, connect: vi.fn() } as unknown as Pool);
    const result = await service.syncPostEngagementStats(WORKSPACE_ID, { includeGroupBot: false });

    expect(result.fanpage_posts_synced).toBe(1);
    expect(result.total_likes).toBe(14);
    expect(result.total_comments).toBe(5);
    expect(result.total_shares).toBe(2);

    const metricUpsert = sqlCalls.find((c) => c.sql.includes('INSERT INTO community_post_metrics'));
    expect(metricUpsert).toBeTruthy();
    expect(metricUpsert?.params).toEqual(
      expect.arrayContaining([WORKSPACE_ID, SOURCE_ID, '1381196421750749_111', 14, 5, 2]),
    );
    const snapInsert = sqlCalls.find((c) => c.sql.includes('INSERT INTO community_post_metric_snapshots'));
    expect(snapInsert).toBeTruthy();
    expect(snapInsert?.params).toEqual(expect.arrayContaining([WORKSPACE_ID, 1, 14, 5, 2, 7]));
  });

  it('completeGroupBotLogin detects missing vs saved temp FB_SESSION_FILE without touching real worker session or leaking cookies', async () => {
    const tmpSession = path.join(os.tmpdir(), `vitest-complete-login-${Date.now()}.json`);
    process.env.FB_SESSION_FILE = tmpSession;
    try {
      const service = new CommunityHubService({ query: vi.fn(), connect: vi.fn() } as unknown as Pool);

      const missingRes = await service.completeGroupBotLogin(WORKSPACE_ID);
      expect(missingRes.completed).toBe(false);
      expect(missingRes.session).toEqual({ isLoggedIn: false, sessionSource: 'none' });

      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      fs.writeFileSync(
        tmpSession,
        JSON.stringify({
          cookies: [
            { name: 'c_user', value: '10009988776655', domain: '.facebook.com', expires: futureExp },
            { name: 'xs', value: 'super-secret-xs-value', domain: '.facebook.com', expires: futureExp },
            { name: 'i_user', value: '61596152213281', domain: '.facebook.com', expires: futureExp },
          ],
        }),
        'utf8',
      );

      const savedRes = await service.completeGroupBotLogin(WORKSPACE_ID);
      expect(savedRes.completed).toBe(true);
      expect(savedRes.session).toEqual({
        isLoggedIn: true,
        sessionSource: 'file',
        usingPageProfile: true,
        accountIdMask: '***3281',
      });
      expect(JSON.stringify(savedRes)).not.toContain('super-secret-xs-value');
      expect(JSON.stringify(savedRes)).not.toContain('61596152213281');
      expect(JSON.stringify(savedRes)).not.toContain('10009988776655');
    } finally {
      try {
        if (fs.existsSync(tmpSession)) fs.unlinkSync(tmpSession);
      } catch {}
    }
  });

  it('sanitizeFbAdminName & getCommunitySettings loại bỏ nhãn chrome UI và chỉ giữ tên quản trị viên thật', async () => {
    expect(sanitizeFbAdminName('Tài khoản, trang cá nhân của bạn')).toBeNull();
    expect(sanitizeFbAdminName('Trang cá nhân của bạn')).toBeNull();
    expect(sanitizeFbAdminName('Your profile')).toBeNull();
    expect(sanitizeFbAdminName('Dịch vụ hỗ trợ du lịch')).toBe('Dịch vụ hỗ trợ du lịch');
    expect(sanitizeFbAdminName('Bình luận dưới tên Minh Tuấn')).toBe('Minh Tuấn');

    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng du lịch Việt Nam',
              group_member_count: 7,
              week1_target: 7,
              week2_target: 18,
              week3_target: 33,
              week4_target: 53,
              fb_admin_name: 'Tài khoản, trang cá nhân của bạn',
              updated_at: new Date(),
            },
          ],
        };
      }
      return { rows: [] };
    });

    const service = new CommunityHubService({ query, connect: vi.fn() } as unknown as Pool);
    const settings = await service.getCommunitySettings(WORKSPACE_ID);
    expect(settings.fb_admin_name).toBeNull();
  });

  it('getTelegramBotStatus & syncTelegramBot expose safe bot metadata & counters without leaking TELEGRAM_BOT_TOKEN', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.includes("platform = 'telegram_message'") && sql.includes('conversations_count')) {
        return {
          rows: [{ conversations_count: 4, messages_received_count: 11, messages_replied_count: 9, invites_sent_count: 3 }],
        };
      }
      return { rows: [] };
    });

    const service = new CommunityHubService({ query, connect: vi.fn() } as unknown as Pool);

    const unconfigured = await service.getTelegramBotStatus(WORKSPACE_ID);
    expect(unconfigured).toMatchObject({
      configured: false,
      bot_username: null,
      t_me_url: null,
      conversations_count: 4,
      messages_received_count: 11,
      messages_replied_count: 9,
      invites_sent_count: 3,
    });

    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123456:SUPER_SECRET_BOT_TOKEN');
    vi.stubEnv('TELEGRAM_BOT_MODE', 'polling');
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { username: 'tripc_helper_bot', first_name: 'TripC Buddy' } }));
      }
      if (url.endsWith('/getWebhookInfo')) {
        return new Response(JSON.stringify({ ok: true, result: { url: '', pending_update_count: 0 } }));
      }
      if (url.endsWith('/setMyCommands') || url.endsWith('/deleteWebhook')) {
        return new Response(JSON.stringify({ ok: true, result: true }));
      }
      return new Response(JSON.stringify({ ok: true }));
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const synced = await service.syncTelegramBot(WORKSPACE_ID);
      expect(synced.success).toBe(true);
      expect(synced.telegram_bot).toMatchObject({
        configured: true,
        mode: 'polling',
        bot_username: 'tripc_helper_bot',
        bot_name: 'TripC Buddy',
        t_me_url: 'https://t.me/tripc_helper_bot',
        conversations_count: 4,
        invites_sent_count: 3,
      });
      expect(JSON.stringify(synced)).not.toContain('SUPER_SECRET_BOT_TOKEN');
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it('getGroupBotSessionStatus & hasGroupBotSessionSync return logged-out when .fb-session.json lacks c_user/xs', async () => {
    const { hasGroupBotSessionSync } = await import('../../src/modules/integrations/stubs');
    const tmpSession = path.join(os.tmpdir(), `vitest-anon-session-${Date.now()}.json`);
    process.env.FB_SESSION_FILE = tmpSession;
    try {
      fs.writeFileSync(
        tmpSession,
        JSON.stringify({
          cookies: [
            { name: 'datr', value: 'anon-datr', domain: '.facebook.com' },
            { name: 'sb', value: 'anon-sb', domain: '.facebook.com' },
            { name: 'fr', value: 'anon-fr', domain: '.facebook.com' },
          ],
        }),
        'utf8',
      );
      expect(hasGroupBotSessionSync()).toBe(false);
      const service = new CommunityHubService({ query: vi.fn(), connect: vi.fn() } as unknown as Pool);
      const status = await service.getGroupBotSessionStatus();
      expect(status).toEqual({ isLoggedIn: false, sessionSource: 'none' });
    } finally {
      try {
        if (fs.existsSync(tmpSession)) fs.unlinkSync(tmpSession);
      } catch {}
    }
  });

  it('scheduleAllPlaybookPosts keeps Group and Fanpage jobs on the same daily slot when publish_target = "both"', async () => {
    const updatedSchedules: { jobId: string; scheduledFor: string }[] = [];
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'both',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 5,
              week1_target: 5,
              week2_target: 10,
              week3_target: 18,
              week4_target: 30,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes("platform_name = 'facebook_group'")) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Cộng đồng Du lịch & Sống tại Việt Nam',
            },
          ],
        };
      }
      if (sql.includes("platform_name = 'facebook'")) {
        return { rows: [{ id: FANPAGE_CHANNEL_ID }] };
      }
      if (sql.includes('SELECT count(*)::int AS n FROM community_hub_discussions')) return { rows: [{ n: 1 }] };
      if (sql.includes('FROM community_hub_discussions') && sql.includes('LIKE')) return { rows: [{ n: 0 }] };
      if (sql.includes('FROM sources') && sql.includes("https://tripc.ai/blog/%")) {
        return { rows: [] };
      }
      if (sql.includes('SELECT count(*)::int AS cnt') && sql.includes('FROM publishing_jobs')) {
        return { rows: [{ cnt: 0 }] };
      }
      if (sql.includes('ch.platform_name,') && sql.includes('FROM publishing_jobs j')) {
        return {
          rows: [
            {
              id: 'job-grp-a',
              title: 'Topic A',
              platform_name: 'facebook_group',
              source_id: 'src-a',
              content_id: 'cnt-a',
            },
            {
              id: 'job-fp-a',
              title: 'Topic A',
              platform_name: 'facebook',
              source_id: 'src-a',
              content_id: 'cnt-a',
            },
            {
              id: 'job-grp-b',
              title: 'Topic B',
              platform_name: 'facebook_group',
              source_id: 'src-b',
              content_id: 'cnt-b',
            },
          ],
        };
      }
      if (sql.includes('UPDATE publishing_jobs') && sql.includes('SET scheduled_for = $2')) {
        updatedSchedules.push({
          jobId: String(params?.[0]),
          scheduledFor: String(params?.[1]),
        });
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const service = new CommunityHubService({ query, connect: vi.fn() } as unknown as Pool);
    const res = await service.scheduleAllPlaybookPosts(WORKSPACE_ID, ACTOR_ID, {
      start_date_iso: '2026-11-12T02:00:00.000Z',
      interval_hours: 24,
    });

    expect(res.publish_target).toBe('both');
    expect(updatedSchedules).toEqual([
      { jobId: 'job-grp-a', scheduledFor: '2026-11-12T02:00:00.000Z' },
      { jobId: 'job-fp-a', scheduledFor: '2026-11-12T02:00:00.000Z' },
      { jobId: 'job-grp-b', scheduledFor: '2026-11-13T02:00:00.000Z' },
    ]);
  });

  it('replyToPageComment posts an official reply to Facebook Graph API and returns the new reply ID', async () => {
    process.env.FACEBOOK_PAGE_ACCESS_TOKEN = 'test-token-xyz';
    process.env.META_GRAPH_API_VERSION = 'v21.0';

    let capturedUrl = '';
    let capturedBody: Record<string, unknown> = {};
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        capturedUrl = url;
        capturedBody = JSON.parse((init?.body as string) || '{}');
        return new Response(JSON.stringify({ id: 'reply_cmt_99999' }), { status: 200 });
      }),
    );

    const service = new CommunityHubService({ query: vi.fn() } as unknown as Pool);
    const res = await service.replyToPageComment('cmt_orig_12345', 'Chào bạn! Cảm ơn bạn đã quan tâm đến quán.');

    expect(res.success).toBe(true);
    expect(res.replyId).toBe('reply_cmt_99999');
    expect(capturedUrl).toContain('/v21.0/cmt_orig_12345/comments');
    expect(capturedBody.message).toBe('Chào bạn! Cảm ơn bạn đã quan tâm đến quán.');
    expect(capturedBody.access_token).toBe('test-token-xyz');
  });

  it('dispatchPendingCommentReplies dispatches pending Page comments and marks them as replied', async () => {
    process.env.FACEBOOK_PAGE_ACCESS_TOKEN = 'test-token-xyz';

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ id: 'reply_live_888' }), { status: 200 })),
    );

    const updateQueries: unknown[][] = [];
    const claimQueries: unknown[][] = [];
    let selectSql = '';
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Ẩm thực & Du lịch',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              page_name: 'Quán Ăn Ngon',
              auto_reply_comments: true,
            },
          ],
        };
      }
      if (sql.includes('SELECT m.id, m.platform, m.external_id')) {
        selectSql = sql;
        return {
          rows: [
            {
              id: 'msg-pending-1',
              platform: 'facebook_comment',
              external_id: 'fb_cmt_555',
              author_name: 'Trần Văn Nam',
              author_contact: 'user-nam-123',
              content: 'Quán mình có món lẩu cua đồng không ạ?',
              post_url: 'https://www.facebook.com/page-1/posts/100',
              metadata: { comment_source: 'page' },
              rag_reply_text: 'Chào Nam! Quán có món lẩu cua đồng rất tươi ngon phục vụ mỗi ngày bạn nhé!',
            },
          ],
        };
      }
      if (sql.includes('UPDATE community_messages') && sql.includes('reply_attempted_at')) {
        claimQueries.push(params ?? []);
        return { rowCount: 1, rows: [] };
      }
      if (sql.includes('UPDATE community_messages')) {
        updateQueries.push(params ?? []);
        return { rowCount: 1, rows: [] };
      }
      return { rows: [], rowCount: 1 };
    });

    const service = new CommunityHubService({ query } as unknown as Pool);
    const result = await service.dispatchPendingCommentReplies(WORKSPACE_ID, { maxBatch: 5 });

    expect(result.total_checked).toBe(1);
    expect(result.replies_sent).toBe(1);
    expect(result.page_replies).toBe(1);
    expect(result.failed_count).toBe(0);
    expect(updateQueries).toHaveLength(1);
    expect(updateQueries[0][0]).toBe('msg-pending-1');
    expect(updateQueries[0][1]).toContain('lẩu cua đồng');
    expect(updateQueries[0][2]).toBe('reply_live_888');
    // Claimed once before posting, and RAG-queued comments are left to the outbox path.
    expect(claimQueries).toEqual([['msg-pending-1', WORKSPACE_ID]]);
    expect(selectSql).toContain("m.status = 'received'");
    expect(selectSql).toContain('m.task_id IS NULL');
    expect(selectSql).toContain("event_type = 'community.reply'");
  });

  it('dispatchPendingCommentReplies does not post when another run already claimed the comment', async () => {
    process.env.FACEBOOK_PAGE_ACCESS_TOKEN = 'test-token-xyz';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'reply_dup' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return { rows: [{ community_name: 'C', group_url: 'https://www.facebook.com/groups/1', page_name: 'P', auto_reply_comments: true }] };
      }
      if (sql.includes('SELECT m.id, m.platform, m.external_id')) {
        return {
          rows: [{
            id: 'msg-dup', platform: 'facebook_comment', external_id: 'fb_cmt_1', author_name: 'A', author_contact: null,
            content: 'xin chào ạ', post_url: 'https://www.facebook.com/page-1/posts/1', metadata: { comment_source: 'page' },
            rag_reply_text: 'Chào bạn!',
          }],
        };
      }
      if (sql.includes('reply_attempted_at') && sql.includes('UPDATE community_messages')) return { rowCount: 0, rows: [] };
      return { rows: [], rowCount: 1 };
    });
    const service = new CommunityHubService({ query } as unknown as Pool);
    const result = await service.dispatchPendingCommentReplies(WORKSPACE_ID, { maxBatch: 5 });
    expect(result.replies_sent).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sanitizeFacebookGroupUrl strips ?should_open_composer=true and resolves configured default group URL', () => {
    expect(
      sanitizeFacebookGroupUrl('https://www.facebook.com/groups/2204215513811022/?should_open_composer=true'),
    ).toBe('https://www.facebook.com/groups/2204215513811022');
    expect(resolveDefaultFacebookGroupUrl()).toBe('https://www.facebook.com/groups/2204215513811022');
  });

  it('ensureGroupChannel creates separate facebook_group channels per distinct group_url', async () => {
    const insertedChannels: unknown[][] = [];
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes("FROM channels WHERE workspace_id = $1 AND platform_name = 'facebook_group'")) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Group 1',
            },
          ],
        };
      }
      if (sql.includes("INSERT INTO channels") && sql.includes("'facebook_group'")) {
        insertedChannels.push(params ?? []);
        return { rows: [{ id: 'ch-group-2' }] };
      }
      return { rows: [], rowCount: 0 };
    });

    const service = new CommunityHubService({ query } as unknown as Pool);
    const ch1 = await service.ensureGroupChannel(
      WORKSPACE_ID,
      'https://www.facebook.com/groups/1134282109069209',
      'Group 1',
    );
    const ch2 = await service.ensureGroupChannel(
      WORKSPACE_ID,
      'https://www.facebook.com/groups/2204215513811022',
      'Group 2',
    );

    expect(ch1).toBe(GROUP_CHANNEL_ID);
    expect(ch2).toBe('ch-group-2');
    expect(insertedChannels.length).toBe(1);
    expect(insertedChannels[0]?.[2]).toBe('https://www.facebook.com/groups/2204215513811022');
  });

  it('postToGroupViaBot blocks duplicate group posts when the same topic was already published to that group', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM integration_connections')) {
        return { rows: [{ account_ref: '1381196421750749', display_name: 'Dịch vụ hỗ trợ du lịch' }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              community_name: 'Cộng đồng Du lịch & Sống tại Đà Nẵng – Việt Nam',
              group_url: 'https://www.facebook.com/groups/2204215513811022',
              publish_target: 'group',
              page_name: 'Dịch vụ hỗ trợ du lịch',
              page_url: 'https://www.facebook.com/profile.php?id=61596152213281',
              positioning: 'Cộng đồng',
              group_member_count: 2,
              week1_target: 10,
              week2_target: 20,
              week3_target: 35,
              week4_target: 50,
              updated_at: new Date(),
            },
          ],
        };
      }
      if (sql.includes('FROM community_group_posts') && sql.includes("status = 'published'")) {
        return {
          rows: [
            {
              post_title: 'Vietnam E-Visa Processing Time: When to Apply',
              source_id: SOURCE_ID,
              group_url: 'https://www.facebook.com/groups/2204215513811022',
              facebook_post_url: 'https://www.facebook.com/groups/2204215513811022/posts/12345',
              published_at: new Date('2026-12-01T08:43:39.000Z'),
            },
          ],
        };
      }
      return { rows: [], rowCount: 0 };
    });

    const service = new CommunityHubService({ query, connect: vi.fn() } as unknown as Pool);
    const res = await service.postToGroupViaBot(WORKSPACE_ID, {
      title: 'Vietnam E-Visa Processing Time: When to Apply',
      body: 'Body text',
      discussion_prompt: 'Prompt',
      image_url: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d',
    });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe('DUPLICATE_GROUP_POST');
    expect(res.postUrl).toBe('https://www.facebook.com/groups/2204215513811022/posts/12345');
  });

  it('keeps distinct image URLs across extended pools, calendar slots, and publishFreshPlaybookPost jobs', async () => {
    const dbMod = await import('../../src/lib/db');
    vi.spyOn(dbMod, 'query').mockResolvedValue({ rows: [], rowCount: 0 } as any);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 })));

    const topicPool = getAllDistinctTopicAssets(WORKSPACE_ID);
    const topicUrls = topicPool.map((a) => a.url);
    expect(topicPool.length).toBeGreaterThanOrEqual(50);
    expect(new Set(topicUrls).size).toBe(topicUrls.length);

    const discPool = getAllDistinctDiscussionAssets(WORKSPACE_ID);
    const discUrls = discPool.map((a) => a.url);
    expect(discPool.length).toBeGreaterThanOrEqual(20);
    expect(new Set(discUrls).size).toBe(discUrls.length);

    const insertedJobs: Array<{ sql: string; params: unknown[] }> = [];
    const handleQuery = vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('INSERT INTO publishing_jobs')) {
        insertedJobs.push({ sql, params });
        return { rows: [{ id: `job-${insertedJobs.length}` }] };
      }
      if (sql.includes('SELECT * FROM community_hub_settings')) {
        return {
          rows: [
            {
              workspace_id: WORKSPACE_ID,
              community_name: 'Cộng đồng Du lịch TripC',
              group_url: 'https://www.facebook.com/groups/1134282109069209',
              publish_target: 'group',
              page_name: 'TripC',
              page_url: 'https://facebook.com/tripc',
              positioning: 'Travel Vietnam',
              group_member_count: 10,
              week1_target: 5,
              week2_target: 10,
              week3_target: 18,
              week4_target: 30,
              auto_reply_comments: true,
              auto_invite_enabled: true,
              daily_invite_limit: 12,
            },
          ],
        };
      }
      if (sql.includes('FROM sources')) {
        return {
          rows: Array.from({ length: 14 }, (_, idx) => ({
            id: `src-${idx + 1}`,
            title: `Kinh nghiệm du lịch Việt Nam #${idx + 1}`,
            source_url: `https://tripc.ai/blog/post-${idx + 1}`,
            version: 1,
            license: 'TripC',
            attribution: 'TripC',
          })),
        };
      }
      if (sql.includes('SELECT snapshot_id FROM knowledge_contexts')) {
        return { rows: [{ snapshot_id: SNAPSHOT_ID }] };
      }
      if (sql.includes('FROM source_chunks')) {
        return {
          rows: [
            {
              id: 'chunk-1',
              text_content: 'Kinh nghiệm du lịch Đà Nẵng & Hà Nội hữu ích.',
              citation_locator: 'p1',
            },
          ],
        };
      }
      if (sql.includes('FROM contents c') && sql.includes("c.type = 'blog_post'")) {
        return {
          rows: [{ content_id: 'blog-1', slug: 'post-1', artifact_id: 'seo-1' }],
        };
      }
      if (sql.includes("a.role = 'content'") && sql.includes("ap.status = 'approved'")) {
        return {
          rows: [
            {
              artifact_id: 'content-collide-1',
              content_hash: 'hash-collide-1',
              approval_id: 'approval-collide-1',
              payload: {
                result: {
                  facebook: { text: 'Nội dung cẩm nang du lịch' },
                  image_assets: [{ url: topicPool[0].url, source: 'unsplash' }],
                  alt_text: 'Colliding image',
                },
              },
            },
          ],
        };
      }
      if (sql.includes("c.type = 'social_post'") || sql.includes("type = 'social_post'")) {
        return { rows: [{ id: 'social-1' }] };
      }
      if (sql.includes("platform_name = 'facebook_group'") || sql.includes('FROM channels WHERE workspace_id = $1 AND platform_name')) {
        return {
          rows: [
            {
              id: GROUP_CHANNEL_ID,
              channel_identifier: 'https://www.facebook.com/groups/1134282109069209',
              display_name: 'Cộng đồng Du lịch TripC',
            },
          ],
        };
      }
      if (sql.includes('FROM content_artifacts WHERE workspace_id = $1')) {
        return {
          rows: [
            {
              id: 'art-collide',
              title: 'Trùng ảnh cũ',
              created_at: new Date(),
              payload: {
                result: {
                  title: 'Trùng ảnh cũ',
                  facebook: { post: 'Nội dung mới tinh', hashtags: ['#TripC'] },
                  media: { images: [{ url: topicPool[0].url, source: 'unsplash' }] },
                },
              },
            },
          ],
        };
      }
      if (sql.includes('AS url') && (sql.includes('FROM publishing_jobs j') || sql.includes('FROM content_artifacts a') || sql.includes('FROM community_group_posts') || sql.includes('FROM tiktok_videos'))) {
        return { rows: [{ url: topicPool[0].url }] };
      }
      if (sql.includes('SELECT COALESCE(image_url')) {
        return { rows: [{ url: topicPool[0].url }] };
      }
      if (sql.includes('FROM community_group_posts')) {
        return {
          rows: [
            {
              article_id: 'art-collide',
              post_title: 'Bài đã đăng cũ',
              status: 'published',
              image_url: topicPool[0].url,
            },
          ],
        };
      }
      if (sql.includes('FROM community_hub_discussions')) {
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO content_artifacts')) {
        return { rows: [{ id: 'art-new-1' }] };
      }
      if (sql.includes('INSERT INTO approvals')) {
        return { rows: [{ id: 'app-new-1' }] };
      }
      if (sql.includes('INSERT INTO contents')) {
        return { rows: [{ id: 'cnt-new-1' }] };
      }
      if (sql.includes('FROM outbox_events') || sql.includes('INSERT INTO outbox_events')) {
        return { rows: [{ id: 'ob-1' }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const client = { query: handleQuery, release: vi.fn() };
    const mockDb = {
      query: handleQuery,
      connect: vi.fn(async () => client),
    } as unknown as Pool;

    const svc = new CommunityHubService(mockDb);
    const hubData = await svc.getHubData(WORKSPACE_ID);
    const calUrls = hubData.calendar.daily.map((c: any) => c.image_url).filter(Boolean);
    expect(calUrls.length).toBeGreaterThanOrEqual(12);
    expect(new Set(calUrls).size).toBe(calUrls.length);

    // Trigger publishFreshPlaybookPost on a group slot when topicPool[0].url is already used
    await svc.publishFreshPlaybookPost(WORKSPACE_ID, ACTOR_ID, {
      source_id: 'src-1',
      scheduled_for: new Date(Date.now() + 86_400_000),
    });
    const groupInsert = insertedJobs.find((j) => j.params[1] === GROUP_CHANNEL_ID);
    expect(groupInsert).toBeDefined();
    // Group insert keeps status at $4 ('scheduled' for future schedule, 'publishing' for immediate) and stores distinct media_url
    expect(groupInsert!.params[3]).toBe('scheduled');
    expect(groupInsert!.params).not.toContain(topicPool[0].url);
    expect(groupInsert!.params.some((p) => typeof p === 'string' && p.startsWith('https://images.unsplash.com/'))).toBe(true);
  });
});

