"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import CoverArtwork from "@/components/CoverArtwork";
import ResearchCarousel3D, {
  type CarouselResearchCard,
} from "@/components/ResearchCarousel3D";
import TiltCard3D from "@/components/TiltCard3D";
import { fetchResearchLibrary, type ResearchLibraryItem } from "@/lib/api";
import {
  FEATURED_BRIEFS,
  FEATURED_CATEGORIES,
} from "@/lib/featuredBriefs";

export default function ExploreLibraryPage() {
  const [liveItems, setLiveItems] = useState<ResearchLibraryItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [viewMode, setViewMode] = useState<"grid" | "deck">("grid");
  const [loadingLive, setLoadingLive] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetchResearchLibrary({ limit: 48 });
        if (!cancelled && Array.isArray(res.items)) {
          setLiveItems(res.items);
        }
      } catch {
        // Keep Featured Briefs available if the API is waking up.
      } finally {
        if (!cancelled) setLoadingLive(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const allCards = useMemo<CarouselResearchCard[]>(() => {
    const live: CarouselResearchCard[] = liveItems.map((item) => ({
      id: `live-${item.session_id}`,
      href: `/research/${encodeURIComponent(item.session_id)}/report`,
      title: item.title || item.question,
      question: item.question,
      category: item.category || "General",
      executiveSummary:
        item.executive_summary ||
        "Completed multi-agent research report from PostgreSQL.",
      sourceLabel: "Live Report",
      paperCount: item.paper_count,
      claimCount: item.claim_count,
      contradictionCount: item.contradiction_count,
      gapCount: item.gap_count,
      yearSpan: "Live",
    }));

    const featured: CarouselResearchCard[] = FEATURED_BRIEFS.map((brief) => ({
      id: `brief-${brief.slug}`,
      href: `/explore/${encodeURIComponent(brief.slug)}`,
      title: brief.title,
      question: brief.question,
      category: brief.category,
      executiveSummary: brief.executive_summary,
      sourceLabel: "Featured Brief",
      paperCount: brief.references.length,
      claimCount: brief.claims.length,
      contradictionCount: brief.contradictions.length,
      gapCount: brief.research_gaps.length,
      yearSpan: brief.yearSpan,
    }));

    return [...live, ...featured];
  }, [liveItems]);

  const filteredCards = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return allCards.filter((card) => {
      if (category !== "All" && card.category !== category) return false;
      if (!needle) return true;
      return (
        card.title.toLowerCase().includes(needle) ||
        card.question.toLowerCase().includes(needle) ||
        card.executiveSummary.toLowerCase().includes(needle) ||
        card.category.toLowerCase().includes(needle)
      );
    });
  }, [allCards, category, search]);

  return (
    <div className="rp-grid-bg flex min-h-screen flex-col bg-background font-sans text-text">
      <Navbar />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              Research Library
            </p>
            <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">
              Read briefs &amp; live cited reports
            </h1>
            <p className="max-w-2xl text-sm text-text-muted">
              Browse {liveItems.length > 0 ? `${liveItems.length} live report(s) from PostgreSQL and ` : ""}
              {FEATURED_BRIEFS.length} curated showcase briefs—zero extra wait
              or API cost to read.
              {loadingLive ? " Syncing live library…" : ""}
            </p>
          </div>

          <div className="inline-flex self-start rounded-full border border-border bg-surface p-1">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                viewMode === "grid"
                  ? "bg-accent text-background"
                  : "text-text-muted hover:text-text"
              }`}
            >
              3D Shelf
            </button>
            <button
              type="button"
              onClick={() => setViewMode("deck")}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                viewMode === "deck"
                  ? "bg-accent text-background"
                  : "text-text-muted hover:text-text"
              }`}
            >
              Cover Flow
            </button>
          </div>
        </header>

        {/* Search + Category Controls */}
        <div className="flex flex-col gap-4 rounded-3xl border border-border/80 bg-surface/75 p-4 backdrop-blur-md lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-md">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search titles, questions, or summaries..."
              className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-text placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {FEATURED_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                  category === cat
                    ? "border-accent bg-accent text-background"
                    : "border-border bg-background/60 text-text-muted hover:border-accent/60 hover:text-text"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="rounded-3xl border border-border bg-surface/60 px-6 py-16 text-center">
            <p className="text-sm text-text-muted">
              No reports match &ldquo;{search}&rdquo;. Try another filter or
              launch a fresh live investigation.
            </p>
            <Link
              href={`/?q=${encodeURIComponent(search)}#create`}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-background hover:bg-accent-hover"
            >
              Research this topic &rarr;
            </Link>
          </div>
        ) : viewMode === "deck" ? (
          <ResearchCarousel3D
            key={`${category}-${search}`}
            items={filteredCards}
          />
        ) : (
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCards.map((card) => (
              <div key={card.id} className="flex flex-col gap-3">
                <TiltCard3D className="h-[340px] w-full rounded-[22px] shadow-[0_24px_55px_-20px_rgba(0,0,0,0.85)]">
                  <Link href={card.href} className="block h-full w-full">
                    <CoverArtwork
                      title={card.title}
                      category={card.category}
                      sourceLabel={card.sourceLabel}
                      paperCount={card.paperCount}
                      yearSpan={card.yearSpan}
                      isActive={card.sourceLabel === "Live Report"}
                    />
                  </Link>
                </TiltCard3D>
                <div className="space-y-1.5 px-1">
                  <p className="line-clamp-2 text-sm leading-relaxed text-text-muted">
                    {card.executiveSummary}
                  </p>
                  <div className="flex items-center justify-between text-xs text-text-muted">
                    <span>
                      {card.claimCount} claims · {card.contradictionCount}{" "}
                      contradictions
                    </span>
                    <Link
                      href={card.href}
                      className="font-semibold text-accent hover:text-accent-hover"
                    >
                      Read &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
