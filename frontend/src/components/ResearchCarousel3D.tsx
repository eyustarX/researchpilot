"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import Link from "next/link";
import CoverArtwork, { getCoverTheme } from "@/components/CoverArtwork";

export interface CarouselResearchCard {
  id: string;
  href: string;
  title: string;
  question: string;
  category: string;
  executiveSummary: string;
  sourceLabel: string;
  paperCount: number;
  claimCount: number;
  contradictionCount: number;
  gapCount: number;
  yearSpan: string;
}

function getCircularOffset(index: number, activeIndex: number, count: number): number {
  if (count <= 1) return 0;
  let delta = index - activeIndex;
  const half = count / 2;
  if (delta > half) delta -= count;
  if (delta < -half) delta += count;
  return delta;
}

export default function ResearchCarousel3D({
  items,
  onInvestigateTopic,
  onSelectItem,
  ctaLabel = "Open & Read",
}: {
  items: CarouselResearchCard[];
  onInvestigateTopic?: (question: string) => void;
  onSelectItem?: (item: CarouselResearchCard) => void;
  ctaLabel?: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragDeltaX, setDragDeltaX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });
  const [isCompact, setIsCompact] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const didDragMoveRef = useRef(false);
  const wheelLockRef = useRef(0);

  const safeActive = items.length > 0 ? activeIndex % items.length : 0;
  const activeItem = items[safeActive];
  const activeTheme = getCoverTheme(activeItem?.category ?? "General");

  const goStep = useCallback(
    (delta: number) => {
      if (items.length <= 1) return;
      setActiveIndex((prev) => (prev + delta + items.length) % items.length);
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
    },
    [items.length]
  );

  // Track viewport width for clean mobile fan spacing without overflow.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Car-screen smooth mouse-wheel/trackpad cover scrolling over the deck.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || items.length <= 1) return;

    const handleWheel = (event: WheelEvent) => {
      const dominant =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (Math.abs(dominant) < 10) return;

      // Prevent normal vertical scrolling only for horizontal swipes or gentle wheel flicks inside the deck.
      const isHorizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (isHorizontal || event.shiftKey) {
        event.preventDefault();
      } else {
        event.preventDefault();
      }

      const now = Date.now();
      if (now - wheelLockRef.current < 260) return;
      wheelLockRef.current = now;
      goStep(dominant > 0 ? 1 : -1);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [goStep, items.length]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (items.length <= 1) return;
    dragStartXRef.current = event.clientX;
    didDragMoveRef.current = false;
    setIsDragging(true);
    setDragDeltaX(0);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragStartXRef.current !== null) {
      const delta = event.clientX - dragStartXRef.current;
      if (Math.abs(delta) > 6) didDragMoveRef.current = true;
      setDragDeltaX(Math.max(-180, Math.min(180, delta)));
      return;
    }

    // Subtle 3D specular tilt on the active center card when hovering.
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const centeredX = (relX - 0.5) * 2;
    const centeredY = (relY - 0.5) * 2;
    setTilt({
      rx: Math.max(-7, Math.min(7, -centeredY * 7)),
      ry: Math.max(-9, Math.min(9, centeredX * 9)),
      gx: Math.round(relX * 100),
      gy: Math.round(relY * 100),
    });
  }

  function handlePointerUp() {
    if (dragStartXRef.current === null) return;
    const finalDelta = dragDeltaX;
    dragStartXRef.current = null;
    setIsDragging(false);
    setDragDeltaX(0);

    if (Math.abs(finalDelta) > 46) {
      goStep(finalDelta < 0 ? 1 : -1);
    }
  }

  function handlePointerLeave() {
    if (dragStartXRef.current !== null) {
      handlePointerUp();
    }
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goStep(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goStep(-1);
    }
  }

  if (items.length === 0 || !activeItem) {
    return (
      <div className="rounded-3xl border border-border bg-surface/60 px-6 py-16 text-center text-sm text-text-muted">
        No research briefs match this category yet.
      </div>
    );
  }

  const spacing1 = isCompact ? 112 : 178;
  const spacing2 = isCompact ? 196 : 332;
  const cardWidth = isCompact ? 204 : 244;
  const cardHeight = isCompact ? 276 : 332;
  const dragShift = isDragging ? dragDeltaX * 0.42 : 0;

  return (
    <div className="w-full space-y-6">
      {/* 3D Car-Screen Cover-Flow Stage */}
      <div
        ref={stageRef}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="3D Research Briefs Cover Flow"
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className="rp-stage-3d relative mx-auto flex h-[340px] w-full max-w-5xl cursor-grab select-none items-center justify-center overflow-hidden rounded-[32px] border border-white/10 bg-[#0A1020]/70 px-4 outline-none backdrop-blur-md active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-accent sm:h-[420px]"
      >
        {/* Ambient shifting spotlight matching centered cover theme */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-all duration-700"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${activeTheme.glowRgba} 0%, rgba(7, 11, 22, 0) 64%)`,
          }}
        />
        {/* Reflective floor horizon glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-12 bottom-3 h-10 rounded-full blur-2xl transition-all duration-700"
          style={{
            background: activeTheme.glowRgba,
            opacity: 0.45,
          }}
        />

        {/* Subtle interaction hint */}
        <div className="pointer-events-none absolute top-3.5 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-white/65 backdrop-blur-md">
          Scroll, drag, or use &larr; &rarr; keys
        </div>

        {/* Fanned 3D Cover Cards */}
        {items.map((item, idx) => {
          const offset = getCircularOffset(idx, safeActive, items.length);
          const absOffset = Math.abs(offset);
          const isCenter = offset === 0;

          let translateX = 0;
          let translateY = -12;
          let translateZ = 110;
          let rotateZ = 0;
          let rotateY = 0;
          let rotateX = 0;
          let scale = 1.06;
          let opacity = 1;
          let brightness = 1;
          let zIndex = 30;

          if (absOffset === 1) {
            const sign = Math.sign(offset);
            translateX = sign * spacing1 + dragShift * 0.7;
            translateY = isCompact ? 16 : 20;
            translateZ = 20;
            rotateZ = sign * 7.5;
            rotateY = -sign * 22;
            scale = 0.89;
            opacity = 0.94;
            brightness = 0.84;
            zIndex = 20;
          } else if (absOffset === 2) {
            const sign = Math.sign(offset);
            translateX = sign * spacing2 + dragShift * 0.45;
            translateY = isCompact ? 46 : 60;
            translateZ = -70;
            rotateZ = sign * 14.5;
            rotateY = -sign * 34;
            scale = 0.75;
            opacity = isCompact ? 0.55 : 0.76;
            brightness = 0.65;
            zIndex = 10;
          } else if (absOffset > 2) {
            const sign = Math.sign(offset);
            translateX = sign * (spacing2 + 95);
            translateY = 105;
            translateZ = -170;
            rotateZ = sign * 20;
            rotateY = -sign * 42;
            scale = 0.6;
            opacity = 0;
            brightness = 0.45;
            zIndex = 1;
          } else {
            translateX = dragShift;
            rotateX = isDragging ? 0 : tilt.rx;
            rotateY = isDragging ? -dragShift * 0.09 : tilt.ry;
          }

          const cardTheme = getCoverTheme(item.category);
          const transform = `translate3d(${translateX}px, ${translateY}px, ${translateZ}px) rotateZ(${rotateZ}deg) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale})`;

          return (
            <div
              key={item.id}
              onClick={(event) => {
                if (didDragMoveRef.current) {
                  event.preventDefault();
                  return;
                }
                if (!isCenter) {
                  event.preventDefault();
                  setActiveIndex(idx);
                }
              }}
              style={{
                width: `${cardWidth}px`,
                height: `${cardHeight}px`,
                transform,
                opacity,
                filter: `brightness(${brightness})`,
                zIndex,
                boxShadow: isCenter
                  ? `0 28px 65px -12px rgba(0,0,0,0.85), 0 0 42px -8px ${cardTheme.glowRgba}`
                  : "0 20px 44px -14px rgba(0,0,0,0.78)",
              }}
              className={`rp-card-3d absolute rounded-[22px] ${
                isDragging ? "rp-card-3d-dragging" : ""
              } ${absOffset > 2 ? "pointer-events-none" : "cursor-pointer"}`}
            >
              {isCenter ? (
                onSelectItem ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!didDragMoveRef.current) onSelectItem(item);
                    }}
                    className="relative block h-full w-full rounded-[22px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    aria-label={`Read paper: ${item.title}`}
                  >
                    <CoverArtwork
                      title={item.title}
                      category={item.category}
                      sourceLabel={item.sourceLabel}
                      paperCount={item.paperCount}
                      yearSpan={item.yearSpan}
                      isActive
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[22px] opacity-65 transition-opacity duration-300"
                      style={{
                        background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 56%)`,
                      }}
                    />
                  </button>
                ) : (
                  <Link
                    href={item.href}
                    draggable={false}
                    onClick={(e) => {
                      if (didDragMoveRef.current) e.preventDefault();
                    }}
                    className="relative block h-full w-full rounded-[22px] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    aria-label={`Open report: ${item.title}`}
                  >
                    <CoverArtwork
                      title={item.title}
                      category={item.category}
                      sourceLabel={item.sourceLabel}
                      paperCount={item.paperCount}
                      yearSpan={item.yearSpan}
                      isActive
                    />
                    {/* Moving specular sheen across active card */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[22px] opacity-65 transition-opacity duration-300"
                      style={{
                        background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 56%)`,
                      }}
                    />
                  </Link>
                )
              ) : (
                <div className="h-full w-full">
                  <CoverArtwork
                    title={item.title}
                    category={item.category}
                    sourceLabel={item.sourceLabel}
                    paperCount={item.paperCount}
                    yearSpan={item.yearSpan}
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* Left / Right tactile carousel buttons */}
        {items.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goStep(-1);
              }}
              aria-label="Previous research brief"
              className="absolute left-3 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition-all hover:scale-105 hover:border-accent hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-accent sm:left-5 sm:h-11 sm:w-11"
            >
              <svg viewBox="0 0 20 20" fill="none" className="h-5 w-5">
                <path
                  d="M12.5 15L7.5 10L12.5 5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goStep(1);
              }}
              aria-label="Next research brief"
              className="absolute right-3 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition-all hover:scale-105 hover:border-accent hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-accent sm:right-5 sm:h-11 sm:w-11"
            >
              <svg viewBox="0 0 20 20" fill="none" className="h-5 w-5">
                <path
                  d="M7.5 5L12.5 10L7.5 15"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </>
        )}

        {/* Pagination dots */}
        {items.length > 1 && (
          <div className="absolute bottom-3.5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-3 py-1.5 backdrop-blur-md">
            {items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Focus ${item.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === safeActive
                    ? "w-6 bg-white"
                    : "w-1.5 bg-white/35 hover:bg-white/65"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Active Research Preview Panel */}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 rounded-3xl border border-border/80 bg-surface/85 p-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: activeTheme.glowRgba,
                color: "#F8FAFC",
              }}
            >
              {activeItem.sourceLabel}
            </span>
            <span className="rounded-full border border-border bg-background/70 px-2.5 py-0.5 text-[11px] text-text-muted">
              {activeItem.category}
            </span>
            <span className="text-[11px] text-text-muted">
              {activeItem.paperCount} papers · {activeItem.claimCount} claims ·{" "}
              {activeItem.contradictionCount} contradictions ·{" "}
              {activeItem.gapCount} gaps
            </span>
          </div>
          <h2 className="font-serif text-xl font-semibold tracking-tight text-text sm:text-2xl">
            {activeItem.title}
          </h2>
          <p className="line-clamp-2 text-sm leading-relaxed text-text-muted">
            {activeItem.executiveSummary}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2.5 md:flex-col md:items-stretch">
          {onSelectItem ? (
            <button
              type="button"
              onClick={() => onSelectItem(activeItem)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-accent via-pink-500 to-accent-secondary px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <span>{ctaLabel}</span>
              <span aria-hidden="true">&rarr;</span>
            </button>
          ) : (
            <Link
              href={activeItem.href}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-accent via-pink-500 to-accent-secondary px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <span>{ctaLabel}</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
          )}
          {onInvestigateTopic && (
            <button
              type="button"
              onClick={() => onInvestigateTopic(activeItem.question)}
              className="inline-flex items-center justify-center rounded-xl border border-border bg-background/70 px-4 py-2 text-xs font-medium text-text transition-colors hover:border-accent hover:text-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
            >
              Run live search on this
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
