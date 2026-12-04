import { recordUnansweredQuestion } from './gaps';
import type { PoolClient } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import {
  composeTelegramRagReply,
  DEFAULT_COMMUNITY_NAME,
  isExplicitCommunityInquiry,
} from './telegram';
import { resolveDefaultFacebookGroupUrl, sanitizeFacebookGroupUrl } from './groupUrl';

interface LeadProposal {
  intent?: string;
  status?: string;
  contact?: {
    email?: string;
    phone?: string;
  };
}

interface DirectMessage {
  id: string;
  platform: string;
  author_contact: string | null;
  author_name?: string | null;
  post_url?: string | null;
  content?: string | null;
  metadata: {
    business_connection_id?: string;
    chat_type?: string;
    reply_to_message_id?: number;
    message_thread_id?: number;
    comment_id?: string;
    post_id?: string;
    comment_source?: 'page' | 'group' | 'tiktok';
    permalink_url?: string | null;
    video_url?: string | null;
    author_handle?: string | null;
    from_name?: string | null;
  } | null;
}

/**
 * Persists a lead from an approved Community artifact into PostgreSQL leads table (TQ-05 / W2).
 */
/**
 * An approved grounded reply to a Messenger, Telegram, or Facebook Comment inquiry is queued for the worker.
 * Escalations without recipient or disabled auto-reply comments are left for human handling.
 */
