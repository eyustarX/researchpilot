"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import CoverArtwork from "@/components/CoverArtwork";
import PaperReaderDrawer from "@/components/PaperReaderDrawer";
import ResearchCarousel3D, {
  type CarouselResearchCard,
} from "@/components/ResearchCarousel3D";
import TiltCard3D from "@/components/TiltCard3D";
import {
  fetchAcademicPapers,
  fetchResearchLibrary,
  type AcademicPaper,
  type ResearchLibraryItem,
} from "@/lib/api";
import {
  FEATURED_BRIEFS,
  FEATURED_CATEGORIES,
} from "@/lib/featuredBriefs";

const TOPIC_DEFAULT_QUERY: Record<string, string> = {
  All: "machine learning road damage detection developing countries",
  "AI & Vision": "computer vision deep learning object detection",
  "Clean Energy": "battery storage rural solar microgrids",
  Climate: "urban tree canopy heat island temperature",
  Healthcare: "large language models clinical triage safety",
  Agriculture: "satellite imagery AI smallholder crop yield",
  Education: "generative AI tutors computer science learning",
};

function inferCategoryFromPaper(paper: AcademicPaper, fallback: string): string {
  if (fallback !== "All") return fallback;
  const text = ` ${paper.title} ${paper.abstract ?? ""} `.toLowerCase();
  if (/solar|battery|microgrid|energy|renewable/.test(text)) return "Clean Energy";
  if (/climate|canopy|heat island|carbon|flood/.test(text)) return "Climate";
  if (/clinical|patient|medical|health|triage|disease/.test(text)) return "Healthcare";
  if (/crop|farm|agriculture|soil|yield/.test(text)) return "Agriculture";
  if (/student|education|tutor|classroom|university/.test(text)) return "Education";
  if (/machine learning|deep learning|neural|yolo|vision|llm|road/.test(text)) return "AI & Vision";
  return "General";
}

