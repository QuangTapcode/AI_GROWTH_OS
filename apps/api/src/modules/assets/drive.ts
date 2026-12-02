import type { Pool } from "pg";
import { z } from "zod";
import defaultPool from "../../lib/db";
import { AppError } from "../../lib/errors";
import { LlmUnavailableError, MultiLLMAdapterService, parseJsonReply } from "../ai/llmAdapter";
import type { FetchLike } from "../ai/providers";
import { downloadDriveFile, listDriveImages, parseDriveFolderId, MAX_IMAGE_BYTES, type DriveImageFile } from "../google/drive";
import { defaultGoogleAuth, googleOAuthConfigured, type GoogleAuth } from "../google/oauth";
import { loadMerchantProfile } from "../merchant/profile";
import { systemPromptFor } from "../merchant/prompts";

/**
 * Agent 2 — Drive Asset Ingestion.
 * Quét thư mục Google Drive của quán (worker gọi mỗi 20 phút), tải ảnh mới, dùng LLM thị giác
 * (Gemini Vision → OpenAI/Claude khi Gemini lỗi) nhận diện món/ không gian và viết caption gợi thèm.
 * Ảnh tên bắt đầu bằng "logo" được dùng làm watermark, không đăng.
 */
export type AssetType =
  | "food_photo"
  | "drink_photo"
  | "space_ambiance"
  | "menu_board"
  | "people_event"
  | "logo"
  | "other"
  | "destination_photo"
  | "experience_activity"
  | "accommodation_space"
  | "service_menu";
export type AssetStatus = "pending_analysis" | "staged" | "rejected" | "scheduled" | "published" | "archived";

export interface DriveAsset {
  id: string;
  workspace_id: string;
  file_name: string;
  file_url: string;
  drive_file_id: string | null;
  mime_type: string | null;
  asset_type: AssetType;
  vision_tags: string[];
  dish_name: string | null;
  flavor_notes: string | null;
  generated_caption: string | null;
  suggested_channels: string[];
  quality: string | null;
  status: AssetStatus;
  analysis_provider: string | null;
  error_message: string | null;
  folder_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface DiscoveredDriveFile {
  fileId: string;
  fileName: string;
  folderName?: string;
  thumbUrl?: string;
}

const visionSchema = z.object({
  asset_type: z.enum(["food_photo", "drink_photo", "space_ambiance", "menu_board", "people_event", "other"]),
  dish_name: z.string().trim().max(200).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  flavor_notes: z.string().trim().max(500).nullable().optional(),
  caption: z.string().trim().max(600).nullable().optional(),
  quality: z.enum(["good", "blurry", "dark", "not_relevant"]).default("good"),
  suggested_channels: z.array(z.enum(["facebook", "instagram", "google_maps", "tiktok", "facebook_group"])).max(5).optional(),
});
export type VisionResult = z.infer<typeof visionSchema>;

const SUPPORTED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
const MAX_ANALYSES_PER_SCAN = 10;

export function normalizeGoogleDriveImageUrl(rawUrl: string): { fileUrl: string; driveFileId?: string } {
  const trimmed = (rawUrl || "").trim();
  const fileMatch =
    trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,})/) ||
    trimmed.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (fileMatch && (trimmed.includes("drive.google.com") || trimmed.includes("googleusercontent.com"))) {
    const fileId = fileMatch[1];
    return {
      fileUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
      driveFileId: fileId,
    };
  }
  return { fileUrl: trimmed };
}

export function extractGoogleDriveTarget(rawUrl?: string): { kind: "folder" | "file" | "none"; id?: string } {
  if (!rawUrl) return { kind: "none" };
  const url = rawUrl.trim();
  if (!url || url.includes("tripc-vietnam-playbook-assets")) return { kind: "none" };
  const folderMatch = url.match(/\/folders\/([a-zA-Z0-9_-]{15,})/);
  if (folderMatch) return { kind: "folder", id: folderMatch[1] };
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/) || url.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (fileMatch) return { kind: "file", id: fileMatch[1] };
  const idParam = url.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (idParam) return { kind: url.includes("folder") ? "folder" : "file", id: idParam[1] };
  if (/^[a-zA-Z0-9_-]{20,}$/.test(url)) return { kind: "folder", id: url };
  return { kind: "none" };
}

