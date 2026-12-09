"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { getSession } from "@/lib/session";
import {
  AVATARS,
  CLOUD_IMAGE,
  COMPARISON_ROWS,
  DESTINATION_TRAVELOKA_URLS,
  HERO_SLIDES,
  INTERIOR_THUMBS,
  ITINERARY_PRESETS,
  PLATFORM_FEATURES,
  PRICING_PLANS,
  RAIL_THUMBS,
  STAY_PROPERTIES,
  TRAVELOKA_VIETNAM_HOTELS_URL,
  VIETNAM_DESTINATIONS,
  type StayCategory,
  type StayProperty,
} from "./krungTravelData";
import "./KrungTravelLanding.css";

interface KrungTravelLandingProps {
  fontVariablesClassName?: string;
}

type ActivePopover = "dest" | "calendar" | "guests" | "os-menu" | null;
type RaisedField = "dest" | "checkin" | "checkout" | "guests";
type LandingLang = "vi" | "en";
type CategoryFilter = "all" | StayCategory | "saved";
type SortBy = "recommended" | "price_asc" | "price_desc" | "rating_desc";
type FeatureTierFilter = "all" | "free" | "pro";
type PreviewMode = "free" | "pro";

const MONTH_NAMES_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT_MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DEST_LABELS_VI: Record<string, string> = {
  Vietnam: "Tất cả Việt Nam",
  "Hoi An & Da Nang": "Hội An & Đà Nẵng",
  "Ha Long & North": "Hạ Long & Miền Bắc",
  "Phu Quoc & South": "Phú Quốc & Cam Ranh",
  "Ho Chi Minh & Hue": "TP.HCM & Huế",
};

const CATEGORY_LABELS: Record<StayCategory, { vi: string; en: string }> = {
  villa: { vi: "Villa", en: "Villa" },
  resort: { vi: "Resort", en: "Resort" },
  boutique: { vi: "Boutique", en: "Boutique" },
};

function formatShortDate(d: Date, lang: LandingLang): string {
  if (lang === "vi") {
    return `${d.getDate()}/${d.getMonth() + 1}`;
  }
  return `${SHORT_MONTHS_EN[d.getMonth()]} ${d.getDate()}`;
}

