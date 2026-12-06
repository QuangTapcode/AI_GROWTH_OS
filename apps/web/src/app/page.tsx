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
  title: "AI Growth OS — Welcome to Vietnam",
  description:
    "Discover Vietnam's best places to stay and visit — from Ha Long Bay and Hoi An Ancient Town to Da Nang, Hue and Phu Quoc.",
};

export default function HomePage() {
  return (
    <KrungTravelLanding
      fontVariablesClassName={`${urbanist.variable} ${gildaDisplay.variable}`}
    />
  );
}
