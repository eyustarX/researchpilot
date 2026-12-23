"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const DEMO_QUESTION =
  "How can machine learning improve road damage detection in developing countries?";
const HISTORY_STORAGE_KEY = "researchpilot-history";

export default function Home() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) {
      setError("Please enter a research question.");
      return;
    }

    setError("");

    // Fake session ID for now; replace with the real backend response later.
    const sessionId = "demo-123";

    let existingHistory: Array<{ id: string; question: string }> = [];
    try {
      const rawHistory = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (rawHistory) {
        const parsed: unknown = JSON.parse(rawHistory);
        if (Array.isArray(parsed)) {
          existingHistory = parsed;
        }
      }
    } catch {
      existingHistory = [];
    }

    const updatedHistory = [
      { id: sessionId, question: trimmedQuestion },
      ...existingHistory,
    ].slice(0, 10);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updatedHistory));

    router.push(`/research/${sessionId}`);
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
          Enter a research question to get started.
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
              onChange={(event) => {
                setQuestion(event.target.value);
                if (error) setError("");
              }}
              placeholder="Ask a research question..."
              className="mt-2 w-full resize-y rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400"
            />
            {error && (
              <p className="mt-2 text-sm text-red-600 dark:text-red-400" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-500/40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              Submit
            </button>
            <button
              type="button"
              onClick={handleUseDemoQuestion}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Use demo question
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
