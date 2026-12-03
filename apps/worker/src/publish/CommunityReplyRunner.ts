import type { Pool } from 'pg';
import { FacebookGroupBot } from './FacebookGroupBot';
import { TikTokStudioBot, truncateTikTokReply } from './TikTokStudioBot';

export type SendReply = (recipient: string, text: string) => Promise<{ message_id?: string }>;
export type SendPageCommentReply = (commentId: string, text: string) => Promise<{ id?: string; message_id?: string }>;
export type SendPrivateReply = (commentId: string, text: string) => Promise<{ message_id?: string }>;
export type SendGroupCommentReply = (params: {
  postUrl: string;
  authorName?: string;
  questionSnippet?: string;
  replyText: string;
}) => Promise<{ success: boolean; message: string; verified?: boolean; alreadyReplied?: boolean }>;
export type SendTikTokCommentReply = (params: {
  commentKey?: string;
  videoUrl?: string;
  authorName?: string;
  authorHandle?: string;
  commentSnippet?: string;
  replyText: string;
}) => Promise<{
  success: boolean;
  message_id?: string;
  message: string;
  verified?: boolean;
  alreadyReplied?: boolean;
  errorCode?: string;
}>;

export interface CommentReplyHandlers {
  sendPageComment?: SendPageCommentReply;
  sendPrivateReply?: SendPrivateReply;
  sendGroupComment?: SendGroupCommentReply;
  sendInstagramComment?: SendPageCommentReply;
  sendZalo?: SendReply;
  sendTikTokComment?: SendTikTokCommentReply;
}

export const sendTikTokCommentReply: SendTikTokCommentReply = async (params) => {
  const cleanReply = truncateTikTokReply(params.replyText, 150);
  if (!cleanReply) {
    return { success: false, errorCode: 'EMPTY_REPLY', message: 'Nội dung trả lời không được để trống.' };
  }

  const businessToken = process.env.TIKTOK_BUSINESS_ACCESS_TOKEN?.trim();
  const businessId = process.env.TIKTOK_BUSINESS_ID?.trim();
  const videoIdMatch = params.videoUrl?.match(/\/video\/(\d+)/);
  if (businessToken && businessId && params.commentKey && !params.commentKey.startsWith('tt_cmt_') && videoIdMatch?.[1]) {
    const resp = await fetch('https://business-api.tiktok.com/open_api/v1.3/business/comment/reply/create/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Access-Token': businessToken,
      },
      body: JSON.stringify({
        business_id: businessId,
        video_id: videoIdMatch[1],
        comment_id: params.commentKey,
        text: cleanReply,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await resp.json().catch(() => ({}))) as {
      code?: number;
      message?: string;
      data?: { comment_id?: string };
    };
    if (!resp.ok || (body.code !== undefined && body.code !== 0)) {
      throw new Error(`TIKTOK_BUSINESS_REPLY_FAILED: ${body.message || `HTTP ${resp.status}`}`);
    }
    return {
      success: true,
      message_id: body.data?.comment_id || params.commentKey,
      verified: true,
      message: 'Đã trả lời bình luận TikTok qua Business API.',
    };
  }

  const res = await new TikTokStudioBot().replyToComment({
    commentKey: params.commentKey,
    videoUrl: params.videoUrl,
    authorName: params.authorName,
    authorHandle: params.authorHandle,
    commentSnippet: params.commentSnippet,
    replyText: cleanReply,
  });
  return {
    success: res.success,
    message_id: params.commentKey,
    message: res.message,
    verified: res.verified,
    alreadyReplied: res.alreadyReplied,
    errorCode: res.errorCode,
  };
};

/** Instagram Graph API: trả lời công khai dưới bình luận (`POST /{ig-comment-id}/replies`). */
export const sendInstagramCommentReply: SendPageCommentReply = async (commentId, text) => {
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!token) throw new Error('INSTAGRAM_COMMENT_NOT_CONFIGURED');
  const version = process.env.META_GRAPH_API_VERSION ?? 'v20.0';
  const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(commentId)}/replies`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: text }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { id?: string; error?: { message?: string; code?: number } };
  if (!response.ok || !body.id) {
    throw new Error(`INSTAGRAM_COMMENT_REFUSED: (#${body.error?.code ?? response.status}) ${body.error?.message ?? 'request failed'}`);
  }
  return { id: body.id, message_id: body.id };
};

