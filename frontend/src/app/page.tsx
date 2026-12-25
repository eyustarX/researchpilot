"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startResearch } from "@/lib/api";

const DEMO_QUESTION =
  "How can machine learning improve road damage detection in developing countries?";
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

function parseHistory(rawHistory: string): HistoryEntry[] {
  if (!rawHistory) return [];
  try {
    const parsed: unknown = JSON.parse(rawHistory);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryEntry =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Record<string, unknown>).id === "string" &&
        typeof (item as Record<string, unknown>).question === "string"
    );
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
    () => localHistory ?? parseHistory(rawHistory),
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

      const existingHistory = readHistoryFromStorage().filter(
        (entry) => entry.id !== sessionId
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

  function handleUseDemoQuestion() {
    setQuestion(DEMO_QUESTION);
    setError("");
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-2xl font-semibold tracking-tight">ResearchPilot</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Enter a research question to search academic literature, extract
          evidence, detect contradictions, and generate a cited report with an
          interactive Evidence Map.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="research-question"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Research question
            </label>
            <textarea
              id="research-question"
              name="question"
              rows={4}
              value={question}
              disabled={isSubmitting}
              onChange={(event) => {
                setQuestion(event.target.value);
                if (error) setError("");
              }}
              placeholder="Ask a research question..."
              className="mt-2 w-full resize-y rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-500/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400"
            />
            {error && (
              <p
                className="mt-2 text-sm text-red-600 dark:text-red-400"
                role="alert"
              >
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-500/40 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {isSubmitting ? "Starting research..." : "Start research"}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleUseDemoQuestion}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Use demo question
            </button>
          </div>
        </form>

        <section className="mt-8 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <h2 className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Recent searches
          </h2>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
              No recent searches yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {history.map((item, index) => (
                <li key={`${item.id}-${index}`}>
                  <Link
                    href={`/research/${encodeURIComponent(item.id)}`}
                    className="block w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-left text-sm text-zinc-800 transition-colors hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    {item.question}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
