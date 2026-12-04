import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { requireRole, resolveTenantContext } from "@/lib/tenant";
import { getTikTokConnectionSummary } from "@/modules/integrations/tiktok";
import { inspectTikTokSessionFileSafe, runTikTokBotCommand } from "@/modules/integrations/tiktokBotProcess";
import { replyToTikTokCommentViaBot, syncTikTokComments } from "@/modules/community/hub";

export async function GET(
  req: NextRequest,
  { params }: { params: { workspace_id: string } },
) {
  try {
    const user = authenticateUser(req);
    const ctx = await resolveTenantContext(user, params.workspace_id);
    requireRole(ctx, ["owner", "editor", "viewer"]);

    const summary = await getTikTokConnectionSummary(params.workspace_id);
    const session = inspectTikTokSessionFileSafe();
    return NextResponse.json({
      summary,
      browser_session: session,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { workspace_id: string } },
) {
  try {
    const user = authenticateUser(req);
    const ctx = await resolveTenantContext(user, params.workspace_id);
    requireRole(ctx, ["owner", "editor"]);

    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      fresh?: boolean;
      maxComments?: number;
      commentKey?: string;
      videoUrl?: string;
      authorName?: string;
      authorHandle?: string;
      commentSnippet?: string;
      replyText?: string;
    };

    const action = body.action || "status";

    if (action === "status") {
      const summary = await getTikTokConnectionSummary(params.workspace_id);
      const session = inspectTikTokSessionFileSafe();
      return NextResponse.json({
        ok: true,
        action,
        connected: summary.connected,
        isLoggedIn: session.hasAuthCookies,
        accountMask: session.accountMask,
        sessionUpdatedAt: session.updatedAt ?? null,
        summary,
      });
    }

    if (action === "login") {
      const args = body.fresh ? ["login", "--fresh"] : ["login"];
      const res = await runTikTokBotCommand<{
        success?: boolean;
        isLoggedIn?: boolean;
        accountHandle?: string;
        accountMask?: string;
        message?: string;
        detail?: string;
        errorCode?: string;
      }>(args, { timeoutMs: 240_000 });
      const summary = await getTikTokConnectionSummary(params.workspace_id);
      const parsed = res.parsed;
      return NextResponse.json({
        ok: Boolean(parsed?.success ?? (res.code === 0)),
        action,
        connected: summary.connected,
        isLoggedIn: parsed?.isLoggedIn ?? summary.browser_session_connected,
        accountHandle: parsed?.accountHandle,
        accountMask: parsed?.accountMask ?? summary.browser_account_mask ?? undefined,
        summary,
        message:
          parsed?.message ||
          parsed?.detail ||
          res.stderr.trim() ||
          "Hoàn tất mở cửa sổ đăng nhập TikTok Studio.",
        errorCode: parsed?.errorCode,
      });
    }

    if (action === "verify") {
      const res = await runTikTokBotCommand<{
        success?: boolean;
        isLoggedIn?: boolean;
        accountHandle?: string;
        accountMask?: string;
        detail?: string;
      }>(["check"], { timeoutMs: 60_000 });
      const summary = await getTikTokConnectionSummary(params.workspace_id);
      const parsed = res.parsed;
      return NextResponse.json({
        ok: Boolean(parsed?.isLoggedIn),
        action,
        connected: summary.connected,
        isLoggedIn: Boolean(parsed?.isLoggedIn),
        accountHandle: parsed?.accountHandle,
        accountMask: parsed?.accountMask ?? summary.browser_account_mask ?? undefined,
        summary,
        message: parsed?.detail || res.stderr.trim() || "Đã kiểm tra phiên TikTok Studio.",
      });
    }

    if (action === "clear_session") {
      const res = await runTikTokBotCommand<{ success?: boolean; message?: string }>(["clear-session"], {
        timeoutMs: 15_000,
      });
      const summary = await getTikTokConnectionSummary(params.workspace_id);
      return NextResponse.json({
        ok: true,
        action,
        connected: summary.connected,
        isLoggedIn: Boolean(summary.browser_session_connected),
        summary,
        message: res.parsed?.message || "Đã xóa phiên đăng nhập TikTok Studio.",
      });
    }

    if (action === "scan_comments") {
      const syncResult = await syncTikTokComments(params.workspace_id, {
        maxComments: typeof body.maxComments === "number" ? body.maxComments : 30,
      });
      const summary = await getTikTokConnectionSummary(params.workspace_id);
      return NextResponse.json({
        ok: syncResult.ok,
        action,
        connected: summary.connected,
        summary,
        scannedCount: syncResult.scannedCount,
        inserted: syncResult.inserted,
        autoReplied: syncResult.autoReplied,
        replyErrors: syncResult.replyErrors,
        comments: syncResult.comments,
        message: syncResult.message,
        errorCode: syncResult.errorCode,
      });
    }

    if (action === "reply_comment") {
      if (!body.replyText?.trim()) {
        throw new AppError(422, "REPLY_TEXT_REQUIRED", "Vui lòng nhập nội dung trả lời bình luận.");
      }
      const replyResult = await replyToTikTokCommentViaBot(params.workspace_id, {
        commentKey: body.commentKey,
        videoUrl: body.videoUrl,
        authorName: body.authorName,
        authorHandle: body.authorHandle,
        commentSnippet: body.commentSnippet,
        replyText: body.replyText,
      });
      return NextResponse.json({
        ok: replyResult.ok,
        action,
        message: replyResult.message,
        errorCode: replyResult.errorCode,
      });
    }

    throw new AppError(400, "UNSUPPORTED_ACTION", `Hành động TikTok bot không hợp lệ: ${action}`);
  } catch (err) {
    return handleApiError(err);
  }
}
