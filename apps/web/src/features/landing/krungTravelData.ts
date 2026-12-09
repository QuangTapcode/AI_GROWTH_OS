export interface HeroSlideItem {
  id: number;
  photo: string;
  bgPos: string;
  titleLines: string[][];
  isTwoLine?: boolean;
  litThumbIndex: number;
  captionTitle: string;
  captionBody: string;
}

export interface RailThumbItem {
  index: number;
  label: string;
  targetSlideIndex: number;
  photo: string;
}

export type StayCategory = "villa" | "resort" | "boutique";

export interface StayProperty {
  id: number;
  name: string;
  area: string;
  region: string;
  category: StayCategory;
  priceFormatted: string;
  priceVndFormatted: string;
  priceVndNum: number;
  priceNum: number;
  rating: string;
  ratingNum: number;
  reviewsCount: number;
  freeCancellation: boolean;
  highlights: string[];
  travelokaUrl: string;
  travelokaLabel: string;
  tierAccess: "free" | "pro_perk";
  about: string;
  aboutVi: string;
  photo700: string;
  photo1400: string;
}

export interface PlatformFeature {
  id: string;
  tier: "free" | "pro";
  categoryVi: string;
  categoryEn: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  bulletsVi: string[];
  bulletsEn: string[];
  ctaLabelVi: string;
  ctaLabelEn: string;
  ctaHref: string;
  external?: boolean;
}

export interface PricingPlan {
  id: "free" | "pro" | "enterprise";
  name: string;
  badgeVi: string;
  badgeEn: string;
  recommended: boolean;
  monthlyPriceVi: string;
  yearlyPriceVi: string;
  monthlyPriceEn: string;
  yearlyPriceEn: string;
  periodVi: string;
  periodEn: string;
  summaryVi: string;
  summaryEn: string;
  featuresVi: string[];
  featuresEn: string[];
  ctaLabelVi: string;
  ctaLabelEn: string;
  ctaHref: string;
}

export interface ComparisonRow {
  capabilityVi: string;
  capabilityEn: string;
  freeValueVi: string;
  freeValueEn: string;
  proValueVi: string;
  proValueEn: string;
  enterpriseValueVi: string;
  enterpriseValueEn: string;
}

export interface ItineraryPreset {
  region: string;
  labelVi: string;
  labelEn: string;
  travelokaUrl: string;
  freePlanVi: {
    headline: string;
    days: Array<{ day: string; title: string; detail: string }>;
    estimatedBudget: string;
  };
  freePlanEn: {
    headline: string;
    days: Array<{ day: string; title: string; detail: string }>;
    estimatedBudget: string;
  };
  proPlanVi: {
    headline: string;
    modules: Array<{ agent: string; output: string }>;
    projectedImpact: string;
  };
  proPlanEn: {
    headline: string;
    modules: Array<{ agent: string; output: string }>;
    projectedImpact: string;
  };
}

export const TRAVELOKA_VIETNAM_HOTELS_URL =
  "https://www.traveloka.com/vi-vn/hotel/vietnam";

export const DESTINATION_TRAVELOKA_URLS: Record<string, string> = {
  Vietnam: TRAVELOKA_VIETNAM_HOTELS_URL,
  "Hoi An & Da Nang":
    "https://www.traveloka.com/vi-vn/hotel/vietnam/city/da-nang-30000614",
  "Ha Long & North":
    "https://www.traveloka.com/vi-vn/hotel/vietnam/city/ha-long-30000438",
  "Phu Quoc & South":
    "https://www.traveloka.com/vi-vn/hotel/vietnam/region/phu-quoc-20000456",
  "Ho Chi Minh & Hue":
    "https://www.traveloka.com/vi-vn/hotel/vietnam/city/ho-chi-minh-city-2",
};

export const CLOUD_IMAGE =
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005635_6590354a-216c-40a2-9f84-93abe97dc7b1.png&w=2400&q=85";

export const HERO_SLIDES: HeroSlideItem[] = [
  {
    id: 1,
    photo: "/vietnam/hero-1.webp",
    bgPos: "center 58%",
    titleLines: [["WELCOME", "TO", "VIETNAM"]],
    isTwoLine: false,
    litThumbIndex: 2,
    captionTitle: "Khám phá Việt Nam",
    captionBody:
      "Tìm khách sạn tuyển chọn trên Traveloka và vận hành tăng trưởng du lịch tự động cùng AI Growth OS.",
  },
  {
    id: 2,
    photo: "/vietnam/hero-2.webp",
    bgPos: "center 55%",
    titleLines: [["FIND", "PLACE", "TO", "STAY"]],
    isTwoLine: false,
    litThumbIndex: 1,
    captionTitle: "Đặt phòng Traveloka",
    captionBody:
      "Villa phố cổ Hội An, suite biển Mỹ Khê Đà Nẵng và resort riêng tư tại Phú Quốc, Hạ Long, Cam Ranh.",
  },
  {
    id: 3,
    photo: "/vietnam/hero-3.webp",
    bgPos: "center 45%",
    titleLines: [["EXPLORE"], ["VIETNAM"]],
    isTwoLine: true,
    litThumbIndex: 0,
    captionTitle: "Free & Pro AI OS",
    captionBody:
      "Khám phá điểm đến miễn phí cho du khách, hoặc nâng cấp Pro mở khóa 8 AI Agents & TikTok Studio 24/7.",
  },
];

export const RAIL_THUMBS: RailThumbItem[] = [
  {
    index: 0,
    label: "Explore Trang An & Ba Na Hills",
    targetSlideIndex: 2,
    photo: "/vietnam/thumb-1.webp",
  },
  {
    index: 1,
    label: "Hoi An lantern riverside stays",
    targetSlideIndex: 1,
    photo: "/vietnam/thumb-2.webp",
  },
  {
    index: 2,
    label: "Ha Long Bay at sunset",
    targetSlideIndex: 0,
    photo: "/vietnam/thumb-3.webp",
  },
];

export const VIETNAM_DESTINATIONS = [
  "Vietnam",
  "Hoi An & Da Nang",
  "Ha Long & North",
  "Phu Quoc & South",
  "Ho Chi Minh & Hue",
];

function makeCardUrls(encodedUrl: string) {
  return {
    photo700: `https://images.higgs.ai/?default=1&output=webp&url=${encodedUrl}&w=700&q=85`,
    photo1400: `https://images.higgs.ai/?default=1&output=webp&url=${encodedUrl}&w=1400&q=85`,
  };
}