function mapRow(row: any): DriveAsset {
  const analysis = (row.analysis ?? {}) as Record<string, unknown>;
  const rawFileName = String(row.file_name || "");
  const slashIdx = rawFileName.indexOf("/");
  const folderFromPath = slashIdx > 0 ? rawFileName.slice(0, slashIdx) : null;
  return {
    id: row.id,
    workspace_id: row.workspace_id,
    file_name: rawFileName,
    file_url: row.file_url,
    drive_file_id: row.drive_file_id ?? null,
    mime_type: row.mime_type ?? null,
    asset_type: row.asset_type,
    vision_tags: Array.isArray(row.vision_tags) ? row.vision_tags : typeof row.vision_tags === "string" ? JSON.parse(row.vision_tags) : [],
    dish_name: row.dish_name ?? null,
    flavor_notes: row.flavor_notes ?? null,
    generated_caption: row.generated_caption ?? null,
    suggested_channels: Array.isArray(row.suggested_channels) ? row.suggested_channels : [],
    quality: typeof analysis.quality === "string" ? analysis.quality : null,
    status: row.status,
    analysis_provider: row.analysis_provider ?? null,
    error_message: row.error_message ?? null,
    folder_name: typeof analysis.folder_name === "string" ? analysis.folder_name : folderFromPath,
    created_at: new Date(row.created_at).toISOString(),
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date(row.created_at).toISOString(),
  };
}

export interface DriveScanResult {
  status: "ok" | "not_configured" | "not_connected";
  detail?: string;
  listed: number;
  new_files: number;
  analyzed: number;
  rejected: number;
  failed: number;
  remaining: number;
  assets_scanned?: number;
  new_assets_ingested?: number;
  truly_new_assets?: number;
  items?: DriveAsset[];
  is_real_drive?: boolean;
  folder_url?: string;
  subfolders?: string[];
  message?: string;
}

export interface DriveDeps {
  db?: Pick<Pool, "query">;
  llm?: MultiLLMAdapterService;
  auth?: GoogleAuth;
  fetch?: FetchLike;
}

export class DriveAssetIngestionService {
  private readonly db: Pick<Pool, "query">;
  private readonly llm: MultiLLMAdapterService;
  private readonly auth: GoogleAuth;
  private readonly fetchImpl?: FetchLike;

  constructor(deps: DriveDeps | Pick<Pool, "query"> = {}) {
    const d: DriveDeps = "query" in deps ? { db: deps as Pick<Pool, "query"> } : (deps as DriveDeps);
    this.db = d.db ?? defaultPool;
    this.llm = d.llm ?? new MultiLLMAdapterService(this.db);
    this.auth = d.auth ?? defaultGoogleAuth();
    this.fetchImpl = d.fetch;
  }

  async listAssets(workspaceId: string, status?: AssetStatus): Promise<DriveAsset[]> {
    const res = await this.db.query(
      `SELECT * FROM drive_asset_queue WHERE workspace_id = $1::uuid AND ($2::text IS NULL OR status = $2::text)
        ORDER BY COALESCE(drive_modified_at, created_at) DESC LIMIT 200`,
      [workspaceId, status ?? null],
    );
    return res.rows.map(mapRow);
  }

  /** Giữ tên cũ cho UI: danh sách ảnh (không tự seed dữ liệu giả). */
  async listStagedAssets(workspaceId: string, _allowSeed = false): Promise<DriveAsset[]> {
    return this.listAssets(workspaceId);
  }