async function queueDirectReply(
  client: PoolClient,
  workspaceId: string,
  message: DirectMessage,
  artifactId: string,
  result: { reply?: string; status?: string; escalation_required?: boolean; missing_facts?: string[]; lead_proposal?: unknown },
) {
  let settings: {
    community_name?: string | null;
    group_url?: string | null;
    auto_reply_comments?: boolean | null;
    auto_invite_enabled?: boolean | null;
    daily_invite_limit?: number | null;
  } | undefined;
  let alreadyInvited = false;
  let todayInviteCount = 0;
  let recentTelegramInvite = false;

  try {
    await client.query('SAVEPOINT sp_queue_direct_settings');
    settings = (
      await client.query<{
        community_name?: string | null;
        group_url?: string | null;
        auto_reply_comments?: boolean | null;
        auto_invite_enabled?: boolean | null;
        daily_invite_limit?: number | null;
      }>(
        `SELECT community_name, group_url, auto_reply_comments, auto_invite_enabled, daily_invite_limit
           FROM community_hub_settings WHERE workspace_id = $1 LIMIT 1`,
        [workspaceId],
      )
    ).rows[0];
    if (message.author_contact) {
      const logRes = (
        await client.query<{ invited_before: boolean; recent_telegram_invite?: boolean; today_count: number }>(
          `SELECT
             EXISTS (
               SELECT 1 FROM community_invite_logs
                WHERE workspace_id = $1 AND target_ref = $2 AND status = 'invited'
             ) AS invited_before,
             EXISTS (
               SELECT 1 FROM community_invite_logs
                WHERE workspace_id = $1 AND target_ref IN ($2, 'tg:' || $2)
                  AND channel = 'telegram_community_invite'
                  AND status = 'invited'
                  AND invited_at >= NOW() - INTERVAL '24 hours'
             ) AS recent_telegram_invite,
             (
               SELECT count(*)::int FROM community_invite_logs
                WHERE workspace_id = $1 AND status = 'invited' AND invited_at >= CURRENT_DATE
             ) AS today_count`,
          [workspaceId, message.author_contact],
        )
      ).rows[0];
      alreadyInvited = Boolean(logRes?.invited_before);
      recentTelegramInvite = Boolean(logRes?.recent_telegram_invite);
      todayInviteCount = Number(logRes?.today_count ?? 0);
    }
    await client.query('RELEASE SAVEPOINT sp_queue_direct_settings');
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT sp_queue_direct_settings').catch(() => { });
  }

  if (
    (message.platform === 'facebook_comment' ||
      message.platform === 'instagram_comment' ||
      message.platform === 'tiktok_comment') &&
    settings?.auto_reply_comments === false
  ) {
    return;
  }

  // Câu trả lời AI tự đánh dấu cần người kiểm tra (giá, cam kết, dữ kiện chưa xác minh) không được gửi tự động.
  // Ngoại lệ duy nhất: chỉ thiếu xác minh đồng ý của lead — câu trả lời vẫn có căn cứ, chỉ lead bị ghi "chưa xác minh".
  const missing = Array.isArray(result.missing_facts) ? result.missing_facts : [];
  const onlyConsentUnverified = missing.length > 0 && missing.every((fact) => fact === 'verified_lead_owner_and_consent');
  if (result.escalation_required === true && !onlyConsentUnverified) {
    await client.query(
      `UPDATE community_messages SET status = 'escalated', updated_at = NOW() WHERE workspace_id = $1 AND id = $2 AND status IN ('received', 'queued')`,
      [workspaceId, message.id],
    );
    return;
  }

  const communityName = settings?.community_name?.trim() || DEFAULT_COMMUNITY_NAME;
  const groupUrl = sanitizeFacebookGroupUrl(settings?.group_url) || resolveDefaultFacebookGroupUrl();
  const dailyCap = Math.max(10, Math.min(15, Number(settings?.daily_invite_limit ?? 12)));
  const canInviteToday = settings?.auto_invite_enabled !== false && !alreadyInvited && todayInviteCount < dailyCap;

  const isComment =
    message.platform === 'facebook_comment' ||
    message.platform === 'instagram_comment' ||
    message.platform === 'tiktok_comment';
  const isFacebookComment = message.platform === 'facebook_comment';
  const isTikTokComment = message.platform === 'tiktok_comment';
  const isTelegram = message.platform === 'telegram_message';
  const commentSource = isTikTokComment
    ? 'tiktok'
    : (message.metadata?.comment_source === 'group' ? 'group' : 'page');
  const commentId = message.metadata?.comment_id;
  const recipient = message.author_contact || (isComment && commentId ? `comment:${commentId}` : null);

  let text = result.reply?.trim();
  const groupFallback = `Chào bạn! Cảm ơn bạn đã bình luận và chia sẻ trong Cộng đồng. Hiện tại cẩm nang TripC đang cập nhật thêm thông tin chi tiết về chủ đề này — các thành viên và quản trị viên sẽ hỗ trợ thêm cho bạn ngay bên dưới nhé!`;
  const pageFallback = `Chào bạn! Cảm ơn bạn đã liên hệ TripC. Hiện tại cẩm nang của chúng tôi đang liên tục cập nhật thêm dữ liệu về chủ đề này. Bạn có thể tham gia thảo luận cùng người dân địa phương và cộng đồng tại nhóm Facebook của chúng tôi: ${groupUrl} để nhận được gợi ý nhanh nhất nhé!`;
  const tiktokFallback = `Cảm ơn bạn đã bình luận! Inbox hoặc theo dõi kênh để TripC hỗ trợ bạn chi tiết nhé ạ.`;
  if (!isTelegram && (!text || text.includes("The verified information needed for this question is unavailable") || text.includes("A human needs to review it"))) {
    text = isTikTokComment
      ? tiktokFallback
      : isComment && commentSource === 'group'
        ? groupFallback
        : pageFallback;
  }

  if (!recipient) {
    await client.query(
      `UPDATE community_messages SET status = 'escalated', updated_at = NOW() WHERE workspace_id = $1 AND id = $2 AND status IN ('received', 'queued')`,
      [workspaceId, message.id],
    );
    return;
  }

  let outboxText = text ?? '';
  if (isTikTokComment && outboxText.length > 145) {
    const sliced = outboxText.slice(0, 142);
    const spaceIdx = sliced.lastIndexOf(' ');
    outboxText = `${(spaceIdx > 90 ? sliced.slice(0, spaceIdx) : sliced).trim()}…`;
  }
  let telegramExtras: Record<string, unknown> = {};
  if (isTelegram) {
    const explicitCommunityAsk = isExplicitCommunityInquiry(message.content);
    const shouldCommunityInvite = explicitCommunityAsk || (settings?.auto_invite_enabled !== false && !recentTelegramInvite);
    const composed = composeTelegramRagReply({
      question: message.content,
      ragReply: result.reply,
      communityName,
      groupUrl,
      includeCommunityInvite: shouldCommunityInvite,
    });
    const replyToMessageId =
      typeof message.metadata?.reply_to_message_id === 'number' && Number.isFinite(message.metadata.reply_to_message_id)
        ? message.metadata.reply_to_message_id
        : undefined;
    const messageThreadId =
      typeof message.metadata?.message_thread_id === 'number' && Number.isFinite(message.metadata.message_thread_id)
        ? message.metadata.message_thread_id
        : undefined;
    outboxText = composed.text;
    telegramExtras = {
      ...(composed.reply_markup ? { reply_markup: composed.reply_markup } : {}),
      ...(replyToMessageId !== undefined ? { reply_to_message_id: replyToMessageId } : {}),
      ...(messageThreadId !== undefined ? { message_thread_id: messageThreadId } : {}),
      should_community_invite: composed.invitedViaCta,
      invite_group_url: composed.inviteGroupUrl,
      community_name: communityName,
      author_name: message.metadata?.from_name || message.author_name || null,
    };
  } else if (isFacebookComment && commentSource === 'page' && canInviteToday && !outboxText.includes('facebook.com/groups/')) {
    // Only on Fanpage comments do we attach an invite link to join the Facebook Group; users in Group are already members.
    outboxText = `${outboxText}\n\n👉 Mời bạn tham gia Cộng đồng Du lịch & Sống tại Việt Nam để hỏi đáp thêm kinh nghiệm thực tế: ${groupUrl}`;
  }

  await client.query(
    `INSERT INTO outbox_events (workspace_id, event_type, dedup_key, payload) VALUES ($1, 'community.reply', $2, $3)
     ON CONFLICT (workspace_id, dedup_key) DO UPDATE SET payload = EXCLUDED.payload, status = 'pending', retry_count = 0, published_at = NULL`,
    [workspaceId, `community-reply:${message.id}`,
      JSON.stringify({
        message_id: message.id,
        artifact_id: artifactId,
        recipient,
        text: outboxText,
        platform: message.platform,
        business_connection_id: message.metadata?.business_connection_id,
        ...telegramExtras,
        ...(isComment ? {
          comment_id: commentId,
          comment_source: commentSource,
          post_url: message.metadata?.permalink_url || message.metadata?.video_url || message.post_url || null,
          video_url: message.metadata?.video_url || message.post_url || null,
          author_name: message.metadata?.from_name || message.author_name || null,
          author_handle: message.metadata?.author_handle || null,
          question_snippet: message.content ? message.content.slice(0, 140) : null,
          comment_snippet: message.content ? message.content.slice(0, 140) : null,
          invite_group_url: isFacebookComment && commentSource === 'page' && canInviteToday ? groupUrl : null,
          should_private_invite: isFacebookComment && commentSource === 'page' && Boolean(commentId) && canInviteToday,
        } : {}),
      })],
  );
}

