"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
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

  const statusBadgeClass =
    statusData?.status === "completed"
      ? "border-accent bg-accent/15 text-accent-hover"
      : statusData?.status === "running"
      ? "border-accent/60 bg-accent/10 text-accent"
      : "border-border bg-background text-text-muted";

  return (
    <div className="rp-grid-bg flex min-h-screen w-full flex-col bg-background font-sans text-text">
      <Navbar />
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:py-14">
      <main className="w-full min-w-0 max-w-2xl rounded-3xl border border-border bg-surface p-6 shadow-[0_24px_60px_-28px_rgba(26,23,21,0.2)] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-text">
              Research progress
            </h1>
            {USE_MOCK && (
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-text-muted">
                Mock data
              </span>
            )}
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-medium ${statusBadgeClass}`}
          >
            {statusData ? STATUS_LABELS[statusData.status] : "Loading..."}
          </span>
        </div>

        <div className="mt-6 space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Question
          </p>
          <p className="break-words text-base font-medium leading-relaxed text-text">
            {displayedQuestion}
          </p>
        </div>

        <div className="mt-6 space-y-2">
          <p className="text-sm text-text-muted">
            Current step:{" "}
            <span className="font-medium text-text">
              {STEP_LABELS[currentStep]}
            </span>
          </p>
          <div className="flex items-center gap-3">
            <div
              className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-background"
              role="progressbar"
              aria-valuenow={clampedProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Research progress"
            >
              <div
                className="h-full rounded-full bg-accent transition-all duration-500"
                style={{ width: `${clampedProgress}%` }}
              />
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-text">
              {clampedProgress}%
            </span>
          </div>
        </div>

        <ol className="mt-6 space-y-2.5">
          {STEP_ORDER.map((step, idx) => {
            const done = idx < currentIdx || statusData?.status === "completed";
            const active =
              idx === currentIdx &&
              statusData?.status !== "completed" &&
              statusData?.status !== "failed";

            return (
              <li
                key={step}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                  done
                    ? "border-accent/40 bg-accent/10 text-text"
                    : active
                    ? "border-accent bg-accent/10 text-accent-hover"
                    : "border-border bg-background/60 text-text-muted"
                }`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                  {done ? (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="none"
                      className="h-5 w-5 text-accent"
                    >
                      <path
                        d="M5 10.5L8.5 14L15 6.5"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : active ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                  ) : (
                    <span className="h-2.5 w-2.5 rounded-full border border-border" />
                  )}
                </span>
                <span className="min-w-0 flex-1 break-words font-medium">
                  {STEP_LABELS[step]}
                </span>
                <span className="shrink-0 text-xs">
                  {done ? "Done" : active ? "Running" : "Waiting"}
                </span>
              </li>
            );
          })}
        </ol>

        {fetchError && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {fetchError}
          </div>
        )}

        {statusData?.status === "failed" && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {statusData.error_message ??
              "Something went wrong while running this research session."}
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-3">
          {statusData?.status === "completed" && (
            <Link
              href={`/research/${encodeURIComponent(sessionId)}/report`}
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
            >
              View report &amp; Evidence Map
            </Link>
          )}
          <Link
            href="/create"
            className="rounded-xl border border-border bg-surface-elevated px-5 py-2.5 text-sm font-semibold text-text transition-colors hover:border-accent hover:text-accent focus:outline-none focus:ring-2 focus:ring-accent"
          >
            New question
          </Link>
        </div>
      </main>
      </div>
    </div>
  );
}

export default function ResearchProgressPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full w-full flex-1 items-center justify-center overflow-x-hidden bg-background px-4 py-8 font-sans text-text sm:py-12">
          <main className="w-full min-w-0 max-w-[680px] rounded-2xl border border-border bg-surface p-5 sm:p-8">
            <p className="text-sm text-text-muted">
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
