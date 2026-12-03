import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { requireRole, resolveTenantContext } from "@/lib/tenant";
import {
  deleteTikTokLibraryFile,
  resolveTikTokLibraryFilePath,
  verifyTikTokLibraryStreamParams,
} from "@/modules/integrations/tiktok";

export async function GET(
  req: NextRequest,
  { params }: { params: { workspace_id: string; filename: string } },
) {
  try {
    const filename = decodeURIComponent(params.filename);
    const exp = req.nextUrl.searchParams.get("exp");
    const sig = req.nextUrl.searchParams.get("sig");

    if (exp && sig) {
      if (!verifyTikTokLibraryStreamParams(params.workspace_id, filename, exp, sig)) {
        throw new AppError(401, "INVALID_STREAM_SIGNATURE", "Liên kết xem video đã hết hạn hoặc không hợp lệ.");
      }
    } else {
      const user = authenticateUser(req);
      await resolveTenantContext(user, params.workspace_id);
    }

    const fullPath = resolveTikTokLibraryFilePath(params.workspace_id, filename);
    if (!fs.existsSync(fullPath)) {
      throw new AppError(404, "LIBRARY_FILE_NOT_FOUND", "Không tìm thấy file video trong kho lưu trữ.");
    }

    const stat = fs.statSync(fullPath);
    const fileSize = stat.size;
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = ext === ".mov" ? "video/quicktime" : "video/mp4";
    const rangeHeader = req.headers.get("range");

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
          return new NextResponse(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${fileSize}` },
          });
        }
        const chunkSize = end - start + 1;
        const buf = Buffer.allocUnsafe(chunkSize);
        const fd = fs.openSync(fullPath, "r");
        try {
          fs.readSync(fd, buf, 0, chunkSize, start);
        } finally {
          fs.closeSync(fd);
        }
        return new NextResponse(new Uint8Array(buf), {
          status: 206,
          headers: {
            "Content-Type": contentType,
            "Content-Length": String(chunkSize),
            "Content-Range": `bytes ${start}-${end}/${fileSize}`,
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, max-age=300",
          },
        });
      }
    }

    const data = fs.readFileSync(fullPath);
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(fileSize),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { workspace_id: string; filename: string } },
) {
  try {
    const user = authenticateUser(req);
    const ctx = await resolveTenantContext(user, params.workspace_id);
    requireRole(ctx, ["owner", "editor"]);

    const filename = decodeURIComponent(params.filename);
    const result = await deleteTikTokLibraryFile(params.workspace_id, filename);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

