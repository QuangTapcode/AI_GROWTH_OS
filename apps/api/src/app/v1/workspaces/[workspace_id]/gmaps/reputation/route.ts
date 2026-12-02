import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { readJsonBody, requireWorkspaceRole } from '@/lib/workspaceRoute';
import { GoogleMapsSpecialistService } from '@/modules/gmaps/specialist';

export async function GET(
  request: NextRequest,
  { params }: { params: { workspace_id: string } }
) {
  try {
    await requireWorkspaceRole(request, params.workspace_id);
    const service = new GoogleMapsSpecialistService();
    const [overview, items, agentArtifacts] = await Promise.all([
      service.getOverview(params.workspace_id),
      service.listItems(params.workspace_id),
      service.listExistingAgentArtifacts(params.workspace_id, 30),
    ]);
    return NextResponse.json({ ok: true, overview, items, agent_artifacts: agentArtifacts });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { workspace_id: string } }
) {
  try {
    await requireWorkspaceRole(request, params.workspace_id, ['owner', 'editor']);
    const body = ((await readJsonBody(request).catch(() => ({}))) ?? {}) as Record<string, unknown>;
    const service = new GoogleMapsSpecialistService();

    if (body.action === 'rewrite_with_agent') {
      const result = await service.rewritePostsWithExistingAgents(params.workspace_id, {
        postId: typeof body.post_id === 'string' ? body.post_id : undefined,
        sourceArtifactId: typeof body.source_artifact_id === 'string' ? body.source_artifact_id : undefined,
        rewriteAllTemplates: Boolean(body.rewrite_all_templates),
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === 'create_from_agent_artifact' && body.source_artifact_id) {
      const post = await service.createPostFromExistingAgentArtifact(params.workspace_id, {
        sourceArtifactId: String(body.source_artifact_id),
        assetId: body.asset_id ? String(body.asset_id) : undefined,
        spotName: body.spot_name ? String(body.spot_name) : undefined,
      });
      if (!post) {
        return NextResponse.json({ ok: false, error: 'Không tìm thấy bài viết gốc từ Agent.' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, post });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (error) {
    return handleApiError(error);
  }
}
