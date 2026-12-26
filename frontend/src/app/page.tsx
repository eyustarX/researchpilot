"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import ResearchCarousel3D, {
  type CarouselResearchCard,
} from "@/components/ResearchCarousel3D";
import {
  fetchResearchLibrary,
  startResearch,
  type ResearchLibraryItem,
} from "@/lib/api";
import {
  FEATURED_BRIEFS,
  FEATURED_CATEGORIES,
} from "@/lib/featuredBriefs";

const DEMO_QUESTION =
  "How can machine learning improve road damage detection in developing countries?";
const SUGGESTED_QUESTIONS = [
  DEMO_QUESTION,
  "What are the most effective battery storage technologies for rural microgrids?",
  "How do urban tree canopies affect heat island temperatures in megacities?",
];
const PIPELINE_AGENTS = [
  { name: "Planner", role: "Splits query into sub-questions" },
  { name: "Literature", role: "Searches OpenAlex, Crossref, arXiv" },
  { name: "Evidence", role: "Extracts methods, datasets, results" },
  { name: "Reviewer", role: "Detects contradictions & gaps" },
  { name: "Reporter", role: "Compiles cited report & map" },
];

const HISTORY_STORAGE_KEY = "researchpilot-history";
const SESSION_STORAGE_PREFIX = "researchpilot-session-";

interface HistoryEntry {
  id: string;
  question: string;
}

const subscribeNoop = () => () => {};

