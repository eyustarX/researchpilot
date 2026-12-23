"use client";

import { Suspense, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { mockResearchReport } from "@/lib/mockResearch";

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

function ResearchReportContent() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id ?? mockResearchReport.session_id;

  // Using mock report data until GET /api/research/{id}/report is connected.
  const report = mockResearchReport;
  const storedQuestion = useSyncExternalStore(
    subscribeNoop,
    () => readStoredQuestion(sessionId),
    () => null
  );
  const displayTitle = storedQuestion ?? report.title;
  const displayQuestion = storedQuestion ?? report.question;

  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="w-full max-w-2xl space-y-8 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <Link
            href="/"
            className="text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            &larr; New question
          </Link>
        </div>

        {report.status !== "completed" ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-semibold tracking-tight">
              Report is still being prepared
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Please check back once the research session has completed.
            </p>
            <Link
              href="/"
              className="inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-500/40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              New question
            </Link>
          </div>
        ) : (
          <>
            <header className="space-y-2 border-b border-zinc-200 pb-6 dark:border-zinc-800">
              <h1 className="text-2xl font-semibold tracking-tight">
                {displayTitle}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {displayQuestion}
              </p>
            </header>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold tracking-tight">
                Executive summary
              </h2>
              <p className="text-sm leading-6 text-zinc-700 dark:text-zinc-300">
                {report.executive_summary}
              </p>
            </section>

            <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
              <h2 className="text-lg font-semibold tracking-tight">Claims</h2>
              <ul className="space-y-3">
                {report.claims.map((claim) => (
                  <li
                    key={claim.claim_id}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <p className="font-medium text-zinc-900 dark:text-zinc-100">
                      {claim.statement}
                    </p>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Confidence: {claim.confidence}
                    </p>
                    {claim.citations.length > 0 && (
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        Citations:{" "}
                        {claim.citations
                          .map((citation) => `${citation.paper_id} (${citation.stance})`)
                          .join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
              <h2 className="text-lg font-semibold tracking-tight">
                Contradictions
              </h2>
              <ul className="space-y-3">
                {report.contradictions.map((contradiction, index) => (
                  <li
                    key={`${contradiction.topic}-${index}`}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <p className="font-medium text-zinc-900 dark:text-zinc-100">
                      {contradiction.topic}
                    </p>
                    <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                      {contradiction.summary}
                    </p>
                    {contradiction.paper_ids.length > 0 && (
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        Papers: {contradiction.paper_ids.join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
              <h2 className="text-lg font-semibold tracking-tight">
                Research gaps
              </h2>
              <ul className="list-disc space-y-2 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
                {report.research_gaps.map((gap, index) => (
                  <li key={index}>{gap}</li>
                ))}
              </ul>
            </section>

            <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
              <h2 className="text-lg font-semibold tracking-tight">
                References
              </h2>
              <ul className="space-y-3">
                {report.references.map((reference) => (
                  <li
                    key={reference.paper_id}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    {reference.url ? (
                      <a
                        href={reference.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-zinc-900 underline decoration-zinc-400 underline-offset-2 transition-colors hover:text-zinc-600 dark:text-zinc-100 dark:decoration-zinc-600 dark:hover:text-zinc-300"
                      >
                        {reference.title}
                      </a>
                    ) : (
                      <p className="font-medium text-zinc-900 dark:text-zinc-100">
                        {reference.title}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {reference.authors.join(", ")} ({reference.year}) &middot;{" "}
                      {reference.venue}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default function ResearchReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <main className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Loading report...
            </p>
          </main>
        </div>
      }
    >
      <ResearchReportContent />
    </Suspense>
  );
}