export default function ExploreLibraryPage() {
  const [libraryTab, setLibraryTab] = useState<"papers" | "reports">("papers");
  const [viewMode, setViewMode] = useState<"deck" | "grid">("deck");
  const [category, setCategory] = useState<string>("All");
  const [searchInput, setSearchInput] = useState("");
  const [activePaperQuery, setActivePaperQuery] = useState(
    TOPIC_DEFAULT_QUERY.All
  );

  const [papers, setPapers] = useState<AcademicPaper[]>([]);
  const [papersLoading, setPapersLoading] = useState(true);
  const [papersError, setPapersError] = useState("");
  const [selectedPaper, setSelectedPaper] = useState<AcademicPaper | null>(null);

  const [liveItems, setLiveItems] = useState<ResearchLibraryItem[]>([]);
  const [loadingLive, setLoadingLive] = useState(true);

  const loadPapers = useCallback(async (query: string) => {
    setPapersLoading(true);
    setPapersError("");
    try {
      const res = await fetchAcademicPapers(query, 12);
      setPapers(Array.isArray(res.items) ? res.items : []);
    } catch (err) {
      setPapers([]);
      setPapersError(
        err instanceof Error
          ? err.message
          : "Could not load live papers from OpenAlex/Crossref/arXiv."
      );
    } finally {
      setPapersLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initPapers() {
      try {
        const res = await fetchAcademicPapers(activePaperQuery, 12);
        if (!cancelled) {
          setPapers(Array.isArray(res.items) ? res.items : []);
          setPapersError("");
        }
      } catch (err) {
        if (!cancelled) {
          setPapers([]);
          setPapersError(
            err instanceof Error
              ? err.message
              : "Could not load live papers right now."
          );
        }
      } finally {
        if (!cancelled) setPapersLoading(false);
      }
    }
    initPapers();
    return () => {
      cancelled = true;
    };
  }, [activePaperQuery]);

  useEffect(() => {
    let cancelled = false;
    async function loadReports() {
      try {
        const res = await fetchResearchLibrary({ limit: 48 });
        if (!cancelled && Array.isArray(res.items)) {
          setLiveItems(res.items);
        }
      } catch {
        // Keep Featured Briefs available while backend wakes.
      } finally {
        if (!cancelled) setLoadingLive(false);
      }
    }
    loadReports();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleCategoryClick(nextCategory: string) {
    setCategory(nextCategory);
    if (libraryTab === "papers") {
      const q = TOPIC_DEFAULT_QUERY[nextCategory] ?? TOPIC_DEFAULT_QUERY.All;
      setSearchInput("");
      setActivePaperQuery(q);
      setPapersLoading(true);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = searchInput.trim();
    if (libraryTab === "papers" && cleaned.length >= 3) {
      setActivePaperQuery(cleaned);
      setPapersLoading(true);
    }
  }

  const paperById = useMemo(() => {
    const map = new Map<string, AcademicPaper>();
    papers.forEach((p) => map.set(p.paper_id, p));
    return map;
  }, [papers]);

  const paperCards = useMemo<CarouselResearchCard[]>(
    () =>
      papers.map((paper) => ({
        id: paper.paper_id,
        href: paper.url || "#papers",
        title: paper.title,
        question: paper.title,
        category: inferCategoryFromPaper(paper, category),
        executiveSummary:
          paper.abstract?.trim() ||
          `${paper.authors.join(", ")}${paper.venue ? ` · ${paper.venue}` : ""}`,
        sourceLabel: paper.source.toUpperCase(),
        paperCount: 1,
        claimCount: paper.authors.length,
        contradictionCount: 0,
        gapCount: 0,
        yearSpan: paper.year ? String(paper.year) : "Paper",
      })),
    [papers, category]
  );

  const reportCards = useMemo<CarouselResearchCard[]>(() => {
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

    const needle = searchInput.trim().toLowerCase();
    return [...live, ...featured].filter((card) => {
      if (category !== "All" && card.category !== category) return false;
      if (!needle) return true;
      return (
        card.title.toLowerCase().includes(needle) ||
        card.question.toLowerCase().includes(needle) ||
        card.executiveSummary.toLowerCase().includes(needle)
      );
    });
  }, [liveItems, category, searchInput]);

  return (
    <div className="rp-grid-bg flex min-h-screen flex-col bg-background font-sans text-text">
      <Navbar />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              Research Library
            </p>
            <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">
              Read{" "}
              <span className="bg-gradient-to-r from-accent via-pink-400 to-accent-secondary bg-clip-text text-transparent">
                real papers
              </span>{" "}
              &amp; AI reports
            </h1>
            <p className="max-w-2xl text-sm text-text-muted">
              Pull real academic publications straight from{" "}
              <span className="font-medium text-text">
                OpenAlex, Crossref, and arXiv
              </span>{" "}
              with full abstracts, PDF/DOI links, and 1-click citations—or open
              synthesized briefs.
              {loadingLive ? " Syncing reports…" : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Real Papers vs Synthesized Reports Switch */}
            <div className="inline-flex rounded-full border border-border bg-surface p-1">
              <button
                type="button"
                onClick={() => setLibraryTab("papers")}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  libraryTab === "papers"
                    ? "bg-gradient-to-r from-accent to-accent-secondary text-white shadow-md"
                    : "text-text-muted hover:text-text"
                }`}
              >
                Real Papers ({papers.length})
              </button>
              <button
                type="button"
                onClick={() => setLibraryTab("reports")}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  libraryTab === "reports"
                    ? "bg-gradient-to-r from-accent to-accent-secondary text-white shadow-md"
                    : "text-text-muted hover:text-text"
                }`}
              >
                Reports ({reportCards.length})
              </button>
            </div>

            {/* Deck vs 3D Grid Switch */}
            <div className="inline-flex rounded-full border border-border bg-surface p-1">
              <button
                type="button"
                onClick={() => setViewMode("deck")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  viewMode === "deck"
                    ? "bg-white text-slate-950"
                    : "text-text-muted hover:text-text"
                }`}
              >
                3D Deck
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  viewMode === "grid"
                    ? "bg-white text-slate-950"
                    : "text-text-muted hover:text-text"
                }`}
              >
                3D Shelf
              </button>
            </div>
          </div>
        </header>

        {/* Live Paper Search + Category Pills */}
        <div className="flex flex-col gap-4 rounded-3xl border border-border/90 bg-surface/80 p-4 backdrop-blur-xl lg:flex-row lg:items-center lg:justify-between">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-1 gap-2 lg:max-w-lg"
          >
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                libraryTab === "papers"
                  ? "Search real papers (e.g., transformer pothole detection, solar microgrid)..."
                  : "Filter reports & briefs..."
              }
              className="flex-1 rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-text placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
            {libraryTab === "papers" && (
              <button
                type="submit"
                disabled={papersLoading || searchInput.trim().length < 3}
                className="shrink-0 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                Search
              </button>
            )}
          </form>
          <div className="flex flex-wrap gap-2">
            {FEATURED_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                  category === cat
                    ? "border-transparent bg-gradient-to-r from-accent to-accent-secondary text-white shadow-sm"
                    : "border-border bg-background/60 text-text-muted hover:border-accent/60 hover:text-text"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Content Area */}
        {libraryTab === "papers" ? (
          papersLoading ? (
            <div className="rounded-3xl border border-border bg-surface/65 px-6 py-20 text-center">
              <p className="text-sm font-medium text-text">
                Fetching real papers from OpenAlex, Crossref &amp; arXiv…
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Query: &ldquo;{activePaperQuery}&rdquo;
              </p>
            </div>
          ) : papersError ? (
            <div className="rounded-3xl border border-rose-500/40 bg-rose-950/30 px-6 py-12 text-center">
              <p className="text-sm text-rose-200">{papersError}</p>
              <p className="mt-2 text-xs text-text-muted">
                Render may still be deploying the new `/api/papers` endpoint—try
                again in a moment.
              </p>
              <button
                type="button"
                onClick={() => loadPapers(activePaperQuery)}
                className="mt-4 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Retry
              </button>
            </div>
          ) : paperCards.length === 0 ? (
            <div className="rounded-3xl border border-border bg-surface/60 px-6 py-14 text-center text-sm text-text-muted">
              No papers returned for &ldquo;{activePaperQuery}&rdquo;. Try a
              broader search term.
            </div>
          ) : viewMode === "deck" ? (
            <ResearchCarousel3D
              key={`papers-${activePaperQuery}`}
              items={paperCards}
              ctaLabel="Read Abstract & PDF"
              onSelectItem={(card) => {
                const found = paperById.get(card.id);
                if (found) setSelectedPaper(found);
              }}
            />
          ) : (
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {papers.map((paper) => {
                const cat = inferCategoryFromPaper(paper, category);
                return (
                  <div key={paper.paper_id} className="flex flex-col gap-3">
                    <TiltCard3D className="h-[340px] w-full rounded-[22px] shadow-[0_24px_55px_-20px_rgba(0,0,0,0.85)]">
                      <button
                        type="button"
                        onClick={() => setSelectedPaper(paper)}
                        className="block h-full w-full text-left"
                      >
                        <CoverArtwork
                          title={paper.title}
                          category={cat}
                          sourceLabel={paper.source.toUpperCase()}
                          paperCount={1}
                          yearSpan={paper.year ? String(paper.year) : "Paper"}
                          isActive
                        />
                      </button>
                    </TiltCard3D>
                    <div className="space-y-1.5 px-1">
                      <p className="line-clamp-2 text-xs text-text-muted">
                        {paper.authors.slice(0, 3).join(", ")}
                        {paper.authors.length > 3 ? " et al." : ""}
                        {paper.venue ? ` · ${paper.venue}` : ""}
                      </p>
                      <p className="line-clamp-2 text-sm leading-relaxed text-text/80">
                        {paper.abstract || "Click to inspect paper details and link."}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setSelectedPaper(paper)}
                          className="font-semibold text-accent hover:text-accent-hover"
                        >
                          Read abstract &rarr;
                        </button>
                        {paper.url && (
                          <a
                            href={paper.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-text-muted hover:text-text"
                          >
                            Source &nearr;
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : reportCards.length === 0 ? (
          <div className="rounded-3xl border border-border bg-surface/60 px-6 py-16 text-center">
            <p className="text-sm text-text-muted">
              No reports match &ldquo;{searchInput}&rdquo;.
            </p>
            <Link
              href={`/?q=${encodeURIComponent(searchInput)}#create`}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Research this topic &rarr;
            </Link>
          </div>
        ) : viewMode === "deck" ? (
          <ResearchCarousel3D
            key={`reports-${category}-${searchInput}`}
            items={reportCards}
          />
        ) : (
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {reportCards.map((card) => (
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

      <PaperReaderDrawer
        paper={selectedPaper}
        category={
          selectedPaper
            ? inferCategoryFromPaper(selectedPaper, category)
            : "General"
        }
        onClose={() => setSelectedPaper(null)}
      />
    </div>
  );
}
