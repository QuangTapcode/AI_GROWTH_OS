import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { resolveTenantContext } from "@/lib/tenant";
import { listTikTokLibraryFiles } from "@/modules/integrations/tiktok";

export async function GET(
  req: NextRequest,
  { params }: { params: { workspace_id: string } },
) {
  try {
    const user = authenticateUser(req);
    await resolveTenantContext(user, params.workspace_id);
    const items = await listTikTokLibraryFiles(params.workspace_id);
    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

