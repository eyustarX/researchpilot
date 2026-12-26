"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startResearch } from "@/lib/api";

const DEMO_QUESTION =
  "How can machine learning improve road damage detection in developing countries?";
const SUGGESTED_QUESTIONS = [
  DEMO_QUESTION,
  "What are the most effective battery storage technologies for rural microgrids?",
  "How do urban tree canopies affect heat island temperatures in megacities?",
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

  // Entries are stored newest-first, so keeping the first occurrence preserves the most recent.
  for (const entry of entries) {
    const normalized = entry.question.trim().toLowerCase();
    if (!normalized || seenQuestions.has(normalized)) {
      continue;
    }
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

export default function Home() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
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
        // Ignore storage errors so navigation still works when storage is blocked.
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
        // Ignore storage errors so navigation still works when storage is blocked.
      }

      setLocalHistory(updatedHistory);
      setQuestion("");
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

  function handleSelectQuestion(selected: string) {
    setQuestion(selected);
    setError("");
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-background font-sans text-text md:flex-row">
      <aside className="max-h-[34dvh] w-full min-w-0 shrink-0 overflow-x-hidden overflow-y-auto border-b border-border bg-surface px-4 py-5 md:h-full md:max-h-none md:w-72 md:border-b-0 md:border-r md:p-6 lg:w-80">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
          Recent searches
        </h2>
        {history.length === 0 ? (
          <p className="mt-4 text-sm text-text-muted">
            No recent searches yet.
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {history.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/research/${encodeURIComponent(item.id)}`}
                  className="block w-full break-words rounded-xl border border-border bg-background px-3.5 py-2.5 text-left text-sm leading-snug text-text transition-colors hover:border-accent hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {item.question}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-8 md:px-10 md:py-12">
        <div className="m-auto w-full min-w-0 max-w-[640px] space-y-7">
          <header className="space-y-3 text-center">
            <div className="inline-flex items-center justify-center gap-3">
              <svg
                aria-hidden="true"
                viewBox="0 0 32 32"
                fill="none"
                className="h-8 w-8 shrink-0 sm:h-9 sm:w-9"
              >
                <circle
                  cx="16"
                  cy="16"
                  r="13"
                  stroke="var(--accent)"
                  strokeWidth="2"
                />
                <path
                  d="M21.5 10.5L18.2 18.2L10.5 21.5L13.8 13.8L21.5 10.5Z"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <circle cx="16" cy="16" r="1.75" fill="var(--accent)" />
              </svg>
              <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-4xl">
                ResearchPilot
              </h1>
            </div>
            <p className="text-sm text-text-muted sm:text-base">
              Turn any research question into a cited, evidence-backed report.
            </p>
          </header>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label htmlFor="research-question" className="sr-only">
              Research question
            </label>
            <div className="rounded-2xl border border-border bg-surface transition-colors focus-within:border-accent">
              <textarea
                id="research-question"
                name="question"
                rows={3}
                value={question}
                disabled={isSubmitting}
                onChange={(event) => {
                  setQuestion(event.target.value);
                  if (error) setError("");
                }}
                placeholder="Ask a research question..."
                className="block w-full resize-none bg-transparent px-4 pt-4 pb-2 text-sm leading-relaxed text-text placeholder:text-text-muted focus:outline-none disabled:opacity-60 sm:text-base"
              />
              <div className="flex items-center justify-end px-3 pb-3 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? "Starting research..." : "Start research"}
                </button>
              </div>
            </div>

            {error && (
              <p
                className="rounded-xl border border-accent bg-surface px-3.5 py-2 text-sm text-text"
                role="alert"
              >
                {error}
              </p>
            )}
          </form>

          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSelectQuestion(DEMO_QUESTION)}
              className="rounded-xl border border-border bg-transparent px-4 py-2 text-sm font-medium text-text transition-colors hover:border-accent hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              Use demo question
            </button>

            <div className="w-full space-y-2.5 text-center">
              <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
                Suggested questions
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                {SUGGESTED_QUESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSelectQuestion(suggestion)}
                    className="max-w-full break-words rounded-full border border-border bg-surface px-4 py-2 text-left text-xs leading-snug text-text-muted transition-colors hover:border-accent hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