  async connection(workspaceId: string): Promise<{ folder_id: string | null; connected: boolean; reason?: string; folder_url?: string | null; auth_mode?: string }> {
    const profile = await loadMerchantProfile(this.db, workspaceId);
    const folderId = parseDriveFolderId(profile.links.gdrive);
    if (!folderId) {
      return { folder_id: null, connected: false, reason: "Chưa có link thư mục Google Drive hợp lệ trong mục Kết nối", folder_url: null };
    }
    if (!googleOAuthConfigured() && !this.auth.apiKey()) {
      return {
        folder_id: folderId,
        connected: false,
        reason: "Máy chủ chưa có GOOGLE_OAUTH_* hoặc GOOGLE_API_KEY để đọc Drive",
        folder_url: profile.links.gdrive,
      };
    }
    return { folder_id: folderId, connected: true, folder_url: profile.links.gdrive, auth_mode: googleOAuthConfigured() ? "oauth" : "api_key" };
  }

  async getConfiguredDriveUrl(workspaceId: string): Promise<string> {
    const res = await this.db.query(`SELECT gdrive_url FROM merchant_onboarding WHERE workspace_id = $1::uuid LIMIT 1`, [workspaceId]);
    const url = res.rows[0]?.gdrive_url || "";
    return url.includes("tripc-vietnam-playbook-assets") ? "" : url;
  }

  async saveConfiguredDriveUrl(workspaceId: string, gdriveUrl: string): Promise<void> {
    const clean = gdriveUrl.trim();
    if (!clean) return;
    await this.db.query(
      `INSERT INTO merchant_onboarding (workspace_id, gdrive_url, onboarding_completed, updated_at)
       VALUES ($1::uuid, $2::text, true, NOW())
       ON CONFLICT (workspace_id) DO UPDATE SET gdrive_url = EXCLUDED.gdrive_url, updated_at = NOW()`,
      [workspaceId, clean],
    );
  }

  async clearMockAssets(workspaceId: string): Promise<number> {
    const res = await this.db.query(
      `DELETE FROM drive_asset_queue
       WHERE workspace_id = $1::uuid AND (file_url LIKE '%images.unsplash.com%' OR drive_file_id IS NULL)`,
      [workspaceId],
    );
    return res.rowCount ?? 0;
  }

  private async analyzeImage(
    workspaceId: string,
    file: { name: string; mimeType: string; folderName?: string },
    bytes: Buffer,
  ): Promise<{ result: VisionResult; provider: string }> {
    const profile = await loadMerchantProfile(this.db, workspaceId);
    const prompt = `Phân tích ảnh "${file.name}"${file.folderName ? ` (thư mục "${file.folderName}")` : ""}.
Trả về JSON với các khóa: asset_type, dish_name, tags (3-8 thẻ tiếng Việt), flavor_notes, caption, quality, suggested_channels.`;
    const reply = await this.llm.generate(workspaceId, {
      agent: "asset_manager",
      system: systemPromptFor("asset_manager", profile),
      prompt,
      images: [{ mimeType: file.mimeType === "image/heif" ? "image/heic" : file.mimeType, base64: bytes.toString("base64") }],
      json: true,
      maxTokens: 700,
      timeoutMs: 45_000,
      billable: true,
    });
    const parsed = visionSchema.safeParse(parseJsonReply(reply.text));
    if (!parsed.success) throw new Error(`Vision JSON không hợp lệ: ${parsed.error.issues[0]?.message ?? "unknown"}`);
    return { result: parsed.data, provider: reply.provider_used };
  }

  /** Lưu (hoặc cập nhật nếu file trên Drive đã đổi) bản ghi của ảnh; true nếu đây là ảnh nội dung mới. */
  private async upsertFile(workspaceId: string, file: DriveImageFile): Promise<boolean> {
    const isLogo = /^logo/i.test(file.name);
    const res = await this.db.query(
      `INSERT INTO drive_asset_queue (workspace_id, file_name, file_url, drive_file_id, mime_type, drive_modified_at, thumbnail_url,
                                      asset_type, status, analysis)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (workspace_id, drive_file_id) WHERE drive_file_id IS NOT NULL DO UPDATE
         SET file_name = EXCLUDED.file_name, mime_type = EXCLUDED.mime_type, thumbnail_url = EXCLUDED.thumbnail_url,
             drive_modified_at = EXCLUDED.drive_modified_at,
             status = CASE WHEN drive_asset_queue.drive_modified_at IS DISTINCT FROM EXCLUDED.drive_modified_at
                            AND drive_asset_queue.status IN ('staged', 'rejected', 'pending_analysis')
                           THEN EXCLUDED.status ELSE drive_asset_queue.status END,
             updated_at = NOW()
       RETURNING id, status, (xmax = 0) AS inserted`,
      [
        workspaceId,
        file.name.slice(0, 250),
        file.webViewLink ?? `https://drive.google.com/file/d/${file.id}/view`,
        file.id,
        file.mimeType,
        file.modifiedTime,
        file.thumbnailLink ?? null,
        isLogo ? "logo" : "other",
        isLogo ? "archived" : "pending_analysis",
        JSON.stringify(file.folderName ? { folder_name: file.folderName } : {}),
      ],
    );
    const row = res.rows[0];
    return !isLogo && Boolean(row?.inserted);
  }

