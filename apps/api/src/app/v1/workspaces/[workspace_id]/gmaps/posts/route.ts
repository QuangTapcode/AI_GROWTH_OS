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
    const posts = await service.listItems(params.workspace_id, 'local_post');
    return NextResponse.json({ ok: true, posts });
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
    const body = (await readJsonBody(request)) as {
      content?: string;
      image_url?: string;
      asset_id?: string;
    };
    const { content, image_url, asset_id } = body;

    const service = new GoogleMapsSpecialistService();

    if (asset_id) {
      const created = await service.publishPostFromDriveAsset(params.workspace_id, asset_id);
      if (!created) {
        return NextResponse.json({ ok: false, error: 'Asset not found or failed to generate' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, post: created }, { status: 201 });
    }

    if (!content) {
      return NextResponse.json({ ok: false, error: 'content or asset_id is required' }, { status: 400 });
    }

    const created = await service.createLocalPost(params.workspace_id, content, image_url);
    return NextResponse.json({ ok: true, post: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
