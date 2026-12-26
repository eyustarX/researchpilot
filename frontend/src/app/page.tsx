"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import ResearchCarousel3D, {
  type CarouselResearchCard,
} from "@/components/ResearchCarousel3D";
import {
  fetchResearchLibrary,
  type ResearchLibraryItem,
} from "@/lib/api";
import {
  FEATURED_BRIEFS,
  FEATURED_CATEGORIES,
} from "@/lib/featuredBriefs";

export default function Home() {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [liveItems, setLiveItems] = useState<ResearchLibraryItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function loadLibrary() {
      try {
        const res = await fetchResearchLibrary({ limit: 12 });
        if (!cancelled && Array.isArray(res.items)) {
          setLiveItems(res.items);
        }
      } catch {
        // Keep Featured Briefs instantly usable even if backend is waking up.
      }
    }
    loadLibrary();
    return () => {
      cancelled = true;
    };
  }, []);

  const carouselCards = useMemo<CarouselResearchCard[]>(() => {
    const liveCards: CarouselResearchCard[] = liveItems.map((item) => ({
      id: `live-${item.session_id}`,
      href: `/research/${encodeURIComponent(item.session_id)}/report`,
      title: item.title || item.question,
      question: item.question,
      category: item.category || "General",
      executiveSummary:
        item.executive_summary ||
        "Completed multi-agent research report persisted in PostgreSQL.",
      sourceLabel: "Live Report",
      paperCount: item.paper_count,
      claimCount: item.claim_count,
      contradictionCount: item.contradiction_count,
      gapCount: item.gap_count,
      yearSpan: "Live",
    }));

    const featuredCards: CarouselResearchCard[] = FEATURED_BRIEFS.map((brief) => ({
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

    const all = [...liveCards, ...featuredCards];
    if (selectedCategory === "All") return all;
    return all.filter((card) => card.category === selectedCategory);
  }, [liveItems, selectedCategory]);

  return (
    <div className="rp-grid-bg flex min-h-screen w-full flex-col bg-background font-sans text-text">
      <Navbar />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center gap-9 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Editorial Hero Header */}
        <section className="mx-auto max-w-3xl space-y-4 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent-secondary/30 bg-orange-50 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent-secondary">
            <span>Academic Research Workspace</span>
          </div>
          <h1 className="font-serif text-4xl font-bold leading-[1.1] tracking-tight text-text sm:text-6xl">
            Read &amp; discover{" "}
            <span className="text-accent">academic</span>{" "}
            <span className="text-accent-secondary">research</span>
          </h1>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
            Flip through real publications and cited synthesis briefs—or open
            the full-screen Research Studio to run five collaborating AI agents
            on any question.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/create"
              className="inline-flex items-center gap-2 rounded-xl bg-accent-secondary px-5 py-2.5 text-sm font-semibold text-white shadow-md transition-all hover:-translate-y-0.5 hover:brightness-110"
            >
              <span>Open Full-Screen Studio</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
            <Link
              href="/explore"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-text shadow-sm transition-colors hover:border-accent hover:text-accent"
            >
              <span>Browse Real Papers</span>
            </Link>
          </div>
        </section>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {FEATURED_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "border-accent bg-accent text-white shadow-sm"
                    : "border-border bg-surface text-text-muted hover:border-accent hover:text-text"
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* Fanned Cover-Flow Deck */}
        <ResearchCarousel3D
          key={selectedCategory}
          items={carouselCards}
          onInvestigateTopic={(topic) =>
            router.push(`/create?q=${encodeURIComponent(topic)}`)
          }
        />
      </main>
    </div>
  );
}
