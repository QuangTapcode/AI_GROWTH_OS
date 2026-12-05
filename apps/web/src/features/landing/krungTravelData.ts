export interface HeroSlideItem {
  id: number;
  photo: string;
  bgPos: string;
  titleLines: string[][];
  isTwoLine?: boolean;
  litThumbIndex: number; // 0 = top (Trang An), 1 = middle (Hoi An), 2 = bottom (Ha Long Bay)
  captionTitle: string;
  captionBody: string;
}

export interface RailThumbItem {
  index: number;
  label: string;
  targetSlideIndex: number;
  photo: string;
}

export interface StayProperty {
  id: number;
  name: string;
  area: string;
  region: string;
  priceFormatted: string;
  priceNum: number;
  rating: string;
  about: string;
  photo700: string;
  photo1400: string;
}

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
    captionTitle: "Discover Vietnam",
    captionBody:
      "Discover Vietnam's best places to stay and visit. Find timeless coastal bays and heritage sanctuaries for you and your family",
  },
  {
    id: 2,
    photo: "/vietnam/hero-2.webp",
    bgPos: "center 55%",
    titleLines: [["FIND", "PLACE", "TO", "STAY"]],
    isTwoLine: false,
    litThumbIndex: 1,
    captionTitle: "Places to stay",
    captionBody:
      "Riverside heritage villas in Hoi An, sky-high coastal suites in Da Nang and serene island retreats picked for you",
  },
  {
    id: 3,
    photo: "/vietnam/hero-3.webp",
    bgPos: "center 45%",
    titleLines: [["EXPLORE"], ["VIETNAM"]],
    isTwoLine: true,
    litThumbIndex: 0,
    captionTitle: "Places to go",
    captionBody:
      "Explore through the clouds of Ba Na Hills, emerald limestone valleys and Vietnam's most unforgettable journeys",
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
    priceFormatted: "$280",
    priceNum: 280,
    rating: "4,9",
    about:
      "Nestled along the quiet banks of the Thu Bon River just minutes from Hoi An's Japanese Covered Bridge and glowing silk lantern alleys, this handcrafted villa blends central Vietnamese timber architecture with tranquil water views. Take morning wooden boats to local markets, cycle past emerald rice paddies to An Bang Beach, and unwind on your lantern-lit terrace.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005347_d7535a9a-29c3-4714-9c2a-4b8934ed1df2.png"
    ),
  },
  {
    id: 2,
    name: "Kim Long Garden House",
    area: "Perfume River, Hue",
    region: "Ho Chi Minh & Hue",
    priceFormatted: "$220",
    priceNum: 220,
    rating: "4,8",
    about:
      "Set beside the poetic Perfume River near the Imperial Citadel of Hue and Thien Mu Pagoda, this traditional Ruong timber garden sanctuary is framed by lotus ponds and frangipani courtyards. Drift downstream by dragon boat at dusk, savor royal Hue street delicacies, and rest on a quiet timber veranda.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005405_6867b7fa-e6ec-4c5c-a810-aea29a94cce4.png"
    ),
  },
  {
    id: 3,
    name: "Son Tra Sky Residence",
    area: "My Khe Beach, Da Nang",
    region: "Hoi An & Da Nang",
    priceFormatted: "$165",
    priceNum: 165,
    rating: "4,8",
    about:
      "Perched above the golden curve of My Khe Beach with sweeping views toward Son Tra Peninsula and the Dragon Bridge, this sunlit coastal residence brings effortless modern comfort to central Vietnam. Spend mornings exploring Marble Mountains and Ba Na Hills, then watch twilight shimmer across Da Nang Bay.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005408_78f07613-5823-4ef1-94a9-cbf8977e5c38.png"
    ),
  },
  {
    id: 4,
    name: "Saigon Velvet Night Suite",
    area: "District 1, Ho Chi Minh City",
    region: "Ho Chi Minh & Hue",
    priceFormatted: "$135",
    priceNum: 135,
    rating: "4,8",
    about:
      "High above the historic boulevards of District 1 overlooking the Saigon River bend, this intimate suite pairs warm Indochine textures with floor-to-ceiling skyline panoramas. Stroll to the Opera House, specialty Vietnamese phin coffee roasteries and vibrant night food alleys right below.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005408_816e6775-3733-4270-8e1f-bbf270fe3fff.png"
    ),
  },
  {
    id: 5,
    name: "An Bang Lantern Deck House",
    area: "Cam An Coast, Hoi An",
    region: "Hoi An & Da Nang",
    priceFormatted: "$95",
    priceNum: 95,
    rating: "4,9",
    about:
      "Tucked between Tra Que herb village and the gentle surf of An Bang Beach, this breezy timber deck house glows with warm woven lanterns every evening. Wake up to ocean air, fresh tropical fruit and easy bicycle paths straight into Hoi An Ancient Town.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005408_bf9bfa74-cb9c-4055-a632-b725670fdc9d.png"
    ),
  },
  {
    id: 6,
    name: "Bai Kem Cliff Pool Cabana",
    area: "South Island, Phu Quoc",
    region: "Phu Quoc & South",
    priceFormatted: "$190",
    priceNum: 190,
    rating: "4,9",
    about:
      "Overlooking the turquoise coves of southern Phu Quoc Island, this private infinity-pool cabana is designed for unhurried sunset living. Snorkel coral reefs around the An Thoi archipelago by day, visit bustling night seafood markets, and lounge beneath warm Gulf of Thailand skies.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005413_84e12590-d5b2-4676-9600-c31c6cd0b0f4.png"
    ),
  },
  {
    id: 7,
    name: "Tuan Chau Bay Residence",
    area: "Ha Long Bay, Quang Ninh",
    region: "Ha Long & North",
    priceFormatted: "$310",
    priceNum: 310,
    rating: "4,8",
    about:
      "Facing the emerald waters and towering limestone karsts of UNESCO-listed Ha Long Bay, this waterfront residence offers private pier access for wooden junk cruises and kayaking through hidden lagoons, paired with serene sunset dining on a spacious coastal terrace.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005414_da006178-018e-4ed8-b340-f6a70f18f1bc.png"
    ),
  },
  {
    id: 8,
    name: "Cam Ranh Palm Court Resort",
    area: "Bai Dai, Khanh Hoa",
    region: "Phu Quoc & South",
    priceFormatted: "$260",
    priceNum: 260,
    rating: "4,8",
    about:
      "Surrounded by swaying coconut palms along the powdery sands of Bai Dai on Cam Ranh Bay, this sanctuary combines sunlit lagoon pools, coastal spa pavilions and effortless boat excursions across Nha Trang's crystal-clear islands.",
    ...makeCardUrls(
      "https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261115_005417_3c7632ad-341c-4e40-b370-db3c3aaf479e.png"
    ),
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