/** Zalo Official Account API v3: tin nhắn tư vấn (khách đã nhắn OA trong 7 ngày). */
export const sendZaloOaMessage: SendReply = async (recipient, text) => {
  const token = process.env.ZALO_OA_ACCESS_TOKEN;
  if (!token) throw new Error('ZALO_NOT_CONFIGURED');
  const response = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
    method: 'POST',
    headers: { 'content-type': 'application/json', access_token: token },
    body: JSON.stringify({ recipient: { user_id: recipient }, message: { text: text.slice(0, 2000) } }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { error?: number; message?: string; data?: { message_id?: string } };
  if (!response.ok || (typeof body.error === 'number' && body.error !== 0)) {
    throw new Error(`ZALO_REFUSED: (#${body.error ?? response.status}) ${body.message ?? 'request failed'}`);
  }
  return { message_id: body.data?.message_id };
};

/** Messenger Send API with the server-side Page token; the token never leaves this process. */
export const sendMessengerReply: SendReply = async (recipient, text) => {
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!token) throw new Error('MESSENGER_NOT_CONFIGURED');
  const version = process.env.META_GRAPH_API_VERSION ?? 'v20.0';
  const response = await fetch(`https://graph.facebook.com/${version}/me/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ recipient: { id: recipient }, message: { text }, messaging_type: 'RESPONSE' }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { message_id?: string; error?: { message?: string; code?: number } };
  if (!response.ok) throw new Error(`MESSENGER_REFUSED: (#${body.error?.code ?? response.status}) ${body.error?.message ?? 'request failed'}`);
  return body;
};

/** Meta Graph API public reply directly underneath a Fanpage comment (`POST /{comment_id}/comments`). */
export const sendPageCommentReply: SendPageCommentReply = async (commentId, text) => {
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!token) throw new Error('PAGE_COMMENT_NOT_CONFIGURED');
  const version = process.env.META_GRAPH_API_VERSION ?? 'v20.0';
  const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(commentId)}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: text }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { id?: string; error?: { message?: string; code?: number } };
  if (!response.ok || !body.id) {
    throw new Error(`COMMENT_REPLY_REFUSED: (#${body.error?.code ?? response.status}) ${body.error?.message ?? 'request failed'}`);
  }
  return { id: body.id, message_id: body.id };
};

/** Meta Graph API Private Reply tied to a Page comment (`recipient: { comment_id }`). */
export const sendPrivateReplyToComment: SendPrivateReply = async (commentId, text) => {
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!token) throw new Error('MESSENGER_NOT_CONFIGURED');
  const version = process.env.META_GRAPH_API_VERSION ?? 'v20.0';
  const response = await fetch(`https://graph.facebook.com/${version}/me/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ recipient: { comment_id: commentId }, message: { text } }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { message_id?: string; error?: { message?: string; code?: number } };
  if (!response.ok) {
    throw new Error(`PRIVATE_REPLY_REFUSED: (#${body.error?.code ?? response.status}) ${body.error?.message ?? 'request failed'}`);
  }
  return body;
};

/** Replies to a Facebook Group comment thread using the Playwright Admin session. */
export const sendGroupCommentReply: SendGroupCommentReply = async ({ postUrl, authorName, questionSnippet, replyText }) => {
  const bot = new FacebookGroupBot();
  return await bot.replyToGroupComment({
    postUrl,
    authorName,
    commentSnippet: questionSnippet,
    replyText,
    headless: true,
  });
};

export type TelegramInlineKeyboardMarkup = {
  inline_keyboard: Array<Array<{ text: string; url?: string }>>;
};

export type SendTelegramReply = (
  chatId: string,
  text: string,
  businessConnectionId?: string,
  options?: {
    reply_markup?: TelegramInlineKeyboardMarkup;
    reply_to_message_id?: number;
    message_thread_id?: number;
  },
) => Promise<{ message_id?: string }>;

/** Telegram Bot API; with a business connection the reply goes out from the connected account. */
export const sendTelegramReply: SendTelegramReply = async (chatId, text, businessConnectionId, options) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_NOT_CONFIGURED');
  const bodyPayload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    business_connection_id: businessConnectionId,
  };
  if (options?.reply_markup) {
    bodyPayload.reply_markup = options.reply_markup;
  }
  if (typeof options?.reply_to_message_id === 'number' && Number.isFinite(options.reply_to_message_id)) {
    bodyPayload.reply_to_message_id = options.reply_to_message_id;
    bodyPayload.allow_sending_without_reply = true;
  }
  if (typeof options?.message_thread_id === 'number' && Number.isFinite(options.message_thread_id)) {
    bodyPayload.message_thread_id = options.message_thread_id;
  }
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { ok?: boolean; error_code?: number; description?: string; result?: { message_id?: number } };
  if (!response.ok || !body.ok) throw new Error(`TELEGRAM_REFUSED: (#${body.error_code ?? response.status}) ${body.description ?? 'request failed'}`);
  return { message_id: body.result?.message_id?.toString() };
};