  async scanDrive(workspaceId: string): Promise<DriveScanResult> {
    const base = { listed: 0, new_files: 0, analyzed: 0, rejected: 0, failed: 0, remaining: 0 };
    const conn = await this.connection(workspaceId);
    if (!conn.folder_id) return { status: "not_configured", detail: conn.reason, ...base };
    if (!conn.connected) return { status: "not_connected", detail: conn.reason, ...base };

    const files = await listDriveImages(this.auth, conn.folder_id, this.fetchImpl);
    let newFiles = 0;
    for (const file of files) {
      if (await this.upsertFile(workspaceId, file)) newFiles++;
    }
    const pending = (
      await this.db.query(
        `SELECT * FROM drive_asset_queue WHERE workspace_id = $1::uuid AND status = 'pending_analysis' AND drive_file_id IS NOT NULL
          ORDER BY drive_modified_at DESC NULLS LAST`,
        [workspaceId],
      )
    ).rows;

    let analyzed = 0;
    let rejected = 0;
    let failed = 0;
    for (const row of pending.slice(0, MAX_ANALYSES_PER_SCAN)) {
      const mime = String(row.mime_type ?? "");
      if (!SUPPORTED_MIME.has(mime)) {
        await this.db.query(
          `UPDATE drive_asset_queue SET status = 'rejected', error_message = $3, updated_at = NOW() WHERE workspace_id = $1::uuid AND id = $2`,
          [workspaceId, row.id, `Định dạng ${mime || "không rõ"} chưa hỗ trợ`],
        );
        rejected++;
        continue;
      }
      try {
        const bytes = await downloadDriveFile(this.auth, row.drive_file_id, this.fetchImpl);
        const { result, provider } = await this.analyzeImage(
          workspaceId,
          { name: row.file_name, mimeType: mime, folderName: row.analysis?.folder_name },
          bytes,
        );
        const usable = result.quality === "good";
        await this.db.query(
          `UPDATE drive_asset_queue
              SET asset_type = $3, dish_name = $4, flavor_notes = $5, generated_caption = $6, vision_tags = $7::jsonb,
                  suggested_channels = $8, analysis = analysis || $9::jsonb, analysis_provider = $10,
                  status = $11, error_message = $12, updated_at = NOW()
            WHERE workspace_id = $1::uuid AND id = $2`,
          [
            workspaceId,
            row.id,
            result.asset_type,
            result.dish_name ?? null,
            result.flavor_notes ?? null,
            result.caption ?? null,
            JSON.stringify(result.tags),
            result.suggested_channels ?? ["facebook", "instagram", "google_maps"],
            JSON.stringify({ quality: result.quality, analyzed_at: new Date().toISOString() }),
            provider,
            usable ? "staged" : "rejected",
            usable
              ? null
              : `Ảnh ${result.quality === "blurry" ? "bị mờ" : result.quality === "dark" ? "quá tối" : "không liên quan tới quán"} — không nên đăng`,
          ],
        );
        if (usable) analyzed++;
        else rejected++;
      } catch (err) {
        failed++;
        const message = (err as Error).message.slice(0, 300);
        const tooLarge = /quá lớn|413/.test(message);
        await this.db.query(
          `UPDATE drive_asset_queue SET status = $3, error_message = $4, updated_at = NOW() WHERE workspace_id = $1::uuid AND id = $2`,
          [
            workspaceId,
            row.id,
            tooLarge ? "rejected" : "pending_analysis",
            tooLarge ? `Ảnh lớn hơn ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)}MB — hãy nén ảnh trước khi đưa vào Drive` : message,
          ],
        );
        if (err instanceof LlmUnavailableError || (err instanceof AppError && ["LLM_NOT_CONFIGURED", "INSUFFICIENT_CREDITS"].includes(err.code))) break;
      }
    }
    return {
      status: "ok",
      listed: files.length,
      new_files: newFiles,
      analyzed,
      rejected,
      failed,
      remaining: Math.max(0, pending.length - analyzed - rejected - failed),
      assets_scanned: files.length,
      new_assets_ingested: newFiles,
      truly_new_assets: newFiles,
      is_real_drive: true,
    };
  }

