"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  fetchResearchLibrary,
  startResearch,
  type ResearchLibraryItem,
} from "@/lib/api";

interface HistoryEntry {
  id: string;
  question: string;
}

const HISTORY_STORAGE_KEY = "researchpilot-history";
const SESSION_STORAGE_PREFIX = "researchpilot-session-";
const subscribeNoop = () => () => {};

const RESEARCH_MODES = [
  {
    id: "review",
    label: "Literature Review",
    hint: "Balanced synthesis with claims & Evidence Map",
    prefix: "",
  },
  {
    id: "contradictions",
    label: "Contradiction Audit",
    hint: "Focus on conflicting evidence & trade-offs",
    prefix: "Compare conflicting findings and contradictions regarding: ",
  },
  {
    id: "methodology",
    label: "Methodology Benchmark",
    hint: "Compare datasets, models, metrics & limits",
    prefix: "Compare methodologies, datasets, and evaluation benchmarks for: ",
  },
  {
    id: "gaps",
    label: "Thesis Gap Finder",
    hint: "Surface under-studied angles for proposals",
    prefix: "Identify major open research gaps and future work opportunities in: ",
  },
] as const;

const YEAR_OPTIONS = ["2018–2026", "2020–2026", "2023–2026"] as const;
const SOURCE_OPTIONS = ["OpenAlex", "Crossref", "arXiv"] as const;
const DEPTH_OPTIONS = [
  { id: "quick", label: "Quick (~8 papers)" },
  { id: "standard", label: "Standard (~12)" },
  { id: "deep", label: "Deep (~20)" },
] as const;

const PIPELINE_AGENTS = [
  { name: "Planner", role: "Splits into sub-questions" },
  { name: "Literature", role: "Queries academic APIs" },
  { name: "Evidence", role: "Extracts datasets & results" },
  { name: "Reviewer", role: "Flags contradictions & gaps" },
  { name: "Reporter", role: "Writes cited report + map" },
];

const STARTER_CARDS = [
  {
    category: "AI & Vision",
    title: "ML Road Damage Detection",
    question:
      "How can machine learning improve road damage detection in developing countries?",
  },
  {
    category: "Clean Energy",
    title: "Rural Microgrid Battery Storage",
    question:
      "What are the most effective battery storage technologies for rural solar microgrids?",
  },
  {
    category: "Climate",
    title: "Urban Canopies & Heat Islands",
    question:
      "How do urban tree canopies affect heat island temperatures in megacities?",
  },
  {
    category: "Healthcare",
    title: "LLMs in Clinical Triage",
    question:
      "How reliable are large language models for emergency clinical triage decision support?",
  },
  {
    category: "Agriculture",
    title: "Satellite AI for Smallholders",
    question:
      "Can satellite imagery and mobile AI improve crop yield for smallholder farmers?",
  },
  {
    category: "Education",
    title: "AI Tutors in CS Courses",
    question:
      "Do generative AI coding tutors improve long-term student learning outcomes in computer science?",
  },
];

