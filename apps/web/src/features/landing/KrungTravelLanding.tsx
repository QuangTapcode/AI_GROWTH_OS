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
  HERO_SLIDES,
  INTERIOR_THUMBS,
  RAIL_THUMBS,
  STAY_PROPERTIES,
  VIETNAM_DESTINATIONS,
  type StayProperty,
} from "./krungTravelData";
import "./KrungTravelLanding.css";

interface KrungTravelLandingProps {
  fontVariablesClassName?: string;
}

type ActivePopover = "dest" | "calendar" | "guests" | "os-menu" | null;
type RaisedField = "dest" | "checkin" | "checkout" | "guests";

const MONTH_NAMES = [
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

const SHORT_MONTHS = [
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

function formatShortDate(d: Date): string {
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function formatFullBookingDate(d: Date): string {
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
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
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const slideStackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const photoRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const mistBandRef = useRef<HTMLDivElement | null>(null);
  const cloudBankRef = useRef<HTMLDivElement | null>(null);
  const cloudTopRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const staysSectionRef = useRef<HTMLElement | null>(null);
  const detailOverlayRef = useRef<HTMLDivElement | null>(null);
  const detailMainMediaRef = useRef<HTMLDivElement | null>(null);
  const detailHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const flightCloneRef = useRef<HTMLImageElement | null>(null);
  const navRightRef = useRef<HTMLDivElement | null>(null);

  const [introReady, setIntroReady] = useState(false);
  const [isRecMode, setIsRecMode] = useState(false);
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

  // Search Bar, Calendar & Guests states
  const [selectedDest, setSelectedDest] = useState("Vietnam");
  const [raisedField, setRaisedField] = useState<RaisedField>("checkin");
  const [openPopover, setOpenPopover] = useState<ActivePopover>(null);
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11); // December 2026
  const [checkIn, setCheckIn] = useState<Date | null>(null);
  const [checkOut, setCheckOut] = useState<Date | null>(null);
  const [adults, setAdults] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [guestsTouched, setGuestsTouched] = useState(false);

  // Cards & Likes
  const [visibleCards, setVisibleCards] = useState<Record<number, boolean>>({});
  const [likedIds, setLikedIds] = useState<Record<number, boolean>>({});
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
  const [isBooked, setIsBooked] = useState(false);
  const [isRated, setIsRated] = useState(false);
  const [osEntryHref, setOsEntryHref] = useState("/dashboard");

  useEffect(() => {
    detailOpenRef.current = detailOpen;
  }, [detailOpen]);

  // Initial viewport, ?rec detection, session check, and Intro choreography
  useEffect(() => {
    const session = getSession();
    setOsEntryHref(session ? "/dashboard" : "/login");

    const updateSize = () => {
      setViewport({
        w: window.innerWidth,
        h: Math.max(window.innerHeight, 680),
      });
    };
    updateSize();

    if (window.location.search.includes("rec")) {
      setIsRecMode(true);
    }

    liveSlideStartRef.current = performance.now();

    // Initialise slide 0 as visible base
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
      window.clearTimeout(tIntro);
      window.clearTimeout(tCap);
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  // Custom Cursor & Pointer Parallax
  useEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor) return;

    const onMove = (e: PointerEvent) => {
      cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;

      const target = e.target as HTMLElement | null;
      const clickable = target?.closest(
        'a, button, [role="button"], .kr-card, .kr-thumb, .kr-field, .kr-interior-thumb'
      );
      if (clickable) {
        cursor.classList.add("is-hover");
      } else {
        cursor.classList.remove("is-hover");
      }

      pointerNormRef.current.tx =
        (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointerNormRef.current.ty =
        (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };

    const onDown = () => cursor.classList.add("is-down");
    const onUp = () => cursor.classList.remove("is-down");

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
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

  // Auto-advance every 5.2s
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

  // Scroll Choreography (Slides lag, bottom clouds swell & rise, top clouds fade in, rail fades, nav solid)
  useEffect(() => {
    const onScroll = () => {
      const sy = window.scrollY;
      const vh = Math.max(window.innerHeight, 680);

      setNavScrolled(sy > vh * 0.3);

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

  // Outside click closes popovers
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
  }, [openPopover, detailOpen]);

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
      { threshold: 0.12 }
    );

    cards.forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  }, []);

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
    let cursorY = startY;

    const thumbs = RAIL_THUMBS.map((t) => {
      const isLit = t.index === litThumbIdx;
      const size = isLit ? activeSize : inactiveSize;
      const top = cursorY;
      const left = centerX - size / 2;
      const cy = top + size / 2;
      cursorY += size + gap;
      return { ...t, isLit, size, top, left, cy };
    });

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
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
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
      // Automatically open Visitors popover after picking check-out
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
    setIsBooked(false);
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

  const handleCloseDetail = () => {
    setDetailOpen(false);
    setDetailBlocksIn(false);
    setAwaitingFlight(false);
    if (flightCloneRef.current) {
      flightCloneRef.current.style.display = "none";
    }
  };

  const totalGuests = adults + childrenCount;
  const guestsSubLabel = guestsTouched
    ? `${totalGuests} ${totalGuests === 1 ? "guest" : "guests"}`
    : "Add guests";

  const detailCheckInText = checkIn
    ? formatFullBookingDate(checkIn)
    : "Dec 22, 2026";
  const detailCheckOutText = checkOut
    ? formatFullBookingDate(checkOut)
    : "Dec 27, 2026";

  const similarStays = useMemo(
    () => STAY_PROPERTIES.filter((s) => s.id !== selectedStay.id).slice(0, 4),
    [selectedStay.id]
  );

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
    const isVisible = forceVisible || !!visibleCards[stay.id];
    return (
      <article
        key={stay.id}
        data-card-id={forceVisible ? undefined : stay.id}
        className={`kr-card${isVisible ? " is-visible" : ""}`}
        style={{
          transitionDelay: forceVisible ? "0ms" : `${(idx % 4) * 90}ms`,
        }}
        role="button"
        tabIndex={0}
        aria-label={`${stay.name}, ${stay.area}, ${stay.priceFormatted} per night`}
        onClick={(e) => handleOpenDetail(stay, e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleOpenDetail(stay, e.currentTarget);
          }
        }}
      >
        <img
          src={stay.photo700}
          alt={stay.name}
          className="kr-card-img"
          loading="lazy"
        />
        <div className="kr-card-grad" />

        <div className="kr-price-pill">
          {stay.priceFormatted}
          <span>/night</span>
        </div>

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
            <span>{stay.rating}</span>
          </div>
        </div>
      </article>
    );
  };

  const currentCaption = HERO_SLIDES[captionSlide];

  return (
    <div
      ref={rootRef}
      lang="en"
      className={`kr-root ${fontVariablesClassName}${
        introReady ? " is-intro-ready" : ""
      }`.trim()}
    >
      {/* Custom Dot / Ring Cursor */}
      <div
        ref={cursorRef}
        className={`kr-cursor${isRecMode ? " is-rec" : ""}`}
        aria-hidden="true"
      />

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
            <span>Visitors</span>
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
            Apartments
          </a>
          <a
            href="#hero"
            className="kr-nav-link"
            onClick={(e) => {
              e.preventDefault();
              if (detailOpen) handleCloseDetail();
              window.scrollTo({ top: 0, behavior: "smooth" });
              triggerSlide(2);
              resetAutoAdvance();
            }}
          >
            Where to go
          </a>
          <a
            href="#stays"
            className="kr-nav-link"
            onClick={(e) => {
              e.preventDefault();
              if (detailOpen) handleCloseDetail();
              staysSectionRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            Contact Us
          </a>
        </nav>

        <div className="kr-nav-right" ref={navRightRef}>
          <Link href="/office" className="kr-host-link">
            3D Office
          </Link>

          <Link href={osEntryHref} className="kr-enter-os-btn">
            <span>Enter System</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>

          <button
            type="button"
            className="kr-globe-btn"
            aria-label="Select language or region"
            onClick={() =>
              setOpenPopover((p) => (p === "os-menu" ? null : "os-menu"))
            }
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" />
              <path d="M2.5 12h19M12 2.5a14.5 14.5 0 0 1 0 19M12 2.5a14.5 14.5 0 0 0 0 19" />
            </svg>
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
              <Link href="/login" role="menuitem">
                Sign In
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

              {/* Misty Blush-White Wipe Band */}
              <div ref={mistBandRef} className="kr-mist-band" />
            </div>

            {/* Top Volumetric Cloud Layer (fades in on scroll) */}
            <div ref={cloudTopRef} className="kr-cloud-top-wrap">
              <div
                className="kr-cloud-top-img"
                style={{ backgroundImage: `url("${CLOUD_IMAGE}")` }}
              />
            </div>

            {/* Bottom Volumetric Cloud Bank (two drifting screen-blended copies) */}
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

            {/* Peach Bottom Fade */}
            <div className="kr-hero-fade" />

            {/* 4.3 Right Rail: Concentric Rings, Thumbnails, Connector & Caption */}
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

          {/* 5. Search Bar + Working Date-Range & Guest Popovers */}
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
                  <span className="kr-field-label">{selectedDest}</span>
                </span>
                <span className="kr-field-sub">Choose the destination</span>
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
                  <span className="kr-field-label">Check in</span>
                </span>
                <span
                  className={`kr-field-sub${checkIn ? " has-val" : ""}`}
                >
                  {checkIn ? formatShortDate(checkIn) : "Add date"}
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
                  <span className="kr-field-label">Check out</span>
                </span>
                <span
                  className={`kr-field-sub${checkOut ? " has-val" : ""}`}
                >
                  {checkOut ? formatShortDate(checkOut) : "Add date"}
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
                  <span className="kr-field-label">Visitors</span>
                </span>
                <span
                  className={`kr-field-sub${guestsTouched ? " has-val" : ""}`}
                >
                  {guestsSubLabel}
                </span>
              </button>

              <button
                type="button"
                className="kr-send-btn"
                aria-label="Search stays in Vietnam"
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
            </div>

            {/* Destination Popover */}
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
                    <span>{dest === "Vietnam" ? "All Vietnam" : dest}</span>
                    {selectedDest === dest && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            )}

            {/* Calendar Popover */}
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
                    {MONTH_NAMES[calMonth]} {calYear}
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
                  {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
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

            {/* Visitors Popover */}
            {openPopover === "guests" && (
              <div
                className="kr-popover kr-guests-popover"
                role="dialog"
                aria-label="Select guests"
              >
                <div className="kr-guest-row">
                  <div>
                    <div className="kr-guest-title">Adults</div>
                    <div className="kr-guest-sub">Ages 13+</div>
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
                    <div className="kr-guest-title">Children</div>
                    <div className="kr-guest-sub">Ages 2–12</div>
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

        {/* 6. "Recomended Places to Stay" Section */}
        <section
          id="stays"
          ref={staysSectionRef}
          className="kr-stays"
          aria-labelledby="stays-heading"
        >
          <div className="kr-stays-head">
            <h2 id="stays-heading" className="kr-serif-heading">
              Recomended Places to Stay
            </h2>
            <button
              type="button"
              className="kr-see-all"
              onClick={() => {
                setSelectedDest("Vietnam");
                staysSectionRef.current?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              See All
            </button>
          </div>

          <div className="kr-cards-grid">
            {STAY_PROPERTIES.filter(
              (s) => selectedDest === "Vietnam" || s.region === selectedDest
            ).map((stay, idx) =>
              renderStayCard(stay, idx, selectedDest !== "Vietnam")
            )}
          </div>
        </section>
      </main>

      {/* 7. Property Detail Page Overlay */}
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
              Home
            </button>
            <span aria-hidden="true">›</span>
            <span>Type of places to stay</span>
            <span aria-hidden="true">›</span>
            <span>Villas</span>
            <span aria-hidden="true">›</span>
            <span className="is-last">
              {selectedStay.name}, {selectedStay.area}
            </span>
          </nav>

          <div className="kr-detail-cols">
            {/* Left Column: Main Photo + 3 Square Interior Thumbnails */}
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

            {/* Right Column: Info, Booking Card, Ratings & Amenities */}
            <div>
              <div
                className="kr-detail-stagger"
                style={{ transitionDelay: "70ms" }}
              >
                <h2
                  id="detail-heading"
                  ref={detailHeadingRef}
                  tabIndex={-1}
                  className="kr-detail-title"
                >
                  {selectedStay.name}
                </h2>
                <div className="kr-host-row">
                  <span>Hosted by</span>
                  <img src={AVATARS[0]} alt="Linh Nguyen" />
                  <strong>Linh Nguyen</strong>
                </div>
              </div>

              <div
                className="kr-detail-stagger"
                style={{ transitionDelay: "140ms" }}
              >
                <h3 className="kr-about-heading">About {selectedStay.name}</h3>
                <p className="kr-about-copy">{selectedStay.about}</p>
              </div>

              <div
                className="kr-booking-card kr-detail-stagger"
                style={{ transitionDelay: "210ms" }}
              >
                <div className="kr-booking-price">
                  {selectedStay.priceFormatted} <span>/night</span>
                </div>

                <div className="kr-booking-dates">
                  <div className="kr-booking-date-col">
                    <small>Check In</small>
                    <strong>{detailCheckInText}</strong>
                  </div>
                  <div className="kr-booking-date-col">
                    <small>Check Out</small>
                    <strong>{detailCheckOutText}</strong>
                  </div>
                </div>

                <div className="kr-booking-guests">
                  <span>Guests</span>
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

                <button
                  type="button"
                  className={`kr-book-btn${isBooked ? " is-booked" : ""}`}
                  onClick={() => setIsBooked(true)}
                >
                  {isBooked ? "Booked ✓" : "Book Now"}
                </button>
              </div>

              <div
                className="kr-rating-band kr-detail-stagger"
                style={{ transitionDelay: "280ms" }}
              >
                <div className="kr-rating-left">
                  <div className="kr-rating-score">
                    4.8 <span>(128 reviews)</span>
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
                  {isRated ? "Rated ★" : "Rate Now"}
                </button>
              </div>

              <div
                className="kr-detail-stagger"
                style={{ transitionDelay: "350ms" }}
              >
                <h3 className="kr-amenities-title">Amenities</h3>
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

          {/* Similar Places to Stay */}
          <section
            className="kr-similar-sec kr-detail-stagger"
            style={{ transitionDelay: "420ms" }}
          >
            <h3 className="kr-serif-heading">Similar Places to Stay</h3>
            <div className="kr-cards-grid">
              {similarStays.map((stay, idx) => renderStayCard(stay, idx, true))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

