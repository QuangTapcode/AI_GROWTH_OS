import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { requireRole, resolveTenantContext } from "@/lib/tenant";
import { publishTikTokVideoNow } from "@/modules/integrations/tiktok";

const uuidCheck = z.string().uuid();

export async function POST(
  req: NextRequest,
  { params }: { params: { workspace_id: string; video_id: string } },
) {
  try {
    const user = authenticateUser(req);
    const ctx = await resolveTenantContext(user, params.workspace_id);
    requireRole(ctx, ["owner", "editor"]);

    if (!uuidCheck.safeParse(params.video_id).success) {
      throw new AppError(422, "VALIDATION_FAILED", "video_id không đúng định dạng UUID.");
    }

    let body: Record<string, unknown> = {};
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }

    const result = await publishTikTokVideoNow({
      workspaceId: params.workspace_id,
      videoId: params.video_id,
      actorUserId: user.id,
      actorRole: ctx.role,
      libraryFilename:
        typeof body.library_filename === "string" && body.library_filename.trim()
          ? body.library_filename.trim()
          : null,
      privacyLevel:
        typeof body.privacy_level === "string" && body.privacy_level.trim()
          ? body.privacy_level.trim()
          : null,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