  /** Giữ tương thích cho route /assets/drive/sync và public folder link. */
  async syncDriveFolder(workspaceId: string, folderUrl?: string): Promise<DriveScanResult> {
    if (folderUrl && folderUrl.trim()) {
      await this.saveConfiguredDriveUrl(workspaceId, folderUrl.trim());
    }
    const conn = await this.connection(workspaceId);
    if (conn.connected && !folderUrl) {
      return this.scanDrive(workspaceId);
    }

    const effectiveUrl = (folderUrl && folderUrl.trim()) || (await this.getConfiguredDriveUrl(workspaceId));
    const target = extractGoogleDriveTarget(effectiveUrl);
    if (target.kind === "none" || !target.id) {
      return {
        status: conn.folder_id ? "not_connected" : "not_configured",
        detail: conn.reason,
        listed: 0,
        new_files: 0,
        analyzed: 0,
        rejected: 0,
        failed: 0,
        remaining: 0,
        assets_scanned: 0,
        new_assets_ingested: 0,
        items: [],
        is_real_drive: false,
        message: "Chưa cấu hình thư mục Google Drive.",
      };
    }

    if (conn.connected) {
      return this.scanDrive(workspaceId);
    }

    const { files, discoveredSubfolderNames } = await this.discoverFilesFromGoogleDrive(effectiveUrl);
    const items: DriveAsset[] = [];
    let newFiles = 0;
    for (const file of files) {
      const inserted = await this.upsertFile(workspaceId, {
        id: file.fileId,
        name: file.folderName ? `${file.folderName}/${file.fileName}` : file.fileName,
        mimeType: "image/jpeg",
        modifiedTime: new Date().toISOString(),
        thumbnailLink: file.thumbUrl,
        folderName: file.folderName,
      });
      if (inserted) newFiles++;
    }
    const listedRows = await this.listAssets(workspaceId);
    for (const row of listedRows) items.push(row);

    return {
      status: "ok",
      listed: files.length,
      new_files: newFiles,
      analyzed: 0,
      rejected: 0,
      failed: 0,
      remaining: files.length,
      assets_scanned: files.length,
      new_assets_ingested: newFiles,
      truly_new_assets: newFiles,
      items,
      is_real_drive: true,
      folder_url: effectiveUrl,
      subfolders: discoveredSubfolderNames,
      message: `Đã đồng bộ ${files.length} ảnh từ Google Drive.`,
    };
  }

