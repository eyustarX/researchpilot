"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  USE_MOCK,
  fetchResearchStatus,
  type ResearchSessionStatus,
  type ResearchStatusResponse,
  type ResearchStep,
} from "@/lib/api";

const SESSION_STORAGE_PREFIX = "researchpilot-session-";
const POLL_INTERVAL_MS = 2500;
const subscribeNoop = () => () => {};

function readStoredQuestion(sessionId: string): string {
  if (!sessionId) return "";
  try {
    return localStorage.getItem(`${SESSION_STORAGE_PREFIX}${sessionId}`) ?? "";
  } catch {
    return "";
  }
}

const STEP_ORDER: ResearchStep[] = [
  "planner",
  "literature",
  "evidence",
  "reviewer",
  "reporter",
];

const STEP_LABELS: Record<ResearchStep, string> = {
  planner: "Research Planner",
  literature: "Literature Agent",
  evidence: "Evidence Agent",
  reviewer: "Critical Reviewer",
  reporter: "Report Compiler",
  done: "Done",
};

const STATUS_LABELS: Record<ResearchSessionStatus, string> = {
  queued: "Queued",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
};

function ResearchProgressContent() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id ?? "";

  const [statusData, setStatusData] = useState<ResearchStatusResponse | null>(
    null
  );
  const fallbackQuestion = useSyncExternalStore(
    subscribeNoop,
    () => readStoredQuestion(sessionId),
    () => ""
  );
  const [fetchError, setFetchError] = useState<string>("");

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const data = await fetchResearchStatus(sessionId);
        if (cancelled) return;
        setStatusData(data);
        setFetchError("");

        if (data.status === "queued" || data.status === "running") {
          timeoutId = setTimeout(poll, POLL_INTERVAL_MS);
        }
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : "Unable to reach the ResearchPilot API.";
        setFetchError(message);
        timeoutId = setTimeout(poll, POLL_INTERVAL_MS * 2);
      }
    }

    poll();

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [sessionId]);

  const displayedQuestion =
    statusData?.question || fallbackQuestion || "Loading research question...";
  const clampedProgress = Math.min(
    100,
    Math.max(0, statusData?.progress ?? 0)
  );
  const currentStep = statusData?.current_step ?? "planner";
  const currentIdx =
    currentStep === "done"
      ? STEP_ORDER.length
      : STEP_ORDER.indexOf(currentStep);

  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Research progress
            </h1>
            {USE_MOCK && (
              <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                Mock data
              </span>
            )}
          </div>
          <span className="rounded-full border border-zinc-300 bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            {statusData ? STATUS_LABELS[statusData.status] : "Loading..."}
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
                {STEP_LABELS[currentStep]}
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
              className="h-full rounded-full bg-blue-600 transition-all duration-500"
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        </div>

        <ol className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-5">
          {STEP_ORDER.map((step, idx) => {
            const done = idx < currentIdx || statusData?.status === "completed";
            const active =
              idx === currentIdx &&
              statusData?.status !== "completed" &&
              statusData?.status !== "failed";
            return (
              <li
                key={step}
                className={`rounded-lg border px-2.5 py-2 text-center text-xs font-medium ${
                  done
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : active
                    ? "border-blue-400 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                    : "border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                }`}
              >
                {STEP_LABELS[step]}
              </li>
            );
          })}
        </ol>

        {fetchError && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
          >
            {fetchError}
          </div>
        )}

        {statusData?.status === "failed" && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            {statusData.error_message ??
              "Something went wrong while running this research session."}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {statusData?.status === "completed" && (
            <Link
              href={`/research/${encodeURIComponent(sessionId)}/report`}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-500/40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              View report &amp; Evidence Map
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
