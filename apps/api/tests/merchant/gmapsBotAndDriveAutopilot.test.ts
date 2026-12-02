import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GoogleMapsSpecialistService } from "../../src/modules/gmaps/specialist";
import { ContentPlannerService } from "../../src/modules/planner/calendar";
import { sendEmail, sendTelegramText } from "../../src/modules/merchant/notify";
import { MultiLLMAdapterService } from "../../src/modules/ai/llmAdapter";
import { createFakeDb, jsonResponse, profileRule } from "./fakeDb";

const WS = "22222222-2222-4222-8222-222222222222";

describe("Merchant Edge & Autopilot Coverage (Agents 1, 2, 3, 5)", () => {
  it("Agent 3: cuối tuần (Thứ 7/Chủ nhật) vẫn lập lịch đủ >= 3 bài Facebook sắp tới", async () => {
    const db = createFakeDb([
      profileRule({ seo_keywords: ["bún chả cá Đà Nẵng"] }, { fanpage_url: "https://fb.com/page" }),
      [/INSERT INTO content_calendar_entries/, () => [{ id: "cal-1" }]],
      [/FROM content_calendar_entries/, () => []],
    ]);
    const llm = {
      generate: async () => ({
        text: JSON.stringify({
          posts: Array.from({ length: 10 }, (_, index) => ({
            index,
            caption: `Bài #${index} bún chả cá Đà Nẵng`,
            hashtags: ["#bunchaca"],
            call_to_action: "Đặt bàn ngay",
          })),
        }),
        provider_used: "gemini",
      }),
    } as unknown as MultiLLMAdapterService;

    // Saturday 2026-11-28 19:00 VN (12:00Z)
    const satPlanner = new ContentPlannerService(db as any, llm, () => new Date("2026-11-28T12:00:00Z"));
    const sat = await satPlanner.generateWeek(WS);
    expect(sat.week_start).toBe("2026-11-30");
    expect(sat.created).toBeGreaterThanOrEqual(7);

    // Sunday 2026-11-29 14:00 VN (07:00Z)
    const sunPlanner = new ContentPlannerService(db as any, llm, () => new Date("2026-11-29T07:00:00Z"));
    const sun = await sunPlanner.generateWeek(WS);
    expect(sun.week_start).toBe("2026-11-30");
    expect(sun.created).toBeGreaterThanOrEqual(7);
  });

  it("Agent 5 + Agent 2: tự tạo nháp local_post từ ảnh Drive staged và không tạo trùng khi gọi lại", async () => {
    let existingPost: Record<string, unknown> | null = null;
    const db = createFakeDb([
      profileRule(),
      [
        /FROM drive_asset_queue WHERE workspace_id = \$1::uuid AND status = 'staged'/,
        () => [
          {
            id: "asset-1",
            file_name: "SonTra/hoang_hon.jpg",
            file_url: "https://drive.google.com/thumbnail?id=abc&sz=w1200",
            drive_file_id: "abc",
            dish_name: "Hoàng hôn Sơn Trà",
            flavor_notes: "Biển xanh và nắng vàng",
            vision_tags: ["Sơn Trà"],
            analysis: { folder_name: "Sơn Trà" },
            status: "staged",
          },
        ],
      ],
      [
        /FROM drive_asset_queue WHERE workspace_id = \$1::uuid AND id = \$2::uuid LIMIT 1/,
        () => [
          {
            id: "asset-1",
            file_name: "SonTra/hoang_hon.jpg",
            file_url: "https://drive.google.com/thumbnail?id=abc&sz=w1200",
            drive_file_id: "abc",
            dish_name: "Hoàng hôn Sơn Trà",
            flavor_notes: "Biển xanh và nắng vàng",
            vision_tags: ["Sơn Trà"],
            analysis: { folder_name: "Sơn Trà" },
            status: "staged",
          },
        ],
      ],
      [/FROM content_artifacts/, () => []],
      [/FROM gmaps_reputation\s+WHERE workspace_id = \$1::uuid AND item_type = 'local_post'/, () => (existingPost ? [existingPost] : [])],
      [
        /INSERT INTO gmaps_reputation/,
        (params) => {
          existingPost = {
            id: "post-1",
            workspace_id: WS,
            item_type: "local_post",
            external_id: null,
            author_name: "Chủ quán",
            author_avatar: null,
            rating: 5,
            content: params[1],
            reply_text: null,
            draft_reply: null,
            replied_at: null,
            reply_source: null,
            seo_keywords: params[2],
            status: params[3],
            error_message: null,
            review_created_at: null,
            created_at: new Date().toISOString(),
            metadata: JSON.parse(String(params[4])),
          };
          return [existingPost];
        },
      ],
    ]);

    const llm = {
      generate: async () => ({ text: "Ghé Bán đảo Sơn Trà đón hoàng hôn tuyệt đẹp và check-in miễn phí cùng bạn bè.", provider_used: "gemini" }),
    } as unknown as MultiLLMAdapterService;

    const svc = new GoogleMapsSpecialistService({ db: db as any, llm });
    const first = await svc.autoPublishAllStagedDriveAssets(WS);
    expect(first.newly_created_count).toBe(1);
    expect(first.posts).toHaveLength(1);

    const second = await svc.autoPublishAllStagedDriveAssets(WS);
    expect(second.newly_created_count).toBe(0);
    expect(second.posts).toHaveLength(1);
  });

  it("Internal Gmaps Autopilot route từ chối request thiếu AUTOMATION_INTERNAL_TOKEN (401)", async () => {
    const saved = process.env.AUTOMATION_INTERNAL_TOKEN;
    process.env.AUTOMATION_INTERNAL_TOKEN = "internal-secret-token";
    const { POST } = await import("@/app/internal/gmaps/autopilot/route");
    const unauthorized = await POST(new NextRequest("http://localhost/internal/gmaps/autopilot", { method: "POST" }));
    expect(unauthorized.status).toBe(401);
    process.env.AUTOMATION_INTERNAL_TOKEN = saved;
  });

  it("Agent 1 Delivery: Telegram & Resend Email xử lý cả chưa cấu hình lẫn gửi thành công / lỗi HTTP", async () => {
    const savedTg = process.env.TELEGRAM_BOT_TOKEN;
    const savedKey = process.env.RESEND_API_KEY;
    const savedFrom = process.env.REPORT_EMAIL_FROM;

    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.RESEND_API_KEY;
    expect(await sendTelegramText("12345", "hello")).toMatchObject({ status: "not_configured" });
    expect(await sendEmail("owner@example.test", "Report", "<p>Hi</p>")).toMatchObject({ status: "not_configured" });

    process.env.TELEGRAM_BOT_TOKEN = "bot-token";
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.REPORT_EMAIL_FROM = "noreply@tripc.vn";

    const tgSent = await sendTelegramText("chat-1", "Daily report", async () => jsonResponse(200, { ok: true, result: { message_id: 99 } }));
    expect(tgSent).toEqual({ status: "sent", message_id: "99" });

    const emailSent = await sendEmail("owner@example.test", "Daily", "<p>ok</p>", async () => jsonResponse(200, { id: "em_1" }));
    expect(emailSent).toEqual({ status: "sent", message_id: "em_1" });

    const tgFail = await sendTelegramText("chat-1", "Daily report", async () => jsonResponse(500, { ok: false, description: "Down" }));
    expect(tgFail).toMatchObject({ status: "failed", detail: "Down" });

    if (savedTg === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = savedTg;
    if (savedKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = savedKey;
    if (savedFrom === undefined) delete process.env.REPORT_EMAIL_FROM;
    else process.env.REPORT_EMAIL_FROM = savedFrom;
  });
});