  private async fetchDriveFolderEntries(folderId: string): Promise<{
    folderTitle?: string;
    subfolders: Array<{ id: string; name: string }>;
    files: Array<{ id: string; name: string; thumbUrl?: string }>;
  }> {
    let folderTitle: string | undefined;
    const subfolders: Array<{ id: string; name: string }> = [];
    const files: Array<{ id: string; name: string; thumbUrl?: string }> = [];
    const fn = this.fetchImpl ?? fetch;
    try {
      const embedUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
      const res = await fn(embedUrl, { signal: AbortSignal.timeout(12000) });
      if (res.ok) {
        const html = await res.text();
        const pageTitleMatch = html.match(/<title>([^<]+)<\/title>/i);
        if (pageTitleMatch) {
          const cleaned = pageTitleMatch[1].replace(/\s*-\s*Google Drive\s*$/i, "").trim();
          if (cleaned && !cleaned.startsWith("Google Drive")) folderTitle = cleaned;
        }
        const blocks = html.split('<div class="flip-entry"');
        for (let i = 1; i < blocks.length; i++) {
          const block = blocks[i];
          const idMatch = block.match(/id="entry-([a-zA-Z0-9_-]{15,})"/);
          const hrefMatch = block.match(/<a\s+href="([^"]+)"/i);
          const titleMatch = block.match(/<div\s+class="flip-entry-title">([^<]+)<\/div>/i);
          const thumbMatch = block.match(/<div\s+class="flip-entry-thumb">\s*<img\s+src="([^"]+)"/i);
          if (!idMatch || !titleMatch) continue;
          const entryId = idMatch[1].trim();
          const entryTitle = titleMatch[1].trim();
          const href = hrefMatch ? hrefMatch[1] : "";
          const isFolder = href.includes("/folders/") || block.includes('aria-label="Folder"');
          if (isFolder) subfolders.push({ id: entryId, name: entryTitle });
          else files.push({ id: entryId, name: entryTitle, thumbUrl: thumbMatch?.[1] });
        }
      }
    } catch {
      // ignore timeout
    }
    return { folderTitle, subfolders, files };
  }

  async discoverFilesFromGoogleDrive(rawUrl: string): Promise<{
    files: DiscoveredDriveFile[];
    discoveredFolderIds: string[];
    discoveredSubfolderNames: string[];
  }> {
    const target = extractGoogleDriveTarget(rawUrl);
    if (target.kind === "none" || !target.id) return { files: [], discoveredFolderIds: [], discoveredSubfolderNames: [] };
    if (target.kind === "file") {
      return {
        files: [{ fileId: target.id, fileName: `Drive_Asset_${target.id.slice(0, 8)}.jpg`, folderName: "File lẻ Google Drive" }],
        discoveredFolderIds: [],
        discoveredSubfolderNames: ["File lẻ Google Drive"],
      };
    }
    const entries = await this.fetchDriveFolderEntries(target.id);
    const rootName = entries.folderTitle || "Thư mục gốc";
    return {
      files: entries.files.map((f) => ({ fileId: f.id, fileName: f.name, folderName: rootName, thumbUrl: f.thumbUrl })),
      discoveredFolderIds: [target.id, ...entries.subfolders.map((s) => s.id)],
      discoveredSubfolderNames: entries.subfolders.map((s) => s.name),
    };
  }

  async addAsset(
    workspaceId: string,
    data: { file_name: string; file_url: string; spot_name: string; spot_notes?: string },
  ): Promise<DriveAsset> {
    const normalized = normalizeGoogleDriveImageUrl(data.file_url);
    const res = await this.db.query(
      `INSERT INTO drive_asset_queue (workspace_id, file_name, file_url, drive_file_id, asset_type, dish_name, flavor_notes, status)
       VALUES ($1::uuid, $2, $3, $4, 'destination_photo', $5, $6, 'staged') RETURNING *`,
      [workspaceId, data.file_name, normalized.fileUrl, normalized.driveFileId ?? null, data.spot_name, data.spot_notes ?? null],
    );
    return mapRow(res.rows[0]);
  }

  async getAsset(workspaceId: string, assetId: string): Promise<DriveAsset> {
    const row = (await this.db.query(`SELECT * FROM drive_asset_queue WHERE workspace_id = $1::uuid AND id = $2::uuid`, [workspaceId, assetId])).rows[0];
    if (!row) throw new AppError(404, "ASSET_NOT_FOUND", "Không tìm thấy ảnh");
    return mapRow(row);
  }

  async setStatus(workspaceId: string, assetId: string, status: AssetStatus): Promise<DriveAsset> {
    const row = (
      await this.db.query(`UPDATE drive_asset_queue SET status = $3, updated_at = NOW() WHERE workspace_id = $1::uuid AND id = $2::uuid RETURNING *`, [
        workspaceId,
        assetId,
        status,
      ])
    ).rows[0];
    if (!row) throw new AppError(404, "ASSET_NOT_FOUND", "Không tìm thấy ảnh");
    return mapRow(row);
  }
}