export const STAY_PROPERTIES: StayProperty[] = [
  {
    id: 1,
    name: "Thu Bon Heritage Villa",
    area: "Ancient Town, Hoi An",
    region: "Hoi An & Da Nang",
    category: "villa",
    priceFormatted: "$280",
    priceVndFormatted: "7.000.000₫",
    priceVndNum: 7_000_000,
    priceNum: 280,
    rating: "4,9",
    ratingNum: 4.9,
    reviewsCount: 184,
    freeCancellation: true,
    highlights: ["Hồ bơi riêng", "Cách Phố Cổ 4 phút", "Hủy miễn phí"],
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/region/hoi-an-20000325",
    travelokaLabel: "Đặt khách sạn Hội An trên Traveloka",
    tierAccess: "pro_perk",
    about:
      "Nestled along the quiet banks of the Thu Bon River just minutes from Hoi An's Japanese Covered Bridge and glowing silk lantern alleys, this handcrafted villa blends central Vietnamese timber architecture with tranquil water views.",
    aboutVi:
      "Tọa lạc bên dòng sông Thu Bồn yên tĩnh, cách Chùa Cầu vài phút di chuyển. Biệt thự kết hợp kiến trúc gỗ miền Trung với hiên đón gió, phù hợp cho gia đình muốn nghỉ dưỡng riêng tư và dạo phố đèn lồng.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005347_d7535a9a-29c3-4714-9c2a-4b8934ed1df2.png"
    ),
  },
  {
    id: 2,
    name: "Kim Long Garden House",
    area: "Perfume River, Hue",
    region: "Ho Chi Minh & Hue",
    category: "boutique",
    priceFormatted: "$220",
    priceVndFormatted: "5.500.000₫",
    priceVndNum: 5_500_000,
    priceNum: 220,
    rating: "4,8",
    ratingNum: 4.8,
    reviewsCount: 142,
    freeCancellation: true,
    highlights: ["Vườn sen Kim Long", "Gần Kinh thành Huế", "Bữa sáng Huế"],
    travelokaUrl: "https://www.traveloka.com/vi-vn/hotel/vietnam/city/hue-2",
    travelokaLabel: "Đặt khách sạn Huế trên Traveloka",
    tierAccess: "free",
    about:
      "Set beside the poetic Perfume River near the Imperial Citadel of Hue and Thien Mu Pagoda, this traditional Ruong timber garden sanctuary is framed by lotus ponds and frangipani courtyards.",
    aboutVi:
      "Nép mình bên bờ sông Hương thơ mộng, gần Đại Nội và chùa Thiên Mụ. Không gian nhà rường gỗ truyền thống xen kẽ hồ sen và sân vườn thoáng đãng, thuận tiện tham quan di sản cố đô.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005405_6867b7fa-e6ec-4c5c-a810-aea29a94cce4.png"
    ),
  },
  {
    id: 3,
    name: "Son Tra Sky Residence",
    area: "My Khe Beach, Da Nang",
    region: "Hoi An & Da Nang",
    category: "boutique",
    priceFormatted: "$165",
    priceVndFormatted: "4.125.000₫",
    priceVndNum: 4_125_000,
    priceNum: 165,
    rating: "4,8",
    ratingNum: 4.8,
    reviewsCount: 267,
    freeCancellation: true,
    highlights: ["View biển Mỹ Khê", "Hồ bơi tầng thượng", "Đưa đón sân bay"],
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/city/da-nang-30000614",
    travelokaLabel: "Đặt khách sạn Đà Nẵng trên Traveloka",
    tierAccess: "pro_perk",
    about:
      "Perched above the golden curve of My Khe Beach with sweeping views toward Son Tra Peninsula and the Dragon Bridge, this sunlit coastal residence brings effortless modern comfort to central Vietnam.",
    aboutVi:
      "Căn hộ biển tràn ngập ánh nắng nhìn thẳng ra bãi biển Mỹ Khê, bán đảo Sơn Trà và Cầu Rồng. Vị trí trung tâm giúp dễ dàng di chuyển tới Ngũ Hành Sơn và Bà Nà Hills.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005408_78f07613-5823-4ef1-94a9-cbf8977e5c38.png"
    ),
  },
  {
    id: 4,
    name: "Saigon Velvet Night Suite",
    area: "District 1, Ho Chi Minh City",
    region: "Ho Chi Minh & Hue",
    category: "boutique",
    priceFormatted: "$135",
    priceVndFormatted: "3.375.000₫",
    priceVndNum: 3_375_000,
    priceNum: 135,
    rating: "4,8",
    ratingNum: 4.8,
    reviewsCount: 319,
    freeCancellation: true,
    highlights: ["Trung tâm Quận 1", "Toàn cảnh sông Sài Gòn", "Wi-Fi tốc độ cao"],
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/city/ho-chi-minh-city-2",
    travelokaLabel: "Đặt khách sạn TP.HCM trên Traveloka",
    tierAccess: "free",
    about:
      "High above the historic boulevards of District 1 overlooking the Saigon River bend, this intimate suite pairs warm Indochine textures with floor-to-ceiling skyline panoramas.",
    aboutVi:
      "Suite phong cách Đông Dương ngay trung tâm Quận 1 với cửa kính toàn cảnh hướng sông Sài Gòn, đi bộ tới Nhà hát Thành phố và các tuyến phố ẩm thực.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005408_816e6775-3733-4270-8e1f-bbf270fe3fff.png"
    ),
  },
  {
    id: 5,
    name: "An Bang Lantern Deck House",
    area: "Cam An Coast, Hoi An",
    region: "Hoi An & Da Nang",
    category: "villa",
    priceFormatted: "$95",
    priceVndFormatted: "2.375.000₫",
    priceVndNum: 2_375_000,
    priceNum: 95,
    rating: "4,9",
    ratingNum: 4.9,
    reviewsCount: 96,
    freeCancellation: true,
    highlights: ["Sát biển An Bàng", "Xe đạp miễn phí", "Vườn đèn lồng"],
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/region/hoi-an-20000325",
    travelokaLabel: "Đặt khách sạn Hội An trên Traveloka",
    tierAccess: "free",
    about:
      "Tucked between Tra Que herb village and the gentle surf of An Bang Beach, this breezy timber deck house glows with warm woven lanterns every evening.",
    aboutVi:
      "Nằm giữa làng rau Trà Quế và bãi biển An Bàng, chỉ vài bước ra biển và 10 phút đạp xe vào Phố cổ Hội An. Lựa chọn gọn nhẹ, chi phí hợp lý cho nhóm bạn hoặc cặp đôi.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005408_bf9bfa74-cb9c-4055-a632-b725670fdc9d.png"
    ),
  },
  {
    id: 6,
    name: "Bai Kem Cliff Pool Cabana",
    area: "South Island, Phu Quoc",
    region: "Phu Quoc & South",
    category: "resort",
    priceFormatted: "$190",
    priceVndFormatted: "4.750.000₫",
    priceVndNum: 4_750_000,
    priceNum: 190,
    rating: "4,9",
    ratingNum: 4.9,
    reviewsCount: 214,
    freeCancellation: true,
    highlights: ["Bãi Kem riêng tư", "Hồ bơi vô cực", "Lặn san hô An Thới"],
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/region/phu-quoc-20000456",
    travelokaLabel: "Đặt khách sạn Phú Quốc trên Traveloka",
    tierAccess: "pro_perk",
    about:
      "Overlooking the turquoise coves of southern Phu Quoc Island, this private infinity-pool cabana is designed for unhurried sunset living.",
    aboutVi:
      "Cabana hồ bơi vô cực hướng vịnh nước ngọc Bãi Kem, Nam đảo Phú Quốc. Dễ dàng kết nối tour cano quần đảo An Thới, cáp treo Hòn Thơm và chợ đêm hải sản.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005413_84e12590-d5b2-4676-9600-c31c6cd0b0f4.png"
    ),
  },
  {
    id: 7,
    name: "Tuan Chau Bay Residence",
    area: "Ha Long Bay, Quang Ninh",
    region: "Ha Long & North",
    category: "resort",
    priceFormatted: "$310",
    priceVndFormatted: "7.750.000₫",
    priceVndNum: 7_750_000,
    priceNum: 310,
    rating: "4,8",
    ratingNum: 4.8,
    reviewsCount: 158,
    freeCancellation: false,
    highlights: ["View Vịnh Hạ Long", "Cạnh bến du thuyền", "Bể bơi bốn mùa"],
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/city/ha-long-30000438",
    travelokaLabel: "Đặt khách sạn Hạ Long trên Traveloka",
    tierAccess: "pro_perk",
    about:
      "Facing the emerald waters and towering limestone karsts of UNESCO-listed Ha Long Bay, this waterfront residence offers private pier access for cruises and sunset dining.",
    aboutVi:
      "Hướng trực diện mặt vịnh di sản Hạ Long tại bán đảo Tuần Châu, liền kề cảng tàu du lịch giúp thuận tiện khởi hành tour du thuyền vịnh và chèo kayak buổi sáng.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005414_da006178-018e-4ed8-b340-f6a70f18f1bc.png"
    ),
  },
  {
    id: 8,
    name: "Cam Ranh Palm Court Resort",
    area: "Bai Dai, Khanh Hoa",
    region: "Phu Quoc & South",
    category: "resort",
    priceFormatted: "$260",
    priceVndFormatted: "6.500.000₫",
    priceVndNum: 6_500_000,
    priceNum: 260,
    rating: "4,8",
    ratingNum: 4.8,
    reviewsCount: 203,
    freeCancellation: true,
    highlights: ["Bãi biển Bãi Dài", "Gần sân bay CXR", "Spa & Lagoon Pool"],
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/city/cam-ranh-2",
    travelokaLabel: "Đặt khách sạn Cam Ranh trên Traveloka",
    tierAccess: "pro_perk",
    about:
      "Surrounded by swaying coconut palms along the powdery sands of Bai Dai on Cam Ranh Bay, this sanctuary combines sunlit lagoon pools and coastal spa pavilions.",
    aboutVi:
      "Khu nghỉ dưỡng sát bãi cát trắng Bãi Dài (Cam Ranh), chỉ cách sân bay quốc tế Cam Ranh 12 phút di chuyển, nổi bật với hồ bơi lagoon rộng lớn và khu spa hướng biển.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005417_3c7632ad-341c-4e40-b370-db3c3aaf479e.png"
    ),
  },
];