function readRawHistory(): string {
  try {
    return localStorage.getItem(HISTORY_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function deduplicateHistory(entries: HistoryEntry[]): HistoryEntry[] {
  const seenQuestions = new Set<string>();
  const unique: HistoryEntry[] = [];
  for (const entry of entries) {
    const normalized = entry.question.trim().toLowerCase();
    if (!normalized || seenQuestions.has(normalized)) continue;
    seenQuestions.add(normalized);
    unique.push(entry);
  }
  return unique;
}

function parseHistory(rawHistory: string): HistoryEntry[] {
  if (!rawHistory) return [];
  try {
    const parsed: unknown = JSON.parse(rawHistory);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is HistoryEntry =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Record<string, unknown>).id === "string" &&
        typeof (item as Record<string, unknown>).question === "string"
    );
    return deduplicateHistory(valid);
  } catch {
    return [];
  }
}

function readHistoryFromStorage(): HistoryEntry[] {
  return parseHistory(readRawHistory());
}

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledQuery = searchParams?.get("q") ?? "";

  const [questionOverride, setQuestionOverride] = useState<string | null>(null);
  const question = questionOverride ?? prefilledQuery;
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [liveItems, setLiveItems] = useState<ResearchLibraryItem[]>([]);

  const rawHistory = useSyncExternalStore(
    subscribeNoop,
    readRawHistory,
    () => ""
  );
  const [localHistory, setLocalHistory] = useState<HistoryEntry[] | null>(null);
  const history = useMemo(
    () => deduplicateHistory(localHistory ?? parseHistory(rawHistory)),
    [localHistory, rawHistory]
  );

  useEffect(() => {
    let cancelled = false;
    async function loadLibrary() {
      try {
        const res = await fetchResearchLibrary({ limit: 12 });
        if (!cancelled && Array.isArray(res.items)) {
          setLiveItems(res.items);
        }
      } catch {
        // Keep Featured Briefs instantly usable even if backend is cold-starting.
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedQuestion = question.trim();
    if (trimmedQuestion.length < 5) {
      setError("Please enter a research question (at least 5 characters).");
      return;
    }

    setError("");
    setIsSubmitting(true);

    try {
      const accepted = await startResearch(trimmedQuestion);
      const sessionId = accepted.session_id;

      try {
        localStorage.setItem(
          `${SESSION_STORAGE_PREFIX}${sessionId}`,
          trimmedQuestion
        );
      } catch {
        // Ignore storage errors.
      }

      const normalizedQuestion = trimmedQuestion.toLowerCase();
      const existingHistory = readHistoryFromStorage().filter(
        (entry) =>
          entry.id !== sessionId &&
          entry.question.trim().toLowerCase() !== normalizedQuestion
      );
      const updatedHistory = [
        { id: sessionId, question: trimmedQuestion },
        ...existingHistory,
      ].slice(0, 10);

      try {
        localStorage.setItem(
          HISTORY_STORAGE_KEY,
          JSON.stringify(updatedHistory)
        );
      } catch {
        // Ignore storage errors.
      }

      setLocalHistory(updatedHistory);
      setQuestionOverride("");
      setIsSubmitting(false);
      router.push(`/research/${encodeURIComponent(sessionId)}`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to start research session. Please check that the API is running.";
      setError(message);
      setIsSubmitting(false);
    }
  }

  function handleInvestigate(selected: string) {
    setQuestionOverride(selected);
    setError("");
    const el = document.getElementById("create");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="rp-grid-bg flex min-h-screen w-full flex-col bg-background font-sans text-text">
      <Navbar />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-16 px-4 pt-8 pb-20 sm:px-6 lg:px-8">
        {/* Hero + 3D Cover-Flow Research Deck */}
        <section className="space-y-6">
          <div className="mx-auto max-w-3xl space-y-3 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
              <span>Read &amp; Create Research Hub</span>
            </div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-text sm:text-5xl">
              Explore research in{" "}
              <span className="bg-gradient-to-r from-accent via-pink-400 to-accent-secondary bg-clip-text text-transparent">
                3D depth
              </span>
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
              Flip through curated briefs and live cited reports like a cockpit
              deck—or dispatch five collaborating AI agents to investigate a new
              question from scratch.
            </p>
          </div>

          {/* Category filter pills */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {FEATURED_CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? "border-accent bg-accent text-background shadow-[0_0_20px_-6px_rgba(45,212,191,0.75)]"
                      : "border-border bg-surface/75 text-text-muted hover:border-accent/60 hover:text-text"
                  }`}
                >
                  {category}
                </button>
              );
            })}
            <Link
              href="/explore"
              className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-text transition-colors hover:border-accent hover:text-accent-hover"
            >
              View full library &rarr;
            </Link>
          </div>

          {/* Car-Screen 3D Fanned Cover-Flow Carousel */}
          <ResearchCarousel3D
            key={selectedCategory}
            items={carouselCards}
            onInvestigateTopic={handleInvestigate}
          />
        </section>

        {/* Create New Research Studio */}
        <section
          id="create"
          className="rp-aurora-border scroll-mt-24 rounded-[34px] p-[1.5px] shadow-[0_30px_90px_-30px_rgba(168,85,247,0.45)]"
        >
        <div className="rounded-[32.5px] bg-gradient-to-br from-[#131029] via-[#0E0B1E] to-[#190F22] p-6 sm:p-8 lg:p-10">
          <div className="mx-auto max-w-4xl space-y-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  New Live Investigation
                </p>
                <h2 className="font-serif text-2xl font-bold tracking-tight text-text sm:text-3xl">
                  Launch a multi-agent literature review
                </h2>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleInvestigate(DEMO_QUESTION)}
                className="self-start rounded-xl border border-border bg-background/80 px-3.5 py-2 text-xs font-medium text-text transition-colors hover:border-accent hover:text-accent-hover sm:self-auto"
              >
                Use demo question
              </button>
            </div>

            {/* 5-Agent Pipeline Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {PIPELINE_AGENTS.map((agent, index) => (
                <div
                  key={agent.name}
                  className="rounded-2xl border border-border/80 bg-background/60 p-3 backdrop-blur-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent/15 font-mono text-[10px] font-bold text-accent">
                      {index + 1}
                    </span>
                    <span className="text-xs font-semibold text-text">
                      {agent.name}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-text-muted">
                    {agent.role}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label htmlFor="research-question" className="sr-only">
                Research question
              </label>
              <div className="rounded-2xl border border-border bg-background/90 shadow-inner transition-colors focus-within:border-accent focus-within:shadow-[0_0_30px_-12px_rgba(45,212,191,0.5)]">
                <textarea
                  id="research-question"
                  name="question"
                  rows={3}
                  value={question}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    setQuestionOverride(event.target.value);
                    if (error) setError("");
                  }}
                  placeholder="Ask a scientific or technical research question (e.g., compare methods, find contradictions, surface gaps)..."
                  className="block w-full resize-none bg-transparent px-4 pt-4 pb-2 text-sm leading-relaxed text-text placeholder:text-text-muted focus:outline-none disabled:opacity-60 sm:text-base"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
                  <span className="text-xs text-text-muted">
                    Searches real abstracts &amp; saves cited reports + Evidence
                    Map
                  </span>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-accent via-pink-500 to-accent-secondary px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-10px_rgba(255,107,74,0.8)] transition-all hover:-translate-y-0.5 hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span>
                        {isSubmitting
                          ? "Launching agents..."
                          : "Start live research"}
                      </span>
                      <span aria-hidden="true">&rarr;</span>
                    </button>
                </div>
              </div>

              {error && (
                <p
                  className="rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-2.5 text-sm text-rose-200"
                  role="alert"
                >
                  {error}
                </p>
              )}
            </form>

            {/* Quick topic starters */}
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleInvestigate(suggestion)}
                  className="rounded-full border border-border bg-background/50 px-3.5 py-1.5 text-left text-xs text-text-muted transition-colors hover:border-accent hover:text-accent-hover"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            {/* Recent Runs (Live + Local History) */}
            {(liveItems.length > 0 || history.length > 0) && (
              <div className="space-y-3 border-t border-border/70 pt-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-text-muted">
                    Recent live sessions
                  </h3>
                  <Link
                    href="/explore"
                    className="text-xs font-medium text-accent hover:text-accent-hover"
                  >
                    Browse all &rarr;
                  </Link>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(liveItems.length > 0
                    ? liveItems.slice(0, 4).map((item) => ({
                        id: item.session_id,
                        href: `/research/${encodeURIComponent(item.session_id)}/report`,
                        label: item.title || item.question,
                        meta: `${item.category} · ${item.paper_count} papers`,
                      }))
                    : history.slice(0, 4).map((entry) => ({
                        id: entry.id,
                        href: `/research/${encodeURIComponent(entry.id)}`,
                        label: entry.question,
                        meta: "Saved in browser",
                      }))
                  ).map((row) => (
                    <Link
                      key={row.id}
                      href={row.href}
                      className="flex flex-col justify-between gap-1 rounded-2xl border border-border/80 bg-background/55 p-3.5 text-sm transition-colors hover:border-accent hover:bg-accent/5"
                    >
                      <span className="line-clamp-2 font-medium text-text">
                        {row.label}
                      </span>
                      <span className="text-[11px] text-text-muted">
                        {row.meta}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        </section>
      </main>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-sm text-text-muted">
          Loading ResearchPilot...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
