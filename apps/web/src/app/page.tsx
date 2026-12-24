import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import KrungTravelLanding from "@/features/landing/KrungTravelLanding";

const landingFont = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext", "vietnamese"],
  variable: "--font-landing",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AI Growth OS — Du lịch Việt Nam, Đặt phòng Traveloka & Nền tảng AI Tự Hành",
  description:
    "Khám phá villa, resort Việt Nam liên kết đặt phòng Traveloka miễn phí và nâng cấp gói Pro với Văn phòng 3D 8 AI Agents & TikTok Studio 24/7.",
};

export default function HomePage() {
  return <KrungTravelLanding fontVariablesClassName={landingFont.variable} />;
}