export const PLATFORM_FEATURES: PlatformFeature[] = [
  {
    id: "free-stay-discovery",
    tier: "free",
    categoryVi: "Tìm kiếm & Lọc phòng",
    categoryEn: "Discovery",
    titleVi: "Lọc khách sạn theo vùng, hạng phòng & ngân sách",
    titleEn: "Filter stays by region, room style & budget",
    descVi:
      "Tìm nhanh villa, resort hoặc boutique hotel tại Đà Nẵng, Hội An, Huế, Phú Quốc, Hạ Long, Cam Ranh và TP.HCM với mức giá minh bạch.",
    descEn:
      "Filter curated villas, resorts and boutique stays across Vietnam's top coastal and heritage destinations.",
    bulletsVi: [
      "Lọc theo 4 vùng du lịch trọng điểm & loại hình lưu trú",
      "Sắp xếp theo giá tăng/giảm và điểm đánh giá thực tế",
      "Không cần đăng ký tài khoản để xem chi tiết phòng",
    ],
    bulletsEn: [
      "Filter across 4 regions & 3 property styles",
      "Sort by price range and verified guest score",
      "Browse open details without account sign-up",
    ],
    ctaLabelVi: "Khám phá danh sách phòng",
    ctaLabelEn: "Browse Stays",
    ctaHref: "#stays",
  },
  {
    id: "free-traveloka-bridge",
    tier: "free",
    categoryVi: "Liên kết Traveloka",
    categoryEn: "Traveloka Booking",
    titleVi: "Đặt phòng trực tiếp trên Traveloka chỉ với 1 chạm",
    titleEn: "One-click direct booking via Traveloka",
    descVi:
      "Mỗi thẻ khách sạn và hộp ước tính chi phí đều gắn thẳng tới trang đặt phòng thành phố/khu vực chính thức của Traveloka Việt Nam.",
    descEn:
      "Every stay card and price estimator links straight to its verified Traveloka hotel booking page.",
    bulletsVi: [
      "Mở trang khách sạn Traveloka đúng khu vực đã chọn",
      "Ước tính tổng tiền dự kiến theo ngày nhận/trả phòng",
      "Hiển thị chính sách hủy miễn phí & tiện ích đi kèm",
    ],
    bulletsEn: [
      "Opens verified Traveloka city & region hotel pages",
      "Instant night & budget estimation in VND and USD",
      "Shows cancellation flexibility and core amenities",
    ],
    ctaLabelVi: "Mở Traveloka Hotels ↗",
    ctaLabelEn: "Open Traveloka Hotels ↗",
    ctaHref: TRAVELOKA_VIETNAM_HOTELS_URL,
    external: true,
  },
  {
    id: "free-wishlist-calc",
    tier: "free",
    categoryVi: "Kế hoạch cá nhân",
    categoryEn: "Trip Calculator",
    titleVi: "Lưu điểm yêu thích & tính nhanh chi phí lưu trú",
    titleEn: "Save shortlist & estimate multi-night stay costs",
    descVi:
      "Đánh dấu các khách sạn yêu thích bằng nút tim, so sánh nhanh điểm số và tính chi phí theo số đêm và số khách trước khi chốt đặt phòng.",
    descEn:
      "Bookmark favorite villas or resorts, compare ratings side by side, and calculate estimated totals before checkout.",
    bulletsVi: [
      "Lọc nhanh tab Đã lưu ♥ để so sánh các phòng đã chọn",
      "Tự động tính số đêm từ lịch Check-in / Check-out",
      "Hoàn toàn miễn phí, lưu trực tiếp trên phiên làm việc",
    ],
    bulletsEn: [
      "Dedicated Saved ♥ filter for quick shortlist review",
      "Automatic night count from Check-in / Check-out dates",
      "Free to use with instant session updates",
    ],
    ctaLabelVi: "Xem lịch trình mẫu",
    ctaLabelEn: "Try Trip Preview",
    ctaHref: "#feature-preview",
  },
  {
    id: "free-itinerary",
    tier: "free",
    categoryVi: "Cẩm nang du lịch",
    categoryEn: "Travel Guide",
    titleVi: "Gợi ý lịch trình 3N2Đ chuẩn địa phương 3 miền",
    titleEn: "Local 3-day itineraries across North, Central & South",
    descVi:
      "Xem nhanh lịch trình tham quan, ăn uống và giờ đẹp check-in cho từng điểm đến trước khi chuyển sang đặt phòng trên Traveloka.",
    descEn:
      "Preview curated local day-by-day plans for each destination before confirming your Traveloka hotel stay.",
    bulletsVi: [
      "Bao phủ Đà Nẵng - Hội An, Hạ Long, Phú Quốc, Huế - Sài Gòn",
      "Gợi ý điểm tham quan kết hợp thời gian di chuyển thực tế",
      "Gắn kèm nút đặt phòng đúng thành phố trên Traveloka",
    ],
    bulletsEn: [
      "Covers Da Nang - Hoi An, Ha Long, Phu Quoc, Hue & Saigon",
      "Balances sightseeing with practical transfer times",
      "Paired with direct Traveloka hotel links",
    ],
    ctaLabelVi: "Xem lịch trình ngay",
    ctaLabelEn: "Preview Itinerary",
    ctaHref: "#feature-preview",
  },
  {
    id: "pro-3d-office",
    tier: "pro",
    categoryVi: "Gói Pro · Điều phối 3D",
    categoryEn: "Pro · 3D Command",
    titleVi: "Văn phòng 3D Tự Hành — 8 AI Agents & 14 Phòng ban",
    titleEn: "3D Autonomous Office — 8 AI Agents & 14 Rooms",
    descVi:
      "Theo dõi trực quan 8 AI Agents (Research, Growth Lead, Content Planner, Publisher, Maps Specialist, Comment Reply, Inbox Concierge, Community Growth) làm việc 24/7.",
    descEn:
      "Operate 8 specialized autonomous agents inside an interactive 3D office command center with live task handoffs.",
    bulletsVi: [
      "Xem luồng chạy, tiến độ từng agent và nhật ký thời gian thực",
      "Phê duyệt nội dung có kiểm soát (Human-in-the-loop Review Queue)",
      "Bật/tắt chế độ Autopilot điều phối tự động theo lịch",
    ],
    bulletsEn: [
      "Monitor live tasks, execution steps & event timeline",
      "Human-in-the-loop approval before anything publishes",
      "Toggle scheduled Autopilot operations per workspace",
    ],
    ctaLabelVi: "Mở Văn phòng 3D",
    ctaLabelEn: "Launch 3D Office",
    ctaHref: "/office",
  },
  {
    id: "pro-content-tiktok",
    tier: "pro",
    categoryVi: "Gói Pro · Content & Video",
    categoryEn: "Pro · Social & TikTok",
    titleVi: "Tự động SEO, Facebook Group & TikTok Video Studio",
    titleEn: "Automated SEO, Facebook Group & TikTok Studio",
    descVi:
      "AI tự nghiên cứu chủ đề du lịch/khách sạn, viết bài chuẩn SEO, khử trùng ảnh giữa các bài, dựng video dọc 9:16 và tự động trả lời bình luận TikTok.",
    descEn:
      "Generate grounded SEO posts, deduplicated visuals, 9:16 TikTok videos, and moderated AI replies for comments.",
    bulletsVi: [
      "Khử trùng ảnh tự động để mỗi bài đăng là một ảnh riêng",
      "Đăng video TikTok qua OAuth hoặc phiên TikTok Studio trình duyệt",
      "Tách biệt hoàn toàn bài Group và chủ đề Thảo luận Cộng đồng",
    ],
    bulletsEn: [
      "Cross-post image deduplication across calendar slots",
      "Publish TikTok videos via OAuth or Studio browser session",
      "Automated TikTok comment scan & policy-guarded AI reply",
    ],
    ctaLabelVi: "Mở Distribution & TikTok",
    ctaLabelEn: "Open Distribution",
    ctaHref: "/distribution",
  },
  {
    id: "pro-inbox-leads",
    tier: "pro",
    categoryVi: "Gói Pro · CSKH & Chốt đơn",
    categoryEn: "Pro · Inbox & Leads",
    titleVi: "Inbox Concierge, Google Maps & Phễu Booking Lead 24/7",
    titleEn: "24/7 Inbox Concierge, Google Maps & Booking Leads",
    descVi:
      "Tự động tiếp nhận tin nhắn khách hỏi đặt phòng/dịch vụ từ Messenger, Telegram, form web; giải đáp bằng RAG tri thức nội bộ và chuyển lead về CRM.",
    descEn:
      "Capture traveler inquiries across Messenger, Telegram and web forms with grounded RAG replies and lead routing.",
    bulletsVi: [
      "Tự động phân loại lead nóng, lịch hẹn & cảnh báo nhân viên",
      "Đồng bộ ảnh Google Drive & bài đăng Google Business Profile",
      "Phát hiện khoảng trống tri thức khi khách hỏi thông tin mới",
    ],
    bulletsEn: [
      "Qualifies high-intent booking inquiries automatically",
      "Syncs Drive photo assets with Google Maps campaigns",
      "Tracks unresolved customer questions as knowledge gaps",
    ],
    ctaLabelVi: "Xem Community & Inbox",
    ctaLabelEn: "Open Community Hub",
    ctaHref: "/community-growth",
  },
  {
    id: "pro-analytics-llm",
    tier: "pro",
    categoryVi: "Gói Pro · Báo cáo & Multi-LLM",
    categoryEn: "Pro · ROI & Multi-LLM",
    titleVi: "Báo cáo Điều hành Hàng ngày, Thực nghiệm & Multi-LLM",
    titleEn: "Daily Executive Reports, Experiments & Multi-LLM",
    descVi:
      "Đo lường hiệu quả từng chiến dịch khách sạn/du lịch, chạy thử nghiệm nội dung A/B và định tuyến linh hoạt mô hình Gemini / OpenAI / GPU Worker.",
    descEn:
      "Track campaign ROI, run controlled content experiments, and route workloads across Gemini and dedicated GPU workers.",
    bulletsVi: [
      "Báo cáo điều hành ngày tổng hợp chỉ số traffic, lead & xuất bản",
      "Quản trị Multi-LLM & phân quyền chủ sở hữu / biên tập viên",
      "Phù hợp cho chuỗi khách sạn, OTA agency và thương hiệu du lịch",
    ],
    bulletsEn: [
      "Daily executive digest of traffic, leads & publishing",
      "Role-based workspace governance & model routing",
      "Built for hospitality groups, DMCs and travel brands",
    ],
    ctaLabelVi: "Xem Growth Dashboard",
    ctaLabelEn: "Open Dashboard",
    ctaHref: "/dashboard",
  },
];

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "free",
    name: "Free",
    badgeVi: "Miễn phí trọn đời",
    badgeEn: "Always Free",
    recommended: false,
    monthlyPriceVi: "0₫",
    yearlyPriceVi: "0₫",
    monthlyPriceEn: "$0",
    yearlyPriceEn: "$0",
    periodVi: "/ tháng · Không cần thẻ",
    periodEn: "/ month · No card required",
    summaryVi:
      "Dành cho du khách tìm điểm lưu trú, so sánh nhanh giá phòng và đặt khách sạn trực tiếp trên Traveloka.",
    summaryEn:
      "Built for travelers exploring Vietnam stays, comparing rates, and booking directly on Traveloka.",
    featuresVi: [
      "Xem toàn bộ villa, resort & boutique hotel tuyển chọn",
      "Lọc theo điểm đến, loại phòng, đánh giá & từ khóa",
      "Ước tính chi phí theo ngày Check-in / Check-out & số khách",
      "Liên kết đặt phòng trực tiếp trên Traveloka Việt Nam",
      "Lưu danh sách yêu thích & xem lịch trình gợi ý 3 miền",
    ],
    featuresEn: [
      "Browse all curated Vietnam villas, resorts & boutique stays",
      "Filter by region, category, rating & keyword",
      "Live cost estimate by Check-in / Check-out dates & guests",
      "Direct 1-click booking links to Traveloka hotels",
      "Saved wishlist & curated 3-region travel itineraries",
    ],
    ctaLabelVi: "Tìm phòng miễn phí",
    ctaLabelEn: "Explore Free",
    ctaHref: "#stays",
  },
  {
    id: "pro",
    name: "Pro",
    badgeVi: "Có trả phí · Phổ biến nhất",
    badgeEn: "Paid · Most Popular",
    recommended: true,
    monthlyPriceVi: "790.000₫",
    yearlyPriceVi: "632.000₫",
    monthlyPriceEn: "$32",
    yearlyPriceEn: "$26",
    periodVi: "/ tháng · 1 Workspace (8 Agents)",
    periodEn: "/ month · 1 Workspace (8 Agents)",
    summaryVi:
      "Dành cho khách sạn, resort, homestay và agency du lịch cần tự động hóa marketing, video TikTok và chốt booking lead 24/7.",
    summaryEn:
      "Built for hotels, resorts, and travel brands automating SEO, TikTok video publishing, and 24/7 booking leads.",
    featuresVi: [
      "Bao gồm toàn bộ tính năng gói Free",
      "Văn phòng 3D Tự Hành (8 AI Agents & 14 Phòng ban)",
      "Tự động tạo bài SEO, Facebook Group (không trùng ảnh)",
      "TikTok Video Studio: dựng video 9:16 & tự trả lời bình luận",
      "Inbox Concierge RAG đa kênh (Messenger, Telegram, Maps)",
      "Báo cáo Điều hành ngày, A/B Test & Multi-LLM Gemini",
    ],
    featuresEn: [
      "Everything in Free tier included",
      "Full 3D Autonomous Office (8 AI Agents & 14 rooms)",
      "Automated SEO & Facebook Group posts with image dedup",
      "TikTok Studio: 9:16 auto-video & AI comment replies",
      "24/7 RAG Inbox Concierge (Messenger, Telegram, Maps)",
      "Daily Executive Reports, Experiments & Multi-LLM routing",
    ],
    ctaLabelVi: "Dùng gói Pro ngay",
    ctaLabelEn: "Start Pro Plan",
    ctaHref: "/login",
  },
  {
    id: "enterprise",
    name: "Enterprise",
    badgeVi: "Trả phí · Chuỗi & OTA",
    badgeEn: "Custom · Multi-Property",
    recommended: false,
    monthlyPriceVi: "2.490.000₫",
    yearlyPriceVi: "1.990.000₫",
    monthlyPriceEn: "$99",
    yearlyPriceEn: "$79",
    periodVi: "/ tháng · Tối đa 10 cơ sở lưu trú",
    periodEn: "/ month · Up to 10 properties",
    summaryVi:
      "Dành cho chuỗi khách sạn, công ty lữ hành nhiều chi nhánh cần phân quyền đội ngũ, GPU Worker riêng và tích hợp API sâu.",
    summaryEn:
      "For multi-property hospitality groups needing team RBAC, dedicated GPU workers, and custom PMS/OTA integration.",
    featuresVi: [
      "Bao gồm toàn bộ tính năng gói Pro",
      "Quản lý đa workspace & phân quyền Owner / Editor / Viewer",
      "GPU Worker riêng dựng video & sinh ảnh thương hiệu độc quyền",
      "Kết nối dữ liệu booking PMS, Traveloka affiliate & CRM riêng",
      "Hỗ trợ thiết lập kịch bản 1-1 & SLA vận hành ưu tiên",
    ],
    featuresEn: [
      "Everything in Pro tier included",
      "Multi-workspace governance with Owner / Editor / Viewer RBAC",
      "Dedicated GPU worker for custom brand media & video",
      "Custom PMS, Traveloka affiliate & CRM webhook integrations",
      "1-on-1 onboarding & priority operational SLA",
    ],
    ctaLabelVi: "Đăng ký tư vấn",
    ctaLabelEn: "Request Consultation",
    ctaHref: "#contact",
  },
];

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    capabilityVi: "Tìm kiếm & Lọc khách sạn theo vùng / giá / hạng phòng",
    capabilityEn: "Search & filter stays by region, price & category",
    freeValueVi: "Không giới hạn",
    freeValueEn: "Unlimited",
    proValueVi: "Không giới hạn",
    proValueEn: "Unlimited",
    enterpriseValueVi: "Không giới hạn + API",
    enterpriseValueEn: "Unlimited + API",
  },
  {
    capabilityVi: "Liên kết đặt phòng trực tiếp qua Traveloka Việt Nam",
    capabilityEn: "Direct hotel booking links via Traveloka Vietnam",
    freeValueVi: "Có (tất cả khách sạn)",
    freeValueEn: "Yes (all properties)",
    proValueVi: "Có + Tracking chuyển đổi",
    proValueEn: "Yes + Conversion tracking",
    enterpriseValueVi: "Có + Affiliate / UTM riêng",
    enterpriseValueEn: "Yes + Custom Affiliate/UTM",
  },
  {
    capabilityVi: "Ước tính chi phí theo ngày & Danh sách yêu thích",
    capabilityEn: "Stay cost calculator & Saved shortlist",
    freeValueVi: "Có",
    freeValueEn: "Included",
    proValueVi: "Có",
    proValueEn: "Included",
    enterpriseValueVi: "Có + Chia sẻ nhóm",
    enterpriseValueEn: "Included + Team share",
  },
  {
    capabilityVi: "Văn phòng 3D Tự Hành (8 AI Agents & 14 Phòng ban)",
    capabilityEn: "3D Autonomous Office (8 AI Agents & 14 Rooms)",
    freeValueVi: "—",
    freeValueEn: "—",
    proValueVi: "1 Workspace (8 Agents)",
    proValueEn: "1 Workspace (8 Agents)",
    enterpriseValueVi: "Tối đa 10 Workspaces",
    enterpriseValueEn: "Up to 10 Workspaces",
  },
  {
    capabilityVi: "Tự động viết bài SEO, Fanpage & Facebook Group (khử trùng ảnh)",
    capabilityEn: "Auto SEO, Fanpage & Facebook Group with image dedup",
    freeValueVi: "—",
    freeValueEn: "—",
    proValueVi: "Tối đa 120 bài / tháng",
    proValueEn: "Up to 120 posts / mo",
    enterpriseValueVi: "Không giới hạn",
    enterpriseValueEn: "Unlimited",
  },
  {
    capabilityVi: "TikTok Video Studio (dựng video 9:16 & trả lời bình luận AI)",
    capabilityEn: "TikTok Video Studio (9:16 render & AI comment replies)",
    freeValueVi: "—",
    freeValueEn: "—",
    proValueVi: "OAuth + Studio trình duyệt",
    proValueEn: "OAuth + Studio browser bot",
    enterpriseValueVi: "Đa kênh + GPU riêng",
    enterpriseValueEn: "Multi-channel + GPU",
  },
  {
    capabilityVi: "Inbox Concierge 24/7 (Messenger, Telegram, Google Maps)",
    capabilityEn: "24/7 Inbox Concierge (Messenger, Telegram, Maps)",
    freeValueVi: "—",
    freeValueEn: "—",
    proValueVi: "Tự động RAG + Chốt lead",
    proValueEn: "Auto RAG + Lead capture",
    enterpriseValueVi: "Đa chi nhánh + CRM sync",
    enterpriseValueEn: "Multi-branch + CRM sync",
  },
  {
    capabilityVi: "Kiểm duyệt nội dung (Review Queue) & Báo cáo điều hành",
    capabilityEn: "Human Review Queue & Daily Executive Reports",
    freeValueVi: "—",
    freeValueEn: "—",
    proValueVi: "Đầy đủ",
    proValueEn: "Full access",
    enterpriseValueVi: "Đầy đủ + Audit Log SLA",
    enterpriseValueEn: "Full + Audit Log SLA",
  },
];

