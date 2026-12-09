import type { Metadata } from "next";
import { Gilda_Display, Urbanist } from "next/font/google";
import KrungTravelLanding from "@/features/landing/KrungTravelLanding";

const urbanist = Urbanist({
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-urbanist",
  display: "swap",
});

const gildaDisplay = Gilda_Display({
  subsets: ["latin", "latin-ext"],
  weight: ["400"],
  variable: "--font-gilda",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AI Growth OS — Du lịch Việt Nam, Đặt phòng Traveloka & Nền tảng AI Tự Hành",
  description:
    "Khám phá villa, resort Việt Nam liên kết đặt phòng Traveloka miễn phí và nâng cấp gói Pro với Văn phòng 3D 8 AI Agents & TikTok Studio 24/7.",
};

export default function HomePage() {
  return (
    <KrungTravelLanding
      fontVariablesClassName={`${urbanist.variable} ${gildaDisplay.variable}`}
    />
  );
}
