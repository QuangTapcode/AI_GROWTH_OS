import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { requireRole, resolveTenantContext } from "@/lib/tenant";
import { publishOrRetryTikTokVideo } from "@/modules/integrations/tiktok";

export async function POST(
  req: NextRequest,
  { params }: { params: { workspace_id: string; video_id: string } },
) {
  try {
    const user = authenticateUser(req);
    const ctx = await resolveTenantContext(user, params.workspace_id);
    requireRole(ctx, ["owner", "editor"]);

    const result = await publishOrRetryTikTokVideo({
      workspaceId: params.workspace_id,
      videoId: params.video_id,
      actorUserId: user.id,
      actorRole: ctx.role,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