export async function persistCommunityLead(
  client: PoolClient,
  workspaceId: string,
  artifactId: string,
  actorId: string,
  options: { consentVerified?: boolean } = {},
): Promise<string | null> {
  const artifactRow = (
    await client.query<{
      id: string;
      role: string;
      task_id: string;
      payload: {
        result?: {
          lead_proposal?: LeadProposal | null;
          reply?: string;
        };
      };
    }>(
      `SELECT id, role, task_id, payload FROM content_artifacts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, artifactId],
    )
  ).rows[0];

  if (!artifactRow || artifactRow.role !== 'community') return null;

  const direct = artifactRow.task_id ? (await client.query<DirectMessage>(
    `SELECT id, platform, author_contact, author_name, post_url, content, metadata FROM community_messages WHERE workspace_id = $1 AND task_id = $2 AND (platform IN ('facebook_message', 'telegram_message') OR platform IN ('facebook_comment', 'instagram_message', 'instagram_comment', 'zalo_message', 'tiktok_comment')) LIMIT 1`,
    [workspaceId, artifactRow.task_id],
  )).rows[0] : undefined;
  if (direct) await queueDirectReply(client, workspaceId, direct, artifactId, artifactRow.payload?.result ?? {});
  const unanswered = (artifactRow.payload?.result as { missing_facts?: unknown } | undefined)?.missing_facts;
  if (direct?.content && Array.isArray(unanswered) && unanswered.includes('grounded_answer')) {
    // The question goes on the list of what the sources do not cover yet; a failure here never blocks the reply.
    try {
      await client.query('SAVEPOINT sp_knowledge_gap');
      await recordUnansweredQuestion(client, workspaceId, direct.content);
      await client.query('RELEASE SAVEPOINT sp_knowledge_gap');
    } catch {
      await client.query('ROLLBACK TO SAVEPOINT sp_knowledge_gap').catch(() => {});
    }
  }

  const proposal = artifactRow.payload?.result?.lead_proposal;
  if (!proposal) {
    // If no lead proposal was generated (e.g. pure informational reply), mark the linked message as
    // replied upon approval; a direct message is marked only once the worker has sent the reply.
    if (artifactRow.task_id && !direct) {
      await client.query(
        `UPDATE community_messages SET status = 'replied', updated_at = NOW()
         WHERE workspace_id = $1 AND task_id = $2 AND status IN ('received', 'queued')`,
        [workspaceId, artifactRow.task_id],
      );
    }
    return null;
  }

  // Check if community message is linked to this task
  const msgRow = (
    await client.query<{
      id: string;
      author_name: string;
      author_contact: string | null;
      content: string;
    }>(
      `SELECT id, author_name, author_contact, content FROM community_messages WHERE workspace_id = $1 AND task_id = $2 LIMIT 1`,
      [workspaceId, artifactRow.task_id],
    )
  ).rows[0];

  const contactEmail =
    proposal.contact?.email ||
    (msgRow?.author_contact?.includes('@') ? msgRow.author_contact : null) ||
    null;

  const contactName = msgRow?.author_name || 'Community Member';
  // A direct message's author_contact is a platform user id, not a phone number.
  const phoneNumber =
    proposal.contact?.phone ||
    (!direct && !msgRow?.author_contact?.includes('@') ? msgRow?.author_contact : null);

  const rawTopic = msgRow?.content?.replace(/\s+/g, ' ').trim();
  const interestTopic = rawTopic ? rawTopic.slice(0, 100) : 'Community Consultation';
  const notes = `Lead originated from Community inquiry: "${(msgRow?.content || 'Community question').slice(0, 200)}". Reply draft: "${(artifactRow.payload?.result?.reply || '').slice(0, 200)}"`;

  const idempotencyKey = `community-lead-${artifactId}`;
  const payloadHash = createHash('sha256')
    .update(JSON.stringify({ contactEmail, contactName, phoneNumber, idempotencyKey }))
    .digest('hex');

  const leadId = randomUUID();

  const insertRes = await client.query<{ lead_id: string }>(
    `INSERT INTO leads (
      lead_id, workspace_id, site_id, idempotency_key, payload_hash,
      contact_email, contact_name, phone_number, interest_topic,
      consent_accepted, consent_policy_version, utm_source, utm_medium,
      utm_campaign, lead_status, lead_owner, notes, context
    ) VALUES (
      $1, $2, 'tripc', $3, $4,
      $5, $6, $7, $8,
      $12, $13, 'community', 'social_comment',
      'expat_inquiry', 'New', $9, $10,
      $11
    ) ON CONFLICT (workspace_id, idempotency_key) DO UPDATE
      SET updated_at = NOW()
    RETURNING lead_id`,
    [
      leadId,
      workspaceId,
      idempotencyKey,
      payloadHash,
      contactEmail,
      contactName,
      phoneNumber,
      interestTopic,
      actorId,
      notes,
      JSON.stringify({
        artifact_id: artifactId,
        task_id: artifactRow.task_id,
        intent: proposal.intent,
      }),
      // A person's approval is the consent check; the scheduler has only the customer's own message.
      options.consentVerified !== false,
      options.consentVerified !== false ? 'community-consent-v1' : 'community-unverified',
    ],
  );

  const savedLeadId = insertRes.rows[0]?.lead_id || leadId;

  // Link to community message if present
  if (msgRow) {
    // Direct messages become 'replied' only after the worker has actually sent the reply.
    await client.query(
      direct
        ? `UPDATE community_messages SET lead_id = $3, updated_at = NOW() WHERE workspace_id = $1 AND id = $2`
        : `UPDATE community_messages SET lead_id = $3, status = 'replied', updated_at = NOW() WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, msgRow.id, savedLeadId],
    );
  }

  return savedLeadId;
}