export const ITINERARY_PRESETS: ItineraryPreset[] = [
  {
    region: "Hoi An & Da Nang",
    labelVi: "Đà Nẵng & Hội An",
    labelEn: "Da Nang & Hoi An",
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/city/da-nang-30000614",
    freePlanVi: {
      headline: "Lịch trình nghỉ dưỡng 3N2Đ Biển Mỹ Khê — Phố Cổ Hội An",
      days: [
        {
          day: "Ngày 1",
          title: "Biển Mỹ Khê & Bán đảo Sơn Trà",
          detail:
            "Nhận phòng Son Tra Sky Residence qua Traveloka, đón hoàng hôn Bãi Bụt và thưởng thức hải sản ven biển.",
        },
        {
          day: "Ngày 2",
          title: "Bà Nà Hills & Phố Cổ Đèn Lồng",
          detail:
            "Sáng đi Cầu Vàng Bà Nà, chiều di chuyển về Thu Bon Heritage Villa, đi thuyền hoa đăng sông Hoài.",
        },
        {
          day: "Ngày 3",
          title: "Làng rau Trà Quế & Bãi An Bàng",
          detail:
            "Đạp xe qua cánh đồng lúa An Bàng, uống cà phê vườn trước giờ ra sân bay Đà Nẵng.",
        },
      ],
      estimatedBudget: "Ước tính lưu trú 2 đêm: 4.750.000₫ – 14.000.000₫ (tùy hạng villa)",
    },
    freePlanEn: {
      headline: "3-Day Coastal & Lantern Heritage Plan — Da Nang & Hoi An",
      days: [
        {
          day: "Day 1",
          title: "My Khe Beach & Son Tra Peninsula",
          detail:
            "Check into Son Tra Sky Residence via Traveloka, sunset walk along the headland and seafood dinner.",
        },
        {
          day: "Day 2",
          title: "Ba Na Hills & Hoi An Old Town",
          detail:
            "Morning cable car to Golden Bridge, evening check-in at Thu Bon Heritage Villa and river boat ride.",
        },
        {
          day: "Day 3",
          title: "Tra Que Village & An Bang Coast",
          detail:
            "Cycle past emerald paddies to An Bang Beach before airport transfer.",
        },
      ],
      estimatedBudget: "Est. 2-night stay: $190 – $560 total via Traveloka",
    },
    proPlanVi: {
      headline: "Bộ chiến dịch AI tự hành cho Khách sạn / Villa Đà Nẵng – Hội An",
      modules: [
        {
          agent: "SEO & Content Planner",
          output:
            "Sinh 12 bài viết 'Kinh nghiệm chọn villa gần phố cổ Hội An mùa lễ' kèm bộ ảnh riêng không trùng lặp.",
        },
        {
          agent: "TikTok Video Studio",
          output:
            "Render video dọc 9:16 review view biển Mỹ Khê & tự động trả lời bình luận hỏi giá phòng kèm link đặt.",
        },
        {
          agent: "Inbox Concierge",
          output:
            "Tư vấn tự động 24/7 trên Messenger/Telegram về check-in sớm, xe đưa đón sân bay và chốt Booking Lead.",
        },
      ],
      projectedImpact: "Tự động hóa 85% khâu nội dung + phản hồi bình luận/inbox trong < 15 giây",
    },
    proPlanEn: {
      headline: "Pro AI Autonomous Campaign Blueprint — Da Nang & Hoi An Properties",
      modules: [
        {
          agent: "SEO & Content Planner",
          output:
            "Produces 12 grounded seasonal stay guides with unique image sets per channel.",
        },
        {
          agent: "TikTok Video Studio",
          output:
            "Renders 9:16 property reels and replies to room-rate comments automatically.",
        },
        {
          agent: "Inbox Concierge",
          output:
            "Answers transfer & availability FAQs 24/7 on Messenger/Telegram and logs booking leads.",
        },
      ],
      projectedImpact: "Automates ~85% of repetitive social publishing & guest pre-booking triage",
    },
  },
  {
    region: "Ha Long & North",
    labelVi: "Hạ Long & Miền Bắc",
    labelEn: "Ha Long & North",
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/city/ha-long-30000438",
    freePlanVi: {
      headline: "Lịch trình 3N2Đ Vịnh Di Sản Hạ Long & Tuần Châu",
      days: [
        {
          day: "Ngày 1",
          title: "Bán đảo Tuần Châu & Phố biển Bãi Cháy",
          detail:
            "Nhận phòng Tuan Chau Bay Residence qua Traveloka, dạo cảng tàu quốc tế và ngắm hoàng hôn trên vịnh.",
        },
        {
          day: "Ngày 2",
          title: "Du thuyền Hang Sửng Sốt & Chèo Kayak",
          detail:
            "Khởi hành tour vịnh sáng sớm tại bến Tuần Châu, tham quan đảo Ti Tốp và hang Luồn.",
        },
        {
          day: "Ngày 3",
          title: "Bảo tàng Quảng Ninh & Cà phê ven vịnh",
          detail:
            "Tham quan bảo tàng kiến trúc than đá, mua đặc sản chả mực trước khi về Hà Nội.",
        },
      ],
      estimatedBudget: "Ước tính lưu trú 2 đêm: từ 15.500.000₫ (hạng Waterfront Residence)",
    },
    freePlanEn: {
      headline: "3-Day Limestone Bay & Cruise Access — Ha Long Bay",
      days: [
        {
          day: "Day 1",
          title: "Tuan Chau Marina & Waterfront Sunset",
          detail:
            "Check in at Tuan Chau Bay Residence via Traveloka and dine overlooking karst islands.",
        },
        {
          day: "Day 2",
          title: "Sung Sot Cave & Hidden Lagoon Kayaking",
          detail:
            "Board morning cruise steps from the residence pier toward Ti Top Island.",
        },
        {
          day: "Day 3",
          title: "Quang Ninh Museum & Bay Promenade",
          detail:
            "Morning promenade espresso and cultural stop before highway return.",
        },
      ],
      estimatedBudget: "Est. 2-night stay: ~$620 total via Traveloka",
    },
    proPlanVi: {
      headline: "Chiến dịch Pro cho Du thuyền & Khách sạn Vịnh Hạ Long",
      modules: [
        {
          agent: "Google Maps & Drive Agent",
          output:
            "Đồng bộ ảnh phòng ban công view vịnh từ Drive lên Google Maps và tối ưu từ khóa tìm kiếm địa phương.",
        },
        {
          agent: "Community Growth",
          output:
            "Đăng bài chia sẻ kinh nghiệm đi du thuyền 2N1Đ vào các Group du lịch mục tiêu, chặn đăng trùng chủ đề.",
        },
        {
          agent: "Performance & Growth Lead",
          output:
            "Theo dõi tỷ lệ khách click đặt phòng theo mùa cao điểm cuối tuần và đề xuất ưu đãi combo.",
        },
      ],
      projectedImpact: "Chuẩn hóa lịch đăng đa kênh & theo dõi booking lead theo từng cuối tuần",
    },
    proPlanEn: {
      headline: "Pro AI Campaign Blueprint — Ha Long Cruises & Waterfront Stays",
      modules: [
        {
          agent: "Maps & Drive Agent",
          output:
            "Publishes freshly curated balcony photography directly to local search profiles.",
        },
        {
          agent: "Community Growth",
          output:
            "Shares non-duplicate cruise guides across targeted Facebook travel communities.",
        },
        {
          agent: "Performance Lead",
          output:
            "Monitors weekend booking intent and surfaces executive campaign reports.",
        },
      ],
      projectedImpact: "Coordinated multi-channel cadence with duplicate-post prevention",
    },
  },
  {
    region: "Phu Quoc & South",
    labelVi: "Phú Quốc & Cam Ranh",
    labelEn: "Phu Quoc & Cam Ranh",
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/region/phu-quoc-20000456",
    freePlanVi: {
      headline: "Lịch trình Biển Đảo 3N2Đ Nam Đảo Phú Quốc / Bãi Dài Cam Ranh",
      days: [
        {
          day: "Ngày 1",
          title: "Check-in Cabana / Resort sát biển",
          detail:
            "Đặt Bai Kem Cliff Pool Cabana hoặc Cam Ranh Palm Court qua Traveloka, thư giãn hồ bơi vô cực đón hoàng hôn.",
        },
        {
          day: "Ngày 2",
          title: "Tour 4 Đảo An Thới & Cáp treo Hòn Thơm",
          detail:
            "Lặn ngắm san hô nước trong buổi sáng, tối thưởng thức hải sản chợ đêm Địa Trung Hải.",
        },
        {
          day: "Ngày 3",
          title: "Spa buổi sáng & Check-out linh hoạt",
          detail:
            "Tận hưởng bãi biển riêng, thư giãn spa trước giờ bay chiều.",
        },
      ],
      estimatedBudget: "Ước tính lưu trú 2 đêm: 9.500.000₫ – 13.000.000₫",
    },
    freePlanEn: {
      headline: "3-Day Turquoise Island Escape — Phu Quoc & Cam Ranh",
      days: [
        {
          day: "Day 1",
          title: "Beachfront Cabana Arrival & Sunset Swim",
          detail:
            "Book Bai Kem Cliff Pool Cabana or Cam Ranh Palm Court via Traveloka.",
        },
        {
          day: "Day 2",
          title: "An Thoi Snorkeling & Cable Car",
          detail:
            "Island-hop coral coves by morning and visit Sunset Town waterfront dining.",
        },
        {
          day: "Day 3",
          title: "Coastal Spa & Late Check-Out",
          detail:
            "Unhurried lagoon breakfast and spa pavilion before airport transfer.",
        },
      ],
      estimatedBudget: "Est. 2-night stay: $380 – $520 total via Traveloka",
    },
    proPlanVi: {
      headline: "Chiến dịch Pro cho Resort Biển Đảo (Mùa cao điểm & Hè)",
      modules: [
        {
          agent: "Research Agent",
          output:
            "Phân tích xu hướng tìm kiếm resort gia đình & gói combo vé máy bay + phòng theo tuần.",
        },
        {
          agent: "TikTok Auto Video",
          output:
            "Tự động dựng video 9:16 từ thư viện clip hồ bơi/bãi biển, lên lịch phát khung giờ vàng 19:30.",
        },
        {
          agent: "Comment & Inbox Bot",
          output:
            "Tự động giải đáp chính sách phụ thu trẻ em, xe đưa đón miễn phí và gửi link đặt phòng.",
        },
      ],
      projectedImpact: "Tăng độ phủ video ngắn & giữ tỷ lệ phản hồi khách 24/7 không sót tin nhắn",
    },
    proPlanEn: {
      headline: "Pro AI Campaign Blueprint — Island Resorts & Beach Sanctuaries",
      modules: [
        {
          agent: "Research Agent",
          output:
            "Tracks seasonal search demand for family beach villas and package stays.",
        },
        {
          agent: "TikTok Auto Video",
          output:
            "Builds 9:16 highlight reels from your server video library and schedules peak drops.",
        },
        {
          agent: "Comment & Inbox Bot",
          output:
            "Handles child-policy, shuttle & booking link requests across channels automatically.",
        },
      ],
      projectedImpact: "Consistent short-video presence paired with zero-missed inquiry triage",
    },
  },
  {
    region: "Ho Chi Minh & Hue",
    labelVi: "TP.HCM & Cố đô Huế",
    labelEn: "Ho Chi Minh & Hue",
    travelokaUrl:
      "https://www.traveloka.com/vi-vn/hotel/vietnam/city/ho-chi-minh-city-2",
    freePlanVi: {
      headline: "Lịch trình Di sản & Đô thị 3N2Đ Quận 1 — Sông Hương",
      days: [
        {
          day: "Ngày 1",
          title: "Boutique Quận 1 & Cà phê Đông Dương",
          detail:
            "Check-in Saigon Velvet Night Suite qua Traveloka, dạo phố đi bộ Nguyễn Huệ và ngắm đường chân trời về đêm.",
        },
        {
          day: "Ngày 2",
          title: "Di sản Huế & Nhà vườn Kim Long",
          detail:
            "Bay nối chuyến tới Huế, nhận phòng Kim Long Garden House bên sông Hương và thăm Đại Nội.",
        },
        {
          day: "Ngày 3",
          title: "Chùa Thiên Mụ & Ẩm thực Cung đình",
          detail:
            "Dạo thuyền rồng buổi sớm, thưởng thức bún bò Huế và bánh truyền thống trước giờ khởi hành.",
        },
      ],
      estimatedBudget: "Ước tính lưu trú 2 đêm: 6.750.000₫ – 11.000.000₫",
    },
    freePlanEn: {
      headline: "3-Day Urban Heritage Route — District 1 & Imperial Hue",
      days: [
        {
          day: "Day 1",
          title: "District 1 Skyline & Phin Coffee Roasteries",
          detail:
            "Check in at Saigon Velvet Night Suite via Traveloka near the Opera House.",
        },
        {
          day: "Day 2",
          title: "Perfume River & Imperial Citadel",
          detail:
            "Settle into Kim Long Garden House near the citadel and explore afternoon courtyards.",
        },
        {
          day: "Day 3",
          title: "Thien Mu Pagoda & Royal Gastronomy",
          detail:
            "Morning river stroll and Hue culinary tasting before evening departure.",
        },
      ],
      estimatedBudget: "Est. 2-night stay: $270 – $440 total via Traveloka",
    },
    proPlanVi: {
      headline: "Chiến dịch Pro cho Boutique Hotel Trung tâm & Khách sạn Di sản",
      modules: [
        {
          agent: "Growth Lead",
          output:
            "Lập kế hoạch nội dung nhắm cả khách công tác Quận 1 lẫn khách văn hóa cuối tuần tại Huế.",
        },
        {
          agent: "Review Queue & QA",
          output:
            "Kiểm duyệt thông điệp thương hiệu, đảm bảo mọi tuyên bố tiện ích đều khớp hồ sơ thật của khách sạn.",
        },
        {
          agent: "Telegram & Daily Report",
          output:
            "Gửi tóm tắt lead mới và hiệu suất bài viết mỗi ngày trực tiếp cho quản lý vận hành.",
        },
      ],
      projectedImpact: "Vận hành chuẩn chỉnh thương hiệu boutique với kiểm soát phê duyệt chặt chẽ",
    },
    proPlanEn: {
      headline: "Pro AI Campaign Blueprint — Urban Suites & Heritage Boutiques",
      modules: [
        {
          agent: "Growth Lead",
          output:
            "Coordinates business-stay messaging with weekend cultural storytelling.",
        },
        {
          agent: "Review Queue & QA",
          output:
            "Verifies every claim and room amenity against grounded hotel knowledge.",
        },
        {
          agent: "Executive Digest",
          output:
            "Delivers daily lead & publishing summaries straight to property managers.",
        },
      ],
      projectedImpact: "On-brand editorial precision backed by automated workflow governance",
    },
  },
];

export const INTERIOR_THUMBS = [
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005420_531ca3bc-da2a-48a8-9506-30b46f6725a5.png&w=500&q=85",
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005422_3d48e291-6d44-46fa-a18e-ab2f7c791839.png&w=500&q=85",
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005426_0b8053b2-b0af-4629-85b1-5800d8f100d0.png&w=500&q=85",
];

export const AVATARS = [
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005635_2bc44540-0fec-4b94-9f47-722c00c851dd.png&w=120&q=85",
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005635_fee8e948-a5dc-4e86-9ecc-dc8dbce6b660.png&w=120&q=85",
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005635_ce259660-2765-42ee-a5b0-3afee70b11aa.png&w=120&q=85",
];
