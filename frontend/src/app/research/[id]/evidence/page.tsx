"use client";

import { Suspense, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  mockEvidenceMap,
  type CitationStance,
  type EvidenceMapClaimNode,
  type EvidenceMapPaperNode,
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

const STANCE_STYLES: Record<CitationStance, string> = {
  supports:
    "border-green-200 bg-green-100 text-green-800 dark:border-green-900/60 dark:bg-green-950/60 dark:text-green-300",
  contradicts:
    "border-red-200 bg-red-100 text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300",
  contextual:
    "border-zinc-300 bg-zinc-200 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

const CONFIDENCE_STYLES: Record<EvidenceMapClaimNode["confidence"], string> = {
  high: "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300",
  moderate:
    "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  low: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300",
};

function EvidenceMapPageContent() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id ?? "demo-123";
  const reportHref = `/research/${encodeURIComponent(sessionId)}/report`;

  const storedQuestion = useSyncExternalStore(
    subscribeNoop,
    () => readStoredQuestion(sessionId),
    () => null
  );

  // Using mock Evidence Map data until wired to GET /api/research/{id}/evidence-map.
  const { nodes, edges } = mockEvidenceMap;

  const claims = nodes.filter(
    (node): node is EvidenceMapClaimNode => node.type === "claim"
  );
  const papersByNodeId = new Map<string, EvidenceMapPaperNode>();
  nodes.forEach((node) => {
    if (node.type === "paper") {
      papersByNodeId.set(node.id, node);
    }
  });

  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-10 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="w-full max-w-4xl space-y-6 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <Link
            href={reportHref}
            className="text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            &larr; Back to report
          </Link>
        </div>

        <header className="space-y-2 border-b border-zinc-200 pb-6 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Evidence map
            </h1>
            <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              Mock data
            </span>
          </div>
          {storedQuestion && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {storedQuestion}
            </p>
          )}
        </header>

        {claims.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No claims available in the evidence map.
          </p>
        ) : (
          <ul className="space-y-6">
            {claims.map((claim) => {
              const linkedEdges = edges.filter(
                (edge) => edge.source === claim.id
              );

              return (
                <li
                  key={claim.id}
                  className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="flex-1 text-sm font-medium leading-6 text-zinc-900 dark:text-zinc-100">
                      {claim.label}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${CONFIDENCE_STYLES[claim.confidence]}`}
                    >
                      Confidence: {claim.confidence}
                    </span>
                  </div>

                  {linkedEdges.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      No linked papers.
                    </p>
                  ) : (
                    <ul className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                      {linkedEdges.map((edge) => {
                        const paper = papersByNodeId.get(edge.target);
                        if (!paper) return null;

                        return (
                          <li
                            key={edge.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              {paper.url ? (
                                <a
                                  href={paper.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-zinc-900 underline decoration-zinc-400 underline-offset-2 transition-colors hover:text-zinc-600 dark:text-zinc-100 dark:decoration-zinc-600 dark:hover:text-zinc-300"
                                >
                                  {paper.ref_number
                                    ? `[${paper.ref_number}] `
                                    : ""}
                                  {paper.label}
                                </a>
                              ) : (
                                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                                  {paper.ref_number
                                    ? `[${paper.ref_number}] `
                                    : ""}
                                  {paper.label}
                                </p>
                              )}
                              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                                {paper.authors.join(", ")}
                                {paper.year ? ` (${paper.year})` : ""}
                                {paper.venue ? ` · ${paper.venue}` : ""}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${STANCE_STYLES[edge.stance]}`}
                            >
                              {edge.stance}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}

export default function EvidenceMapPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <main className="w-full max-w-4xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Loading evidence map...
            </p>
          </main>
        </div>
      }
    >
      <EvidenceMapPageContent />
    </Suspense>
  );
}
