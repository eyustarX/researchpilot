"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  mockResearchStatus,
  type ResearchSessionStatus,
  type ResearchStatusResponse,
  type ResearchStep,
} from "@/lib/mockResearch";

const SESSION_STORAGE_PREFIX = "researchpilot-session-";

const subscribeNoop = () => () => {};

function readStoredQuestion(sessionId: string): string | null {
  try {
    const value = localStorage.getItem(`${SESSION_STORAGE_PREFIX}${sessionId}`);
    return value && value.trim() ? value : null;
  } catch {
    return null;
  }
}

const STEP_LABELS: Record<ResearchStep, string> = {
  planner: "Planning research",
  literature: "Searching literature",
  evidence: "Extracting evidence",
  reviewer: "Reviewing claims and contradictions",
  reporter: "Writing report",
  done: "Done",
};

const STEP_SEQUENCE: Array<{ step: ResearchStep; progress: number }> = [
  { step: "planner", progress: 15 },
  { step: "literature", progress: 35 },
  { step: "evidence", progress: 60 },
  { step: "reviewer", progress: 80 },
  { step: "reporter", progress: 95 },
  { step: "done", progress: 100 },
];

const STATUS_LABELS: Record<ResearchSessionStatus, string> = {
  queued: "Queued",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
};

function getNextMockStatus(
  current: ResearchStatusResponse
): ResearchStatusResponse {
  const currentIndex = STEP_SEQUENCE.findIndex(
    (item) => item.step === current.current_step
  );
  const nextIndex = currentIndex + 1;

  if (currentIndex === -1 || nextIndex >= STEP_SEQUENCE.length) {
    return {
      ...current,
      status: "completed",
      current_step: "done",
      progress: 100,
    };
  }

  const next = STEP_SEQUENCE[nextIndex];
  return {
    ...current,
    status: next.step === "done" ? "completed" : "running",
    current_step: next.step,
    progress: next.progress,
  };
}

function ResearchProgressContent() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id ?? mockResearchStatus.session_id;

  const [statusData, setStatusData] = useState<ResearchStatusResponse>(() => ({
    ...mockResearchStatus,
    session_id: sessionId,
  }));

  const storedQuestion = useSyncExternalStore(
    subscribeNoop,
    () => readStoredQuestion(sessionId),
    () => null
  );
  const displayedQuestion = storedQuestion ?? statusData.question;

  const isTerminal =
    statusData.status === "completed" || statusData.status === "failed";

  useEffect(() => {
    if (isTerminal) {
      return;
    }

    // Simulated polling using mock data; replace with GET /api/research/{id}/status later.
    const intervalId = setInterval(() => {
      setStatusData((previous) => {
        if (previous.status === "completed" || previous.status === "failed") {
          return previous;
        }
        return getNextMockStatus(previous);
      });
    }, 3000);

    return () => clearInterval(intervalId);
  }, [isTerminal]);

  const clampedProgress = Math.min(100, Math.max(0, statusData.progress));

  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Research progress
          </h1>
          <span className="rounded-full border border-zinc-300 bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            {STATUS_LABELS[statusData.status]}
          </span>
        </div>

        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
          Question
        </p>
        <p className="mt-1 text-base font-medium text-zinc-900 dark:text-zinc-100">
          {displayedQuestion}
        </p>

        <div className="mt-6 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-600 dark:text-zinc-400">
              Current step:{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {STEP_LABELS[statusData.current_step]}
              </span>
            </span>
            <span className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
              {clampedProgress}%
            </span>
          </div>

          <div
            className="h-3 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
            role="progressbar"
            aria-valuenow={clampedProgress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Research progress"
          >
            <div
              className="h-full rounded-full bg-zinc-900 transition-all duration-500 dark:bg-zinc-100"
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        </div>

        {statusData.status === "failed" && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            {statusData.error_message ??
              "Something went wrong while running this research session."}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {statusData.status === "completed" && (
            <Link
              href={`/research/${encodeURIComponent(sessionId)}/report`}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-500/40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              View report
            </Link>
          )}
          <Link
            href="/"
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            New question
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function ResearchProgressPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <main className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Loading research progress...
            </p>
          </main>
        </div>
      }
    >
      <ResearchProgressContent />
    </Suspense>
  );
}
