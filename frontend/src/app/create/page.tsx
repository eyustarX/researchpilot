"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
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

const QUICK_PROMPTS = [
  {
    label: "Road damage ML",
    question:
      "How can machine learning improve road damage detection in developing countries?",
  },
  {
    label: "Solar microgrids",
    question:
      "What are the most effective battery storage technologies for rural solar microgrids?",
  },
  {
    label: "Urban heat islands",
    question:
      "How do urban tree canopies affect heat island temperatures in megacities?",
  },
  {
    label: "AI clinical triage",
    question:
      "How reliable are large language models for emergency clinical triage decision support?",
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
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [questionOverride, setQuestionOverride] = useState<string | null>(null);
  const question = questionOverride ?? prefilled;
  const [sidebarOpen, setSidebarOpen] = useState(true);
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
        const res = await fetchResearchLibrary({ limit: 20 });
        if (!cancelled && Array.isArray(res.items)) {
          setLiveItems(res.items);
        }
      } catch {
        // Keep local history available while backend wakes.
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-resize composer softly like ChatGPT / Gemini.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [question]);

  async function submitQuestion(textOverride?: string) {
    const trimmed = (textOverride ?? question).trim();
    if (trimmed.length < 5) {
      setError("Enter a research question (at least 5 characters).");
      return;
    }

    setError("");
    setIsSubmitting(true);

    try {
      const accepted = await startResearch(trimmed);
      const sessionId = accepted.session_id;

      try {
        localStorage.setItem(`${SESSION_STORAGE_PREFIX}${sessionId}`, trimmed);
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
        15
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
      setError(
        err instanceof Error
          ? err.message
          : "Unable to start research. Please try again."
      );
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitQuestion();
    }
  }

  const recentItems =
    liveItems.length > 0
      ? liveItems.map((item) => ({
          id: item.session_id,
          href: `/research/${encodeURIComponent(item.session_id)}/report`,
          label: item.title || item.question,
        }))
      : history.map((entry) => ({
          id: entry.id,
          href: `/research/${encodeURIComponent(entry.id)}`,
          label: entry.question,
        }));

  const canSend = question.trim().length >= 5 && !isSubmitting;

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-background font-sans text-text">
      <Navbar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Clean Gemini/ChatGPT-style collapsible sidebar */}
        <aside
          className={`${
            sidebarOpen ? "w-64 lg:w-72" : "w-0"
          } hidden shrink-0 flex-col overflow-hidden border-r border-border/80 bg-surface-elevated transition-all duration-200 md:flex`}
        >
          <div className="flex h-full w-64 flex-col p-3.5 lg:w-72">
            <button
              type="button"
              onClick={() => {
                setQuestionOverride("");
                setError("");
                textareaRef.current?.focus();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-text shadow-xs transition-colors hover:border-accent hover:text-accent"
            >
              <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0">
                <path
                  d="M10 4v12M4 10h12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span>New research</span>
            </button>

            <div className="mt-6 flex-1 overflow-y-auto pr-1">
              <p className="px-2.5 text-[11px] font-semibold text-text-muted">
                Recent
              </p>
              {recentItems.length === 0 ? (
                <p className="mt-2 px-2.5 text-xs text-text-muted/80">
                  No past sessions yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-0.5">
                  {recentItems.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        className="block truncate rounded-lg px-2.5 py-2 text-sm text-text/85 transition-colors hover:bg-background hover:text-text"
                        title={item.label}
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-border/70 pt-3">
              <Link
                href="/explore"
                className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-text-muted transition-colors hover:bg-background hover:text-text"
              >
                <span>Open paper library</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </div>
        </aside>

        {/* Full-screen open centered canvas */}
        <main className="relative flex min-w-0 flex-1 flex-col bg-background">
          {/* Tiny sidebar toggle */}
          <button
            type="button"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
            className="absolute top-4 left-4 hidden h-9 w-9 items-center justify-center rounded-lg border border-transparent text-text-muted transition-colors hover:border-border hover:bg-surface hover:text-text md:flex"
          >
            <svg viewBox="0 0 20 20" fill="none" className="h-4.5 w-4.5">
              <rect
                x="2.5"
                y="3.5"
                width="15"
                height="13"
                rx="2.5"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path d="M7.5 3.5v13" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>

          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 pb-12 sm:px-6">
            {/* Calm centered greeting */}
            <div className="mb-8 flex flex-col items-center gap-4 text-center">
              <BrandLogo size={48} showWordmark={false} />
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-text sm:text-4xl">
                What do you want to{" "}
                <span className="text-accent">research</span>?
              </h1>
            </div>

            {/* Single sleek floating composer */}
            <form onSubmit={handleFormSubmit} className="w-full space-y-3">
              <div className="rounded-[28px] border border-border bg-surface p-2 shadow-[0_14px_40px_-22px_rgba(26,23,21,0.22)] transition-all focus-within:border-accent/60 focus-within:shadow-[0_18px_48px_-20px_rgba(29,78,216,0.22)]">
                <label htmlFor="research-input" className="sr-only">
                  Ask a research question
                </label>
                <textarea
                  ref={textareaRef}
                  id="research-input"
                  rows={1}
                  value={question}
                  disabled={isSubmitting}
                  onKeyDown={handleKeyDown}
                  onChange={(e) => {
                    setQuestionOverride(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="Ask any research question…"
                  className="block max-h-[220px] w-full resize-none bg-transparent px-4 pt-3 pb-2 text-base leading-relaxed text-text placeholder:text-text-muted focus:outline-none disabled:opacity-60"
                />

                <div className="flex items-center justify-between px-2 pb-1 pt-1">
                  <span className="px-2 text-xs text-text-muted">
                    OpenAlex · Crossref · arXiv
                  </span>
                  <button
                    type="submit"
                    disabled={!canSend}
                    aria-label="Start research"
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition-all ${
                      canSend
                        ? "bg-accent-secondary text-white shadow-sm hover:scale-105 hover:bg-accent-gold"
                        : "bg-border/70 text-text-muted cursor-not-allowed"
                    }`}
                  >
                    {isSubmitting ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    ) : (
                      <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                        <path
                          d="M10 15.5V4.5M10 4.5L5.5 9M10 4.5L14.5 9"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="px-4 text-center text-xs font-medium text-red-700"
                >
                  {error}
                </p>
              )}
            </form>

            {/* Minimal quiet suggestion chips */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {QUICK_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setQuestionOverride(item.question);
                    setError("");
                    textareaRef.current?.focus();
                  }}
                  className="rounded-full border border-border bg-surface/90 px-3.5 py-1.5 text-xs font-medium text-text-muted transition-colors hover:border-accent hover:text-text disabled:opacity-50"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <p className="mt-8 text-center text-[11px] text-text-muted/80">
              Press <span className="font-medium text-text-muted">Enter</span>{" "}
              to generate a cited report &amp; Evidence Map ·{" "}
              <span className="font-medium text-text-muted">Shift + Enter</span>{" "}
              for a new line
            </p>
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
          Loading…
        </div>
      }
    >
      <CreateStudioContent />
    </Suspense>
  );
}
