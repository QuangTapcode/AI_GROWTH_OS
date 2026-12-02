import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { readJsonBody, requireWorkspaceRole } from '@/lib/workspaceRoute';
import { GoogleMapsSpecialistService } from '@/modules/gmaps/specialist';

export async function POST(
  request: NextRequest,
  { params }: { params: { workspace_id: string } }
) {
  try {
    await requireWorkspaceRole(request, params.workspace_id, ['owner', 'editor']);
    const body = (await readJsonBody(request)) as {
      review_id?: string;
      reply_text?: string;
    };
    const { review_id, reply_text } = body;
    if (!review_id) {
      return NextResponse.json({ ok: false, error: 'review_id is required' }, { status: 400 });
    }

    const service = new GoogleMapsSpecialistService();
    const updated = await service.replyToReview(params.workspace_id, review_id, reply_text);
    return NextResponse.json({ ok: true, item: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