function formatFullBookingDate(d: Date, lang: LandingLang): string {
  if (lang === "vi") {
    return `${String(d.getDate()).padStart(2, "0")}/${String(
      d.getMonth() + 1
    ).padStart(2, "0")}/${d.getFullYear()}`;
  }
  return `${SHORT_MONTHS_EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function formatVnd(amount: number): string {
  return `${amount.toLocaleString("vi-VN")}₫`;
}

function sameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export default function KrungTravelLanding({
  fontVariablesClassName = "",
}: KrungTravelLandingProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const slideStackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const photoRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const mistBandRef = useRef<HTMLDivElement | null>(null);
  const cloudBankRef = useRef<HTMLDivElement | null>(null);
  const cloudTopRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const staysSectionRef = useRef<HTMLElement | null>(null);
  const featuresSectionRef = useRef<HTMLElement | null>(null);
  const pricingSectionRef = useRef<HTMLElement | null>(null);
  const contactSectionRef = useRef<HTMLElement | null>(null);
  const detailOverlayRef = useRef<HTMLDivElement | null>(null);
  const detailMainMediaRef = useRef<HTMLDivElement | null>(null);
  const detailHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const flightCloneRef = useRef<HTMLImageElement | null>(null);
  const navRightRef = useRef<HTMLDivElement | null>(null);

  const [lang, setLang] = useState<LandingLang>("vi");
  const [introReady, setIntroReady] = useState(false);
  const [navScrolled, setNavScrolled] = useState(false);
  const [viewport, setViewport] = useState({ w: 1440, h: 900 });

  // Hero Slide & Rail states
  const [activeSlide, setActiveSlide] = useState(0);
  const [captionSlide, setCaptionSlide] = useState(0);
  const [captionShown, setCaptionShown] = useState(false);

  const activeSlideRef = useRef(0);
  const isWipingRef = useRef(false);
  const wipeDataRef = useRef<{
    from: number;
    to: number;
    startTime: number;
  } | null>(null);
  const liveSlideStartRef = useRef(0);
  const pointerNormRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0 });
  const detailOpenRef = useRef(false);
  const captionTimerRef = useRef<number | null>(null);
  const autoSlideTimerRef = useRef<number | null>(null);

  // Search Bar, Calendar, Filters & Guests states
  const [selectedDest, setSelectedDest] = useState("Vietnam");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [sortBy, setSortBy] = useState<SortBy>("recommended");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [raisedField, setRaisedField] = useState<RaisedField>("checkin");
  const [openPopover, setOpenPopover] = useState<ActivePopover>(null);
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11);
  const [checkIn, setCheckIn] = useState<Date | null>(null);
  const [checkOut, setCheckOut] = useState<Date | null>(null);
  const [adults, setAdults] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [guestsTouched, setGuestsTouched] = useState(false);

  // Features, Interactive Preview & Pricing states
  const [featureTier, setFeatureTier] = useState<FeatureTierFilter>("all");
  const [previewRegion, setPreviewRegion] = useState("Hoi An & Da Nang");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("free");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
    "monthly"
  );

  // Consultation Form states
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactBusiness, setContactBusiness] = useState("");
  const [contactPlan, setContactPlan] = useState<"free" | "pro" | "enterprise">(
    "pro"
  );
  const [contactNote, setContactNote] = useState("");
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSubmitted, setContactSubmitted] = useState(false);

  // Cards & Likes
  const [visibleCards, setVisibleCards] = useState<Record<number, boolean>>({});
  const [likedIds, setLikedIds] = useState<Record<number, boolean>>({ 1: true });
  const [poppingId, setPoppingId] = useState<number | null>(null);

  // Detail Page & Flight
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailBlocksIn, setDetailBlocksIn] = useState(false);
  const [awaitingFlight, setAwaitingFlight] = useState(false);
  const [selectedStay, setSelectedStay] = useState<StayProperty>(
    STAY_PROPERTIES[0]
  );
  const [activeInteriorPhoto, setActiveInteriorPhoto] = useState<string | null>(
    null
  );
  const [isRated, setIsRated] = useState(false);
  const [osEntryHref, setOsEntryHref] = useState("/dashboard");

  useEffect(() => {
    detailOpenRef.current = detailOpen;
  }, [detailOpen]);

  // Initial viewport, session check, and Intro choreography
  useEffect(() => {
    const tSession = window.setTimeout(() => {
      const session = getSession();
      setOsEntryHref(session ? "/dashboard" : "/login");
    }, 0);

    const updateSize = () => {
      setViewport({
        w: window.innerWidth,
        h: Math.max(window.innerHeight, 680),
      });
    };
    updateSize();

    liveSlideStartRef.current = performance.now();

    const s0 = slideRefs.current[0];
    if (s0) {
      s0.classList.add("is-base");
    }

    const tIntro = window.setTimeout(() => {
      setIntroReady(true);
    }, 250);

    const tCap = window.setTimeout(() => {
      setCaptionShown(true);
    }, 900);

    window.addEventListener("resize", updateSize);
    return () => {
      window.clearTimeout(tSession);
      window.clearTimeout(tIntro);
      window.clearTimeout(tCap);
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  // Subtle Hero Pointer Parallax
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerNormRef.current.tx =
        (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointerNormRef.current.ty =
        (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  // Misty Right-to-Left Slide Wipe & Ken Burns rAF Loop
  const triggerSlide = useCallback((nextIdx: number) => {
    const current = activeSlideRef.current;
    if (isWipingRef.current || nextIdx === current) return;

    isWipingRef.current = true;
    activeSlideRef.current = nextIdx;
    setActiveSlide(nextIdx);
    setCaptionShown(false);

    if (captionTimerRef.current) {
      window.clearTimeout(captionTimerRef.current);
    }
    captionTimerRef.current = window.setTimeout(() => {
      setCaptionSlide(nextIdx);
      setCaptionShown(true);
    }, 650);

    const outEl = slideRefs.current[current];
    const inEl = slideRefs.current[nextIdx];
    if (outEl && inEl) {
      slideRefs.current.forEach((el, idx) => {
        if (!el) return;
        if (idx !== current && idx !== nextIdx) {
          el.classList.remove("is-base", "is-incoming");
          el.style.maskImage = "";
          el.style.webkitMaskImage = "";
        }
      });
      outEl.classList.remove("is-incoming");
      outEl.classList.add("is-base");
      outEl.style.maskImage = "none";
      outEl.style.webkitMaskImage = "none";

      inEl.classList.remove("is-base");
      inEl.classList.add("is-incoming");
      const zeroMask =
        "linear-gradient(to left, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 100%)";
      inEl.style.maskImage = zeroMask;
      inEl.style.webkitMaskImage = zeroMask;
    }

    wipeDataRef.current = {
      from: current,
      to: nextIdx,
      startTime: performance.now(),
    };
  }, []);

  const resetAutoAdvance = useCallback(() => {
    if (autoSlideTimerRef.current) {
      window.clearInterval(autoSlideTimerRef.current);
    }
    autoSlideTimerRef.current = window.setInterval(() => {
      if (detailOpenRef.current || isWipingRef.current) return;
      const next = (activeSlideRef.current + 1) % HERO_SLIDES.length;
      triggerSlide(next);
    }, 5200);
  }, [triggerSlide]);

  useEffect(() => {
    resetAutoAdvance();
    return () => {
      if (autoSlideTimerRef.current) {
        window.clearInterval(autoSlideTimerRef.current);
      }
      if (captionTimerRef.current) {
        window.clearTimeout(captionTimerRef.current);
      }
    };
  }, [resetAutoAdvance]);

  useEffect(() => {
    let rafId = 0;
    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);

      const pNorm = pointerNormRef.current;
      pNorm.cx += (pNorm.tx - pNorm.cx) * 0.06;
      pNorm.cy += (pNorm.ty - pNorm.cy) * 0.06;

      if (isWipingRef.current && wipeDataRef.current) {
        const { from, to, startTime } = wipeDataRef.current;
        const rawT = Math.min(1, Math.max(0, (now - startTime) / 1250));
        const p = easeInOutCubic(rawT);

        const inEl = slideRefs.current[to];
        const outPhoto = photoRefs.current[from];
        const inPhoto = photoRefs.current[to];
        const mist = mistBandRef.current;

        const opaqueStop = Math.max(0, p * 135 - 35);
        const transStop = p * 135;
        const midStop = (opaqueStop + transStop) * 0.5;
        const mask = `linear-gradient(to left, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ${opaqueStop.toFixed(
          2
        )}%, rgba(0,0,0,0.6) ${midStop.toFixed(
          2
        )}%, rgba(0,0,0,0) ${transStop.toFixed(2)}%, rgba(0,0,0,0) 100%)`;

        if (inEl) {
          inEl.style.webkitMaskImage = mask;
          inEl.style.maskImage = mask;
        }
        if (inPhoto) {
          const inScale = 1.12 - 0.08 * p;
          const inShiftX = (1 - p) * 2;
          inPhoto.style.transform = `translate3d(${inShiftX.toFixed(
            3
          )}%, 0, 0) scale(${inScale.toFixed(4)})`;
        }
        if (outPhoto) {
          const outScale = 1.04 + 0.05 * p;
          const outShiftX = -2 * p;
          outPhoto.style.transform = `translate3d(${outShiftX.toFixed(
            3
          )}%, 0, 0) scale(${outScale.toFixed(4)})`;
        }
        if (mist) {
          const seamFromRight = p * 135 - 17.5;
          const seamLeftVw = 100 - seamFromRight - 17;
          mist.style.left = `${seamLeftVw.toFixed(2)}vw`;
          mist.style.opacity = (Math.sin(Math.PI * rawT) * 0.95).toFixed(3);
        }

        if (rawT >= 1) {
          const outEl = slideRefs.current[from];
          if (outEl) {
            outEl.classList.remove("is-base", "is-incoming");
          }
          if (inEl) {
            inEl.classList.remove("is-incoming");
            inEl.classList.add("is-base");
            inEl.style.webkitMaskImage = "none";
            inEl.style.maskImage = "none";
          }
          if (mist) {
            mist.style.opacity = "0";
          }
          liveSlideStartRef.current = now;
          wipeDataRef.current = null;
          isWipingRef.current = false;
        }
      } else {
        const cur = activeSlideRef.current;
        const curPhoto = photoRefs.current[cur];
        if (curPhoto) {
          const liveSec = Math.min(
            12,
            Math.max(0, (now - liveSlideStartRef.current) / 1000)
          );
          const scale = 1.04 + liveSec * 0.0035;
          const px = pNorm.cx * 0.6;
          const py = pNorm.cy * 0.5;
          curPhoto.style.transform = `translate3d(${px.toFixed(
            3
          )}%, ${py.toFixed(3)}%, 0) scale(${scale.toFixed(4)})`;
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Scroll Choreography
  useEffect(() => {
    const onScroll = () => {
      const sy = window.scrollY;
      const vh = Math.max(window.innerHeight, 680);

      setNavScrolled(sy > vh * 0.25);

      if (slideStackRef.current) {
        slideStackRef.current.style.transform = `translate3d(0, ${(
          sy * 0.42
        ).toFixed(1)}px, 0)`;
      }
      if (cloudBankRef.current) {
        const cScale = 1 + (0.35 * sy) / vh;
        cloudBankRef.current.style.transform = `translate3d(0, ${(
          -sy * 0.38
        ).toFixed(1)}px, 0) scale(${cScale.toFixed(4)})`;
      }
      if (cloudTopRef.current) {
        const topOp = Math.min(1, Math.max(0, sy / (0.45 * vh)));
        cloudTopRef.current.style.opacity = topOp.toFixed(3);
        cloudTopRef.current.style.transform = `translate3d(0, ${(
          -sy * 0.18
        ).toFixed(1)}px, 0)`;
      }
      if (railRef.current) {
        const railOp = Math.max(0, 1 - sy / (0.5 * vh));
        railRef.current.style.transform = `translate3d(0, ${(
          sy * 0.2
        ).toFixed(1)}px, 0)`;
        railRef.current.style.opacity = railOp.toFixed(3);
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setDetailOpen(false);
    setDetailBlocksIn(false);
    setAwaitingFlight(false);
    if (flightCloneRef.current) {
      flightCloneRef.current.style.display = "none";
    }
  }, []);

  // Outside click & Escape close popovers / modal
  useEffect(() => {
    const onDocPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(target) &&
        navRightRef.current &&
        !navRightRef.current.contains(target)
      ) {
        setOpenPopover((prev) => (prev !== null ? null : prev));
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (openPopover) setOpenPopover(null);
        else if (detailOpen) handleCloseDetail();
      }
    };
    document.addEventListener("mousedown", onDocPointerDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocPointerDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [openPopover, detailOpen, handleCloseDetail]);

  // Filtered & Sorted Hotels
  const savedCount = useMemo(
    () => Object.values(likedIds).filter(Boolean).length,
    [likedIds]
  );

  const filteredStays = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    const list = STAY_PROPERTIES.filter((s) => {
      if (selectedDest !== "Vietnam" && s.region !== selectedDest) return false;
      if (categoryFilter === "saved" && !likedIds[s.id]) return false;
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "saved" &&
        s.category !== categoryFilter
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${s.name} ${s.area} ${s.region} ${s.highlights.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "price_asc") {
      return [...list].sort((a, b) => a.priceNum - b.priceNum);
    }
    if (sortBy === "price_desc") {
      return [...list].sort((a, b) => b.priceNum - a.priceNum);
    }
    if (sortBy === "rating_desc") {
      return [...list].sort(
        (a, b) => b.ratingNum - a.ratingNum || b.reviewsCount - a.reviewsCount
      );
    }
    return list;
  }, [selectedDest, categoryFilter, searchKeyword, sortBy, likedIds]);

  const isStayFiltered =
    selectedDest !== "Vietnam" ||
    categoryFilter !== "all" ||
    sortBy !== "recommended" ||
    searchKeyword.trim().length > 0;

  // IntersectionObserver for Card Stagger Entrance
  useEffect(() => {
    const section = staysSectionRef.current;
    if (!section) return;

    const cards = section.querySelectorAll<HTMLElement>("[data-card-id]");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = Number(entry.target.getAttribute("data-card-id"));
            if (!Number.isNaN(id)) {
              setVisibleCards((prev) =>
                prev[id] ? prev : { ...prev, [id]: true }
              );
            }
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );

    cards.forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  }, [filteredStays]);

  // Right Rail Dynamic Geometry
  const railLayout = useMemo(() => {
    const vw = viewport.w;
    const heroH = viewport.h;
    const activeSize = Math.min(190, Math.max(96, vw * 0.113));
    const inactiveSize = Math.min(92, Math.max(46, vw * 0.054));
    const gap = Math.max(8, vw * 0.009);
    const centerX = Math.min(vw - activeSize * 0.5 - 10, vw * 0.855);
    const startY = 74 + heroH * 0.085;

    const litThumbIdx = HERO_SLIDES[activeSlide].litThumbIndex;
    const { thumbs } = RAIL_THUMBS.reduce<{
      cursorY: number;
      thumbs: Array<
        (typeof RAIL_THUMBS)[number] & {
          isLit: boolean;
          size: number;
          top: number;
          left: number;
          cy: number;
        }
      >;
    }>(
      (acc, t) => {
        const isLit = t.index === litThumbIdx;
        const size = isLit ? activeSize : inactiveSize;
        const top = acc.cursorY;
        const left = centerX - size / 2;
        const cy = top + size / 2;
        return {
          cursorY: top + size + gap,
          thumbs: [...acc.thumbs, { ...t, isLit, size, top, left, cy }],
        };
      },
      { cursorY: startY, thumbs: [] }
    );

    const activeThumb = thumbs.find((t) => t.isLit) ?? thumbs[2];
    const innerRingDiam = activeSize + 2 * (vw * 0.05);
    const outerRingDiam = activeSize + 2 * (vw * 0.108);

    const connWidth = Math.max(40, vw * 0.047);
    const connLeft = activeThumb.left - vw * 0.008 - connWidth;
    const connTop = activeThumb.cy - 1.5;

    const captionRight = vw - connLeft + 18;
    const barHeight = Math.max(84, vw * 0.065);

    return {
      thumbs,
      activeCenterX: centerX,
      activeCenterY: activeThumb.cy,
      innerRingDiam,
      outerRingDiam,
      connWidth,
      connLeft,
      connTop,
      captionRight,
      barHeight,
    };
  }, [viewport, activeSlide]);

  // Calendar days calculation (Monday-first)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<Date | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(new Date(calYear, calMonth, d));
    }
    return cells;
  }, [calYear, calMonth]);

  const handleSelectDate = (day: Date) => {
    if (!checkIn || (checkIn && checkOut)) {
      setCheckIn(day);
      setCheckOut(null);
      setRaisedField("checkout");
    } else if (day.getTime() > checkIn.getTime()) {
      setCheckOut(day);
      setRaisedField("guests");
      setGuestsTouched(true);
      setOpenPopover("guests");
    } else {
      setCheckIn(day);
      setCheckOut(null);
      setRaisedField("checkout");
    }
  };

  const handleToggleHeart = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    setPoppingId(id);
    window.setTimeout(() => {
      setPoppingId((cur) => (cur === id ? null : cur));
    }, 380);
  };

  // Shared-Element 900ms Flight to Detail Page
  const handleOpenDetail = (
    stay: StayProperty,
    cardEl: HTMLElement | null
  ) => {
    const imgEl = cardEl?.querySelector<HTMLElement>(".kr-card-img");
    const fromRect = imgEl?.getBoundingClientRect() ?? null;

    setSelectedStay(stay);
    setActiveInteriorPhoto(null);
    setIsRated(false);
    setOpenPopover(null);
    setDetailBlocksIn(false);

    if (detailOverlayRef.current) {
      detailOverlayRef.current.scrollTop = 0;
    }

    if (!fromRect) {
      setAwaitingFlight(false);
      setDetailOpen(true);
      window.setTimeout(() => {
        setDetailBlocksIn(true);
        detailHeadingRef.current?.focus();
      }, 250);
      return;
    }

    setAwaitingFlight(true);
    setDetailOpen(true);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const targetEl = detailMainMediaRef.current;
        const clone = flightCloneRef.current;
        if (!targetEl || !clone) {
          setAwaitingFlight(false);
          setDetailBlocksIn(true);
          return;
        }

        const toRect = targetEl.getBoundingClientRect();
        clone.src = stay.photo700;
        clone.style.display = "block";
        clone.style.left = `${fromRect.left}px`;
        clone.style.top = `${fromRect.top}px`;
        clone.style.width = `${fromRect.width}px`;
        clone.style.height = `${fromRect.height}px`;
        clone.style.borderRadius = "12px";

        const start = performance.now();
        let blocksTriggered = false;

        const stepFlight = (now: number) => {
          const elapsed = now - start;
          const rawT = Math.min(1, Math.max(0, elapsed / 900));
          const p = easeInOutCubic(rawT);

          if (!blocksTriggered && elapsed >= 250) {
            blocksTriggered = true;
            setDetailBlocksIn(true);
          }

          const curLeft = fromRect.left + (toRect.left - fromRect.left) * p;
          const curTop = fromRect.top + (toRect.top - fromRect.top) * p;
          const curW = fromRect.width + (toRect.width - fromRect.width) * p;
          const curH = fromRect.height + (toRect.height - fromRect.height) * p;
          const curRad = 12 - 2 * p;

          clone.style.left = `${curLeft.toFixed(2)}px`;
          clone.style.top = `${curTop.toFixed(2)}px`;
          clone.style.width = `${curW.toFixed(2)}px`;
          clone.style.height = `${curH.toFixed(2)}px`;
          clone.style.borderRadius = `${curRad.toFixed(2)}px`;

          if (rawT < 1) {
            window.requestAnimationFrame(stepFlight);
          } else {
            setAwaitingFlight(false);
            clone.style.display = "none";
            if (!blocksTriggered) setDetailBlocksIn(true);
            detailHeadingRef.current?.focus();
          }
        };

        window.requestAnimationFrame(stepFlight);
      });
    });
  };

  const handleConsultationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (!contactName.trim()) {
      setContactError(
        lang === "vi"
          ? "Vui lòng nhập họ tên hoặc người liên hệ."
          : "Please enter a contact name."
      );
      return;
    }
    if (
      !contactEmail.trim() ||
      (!contactEmail.includes("@") && contactEmail.trim().length < 8)
    ) {
      setContactError(
        lang === "vi"
          ? "Vui lòng nhập email hoặc số điện thoại hợp lệ."
          : "Please enter a valid email address or phone number."
      );
      return;
    }
    setContactSubmitted(true);
  };

  const totalGuests = adults + childrenCount;
  const guestsSubLabel = guestsTouched
    ? lang === "vi"
      ? `${totalGuests} khách`
      : `${totalGuests} ${totalGuests === 1 ? "guest" : "guests"}`
    : lang === "vi"
      ? "Thêm khách"
      : "Add guests";

  const detailCheckInText = checkIn
    ? formatFullBookingDate(checkIn, lang)
    : lang === "vi"
      ? "22/12/2026"
      : "Dec 22, 2026";
  const detailCheckOutText = checkOut
    ? formatFullBookingDate(checkOut, lang)
    : lang === "vi"
      ? "25/12/2026"
      : "Dec 25, 2026";

  const nightsCount = useMemo(() => {
    if (checkIn && checkOut) {
      const diff = Math.round(
        (checkOut.getTime() - checkIn.getTime()) / 86_400_000
      );
      return Math.max(1, diff);
    }
    return 3;
  }, [checkIn, checkOut]);

  const similarStays = useMemo(
    () => STAY_PROPERTIES.filter((s) => s.id !== selectedStay.id).slice(0, 4),
    [selectedStay.id]
  );

  const visibleFeatures = useMemo(
    () =>
      PLATFORM_FEATURES.filter(
        (f) => featureTier === "all" || f.tier === featureTier
      ),
    [featureTier]
  );

  const activePreset = useMemo(
    () =>
      ITINERARY_PRESETS.find((p) => p.region === previewRegion) ??
      ITINERARY_PRESETS[0],
    [previewRegion]
  );

  const currentCaption = HERO_SLIDES[captionSlide];
  const activeSearchTravelokaUrl =
    DESTINATION_TRAVELOKA_URLS[selectedDest] ?? TRAVELOKA_VIETNAM_HOTELS_URL;

  const renderStarIcons = (count: number) =>
    Array.from({ length: count }, (_, idx) => (
      <svg key={idx} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z" />
      </svg>
    ));

  const renderStayCard = (
    stay: StayProperty,
    idx: number,
    forceVisible = false
  ) => {
    const isLiked = !!likedIds[stay.id];
    const isVisible = forceVisible || isStayFiltered || !!visibleCards[stay.id];
    const catLabel = CATEGORY_LABELS[stay.category][lang];

    return (
      <article
        key={stay.id}
        data-card-id={forceVisible ? undefined : stay.id}
        className={`kr-card${isVisible ? " is-visible" : ""}`}
        style={{
          transitionDelay:
            forceVisible || isStayFiltered ? "0ms" : `${(idx % 4) * 80}ms`,
        }}
        role="button"
        tabIndex={0}
        aria-label={`${stay.name}, ${stay.area}, ${stay.priceVndFormatted}`}
        onClick={(e) => handleOpenDetail(stay, e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleOpenDetail(stay, e.currentTarget);
          }
        }}
      >
        <div className="kr-card-media">
          <img
            src={stay.photo700}
            alt={stay.name}
            className="kr-card-img"
            loading="lazy"
          />
          <div className="kr-card-grad" />

          <div className="kr-price-pill">
            {lang === "vi" ? stay.priceVndFormatted : stay.priceFormatted}
            <span>{lang === "vi" ? "/đêm" : "/night"}</span>
          </div>

          <span className="kr-cat-badge">{catLabel}</span>

          <button
            type="button"
            className={`kr-heart-btn${isLiked ? " is-liked" : ""}${
              poppingId === stay.id ? " is-popping" : ""
            }`}
            aria-pressed={isLiked}
            aria-label={`Save ${stay.name}`}
            onClick={(e) => handleToggleHeart(e, stay.id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>

          <div className="kr-card-meta">
            <h3 className="kr-card-name">{stay.name}</h3>
            <div className="kr-card-loc">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>{stay.area}</span>
            </div>
            <div className="kr-card-stars">
              {renderStarIcons(5)}
              <span>
                {stay.rating} ({stay.reviewsCount})
              </span>
            </div>
          </div>
        </div>

        <div className="kr-card-footer">
          <div className="kr-card-tags">
            {stay.highlights.slice(0, 2).map((h) => (
              <span key={h} className="kr-card-tag">
                {h}
              </span>
            ))}
          </div>

          <div className="kr-card-actions">
            <button
              type="button"
              className="kr-card-detail-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenDetail(
                  stay,
                  e.currentTarget.closest(".kr-card") as HTMLElement | null
                );
              }}
            >
              {lang === "vi" ? "Chi tiết" : "Details"}
            </button>
            <a
              href={stay.travelokaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="kr-tvk-btn"
              title={stay.travelokaLabel}
              onClick={(e) => e.stopPropagation()}
            >
              <span>{lang === "vi" ? "Đặt Traveloka" : "Traveloka"}</span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      ref={rootRef}
      lang={lang}
      className={`kr-root ${fontVariablesClassName}${
        introReady ? " is-intro-ready" : ""
      }`.trim()}
    >
      {/* Shared-Element Floating Photo Clone */}
      <img
        ref={flightCloneRef}
        className="kr-flight-clone"
        alt=""
        aria-hidden="true"
        style={{ display: "none" }}
      />

      {/* 3. Navigation Bar */}
      <header
        className={`kr-nav${navScrolled || detailOpen ? " is-solid" : ""}`}
      >
        <div className="kr-nav-left">
          <button
            type="button"
            className="kr-logo"
            onClick={() => {
              if (detailOpen) handleCloseDetail();
              else window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            AI Growth OS
          </button>
          <span className="kr-nav-divider" aria-hidden="true" />
          <button
            type="button"
            className="kr-visitors-btn"
            onClick={() => {
              if (detailOpen) handleCloseDetail();
              setRaisedField("guests");
              setOpenPopover((p) => (p === "guests" ? null : "guests"));
            }}
          >
            <span>
              {lang === "vi" ? `${totalGuests} khách` : `${totalGuests} guests`}
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        </div>

        <nav className="kr-nav-center" aria-label="Primary">
          <a
            href="#stays"
            className="kr-nav-link"
            onClick={(e) => {
              e.preventDefault();
              if (detailOpen) handleCloseDetail();
              staysSectionRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            {lang === "vi" ? "Khách sạn" : "Hotels"}
          </a>
          <a
            href="#features"
            className="kr-nav-link"
            onClick={(e) => {
              e.preventDefault();
              if (detailOpen) handleCloseDetail();
              featuresSectionRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            {lang === "vi" ? "Tính năng" : "Features"}
          </a>
          <a
            href="#pricing"
            className="kr-nav-link"
            onClick={(e) => {
              e.preventDefault();
              if (detailOpen) handleCloseDetail();
              pricingSectionRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            {lang === "vi" ? "Free / Pro" : "Free / Pro"}
          </a>
          <a
            href="#contact"
            className="kr-nav-link"
            onClick={(e) => {
              e.preventDefault();
              if (detailOpen) handleCloseDetail();
              contactSectionRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            {lang === "vi" ? "Liên hệ" : "Contact"}
          </a>
        </nav>

        <div className="kr-nav-right" ref={navRightRef}>
          <Link href="/office" className="kr-host-link">
            3D Office
          </Link>

          <Link href={osEntryHref} className="kr-enter-os-btn">
            <span>{lang === "vi" ? "Vào hệ thống" : "Enter System"}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>

          <button
            type="button"
            className="kr-lang-pill"
            aria-label="Switch language VI / EN"
            onClick={() => setLang((prev) => (prev === "vi" ? "en" : "vi"))}
          >
            {lang === "vi" ? "VI" : "EN"}
          </button>

          <button
            type="button"
            className="kr-user-pill"
            aria-label="Account and workspace menu"
            aria-expanded={openPopover === "os-menu"}
            onClick={() =>
              setOpenPopover((p) => (p === "os-menu" ? null : "os-menu"))
            }
          >
            <svg className="kr-burger" viewBox="0 0 24 24" aria-hidden="true">
              <line x1="3" y1="7" x2="21" y2="7" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="17" x2="21" y2="17" />
            </svg>
            <span className="kr-user-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="8.5" r="3.5" />
                <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
              </svg>
            </span>
          </button>

          {openPopover === "os-menu" && (
            <div className="kr-os-menu" role="menu">
              <div className="kr-os-menu-label">AI Growth OS Portal</div>
              <Link href={osEntryHref} role="menuitem">
                Growth Dashboard
              </Link>
              <Link href="/office" role="menuitem">
                3D Autonomous Office
              </Link>
              <Link href="/agents" role="menuitem">
                8 AI Agents
              </Link>
              <Link href="/distribution" role="menuitem">
                Distribution &amp; TikTok
              </Link>
              <Link href="/community-growth" role="menuitem">
                Community Growth
              </Link>
              <a
                href={TRAVELOKA_VIETNAM_HOTELS_URL}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
              >
                Traveloka Hotels ↗
              </a>
              <Link href="/login" role="menuitem">
                {lang === "vi" ? "Đăng nhập" : "Sign In"}
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Landing Content (inert while Detail Page is open) */}
      <main inert={detailOpen ? true : undefined}>
        {/* 4. Hero */}
        <section id="hero" className="kr-hero" aria-label="Welcome to Vietnam">
          <div className="kr-hero-stage">
            <div className="kr-slide-stack" ref={slideStackRef}>
              {HERO_SLIDES.map((slide, sIdx) => {
                let wordCounter = 0;
                const HeadingTag = sIdx === 0 ? "h1" : "p";
                return (
                  <div
                    key={slide.id}
                    ref={(el) => {
                      slideRefs.current[sIdx] = el;
                    }}
                    className="kr-slide"
                  >
                    <div
                      ref={(el) => {
                        photoRefs.current[sIdx] = el;
                      }}
                      className="kr-slide-photo"
                      style={{
                        backgroundImage: `url("${slide.photo}")`,
                        backgroundPosition: slide.bgPos,
                      }}
                    />
                    <div className="kr-slide-tint" />

                    <HeadingTag
                      className={`kr-slide-title${
                        slide.isTwoLine ? " is-two-line" : ""
                      }`}
                    >
                      {slide.titleLines.map((line, lIdx) => (
                        <span key={lIdx} className="kr-title-line">
                          {line.map((word) => {
                            const delayMs = wordCounter * 90;
                            wordCounter += 1;
                            return (
                              <span key={word + delayMs} className="kr-word-mask">
                                <span
                                  className="kr-word"
                                  style={{ transitionDelay: `${delayMs}ms` }}
                                >
                                  {word}
                                </span>
                              </span>
                            );
                          })}
                        </span>
                      ))}
                    </HeadingTag>
                  </div>
                );
              })}

              <div ref={mistBandRef} className="kr-mist-band" />
            </div>

            <div ref={cloudTopRef} className="kr-cloud-top-wrap">
              <div
                className="kr-cloud-top-img"
                style={{ backgroundImage: `url("${CLOUD_IMAGE}")` }}
              />
            </div>

            <div ref={cloudBankRef} className="kr-cloud-bank">
              <div
                className="kr-cloud-layer kr-cloud-back"
                style={{ backgroundImage: `url("${CLOUD_IMAGE}")` }}
              />
              <div
                className="kr-cloud-layer kr-cloud-front"
                style={{ backgroundImage: `url("${CLOUD_IMAGE}")` }}
              />
            </div>

            <div className="kr-hero-fade" />

            <div ref={railRef} className="kr-rail">
              <div
                className="kr-ring"
                style={{
                  width: railLayout.innerRingDiam,
                  height: railLayout.innerRingDiam,
                  left: railLayout.activeCenterX - railLayout.innerRingDiam / 2,
                  top: railLayout.activeCenterY - railLayout.innerRingDiam / 2,
                }}
              />
              <div
                className="kr-ring"
                style={{
                  width: railLayout.outerRingDiam,
                  height: railLayout.outerRingDiam,
                  left: railLayout.activeCenterX - railLayout.outerRingDiam / 2,
                  top: railLayout.activeCenterY - railLayout.outerRingDiam / 2,
                }}
              />

              {railLayout.thumbs.map((thumb, idx) => (
                <button
                  key={thumb.index}
                  type="button"
                  className={`kr-thumb${thumb.isLit ? " is-active" : ""}`}
                  aria-label={thumb.label}
                  style={{
                    width: thumb.size,
                    height: thumb.size,
                    left: thumb.left,
                    top: thumb.top,
                    backgroundImage: `url("${thumb.photo}")`,
                    transitionDelay: introReady
                      ? "0ms"
                      : `${350 + idx * 140}ms`,
                  }}
                  onClick={() => {
                    triggerSlide(thumb.targetSlideIndex);
                    resetAutoAdvance();
                  }}
                />
              ))}

              <div
                className={`kr-connector${captionShown ? " is-shown" : ""}`}
                style={{
                  width: railLayout.connWidth,
                  left: railLayout.connLeft,
                  top: railLayout.connTop,
                }}
              />

              <div
                className={`kr-caption${captionShown ? " is-shown" : ""}`}
                style={{
                  top: railLayout.activeCenterY,
                  right: railLayout.captionRight,
                }}
              >
                <span
                  className="kr-caption-bar"
                  style={{ height: railLayout.barHeight }}
                />
                <div className="kr-caption-text">
                  <p className="kr-caption-title">
                    {currentCaption.captionTitle}
                  </p>
                  <p className="kr-caption-desc">{currentCaption.captionBody}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Search Bar + Popovers */}
          <div ref={searchWrapRef} className="kr-search-wrap">
            <div className="kr-search-bar" role="search">
              <button
                type="button"
                className={`kr-field is-dest${
                  raisedField === "dest" ? " is-raised" : ""
                }`}
                aria-expanded={openPopover === "dest"}
                onClick={() => {
                  setRaisedField("dest");
                  setOpenPopover((p) => (p === "dest" ? null : "dest"));
                }}
              >
                <span className="kr-field-top">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <span className="kr-field-label">
                    {lang === "vi"
                      ? DEST_LABELS_VI[selectedDest] ?? selectedDest
                      : selectedDest}
                  </span>
                </span>
                <span className="kr-field-sub">
                  {lang === "vi" ? "Chọn điểm đến" : "Choose destination"}
                </span>
              </button>

              <button
                type="button"
                className={`kr-field${
                  raisedField === "checkin" ? " is-raised" : ""
                }`}
                aria-expanded={
                  openPopover === "calendar" && raisedField === "checkin"
                }
                onClick={() => {
                  setRaisedField("checkin");
                  setOpenPopover("calendar");
                }}
              >
                <span className="kr-field-top">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span className="kr-field-label">
                    {lang === "vi" ? "Nhận phòng" : "Check in"}
                  </span>
                </span>
                <span className={`kr-field-sub${checkIn ? " has-val" : ""}`}>
                  {checkIn
                    ? formatShortDate(checkIn, lang)
                    : lang === "vi"
                      ? "Chọn ngày"
                      : "Add date"}
                </span>
              </button>

              <button
                type="button"
                className={`kr-field${
                  raisedField === "checkout" ? " is-raised" : ""
                }`}
                aria-expanded={
                  openPopover === "calendar" && raisedField === "checkout"
                }
                onClick={() => {
                  setRaisedField("checkout");
                  setOpenPopover("calendar");
                }}
              >
                <span className="kr-field-top">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span className="kr-field-label">
                    {lang === "vi" ? "Trả phòng" : "Check out"}
                  </span>
                </span>
                <span className={`kr-field-sub${checkOut ? " has-val" : ""}`}>
                  {checkOut
                    ? formatShortDate(checkOut, lang)
                    : lang === "vi"
                      ? "Chọn ngày"
                      : "Add date"}
                </span>
              </button>

              <button
                type="button"
                className={`kr-field${
                  raisedField === "guests" ? " is-raised" : ""
                }`}
                aria-expanded={openPopover === "guests"}
                onClick={() => {
                  setRaisedField("guests");
                  setOpenPopover((p) => (p === "guests" ? null : "guests"));
                }}
              >
                <span className="kr-field-top">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <span className="kr-field-label">
                    {lang === "vi" ? "Số khách" : "Visitors"}
                  </span>
                </span>
                <span
                  className={`kr-field-sub${guestsTouched ? " has-val" : ""}`}
                >
                  {guestsSubLabel}
                </span>
              </button>

              <div className="kr-search-actions">
                <button
                  type="button"
                  className="kr-send-btn"
                  aria-label="Search stays in Vietnam"
                  title={
                    lang === "vi"
                      ? "Xem danh sách phòng phù hợp"
                      : "Scroll to matching stays"
                  }
                  onClick={() => {
                    setOpenPopover(null);
                    staysSectionRef.current?.scrollIntoView({
                      behavior: "smooth",
                    });
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </button>
                <a
                  href={activeSearchTravelokaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kr-tvk-search-link"
                >
                  <span>Traveloka ↗</span>
                </a>
              </div>
            </div>

            {openPopover === "dest" && (
              <div
                className="kr-popover kr-dest-popover"
                role="dialog"
                aria-label="Choose destination in Vietnam"
              >
                {VIETNAM_DESTINATIONS.map((dest) => (
                  <button
                    key={dest}
                    type="button"
                    className={`kr-dest-opt${
                      selectedDest === dest ? " is-selected" : ""
                    }`}
                    onClick={() => {
                      setSelectedDest(dest);
                      setRaisedField("checkin");
                      setOpenPopover("calendar");
                    }}
                  >
                    <span>
                      {lang === "vi"
                        ? DEST_LABELS_VI[dest] ?? dest
                        : dest === "Vietnam"
                          ? "All Vietnam"
                          : dest}
                    </span>
                    {selectedDest === dest && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            )}

            {openPopover === "calendar" && (
              <div
                className="kr-popover kr-cal-popover"
                role="dialog"
                aria-label="Choose dates"
              >
                <div className="kr-cal-head">
                  <button
                    type="button"
                    className="kr-cal-nav"
                    aria-label="Previous month"
                    onClick={() => {
                      if (calMonth === 0) {
                        setCalYear((y) => y - 1);
                        setCalMonth(11);
                      } else {
                        setCalMonth((m) => m - 1);
                      }
                    }}
                  >
                    ‹
                  </button>
                  <span className="kr-cal-month">
                    {lang === "vi"
                      ? `Tháng ${calMonth + 1} / ${calYear}`
                      : `${MONTH_NAMES_EN[calMonth]} ${calYear}`}
                  </span>
                  <button
                    type="button"
                    className="kr-cal-nav"
                    aria-label="Next month"
                    onClick={() => {
                      if (calMonth === 11) {
                        setCalYear((y) => y + 1);
                        setCalMonth(0);
                      } else {
                        setCalMonth((m) => m + 1);
                      }
                    }}
                  >
                    ›
                  </button>
                </div>

                <div className="kr-cal-weekdays">
                  {(lang === "vi"
                    ? ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
                    : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
                  ).map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                <div className="kr-cal-grid">
                  {calendarCells.map((cell, idx) => {
                    if (!cell) return <span key={`empty-${idx}`} />;
                    const isStart = sameDay(cell, checkIn);
                    const isEnd = sameDay(cell, checkOut);
                    const isBetween =
                      checkIn &&
                      checkOut &&
                      cell.getTime() > checkIn.getTime() &&
                      cell.getTime() < checkOut.getTime();
                    const isBeforeCheckIn =
                      Boolean(checkIn && !checkOut) &&
                      cell.getTime() < (checkIn?.getTime() ?? 0);

                    return (
                      <button
                        key={cell.toISOString()}
                        type="button"
                        disabled={isBeforeCheckIn}
                        className={`kr-cal-day${
                          isStart || isEnd ? " is-edge" : ""
                        }${isBetween ? " is-between" : ""}`}
                        onClick={() => handleSelectDate(cell)}
                      >
                        {cell.getDate()}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {openPopover === "guests" && (
              <div
                className="kr-popover kr-guests-popover"
                role="dialog"
                aria-label="Select guests"
              >
                <div className="kr-guest-row">
                  <div>
                    <div className="kr-guest-title">
                      {lang === "vi" ? "Người lớn" : "Adults"}
                    </div>
                    <div className="kr-guest-sub">
                      {lang === "vi" ? "Từ 13 tuổi trở lên" : "Ages 13+"}
                    </div>
                  </div>
                  <div className="kr-stepper">
                    <button
                      type="button"
                      className="kr-step-btn"
                      aria-label="Decrease adults"
                      disabled={adults <= 1}
                      onClick={() => {
                        setAdults((a) => Math.max(1, a - 1));
                        setGuestsTouched(true);
                      }}
                    >
                      −
                    </button>
                    <span className="kr-step-val">{adults}</span>
                    <button
                      type="button"
                      className="kr-step-btn"
                      aria-label="Increase adults"
                      disabled={adults >= 12}
                      onClick={() => {
                        setAdults((a) => Math.min(12, a + 1));
                        setGuestsTouched(true);
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="kr-guest-row">
                  <div>
                    <div className="kr-guest-title">
                      {lang === "vi" ? "Trẻ em" : "Children"}
                    </div>
                    <div className="kr-guest-sub">
                      {lang === "vi" ? "Từ 2 – 12 tuổi" : "Ages 2–12"}
                    </div>
                  </div>
                  <div className="kr-stepper">
                    <button
                      type="button"
                      className="kr-step-btn"
                      aria-label="Decrease children"
                      disabled={childrenCount <= 0}
                      onClick={() => {
                        setChildrenCount((c) => Math.max(0, c - 1));
                        setGuestsTouched(true);
                      }}
                    >
                      −
                    </button>
                    <span className="kr-step-val">{childrenCount}</span>
                    <button
                      type="button"
                      className="kr-step-btn"
                      aria-label="Increase children"
                      disabled={childrenCount >= 8}
                      onClick={() => {
                        setChildrenCount((c) => Math.min(8, c + 1));
                        setGuestsTouched(true);
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 5.5 Editorial Trust & Partner Strip */}
        <section className="kr-trust-strip" aria-label="Platform highlights">
          <div className="kr-trust-inner">
            <div className="kr-trust-metric">
              <strong>8 AI Agents</strong>
              <span>
                {lang === "vi"
                  ? "Tự hành 24/7 trong Văn phòng 3D"
                  : "Autonomous 24/7 in 3D Office"}
              </span>
            </div>
            <div className="kr-trust-metric">
              <strong>14 Phòng ban</strong>
              <span>
                {lang === "vi"
                  ? "SEO · TikTok · Community · Maps"
                  : "SEO · TikTok · Community · Maps"}
              </span>
            </div>
            <div className="kr-trust-metric">
              <strong>4,85 / 5 ★</strong>
              <span>
                {lang === "vi"
                  ? "Từ 1.565+ lượt đánh giá lưu trú"
                  : "Across 1,565+ verified stay reviews"}
              </span>
            </div>
            <a
              href={TRAVELOKA_VIETNAM_HOTELS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="kr-trust-partner"
            >
              <div>
                <small>
                  {lang === "vi"
                    ? "Liên kết đặt phòng chính thức"
                    : "Direct hotel booking partner"}
                </small>
                <strong>Traveloka Hotels Vietnam ↗</strong>
              </div>
            </a>
          </div>
        </section>

        {/* 6. Stays Discovery & Traveloka Booking */}
        <section
          id="stays"
          ref={staysSectionRef}
          className="kr-stays"
          aria-labelledby="stays-heading"
        >
          <div className="kr-stays-head">
            <div>
              <p className="kr-section-kicker">
                {lang === "vi"
                  ? "Miễn phí khám phá & đặt phòng trực tiếp qua Traveloka"
                  : "Free stay discovery & direct Traveloka hotel booking"}
              </p>
              <h2 id="stays-heading" className="kr-serif-heading">
                {lang === "vi"
                  ? "Điểm lưu trú tuyển chọn tại Việt Nam"
                  : "Recommended Places to Stay"}
              </h2>
            </div>

            <div className="kr-stays-head-actions">
              <a
                href={activeSearchTravelokaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="kr-tvk-outline-btn"
              >
                {lang === "vi"
                  ? "Mở thêm trên Traveloka ↗"
                  : "Browse more on Traveloka ↗"}
              </a>
              <button
                type="button"
                className="kr-see-all"
                onClick={() => {
                  setSelectedDest("Vietnam");
                  setCategoryFilter("all");
                  setSortBy("recommended");
                  setSearchKeyword("");
                }}
              >
                {lang === "vi" ? "Xem tất cả" : "See All"}
              </button>
            </div>
          </div>

          {/* Interactive Filter Toolbar */}
          <div className="kr-filter-toolbar">
            <div className="kr-chip-group" role="tablist" aria-label="Regions">
              {VIETNAM_DESTINATIONS.map((dest) => (
                <button
                  key={dest}
                  type="button"
                  role="tab"
                  aria-selected={selectedDest === dest}
                  className={`kr-chip${
                    selectedDest === dest ? " is-active" : ""
                  }`}
                  onClick={() => setSelectedDest(dest)}
                >
                  {lang === "vi"
                    ? DEST_LABELS_VI[dest] ?? dest
                    : dest === "Vietnam"
                      ? "All Vietnam"
                      : dest}
                </button>
              ))}
            </div>

            <div className="kr-filter-controls">
              <div className="kr-chip-group" aria-label="Property categories">
                {(
                  [
                    { id: "all", vi: "Tất cả hạng", en: "All types" },
                    { id: "villa", vi: "Villa", en: "Villa" },
                    { id: "resort", vi: "Resort", en: "Resort" },
                    { id: "boutique", vi: "Boutique", en: "Boutique" },
                    {
                      id: "saved",
                      vi: `Đã lưu ♥ (${savedCount})`,
                      en: `Saved ♥ (${savedCount})`,
                    },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`kr-chip is-subtle${
                      categoryFilter === cat.id ? " is-active" : ""
                    }`}
                    onClick={() => setCategoryFilter(cat.id)}
                  >
                    {lang === "vi" ? cat.vi : cat.en}
                  </button>
                ))}
              </div>

              <div className="kr-filter-inputs">
                <input
                  type="search"
                  className="kr-filter-input"
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  placeholder={
                    lang === "vi"
                      ? "Tìm tên khách sạn, thành phố..."
                      : "Filter hotel or city..."
                  }
                  aria-label="Filter hotels by keyword"
                />
                <select
                  className="kr-filter-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  aria-label="Sort hotels"
                >
                  <option value="recommended">
                    {lang === "vi" ? "Sắp xếp: Đề xuất" : "Sort: Recommended"}
                  </option>
                  <option value="price_asc">
                    {lang === "vi" ? "Giá: Thấp → Cao" : "Price: Low → High"}
                  </option>
                  <option value="price_desc">
                    {lang === "vi" ? "Giá: Cao → Thấp" : "Price: High → Low"}
                  </option>
                  <option value="rating_desc">
                    {lang === "vi" ? "Đánh giá cao nhất" : "Top Rated"}
                  </option>
                </select>
              </div>
            </div>
          </div>

          {filteredStays.length === 0 ? (
            <div className="kr-empty-state">
              <p>
                {lang === "vi"
                  ? "Không có khách sạn nào khớp với bộ lọc hiện tại."
                  : "No properties match your active filters."}
              </p>
              <button
                type="button"
                className="kr-see-all"
                onClick={() => {
                  setSelectedDest("Vietnam");
                  setCategoryFilter("all");
                  setSearchKeyword("");
                  setSortBy("recommended");
                }}
              >
                {lang === "vi" ? "Đặt lại bộ lọc" : "Reset Filters"}
              </button>
            </div>
          ) : (
            <div className="kr-cards-grid">
              {filteredStays.map((stay, idx) => renderStayCard(stay, idx))}
            </div>
          )}
        </section>

        {/* 7. Free vs Pro Features Showcase */}
        <section
          id="features"
          ref={featuresSectionRef}
          className="kr-section-band kr-features-sec"
          aria-labelledby="features-heading"
        >
          <div className="kr-band-container">
            <div className="kr-band-header">
              <div>
                <p className="kr-section-kicker">
                  {lang === "vi"
                    ? "Phân tách rõ trải nghiệm Miễn phí & Nâng cấp Trả phí"
                    : "Clear separation between Free traveler tools & Paid Pro AI"}
                </p>
                <h2 id="features-heading" className="kr-serif-heading">
                  {lang === "vi"
                    ? "Tính năng nền tảng: Free cho du khách, Pro cho tăng trưởng"
                    : "Platform Capabilities: Free to Book, Pro to Scale"}
                </h2>
              </div>

              <div className="kr-tier-tabs" role="tablist">
                {(
                  [
                    { id: "all", vi: "Tất cả (8)", en: "All Features (8)" },
                    { id: "free", vi: "Miễn phí · Free (4)", en: "Free Tier (4)" },
                    { id: "pro", vi: "Trả phí · Pro (4)", en: "Pro Paid (4)" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={featureTier === t.id}
                    className={`kr-tier-tab${
                      featureTier === t.id ? " is-active" : ""
                    }`}
                    onClick={() => setFeatureTier(t.id)}
                  >
                    {lang === "vi" ? t.vi : t.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="kr-features-grid">
              {visibleFeatures.map((feat) => (
                <article
                  key={feat.id}
                  className={`kr-feature-card${
                    feat.tier === "pro" ? " is-pro" : " is-free"
                  }`}
                >
                  <div className="kr-feature-top">
                    <span
                      className={`kr-tier-badge${
                        feat.tier === "pro" ? " is-pro" : " is-free"
                      }`}
                    >
                      {feat.tier === "pro"
                        ? lang === "vi"
                          ? "PRO · TRẢ PHÍ"
                          : "PRO · PAID"
                        : lang === "vi"
                          ? "FREE · MIỄN PHÍ"
                          : "FREE TIER"}
                    </span>
                    <span className="kr-feature-cat">
                      {lang === "vi" ? feat.categoryVi : feat.categoryEn}
                    </span>
                  </div>

                  <h3 className="kr-feature-title">
                    {lang === "vi" ? feat.titleVi : feat.titleEn}
                  </h3>
                  <p className="kr-feature-desc">
                    {lang === "vi" ? feat.descVi : feat.descEn}
                  </p>

                  <ul className="kr-feature-bullets">
                    {(lang === "vi" ? feat.bulletsVi : feat.bulletsEn).map(
                      (b) => (
                        <li key={b}>{b}</li>
                      )
                    )}
                  </ul>

                  <div className="kr-feature-foot">
                    {feat.external ? (
                      <a
                        href={feat.ctaHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="kr-feature-link is-traveloka"
                      >
                        {lang === "vi" ? feat.ctaLabelVi : feat.ctaLabelEn}
                      </a>
                    ) : feat.ctaHref.startsWith("#") ? (
                      <a href={feat.ctaHref} className="kr-feature-link">
                        {lang === "vi" ? feat.ctaLabelVi : feat.ctaLabelEn} →
                      </a>
                    ) : (
                      <Link href={feat.ctaHref} className="kr-feature-link">
                        {lang === "vi" ? feat.ctaLabelVi : feat.ctaLabelEn} →
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {/* Interactive Preview Studio */}
            <div id="feature-preview" className="kr-preview-studio">
              <div className="kr-preview-head">
                <div>
                  <span className="kr-section-kicker">
                    {lang === "vi"
                      ? "Trải nghiệm trực tiếp sự khác biệt"
                      : "Interactive workflow preview"}
                  </span>
                  <h3 className="kr-preview-heading">
                    {lang === "vi"
                      ? "Xem trước đầu ra theo chế độ Free và Pro"
                      : "Compare Free Itinerary vs. Pro AI Campaign Output"}
                  </h3>
                </div>

                <div className="kr-preview-switch">
                  <button
                    type="button"
                    className={`kr-preview-mode-btn${
                      previewMode === "free" ? " is-active-free" : ""
                    }`}
                    onClick={() => setPreviewMode("free")}
                  >
                    {lang === "vi" ? "Chế độ Free (Du khách)" : "Free Mode"}
                  </button>
                  <button
                    type="button"
                    className={`kr-preview-mode-btn${
                      previewMode === "pro" ? " is-active-pro" : ""
                    }`}
                    onClick={() => setPreviewMode("pro")}
                  >
                    {lang === "vi"
                      ? "Chế độ Pro (8 AI Agents)"
                      : "Pro Paid Mode"}
                  </button>
                </div>
              </div>

              <div className="kr-preview-regions">
                {ITINERARY_PRESETS.map((preset) => (
                  <button
                    key={preset.region}
                    type="button"
                    className={`kr-chip${
                      previewRegion === preset.region ? " is-active" : ""
                    }`}
                    onClick={() => setPreviewRegion(preset.region)}
                  >
                    {lang === "vi" ? preset.labelVi : preset.labelEn}
                  </button>
                ))}
              </div>

              {previewMode === "free" ? (
                <div className="kr-preview-panel">
                  <div className="kr-preview-panel-top">
                    <h4>
                      {lang === "vi"
                        ? activePreset.freePlanVi.headline
                        : activePreset.freePlanEn.headline}
                    </h4>
                    <a
                      href={activePreset.travelokaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="kr-tvk-btn"
                    >
                      <span>
                        {lang === "vi"
                          ? "Đặt khách sạn khu vực này trên Traveloka ↗"
                          : "Book regional hotels on Traveloka ↗"}
                      </span>
                    </a>
                  </div>

                  <div className="kr-preview-days">
                    {(lang === "vi"
                      ? activePreset.freePlanVi.days
                      : activePreset.freePlanEn.days
                    ).map((d) => (
                      <div key={d.day} className="kr-preview-card">
                        <span className="kr-preview-tag">{d.day}</span>
                        <h5>{d.title}</h5>
                        <p>{d.detail}</p>
                      </div>
                    ))}
                  </div>

                  <div className="kr-preview-note">
                    {lang === "vi"
                      ? activePreset.freePlanVi.estimatedBudget
                      : activePreset.freePlanEn.estimatedBudget}
                  </div>
                </div>
              ) : (
                <div className="kr-preview-panel is-pro">
                  <div className="kr-preview-panel-top">
                    <h4>
                      {lang === "vi"
                        ? activePreset.proPlanVi.headline
                        : activePreset.proPlanEn.headline}
                    </h4>
                    <Link href="/office" className="kr-pro-action-btn">
                      {lang === "vi"
                        ? "Mở Văn phòng 3D (/office) →"
                        : "Open 3D Office (/office) →"}
                    </Link>
                  </div>

                  <div className="kr-preview-days">
                    {(lang === "vi"
                      ? activePreset.proPlanVi.modules
                      : activePreset.proPlanEn.modules
                    ).map((m) => (
                      <div key={m.agent} className="kr-preview-card is-pro">
                        <span className="kr-preview-tag is-pro">{m.agent}</span>
                        <p>{m.output}</p>
                      </div>
                    ))}
                  </div>

                  <div className="kr-preview-note is-pro">
                    {lang === "vi"
                      ? activePreset.proPlanVi.projectedImpact
                      : activePreset.proPlanEn.projectedImpact}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 8. Pricing & Free vs Pro Comparison Matrix */}
        <section
          id="pricing"
          ref={pricingSectionRef}
          className="kr-section-band kr-pricing-sec"
          aria-labelledby="pricing-heading"
        >
          <div className="kr-band-container">
            <div className="kr-band-header">
              <div>
                <p className="kr-section-kicker">
                  {lang === "vi"
                    ? "Minh bạch chi phí · Bắt đầu miễn phí hoặc nâng cấp khi vận hành thực tế"
                    : "Transparent pricing · Start free or scale with autonomous AI"}
                </p>
                <h2 id="pricing-heading" className="kr-serif-heading">
                  {lang === "vi"
                    ? "Bảng gói dịch vụ Free & Pro (Trả phí)"
                    : "Free vs. Pro & Enterprise Plans"}
                </h2>
              </div>

              <div className="kr-billing-toggle">
                <button
                  type="button"
                  className={billingCycle === "monthly" ? "is-active" : ""}
                  onClick={() => setBillingCycle("monthly")}
                >
                  {lang === "vi" ? "Theo tháng" : "Monthly"}
                </button>
                <button
                  type="button"
                  className={billingCycle === "yearly" ? "is-active" : ""}
                  onClick={() => setBillingCycle("yearly")}
                >
                  {lang === "vi" ? "Theo năm (−20%)" : "Annual (−20%)"}
                </button>
              </div>
            </div>

            <div className="kr-pricing-grid">
              {PRICING_PLANS.map((plan) => {
                const priceDisplay =
                  lang === "vi"
                    ? billingCycle === "yearly"
                      ? plan.yearlyPriceVi
                      : plan.monthlyPriceVi
                    : billingCycle === "yearly"
                      ? plan.yearlyPriceEn
                      : plan.monthlyPriceEn;

                return (
                  <article
                    key={plan.id}
                    className={`kr-price-card${
                      plan.recommended ? " is-recommended" : ""
                    }`}
                  >
                    <div className="kr-price-head">
                      <span
                        className={`kr-tier-badge${
                          plan.id === "free" ? " is-free" : " is-pro"
                        }`}
                      >
                        {lang === "vi" ? plan.badgeVi : plan.badgeEn}
                      </span>
                      <h3 className="kr-plan-name">{plan.name}</h3>
                      <div className="kr-plan-amount">
                        <strong>{priceDisplay}</strong>
                        <span>
                          {lang === "vi" ? plan.periodVi : plan.periodEn}
                        </span>
                      </div>
                      <p className="kr-plan-summary">
                        {lang === "vi" ? plan.summaryVi : plan.summaryEn}
                      </p>
                    </div>

                    <ul className="kr-plan-features">
                      {(lang === "vi" ? plan.featuresVi : plan.featuresEn).map(
                        (item) => (
                          <li key={item}>
                            <span aria-hidden="true">✓</span>
                            <span>{item}</span>
                          </li>
                        )
                      )}
                    </ul>

                    <div className="kr-plan-cta">
                      {plan.ctaHref.startsWith("#") ? (
                        <a
                          href={plan.ctaHref}
                          className={`kr-plan-btn${
                            plan.recommended ? " is-primary" : ""
                          }`}
                          onClick={() => {
                            if (plan.id === "enterprise") {
                              setContactPlan("enterprise");
                            }
                          }}
                        >
                          {lang === "vi" ? plan.ctaLabelVi : plan.ctaLabelEn}
                        </a>
                      ) : (
                        <Link
                          href={plan.ctaHref}
                          className={`kr-plan-btn${
                            plan.recommended ? " is-primary" : ""
                          }`}
                        >
                          {lang === "vi" ? plan.ctaLabelVi : plan.ctaLabelEn}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Comparison Matrix Table */}
            <div className="kr-compare-wrap">
              <h3 className="kr-compare-title">
                {lang === "vi"
                  ? "So sánh chi tiết tính năng Free và Pro"
                  : "Detailed Free vs. Pro Feature Matrix"}
              </h3>
              <div className="kr-table-scroll">
                <table className="kr-compare-table">
                  <thead>
                    <tr>
                      <th>
                        {lang === "vi"
                          ? "Nhóm tính năng"
                          : "Capability"}
                      </th>
                      <th>Free</th>
                      <th className="is-pro-col">Pro (Trả phí)</th>
                      <th>Enterprise</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.capabilityVi}>
                        <td>
                          {lang === "vi"
                            ? row.capabilityVi
                            : row.capabilityEn}
                        </td>
                        <td>
                          {lang === "vi" ? row.freeValueVi : row.freeValueEn}
                        </td>
                        <td className="is-pro-col">
                          {lang === "vi" ? row.proValueVi : row.proValueEn}
                        </td>
                        <td>
                          {lang === "vi"
                            ? row.enterpriseValueVi
                            : row.enterpriseValueEn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* 9. Consultation / Contact Band & Footer */}
        <section
          id="contact"
          ref={contactSectionRef}
          className="kr-section-band kr-contact-sec"
          aria-labelledby="contact-heading"
        >
          <div className="kr-band-container">
            <div className="kr-contact-grid">
              <div className="kr-contact-copy">
                <p className="kr-section-kicker">
                  {lang === "vi"
                    ? "Hỗ trợ triển khai cho Khách sạn, Resort & Travel Agency"
                    : "Deployment support for Hotels, Resorts & Travel Agencies"}
                </p>
                <h2 id="contact-heading" className="kr-serif-heading">
                  {lang === "vi"
                    ? "Cần tư vấn gói Pro hoặc kết nối đặt phòng?"
                    : "Need a Pro Demo or Custom Hospitality Setup?"}
                </h2>
                <p className="kr-contact-lead">
                  {lang === "vi"
                    ? "Đội ngũ kỹ thuật giúp bạn nạp hồ sơ phòng/dịch vụ, kết nối TikTok Studio, Facebook Group và đo lường chuyển đổi đặt phòng thực tế qua Traveloka."
                    : "We configure your property knowledge base, TikTok Studio publishing, Facebook communities and booking lead tracking."}
                </p>

                <div className="kr-contact-links">
                  <a
                    href={TRAVELOKA_VIETNAM_HOTELS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="kr-tvk-btn"
                  >
                    <span>
                      {lang === "vi"
                        ? "Xem đối tác đặt phòng Traveloka ↗"
                        : "Visit Traveloka Hotels Partner ↗"}
                    </span>
                  </a>
                  <Link href="/office" className="kr-see-all">
                    {lang === "vi"
                      ? "Tham quan Văn phòng 3D"
                      : "Tour 3D Office"}
                  </Link>
                </div>
              </div>

              <form
                className="kr-contact-form"
                onSubmit={handleConsultationSubmit}
                noValidate
              >
                {contactSubmitted ? (
                  <div className="kr-form-success" role="status">
                    <h4>
                      {lang === "vi"
                        ? "Đã ghi nhận yêu cầu tư vấn"
                        : "Consultation request received"}
                    </h4>
                    <p>
                      {lang === "vi"
                        ? `Cảm ơn ${contactName}. Yêu cầu cho gói ${contactPlan.toUpperCase()} đã được lưu lại; bạn cũng có thể đăng nhập ngay để trải nghiệm hệ thống.`
                        : `Thank you ${contactName}. Your ${contactPlan.toUpperCase()} request has been recorded.`}
                    </p>
                    <div className="kr-form-success-actions">
                      <Link href={osEntryHref} className="kr-pro-action-btn">
                        {lang === "vi"
                          ? "Mở hệ thống ngay →"
                          : "Enter Workspace →"}
                      </Link>
                      <button
                        type="button"
                        className="kr-card-detail-btn"
                        onClick={() => {
                          setContactSubmitted(false);
                          setContactName("");
                          setContactEmail("");
                          setContactNote("");
                        }}
                      >
                        {lang === "vi" ? "Gửi yêu cầu khác" : "Send another"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="kr-form-row">
                      <label>
                        <span>{lang === "vi" ? "Họ tên *" : "Full name *"}</span>
                        <input
                          type="text"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder={
                            lang === "vi" ? "Nguyễn Minh Anh" : "Minh Anh Nguyen"
                          }
                        />
                      </label>
                      <label>
                        <span>
                          {lang === "vi"
                            ? "Email hoặc SĐT *"
                            : "Work email or phone *"}
                        </span>
                        <input
                          type="text"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="owner@hotel-tripc.vn"
                        />
                      </label>
                    </div>

                    <div className="kr-form-row">
                      <label>
                        <span>
                          {lang === "vi"
                            ? "Khách sạn / Thương hiệu"
                            : "Property / Brand"}
                        </span>
                        <input
                          type="text"
                          value={contactBusiness}
                          onChange={(e) => setContactBusiness(e.target.value)}
                          placeholder="Thu Bon Heritage Villa"
                        />
                      </label>
                      <label>
                        <span>
                          {lang === "vi" ? "Gói quan tâm" : "Plan interest"}
                        </span>
                        <select
                          value={contactPlan}
                          onChange={(e) =>
                            setContactPlan(
                              e.target.value as "free" | "pro" | "enterprise"
                            )
                          }
                        >
                          <option value="free">Free (0₫)</option>
                          <option value="pro">
                            Pro — Trả phí (790.000₫/tháng)
                          </option>
                          <option value="enterprise">
                            Enterprise (2.490.000₫/tháng)
                          </option>
                        </select>
                      </label>
                    </div>

                    <label className="kr-form-full">
                      <span>
                        {lang === "vi"
                          ? "Nhu cầu triển khai"
                          : "Deployment goals"}
                      </span>
                      <textarea
                        rows={3}
                        value={contactNote}
                        onChange={(e) => setContactNote(e.target.value)}
                        placeholder={
                          lang === "vi"
                            ? "Ví dụ: Quản lý 3 villa ở Hội An, đăng video TikTok tự động và gắn link đặt phòng Traveloka..."
                            : "Describe your rooms, TikTok goals, or booking channels..."
                        }
                      />
                    </label>

                    {contactError && (
                      <p className="kr-form-error" role="alert">
                        {contactError}
                      </p>
                    )}

                    <button type="submit" className="kr-plan-btn is-primary">
                      {lang === "vi"
                        ? "Gửi yêu cầu tư vấn"
                        : "Request Consultation"}
                    </button>
                  </>
                )}
              </form>
            </div>
          </div>
        </section>

        <footer className="kr-footer">
          <div className="kr-footer-inner">
            <div className="kr-footer-brand">
              <div className="kr-footer-logo">AI Growth OS</div>
              <p>
                {lang === "vi"
                  ? "Nền tảng khám phá lưu trú Việt Nam liên kết Traveloka & Văn phòng 3D 8 AI Agents vận hành tăng trưởng du lịch."
                  : "Curated Vietnam stays linked with Traveloka & 8-Agent AI Growth Operations."}
              </p>
            </div>

            <div className="kr-footer-col">
              <h4>{lang === "vi" ? "Đặt phòng Traveloka" : "Traveloka Stays"}</h4>
              <a
                href="https://www.traveloka.com/vi-vn/hotel/vietnam/city/da-nang-30000614"
                target="_blank"
                rel="noopener noreferrer"
              >
                Khách sạn Đà Nẵng ↗
              </a>
              <a
                href="https://www.traveloka.com/vi-vn/hotel/vietnam/region/hoi-an-20000325"
                target="_blank"
                rel="noopener noreferrer"
              >
                Khách sạn Hội An ↗
              </a>
              <a
                href="https://www.traveloka.com/vi-vn/hotel/vietnam/region/phu-quoc-20000456"
                target="_blank"
                rel="noopener noreferrer"
              >
                Khách sạn Phú Quốc ↗
              </a>
              <a
                href="https://www.traveloka.com/vi-vn/hotel/vietnam/city/ha-long-30000438"
                target="_blank"
                rel="noopener noreferrer"
              >
                Khách sạn Hạ Long ↗
              </a>
            </div>

            <div className="kr-footer-col">
              <h4>{lang === "vi" ? "Hệ thống AI Growth OS" : "AI Growth OS"}</h4>
              <Link href="/office">3D Autonomous Office</Link>
              <Link href="/dashboard">Growth Dashboard</Link>
              <Link href="/distribution">TikTok Video Studio</Link>
              <Link href="/login">
                {lang === "vi" ? "Đăng nhập" : "Sign In"}
              </Link>
            </div>
          </div>

          <div className="kr-footer-bottom">
            <span>© 2026 AI Growth OS · TripC Hospitality Suite</span>
            <span>Free Discovery · Pro Automation · Traveloka Linked</span>
          </div>
        </footer>
      </main>

      {/* 10. Property Detail Page Overlay (Traveloka Direct Booking) */}
      <div
        ref={detailOverlayRef}
        className={`kr-detail-overlay${detailOpen ? " is-open" : ""}${
          detailBlocksIn ? " is-blocks-in" : ""
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-heading"
        aria-hidden={!detailOpen}
      >
        <div className="kr-detail-inner">
          <nav
            className="kr-breadcrumb kr-detail-stagger"
            style={{ transitionDelay: "0ms" }}
            aria-label="Breadcrumb"
          >
            <button type="button" onClick={handleCloseDetail}>
              {lang === "vi" ? "Trang chủ" : "Home"}
            </button>
            <span aria-hidden="true">›</span>
            <span>{selectedStay.region}</span>
            <span aria-hidden="true">›</span>
            <span>{CATEGORY_LABELS[selectedStay.category][lang]}</span>
            <span aria-hidden="true">›</span>
            <span className="is-last">
              {selectedStay.name}, {selectedStay.area}
            </span>
          </nav>

          <div className="kr-detail-cols">
            <div>
              <div
                ref={detailMainMediaRef}
                className={`kr-detail-main-media${
                  awaitingFlight ? " is-awaiting-flight" : ""
                }`}
              >
                <img src={selectedStay.photo700} alt="" aria-hidden="true" />
                <img
                  src={activeInteriorPhoto ?? selectedStay.photo1400}
                  alt={selectedStay.name}
                />
                <button
                  type="button"
                  className={`kr-heart-btn${
                    likedIds[selectedStay.id] ? " is-liked" : ""
                  }${poppingId === selectedStay.id ? " is-popping" : ""}`}
                  aria-pressed={!!likedIds[selectedStay.id]}
                  aria-label={`Save ${selectedStay.name}`}
                  onClick={(e) => handleToggleHeart(e, selectedStay.id)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
              </div>

              <div
                className="kr-detail-interiors kr-detail-stagger"
                style={{ transitionDelay: "70ms" }}
              >
                {INTERIOR_THUMBS.map((src, idx) => (
                  <button
                    key={src}
                    type="button"
                    className="kr-interior-thumb"
                    aria-label={`View interior photo ${idx + 1}`}
                    onClick={() =>
                      setActiveInteriorPhoto((cur) => (cur === src ? null : src))
                    }
                  >
                    <img src={src} alt={`Interior view ${idx + 1}`} />
                    {idx === 2 && <span className="kr-interior-more">+9</span>}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div
                className="kr-detail-stagger"
                style={{ transitionDelay: "70ms" }}
              >
                <div className="kr-detail-badges">
                  <span className="kr-tier-badge is-free">
                    {lang === "vi" ? "Đặt miễn phí qua Traveloka" : "Traveloka Direct"}
                  </span>
                  {selectedStay.freeCancellation && (
                    <span className="kr-detail-pill">
                      {lang === "vi" ? "✓ Hủy phòng miễn phí" : "✓ Free cancellation"}
                    </span>
                  )}
                </div>

                <h2
                  id="detail-heading"
                  ref={detailHeadingRef}
                  tabIndex={-1}
                  className="kr-detail-title"
                >
                  {selectedStay.name}
                </h2>
                <div className="kr-host-row">
                  <span>{lang === "vi" ? "Quản lý bởi" : "Hosted by"}</span>
                  <img src={AVATARS[0]} alt="Linh Nguyen" />
                  <strong>Linh Nguyen</strong>
                  <span>· {selectedStay.area}</span>
                </div>
              </div>

              <div
                className="kr-detail-stagger"
                style={{ transitionDelay: "140ms" }}
              >
                <h3 className="kr-about-heading">
                  {lang === "vi"
                    ? `Giới thiệu ${selectedStay.name}`
                    : `About ${selectedStay.name}`}
                </h3>
                <p className="kr-about-copy">
                  {lang === "vi" ? selectedStay.aboutVi : selectedStay.about}
                </p>
              </div>

              <div
                className="kr-booking-card kr-detail-stagger"
                style={{ transitionDelay: "210ms" }}
              >
                <div className="kr-booking-price-row">
                  <div className="kr-booking-price">
                    {lang === "vi"
                      ? selectedStay.priceVndFormatted
                      : selectedStay.priceFormatted}{" "}
                    <span>{lang === "vi" ? "/đêm" : "/night"}</span>
                  </div>
                  <div className="kr-booking-subprice">
                    {lang === "vi"
                      ? `≈ ${selectedStay.priceFormatted}/night`
                      : `≈ ${selectedStay.priceVndFormatted}/đêm`}
                  </div>
                </div>

                <div className="kr-booking-dates">
                  <div className="kr-booking-date-col">
                    <small>{lang === "vi" ? "Nhận phòng" : "Check In"}</small>
                    <strong>{detailCheckInText}</strong>
                  </div>
                  <div className="kr-booking-date-col">
                    <small>{lang === "vi" ? "Trả phòng" : "Check Out"}</small>
                    <strong>{detailCheckOutText}</strong>
                  </div>
                </div>

                <div className="kr-booking-guests">
                  <span>
                    {lang === "vi"
                      ? `Số khách (${nightsCount} đêm)`
                      : `Guests (${nightsCount} nights)`}
                  </span>
                  <div className="kr-stepper">
                    <button
                      type="button"
                      className="kr-step-btn"
                      aria-label="Decrease guests"
                      disabled={adults <= 1 && childrenCount <= 0}
                      onClick={() => {
                        if (childrenCount > 0) {
                          setChildrenCount((c) => c - 1);
                        } else {
                          setAdults((a) => Math.max(1, a - 1));
                        }
                        setGuestsTouched(true);
                      }}
                    >
                      −
                    </button>
                    <span className="kr-step-val">{totalGuests}</span>
                    <button
                      type="button"
                      className="kr-step-btn"
                      aria-label="Increase guests"
                      disabled={totalGuests >= 16}
                      onClick={() => {
                        setAdults((a) => a + 1);
                        setGuestsTouched(true);
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="kr-booking-estimate">
                  <span>
                    {lang === "vi"
                      ? `Ước tính ${nightsCount} đêm`
                      : `Estimated total (${nightsCount} nights)`}
                  </span>
                  <strong>
                    {lang === "vi"
                      ? formatVnd(selectedStay.priceVndNum * nightsCount)
                      : `$${selectedStay.priceNum * nightsCount}`}
                  </strong>
                </div>

                <a
                  href={selectedStay.travelokaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kr-book-btn kr-book-traveloka"
                >
                  {lang === "vi"
                    ? "Đặt phòng ngay trên Traveloka ↗"
                    : "Book on Traveloka ↗"}
                </a>

                <div className="kr-booking-secondary-row">
                  <button
                    type="button"
                    className="kr-secondary-link-btn"
                    onClick={(e) => handleToggleHeart(e, selectedStay.id)}
                  >
                    {likedIds[selectedStay.id]
                      ? lang === "vi"
                        ? "♥ Đã lưu vào yêu thích"
                        : "♥ Saved to wishlist"
                      : lang === "vi"
                        ? "♡ Lưu vào danh sách yêu thích"
                        : "♡ Save to wishlist"}
                  </button>
                  <Link href="/office" className="kr-secondary-link-btn is-pro">
                    {lang === "vi"
                      ? "Quản lý chiến dịch Pro →"
                      : "Open in Pro OS →"}
                  </Link>
                </div>
              </div>

              <div
                className="kr-rating-band kr-detail-stagger"
                style={{ transitionDelay: "280ms" }}
              >
                <div className="kr-rating-left">
                  <div className="kr-rating-score">
                    {selectedStay.rating}{" "}
                    <span>
                      ({selectedStay.reviewsCount}{" "}
                      {lang === "vi" ? "đánh giá" : "reviews"})
                    </span>
                  </div>
                  <div className="kr-red-stars">{renderStarIcons(5)}</div>
                </div>

                <div className="kr-avatar-stack">
                  {AVATARS.map((av, i) => (
                    <img key={av} src={av} alt={`Reviewer ${i + 1}`} />
                  ))}
                </div>

                <button
                  type="button"
                  className={`kr-rate-pill${isRated ? " is-rated" : ""}`}
                  onClick={() => setIsRated((r) => !r)}
                >
                  {isRated
                    ? lang === "vi"
                      ? "Đã đánh giá ★"
                      : "Rated ★"
                    : lang === "vi"
                      ? "Đánh giá"
                      : "Rate Now"}
                </button>
              </div>

              <div
                className="kr-detail-stagger"
                style={{ transitionDelay: "350ms" }}
              >
                <h3 className="kr-amenities-title">
                  {lang === "vi" ? "Tiện ích nổi bật" : "Amenities"}
                </h3>
                <div className="kr-amenities-grid">
                  <div className="kr-amenity">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12.55a11 11 0 0 1 14.08 0" />
                      <path d="M1.42 9a16 16 0 0 1 21.16 0" />
                      <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
                      <circle cx="12" cy="20" r="1" fill="currentColor" />
                    </svg>
                    <span>Wi-Fi</span>
                  </div>

                  <div className="kr-amenity">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M8 22h8M12 15v7M6 3h12l-3.5 8.5a3 3 0 0 1-5 0L6 3z" />
                    </svg>
                    <span>Personal Bar</span>
                  </div>

                  <div className="kr-amenity">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M2 18c2 0 3-1.5 5-1.5s3 1.5 5 1.5 3-1.5 5-1.5 3 1.5 5 1.5" />
                      <path d="M4 13l8-8 8 8" />
                      <line x1="12" y1="5" x2="12" y2="16" />
                    </svg>
                    <span>Private Pier</span>
                  </div>

                  <div className="kr-amenity">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="8" r="5" />
                      <path d="M8.5 12.5L7 21l5-2.5L17 21l-1.5-8.5" />
                    </svg>
                    <span>Superhost</span>
                  </div>

                  <div className="kr-amenity">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="2" y="4" width="20" height="14" rx="2" />
                      <polygon points="10 8.5 15 11 10 13.5 10 8.5" />
                      <line x1="8" y1="21" x2="16" y2="21" />
                    </svg>
                    <span>Own Cinema</span>
                  </div>

                  <div className="kr-amenity">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 7v3M10 7h4" />
                    </svg>
                    <span>Room Service</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <section
            className="kr-similar-sec kr-detail-stagger"
            style={{ transitionDelay: "420ms" }}
          >
            <h3 className="kr-serif-heading">
              {lang === "vi"
                ? "Điểm lưu trú tương tự"
                : "Similar Places to Stay"}
            </h3>
            <div className="kr-cards-grid">
              {similarStays.map((stay, idx) => renderStayCard(stay, idx, true))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