function readRawHistory(): string {
  try {
    return localStorage.getItem(HISTORY_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function deduplicateHistory(entries: HistoryEntry[]): HistoryEntry[] {
  const seen = new Set<string>();
  const unique: HistoryEntry[] = [];
  for (const entry of entries) {
    const key = entry.question.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(entry);
  }
  return unique;
}

function parseHistory(raw: string): HistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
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

function CreateStudioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilled = searchParams?.get("q") ?? "";

  const [questionOverride, setQuestionOverride] = useState<string | null>(null);
  const question = questionOverride ?? prefilled;
  const [selectedMode, setSelectedMode] = useState<string>("review");
  const [yearRange, setYearRange] = useState<string>("2020–2026");
  const [sources, setSources] = useState<string[]>([
    "OpenAlex",
    "Crossref",
    "arXiv",
  ]);
  const [depth, setDepth] = useState<string>("standard");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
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
    async function load() {
      try {
        const res = await fetchResearchLibrary({ limit: 15 });
        if (!cancelled && Array.isArray(res.items)) {
          setLiveItems(res.items);
        }
      } catch {
        // Ignore cold-start errors; browser history stays visible.
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleSource(src: string) {
    setSources((prev) =>
      prev.includes(src)
        ? prev.length > 1
          ? prev.filter((item) => item !== src)
          : prev
        : [...prev, src]
    );
  }

  async function submitQuestion() {
    const trimmed = question.trim();
    if (trimmed.length < 5) {
      setError("Please enter a research question (at least 5 characters).");
      return;
    }

    const modeObj = RESEARCH_MODES.find((m) => m.id === selectedMode);
    const composedQuestion =
      modeObj && modeObj.prefix && !trimmed.toLowerCase().startsWith(modeObj.prefix.toLowerCase())
        ? `${modeObj.prefix}${trimmed}`
        : trimmed;

    setError("");
    setIsSubmitting(true);

    try {
      const accepted = await startResearch(composedQuestion);
      const sessionId = accepted.session_id;

      try {
        localStorage.setItem(
          `${SESSION_STORAGE_PREFIX}${sessionId}`,
          trimmed
        );
      } catch {
        // Ignore storage errors.
      }

      const norm = trimmed.toLowerCase();
      const existing = parseHistory(readRawHistory()).filter(
        (entry) =>
          entry.id !== sessionId &&
          entry.question.trim().toLowerCase() !== norm
      );
      const updated = [{ id: sessionId, question: trimmed }, ...existing].slice(
        0,
        12
      );
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors.
      }

      setLocalHistory(updated);
      setQuestionOverride("");
      setIsSubmitting(false);
      router.push(`/research/${encodeURIComponent(sessionId)}`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to start research session. Check that the backend API is running.";
      setError(msg);
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion();
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void submitQuestion();
    }
  }

  const sidebarItems =
    liveItems.length > 0
      ? liveItems.map((item) => ({
          id: item.session_id,
          href: `/research/${encodeURIComponent(item.session_id)}/report`,
          label: item.title || item.question,
          meta: `${item.category} · ${item.paper_count} papers`,
        }))
      : history.map((entry) => ({
          id: entry.id,
          href: `/research/${encodeURIComponent(entry.id)}`,
          label: entry.question,
          meta: "Saved locally",
        }));

  return (
    <div className="rp-grid-bg flex min-h-screen w-full flex-col bg-background font-sans text-text">
      <Navbar />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
        {/* Full-Height Left Workspace Rail */}
        <aside className="w-full shrink-0 border-b border-border bg-surface/85 px-4 py-5 backdrop-blur-sm lg:min-h-[calc(100dvh-4rem)] lg:w-80 lg:border-r lg:border-b-0 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-text-muted">
              Recent Investigations
            </h2>
            <button
              type="button"
              onClick={() => {
                setQuestionOverride("");
                setError("");
              }}
              className="rounded-lg border border-border bg-surface-elevated px-2.5 py-1 text-[11px] font-semibold text-accent hover:border-accent"
            >
              + New
            </button>
          </div>

          {sidebarItems.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-border bg-surface-elevated/70 p-4 text-xs leading-relaxed text-text-muted">
              Your completed live reports will appear here automatically. Try
              one of the starter topics to launch your first multi-agent run.
            </div>
          ) : (
            <ul className="mt-4 max-h-48 space-y-2 overflow-y-auto lg:max-h-[calc(100dvh-14rem)]">
              {sidebarItems.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="block rounded-xl border border-border bg-surface-elevated px-3.5 py-2.5 transition-all hover:border-accent hover:bg-white hover:shadow-sm"
                  >
                    <p className="line-clamp-2 text-sm font-medium leading-snug text-text">
                      {item.label}
                    </p>
                    <p className="mt-1 text-[11px] text-text-muted">
                      {item.meta}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 border-t border-border pt-5">
            <Link
              href="/explore"
              className="flex items-center justify-between rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs font-semibold text-text transition-colors hover:border-accent hover:text-accent"
            >
              <span>Browse real academic papers</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </aside>

        {/* Full-Screen Main Studio Canvas */}
        <main className="flex min-w-0 flex-1 flex-col justify-center px-4 py-8 sm:px-8 lg:px-14 lg:py-12">
          <div className="mx-auto w-full max-w-4xl space-y-8">
            <header className="space-y-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-accent-secondary/25 bg-accent-secondary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent-secondary">
                Full-Screen Research Studio
              </span>
              <h1 className="font-serif text-3xl font-bold tracking-tight text-text sm:text-5xl">
                Investigate any question with{" "}
                <span className="text-accent">5 AI agents</span>
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
                Choose a research mode, filter scope, and launch a full live
                pipeline across OpenAlex, Crossref, and arXiv—generating a
                grounded report, comparison table, and interactive Evidence Map.
              </p>
            </header>

            {/* Research Mode Selector */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {RESEARCH_MODES.map((mode) => {
                const active = selectedMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setSelectedMode(mode.id)}
                    className={`rounded-2xl border p-3.5 text-left transition-all ${
                      active
                        ? "border-accent bg-accent text-white shadow-md"
                        : "border-border bg-surface text-text hover:border-accent/60"
                    }`}
                  >
                    <p className="text-sm font-semibold">{mode.label}</p>
                    <p
                      className={`mt-1 text-[11px] leading-snug ${
                        active ? "text-white/85" : "text-text-muted"
                      }`}
                    >
                      {mode.hint}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Spacious Full-Width Composer */}
            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="rounded-3xl border-2 border-border bg-surface shadow-[0_20px_50px_-28px_rgba(26,23,21,0.22)] transition-all focus-within:border-accent focus-within:shadow-[0_24px_60px_-24px_rgba(29,78,216,0.25)]">
                <label htmlFor="studio-question" className="sr-only">
                  Research question
                </label>
                <textarea
                  id="studio-question"
                  rows={5}
                  value={question}
                  disabled={isSubmitting}
                  onKeyDown={handleTextareaKeyDown}
                  onChange={(e) => {
                    setQuestionOverride(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="Enter your research question or thesis topic..."
                  className="block w-full resize-y bg-transparent px-5 pt-5 pb-3 text-base leading-relaxed text-text placeholder:text-text-muted focus:outline-none disabled:opacity-60 sm:text-lg"
                />

                {/* Scope Control Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-elevated/80 px-5 py-3.5 rounded-b-[22px]">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Source toggles */}
                    {SOURCE_OPTIONS.map((src) => {
                      const on = sources.includes(src);
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() => toggleSource(src)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            on
                              ? "border-accent/40 bg-accent/10 text-accent"
                              : "border-border bg-white text-text-muted"
                          }`}
                        >
                          {on ? "✓ " : ""}
                          {src}
                        </button>
                      );
                    })}

                    <select
                      aria-label="Year range"
                      value={yearRange}
                      onChange={(e) => setYearRange(e.target.value)}
                      className="rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-medium text-text focus:border-accent focus:outline-none"
                    >
                      {YEAR_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Research depth"
                      value={depth}
                      onChange={(e) => setDepth(e.target.value)}
                      className="rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-medium text-text focus:border-accent focus:outline-none"
                    >
                      {DEPTH_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="hidden text-[11px] text-text-muted sm:inline">
                      Ctrl + Enter
                    </span>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-2 rounded-xl bg-accent-secondary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-accent-secondary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span>
                        {isSubmitting ? "Launching..." : "Start Research"}
                      </span>
                      <span aria-hidden="true">&rarr;</span>
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800"
                >
                  {error}
                </p>
              )}
              <p className="text-[11px] text-text-muted">
                Note: Live backend currently queries OpenAlex, Crossref, and
                arXiv with ~12 deduplicated papers per run; mode framing is
                applied directly to your investigation prompt.
              </p>
            </form>

            {/* 5-Agent Pipeline Visual */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {PIPELINE_AGENTS.map((agent, idx) => (
                <div
                  key={agent.name}
                  className="rounded-2xl border border-border bg-surface p-3 shadow-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent/10 font-mono text-[10px] font-bold text-accent">
                      {idx + 1}
                    </span>
                    <span className="text-xs font-semibold text-text">
                      {agent.name}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-text-muted">
                    {agent.role}
                  </p>
                </div>
              ))}
            </div>

            {/* Starter Suggestion Cards */}
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-text-muted">
                Try a curated research prompt
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {STARTER_CARDS.map((card) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => {
                      setQuestionOverride(card.question);
                      setError("");
                    }}
                    className="group rounded-2xl border border-border bg-surface p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-md"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-secondary">
                      {card.category}
                    </span>
                    <p className="mt-1 text-sm font-semibold text-text group-hover:text-accent">
                      {card.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-text-muted">
                      {card.question}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function CreateStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-sm text-text-muted">
          Loading Research Studio...
        </div>
      }
    >
      <CreateStudioContent />
    </Suspense>
  );
}