type CommunityReplyOutboxPayload = {
  message_id: string;
  recipient: string;
  text: string;
  platform?: string;
  business_connection_id?: string;
  reply_markup?: TelegramInlineKeyboardMarkup;
  reply_to_message_id?: number;
  message_thread_id?: number;
  should_community_invite?: boolean;
  comment_id?: string;
  comment_source?: 'page' | 'group' | 'tiktok';
  post_url?: string;
  video_url?: string;
  author_name?: string;
  author_handle?: string;
  question_snippet?: string;
  comment_snippet?: string;
  should_private_invite?: boolean;
  invite_group_url?: string;
  community_name?: string;
};

/**
 * Sends approved Community replies queued as `community.reply` outbox events. A message becomes
 * 'replied' only after the platform accepted the reply; a refusal is recorded once and never resent
 * automatically, so a person is not messaged twice.
 */
export class CommunityReplyRunner {
  constructor(
    private readonly pool: Pool,
    private readonly send: SendReply = sendMessengerReply,
    private readonly sendTelegram: SendTelegramReply = sendTelegramReply,
    private readonly commentHandlers: CommentReplyHandlers = {},
  ) {}

  async runOnce(): Promise<'idle' | 'sent' | 'failed'> {
    const event = (await this.pool.query<{ id: string; workspace_id: string; payload: CommunityReplyOutboxPayload }>(`
      UPDATE outbox_events SET status = 'processing', retry_count = retry_count + 1
       WHERE id = (SELECT id FROM outbox_events WHERE event_type = 'community.reply' AND status = 'pending'
                    ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
       RETURNING id, workspace_id, payload`)).rows[0];
    if (!event) return 'idle';
    const {
      message_id: messageId,
      recipient,
      text,
      platform,
      business_connection_id: businessConnectionId,
      reply_markup: replyMarkup,
      reply_to_message_id: replyToMessageId,
      message_thread_id: messageThreadId,
      should_community_invite: shouldCommunityInvite,
      comment_id: explicitCommentId,
      comment_source: commentSource,
      post_url: postUrl,
      video_url: videoUrl,
      author_name: authorName,
      author_handle: authorHandle,
      question_snippet: questionSnippet,
      comment_snippet: commentSnippet,
      should_private_invite: shouldPrivateInvite,
      invite_group_url: inviteGroupUrl,
      community_name: communityName,
    } = event.payload;
    // One question, one answer: another path (hub auto-reply, a person, an earlier event) may have answered it already.
    if (messageId) {
      const current = (await this.pool.query<{ status: string }>(
        `SELECT status FROM community_messages WHERE workspace_id = $1 AND id = $2`,
        [event.workspace_id, messageId],
      )).rows[0];
      if (current?.status === 'replied') {
        await this.pool.query(`UPDATE outbox_events SET status = 'published', published_at = now() WHERE id = $1`, [event.id]);
        return 'idle';
      }
    }
    try {
      let sent: { message_id?: string } = {};
      const extraMeta: Record<string, unknown> = {};

      if (platform === 'telegram_message') {
        const tgOptions: {
          reply_markup?: TelegramInlineKeyboardMarkup;
          reply_to_message_id?: number;
          message_thread_id?: number;
        } = {};
        if (replyMarkup) tgOptions.reply_markup = replyMarkup;
        if (typeof replyToMessageId === 'number' && Number.isFinite(replyToMessageId)) {
          tgOptions.reply_to_message_id = replyToMessageId;
        }
        if (typeof messageThreadId === 'number' && Number.isFinite(messageThreadId)) {
          tgOptions.message_thread_id = messageThreadId;
        }
        sent = Object.keys(tgOptions).length > 0
          ? await this.sendTelegram(recipient, text, businessConnectionId, tgOptions)
          : await this.sendTelegram(recipient, text, businessConnectionId);
        extraMeta.reply_channel = 'telegram_bot';
        if (shouldCommunityInvite && inviteGroupUrl) {
          extraMeta.community_invite_sent = true;
          extraMeta.invite_group_url = inviteGroupUrl;
          await this.pool.query(
            `INSERT INTO community_invite_logs (workspace_id, target_ref, display_name, channel, status, detail)
             VALUES ($1, $2, $3, 'telegram_community_invite', 'invited', $4)`,
            [
              event.workspace_id,
              `tg:${recipient}`.slice(0, 255),
              (authorName || 'Telegram user').slice(0, 255),
              `Telegram bot CTA invite (${inviteGroupUrl})`.slice(0, 500),
            ],
          ).catch(() => {});
        }
      } else if (platform === 'facebook_comment') {
        const snippet = questionSnippet ?? commentSnippet;
        const targetCommentId = (explicitCommentId || recipient).replace(/^comment:/, '');
        if (commentSource === 'group') {
          if (!postUrl) throw new Error('GROUP_COMMENT_MISSING_POST_URL');
          const groupHandler = this.commentHandlers.sendGroupComment ?? sendGroupCommentReply;
          const groupRes = await groupHandler({ postUrl, authorName, questionSnippet: snippet, replyText: text });
          if (!groupRes.success) throw new Error(`GROUP_COMMENT_REFUSED: ${groupRes.message}`);
          sent = { message_id: `grp_reply:${targetCommentId}` };
          extraMeta.reply_channel = 'facebook_group_comment';
          extraMeta.reply_threaded = true;
          extraMeta.reply_verified = groupRes.verified ?? null;
          if (groupRes.alreadyReplied) extraMeta.reply_already_in_thread = true;
          extraMeta.post_url = postUrl;
        } else {
          const pageHandler = this.commentHandlers.sendPageComment ?? sendPageCommentReply;
          let publicReplied = false;
          try {
            const pageRes = await pageHandler(targetCommentId, text);
            sent = { message_id: pageRes.message_id ?? pageRes.id };
            extraMeta.reply_channel = 'facebook_page_comment';
            publicReplied = true;
          } catch (pageErr) {
            const errMsg = (pageErr as Error).message || '';
            const isMetaPermissionBlock =
              errMsg.includes('#200') ||
              errMsg.includes('pages_manage_engagement') ||
              errMsg.includes('App Review');
            if (!isMetaPermissionBlock) {
              throw pageErr;
            }
            // Fallback 1: Official Meta Private Reply (uses pages_messaging, no pages_manage_engagement needed)
            try {
              const privHandler = this.commentHandlers.sendPrivateReply ?? sendPrivateReplyToComment;
              const privRes = await privHandler(targetCommentId, text);
              sent = { message_id: privRes.message_id ?? `priv_reply:${targetCommentId}` };
              extraMeta.reply_channel = 'facebook_page_private_reply_fallback';
              extraMeta.public_comment_blocked_reason = errMsg.slice(0, 240);
            } catch (privErr) {
              // Fallback 2: Authenticated Facebook Admin browser session if postUrl is available
              if (postUrl) {
                const groupHandler = this.commentHandlers.sendGroupComment ?? sendGroupCommentReply;
                const browserRes = await groupHandler({ postUrl, authorName, questionSnippet: snippet, replyText: text });
                if (browserRes.success) {
                  sent = { message_id: `page_bot_reply:${targetCommentId}` };
                  extraMeta.reply_channel = 'facebook_page_browser_fallback';
                  extraMeta.public_comment_blocked_reason = errMsg.slice(0, 240);
                } else {
                  throw new Error(`${errMsg} | private_fallback=${(privErr as Error).message} | browser_fallback=${browserRes.message}`);
                }
              } else {
                throw new Error(`${errMsg} | private_fallback=${(privErr as Error).message}`);
              }
            }
          }

          if (publicReplied && shouldPrivateInvite && inviteGroupUrl) {
            try {
              const quotaRow = (await this.pool.query<{ sent_today: number; daily_limit: number }>(
                `SELECT
                   (SELECT count(*)::int FROM community_invite_logs WHERE workspace_id = $1 AND status = 'invited' AND invited_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')) AS sent_today,
                   COALESCE((SELECT daily_invite_limit FROM community_hub_settings WHERE workspace_id = $1), 12) AS daily_limit`,
                [event.workspace_id],
              )).rows[0];
              const limit = Math.max(10, Math.min(15, quotaRow?.daily_limit ?? 12));
              if ((quotaRow?.sent_today ?? 0) < limit) {
                const privHandler = this.commentHandlers.sendPrivateReply ?? sendPrivateReplyToComment;
                const greetingName = authorName ? ` ${authorName}` : '';
                const groupTitle = communityName || 'Cộng đồng Du lịch & Sống tại Việt Nam';
                const inviteText = `Chào${greetingName}! Bên mình vừa trả lời bình luận của bạn. Mời bạn tham gia nhóm "${groupTitle}" để nhận thêm nhiều cẩm nang & hỏi đáp thực tế: ${inviteGroupUrl}`;
                const privRes = await privHandler(targetCommentId, inviteText);
                extraMeta.private_invite_sent = true;
                extraMeta.private_invite_message_id = privRes.message_id ?? null;
                await this.pool.query(
                  `INSERT INTO community_invite_logs (workspace_id, target_ref, display_name, channel, status, detail)
                   VALUES ($1, $2, $3, 'page_private_reply_invite', 'invited', $4)`,
                  [
                    event.workspace_id,
                    `cmt:${targetCommentId}`.slice(0, 255),
                    (authorName || 'Người bình luận Fanpage').slice(0, 255),
                    `Private reply invite (msg: ${privRes.message_id ?? 'sent'})`,
                  ],
                ).catch(() => {});
              } else {
                extraMeta.private_invite_sent = false;
                extraMeta.private_invite_note = 'daily_quota_reached';
              }
            } catch (privErr) {
              extraMeta.private_invite_sent = false;
              extraMeta.private_invite_error = (privErr as Error).message.slice(0, 240);
            }
          }
        }
      } else if (platform === 'instagram_comment') {
        const igHandler = this.commentHandlers.sendInstagramComment ?? sendInstagramCommentReply;
        const igRes = await igHandler((explicitCommentId || recipient).replace(/^comment:/, ''), text);
        sent = { message_id: igRes.message_id ?? igRes.id };
        extraMeta.reply_channel = 'instagram_comment';
      } else if (platform === 'tiktok_comment') {
        const ttHandler = this.commentHandlers.sendTikTokComment ?? sendTikTokCommentReply;
        const cleanCommentKey = (explicitCommentId || recipient || '').replace(/^comment:/, '') || undefined;
        const ttRes = await ttHandler({
          commentKey: cleanCommentKey,
          videoUrl: videoUrl || postUrl,
          authorName,
          authorHandle,
          commentSnippet: commentSnippet || questionSnippet,
          replyText: text,
        });
        if (!ttRes.success) {
          throw new Error(`${ttRes.errorCode ?? 'TIKTOK_COMMENT_REPLY_FAILED'}: ${ttRes.message}`);
        }
        sent = { message_id: ttRes.message_id ?? cleanCommentKey };
        extraMeta.reply_channel = 'tiktok_comment';
        extraMeta.reply_verified = ttRes.verified ?? false;
      } else if (platform === 'zalo_message') {
        sent = await (this.commentHandlers.sendZalo ?? sendZaloOaMessage)(recipient, text);
        extraMeta.reply_channel = 'zalo_oa';
      } else {
        // facebook_message và instagram_message: cùng Send API của Page (Instagram Messaging qua Page token).
        sent = await this.send(recipient, text);
        extraMeta.reply_channel = platform === 'instagram_message' ? 'instagram_dm' : 'messenger';
      }

      if (messageId) await this.pool.query(
        `UPDATE community_messages SET status = 'replied', metadata = metadata || $3::jsonb, updated_at = now()
          WHERE workspace_id = $1 AND id = $2`,
        [event.workspace_id, messageId, JSON.stringify({
          reply_message_id: sent.message_id ?? null,
          reply_text: text,
          replied_at: new Date().toISOString(),
          auto_matched_community: true,
          ...extraMeta,
        })]);
      await this.pool.query(`UPDATE outbox_events SET status = 'published', published_at = now() WHERE id = $1`, [event.id]);
      return 'sent';
    } catch (error) {
      const reason = (error as Error).message.slice(0, 500);
      await this.pool.query(`UPDATE outbox_events SET status = 'failed' WHERE id = $1`, [event.id]);
      await this.pool.query(
        `UPDATE community_messages SET metadata = metadata || $3::jsonb, updated_at = now() WHERE workspace_id = $1 AND id = $2`,
        [event.workspace_id, messageId, JSON.stringify({ reply_error: reason })]);
      return 'failed';
    }
  }
}
