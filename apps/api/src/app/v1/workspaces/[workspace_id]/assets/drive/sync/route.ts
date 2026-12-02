import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { readJsonBody, requireWorkspaceRole } from '@/lib/workspaceRoute';
import { DriveAssetIngestionService } from '@/modules/assets/drive';
import { GoogleMapsSpecialistService } from '@/modules/gmaps/specialist';

export async function POST(
  request: NextRequest,
  { params }: { params: { workspace_id: string } }
) {
  try {
    await requireWorkspaceRole(request, params.workspace_id, ['owner', 'editor']);
    const body = ((await readJsonBody(request).catch(() => ({}))) ?? {}) as Record<string, unknown>;
    const service = new DriveAssetIngestionService();
    const gmapsService = new GoogleMapsSpecialistService();

    if (body.spot_name) {
      const asset = await service.addAsset(params.workspace_id, {
        file_name: (body.file_name as string | undefined) || `${String(body.spot_name).replace(/\s+/g, '_')}_${Date.now()}.jpg`,
        file_url: (body.file_url as string | undefined) || 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800',
        spot_name: String(body.spot_name),
        spot_notes: body.spot_notes ? String(body.spot_notes) : undefined,
      });
      await gmapsService.autoPublishAllStagedDriveAssets(params.workspace_id).catch(() => {});
      const allAssets = await service.listStagedAssets(params.workspace_id, false);
      return NextResponse.json({ ok: true, asset, queued_assets: allAssets });
    }

    const result = await service.syncDriveFolder(
      params.workspace_id,
      typeof body.folder_url === 'string' ? body.folder_url : undefined
    );
    await gmapsService.autoPublishAllStagedDriveAssets(params.workspace_id).catch(() => {});
    const allAssets = await service.listStagedAssets(
      params.workspace_id,
      !result.is_real_drive
    );
    return NextResponse.json({
      ok: true,
      result,
      queued_assets: allAssets.length > 0 ? allAssets : result.items,
      folder_url: result.folder_url,
      message: result.message
        ? `${result.message} • Agent 5 đã tự động soạn sẵn bản nháp đánh giá Local SEO cho các ảnh mới trong hàng chờ!`
        : undefined,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
