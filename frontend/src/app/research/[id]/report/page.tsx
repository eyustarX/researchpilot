"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import EvidenceMap from "@/components/EvidenceMap";
import {
  ApiError,
  USE_MOCK,
  fetchEvidenceMap,
  fetchResearchReport,
  type EvidenceMapResponse,
  type ReportReference,
  type ResearchReportResponse,
} from "@/lib/api";

function getRefNumber(ref: ReportReference, fallbackIndex: number): number {
  return ref.number ?? ref.ref_number ?? fallbackIndex + 1;
}

function buildFallbackMarkdown(report: ResearchReportResponse): string {
  const lines: string[] = [
    `# ${report.title || report.question}`,
    "",
    "## Executive Summary",
    report.executive_summary || "",
    "",
    "## Key Findings & Claims",
    ...report.claims.map(
      (claim) => `- **[${claim.confidence.toUpperCase()}]** ${claim.statement}`
    ),
    "",
    "## Contradictions",
    ...report.contradictions.map(
      (item) => `- **${item.topic}:** ${item.summary}`
    ),
    "",
    "## Research Gaps",
    ...report.research_gaps.map((gap) => `- ${gap}`),
    "",
    "## References",
    ...report.references.map((ref, idx) => {
      const num = getRefNumber(ref, idx);
      const urlPart = ref.url ? ` (${ref.url})` : "";
      return `${num}. **${ref.title}** — ${ref.authors.join(", ")}${
        ref.year ? ` (${ref.year})` : ""
      }${urlPart}`;
    }),
  ];
  return lines.join("\n").trim() + "\n";
}

function ResearchReportContent() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id ?? "";

  const [report, setReport] = useState<ResearchReportResponse | null>(null);
  const [evidenceMap, setEvidenceMap] = useState<EvidenceMapResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notReady: boolean } | null>(
    null
  );

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [reportData, mapData] = await Promise.all([
          fetchResearchReport(sessionId),
          fetchEvidenceMap(sessionId).catch(() => ({ nodes: [], edges: [] })),
        ]);
        if (cancelled) return;
        setReport(reportData);
        setEvidenceMap(mapData);
      } catch (err) {
        if (cancelled) return;
        const notReady = err instanceof ApiError && err.status === 409;
        const message =
          err instanceof Error
            ? err.message
            : "Unable to load research report.";
        setError({ message, notReady });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  function handleDownloadMarkdown() {
    if (!report) return;
    const content = report.markdown || buildFallbackMarkdown(report);
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `researchpilot-${sessionId.slice(0, 8)}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <main className="w-full max-w-4xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Loading report and Evidence Map...
          </p>
        </main>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <main className="w-full max-w-2xl space-y-4 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-2xl font-semibold tracking-tight">
            {error?.notReady
              ? "Report is still being prepared"
              : "Report unavailable"}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {error?.message ?? "No report was found for this session."}
          </p>
          <div className="flex flex-wrap gap-3">
            {error?.notReady && (
              <Link
                href={`/research/${encodeURIComponent(sessionId)}`}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
              >
                View progress
              </Link>
            )}
            <Link
              href="/"
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              New question
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const refNumByPaperId = new Map<string, number>();
  report.references.forEach((ref, idx) => {
    refNumByPaperId.set(ref.paper_id, getRefNumber(ref, idx));
  });

  const methodologyComparisons = report.methodology_comparisons ?? [];

  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-10 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 print:bg-white print:p-0">
      <main className="w-full max-w-4xl space-y-8 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              &larr; New question
            </Link>
            <Link
              href={`/research/${encodeURIComponent(sessionId)}`}
              className="text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              Progress
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Download Markdown
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              Print / Save PDF
            </button>
          </div>
        </div>

        <header className="space-y-2 border-b border-zinc-200 pb-6 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {report.title || report.question}
            </h1>
            {USE_MOCK && (
              <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                Mock data
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {report.question}
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold tracking-tight">
            Executive summary
          </h2>
          <p className="text-sm leading-6 text-zinc-700 dark:text-zinc-300">
            {report.executive_summary || "No executive summary generated."}
          </p>
        </section>

        <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <h2 className="text-lg font-semibold tracking-tight">
            Key findings &amp; verified claims
          </h2>
          {report.claims.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No grounded claims were produced.
            </p>
          ) : (
            <ul className="space-y-3">
              {report.claims.map((claim) => (
                <li
                  key={claim.claim_id}
                  className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    {claim.statement}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <span className="rounded bg-zinc-200/70 px-2 py-0.5 font-medium capitalize text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                      Confidence: {claim.confidence}
                    </span>
                    {claim.citations.map((cit, idx) => {
                      const refNum =
                        cit.ref_number ?? refNumByPaperId.get(cit.paper_id);
                      return (
                        <a
                          key={`${claim.claim_id}-${cit.paper_id}-${idx}`}
                          href={refNum ? `#ref-${refNum}` : "#references"}
                          className="rounded border border-zinc-300 bg-white px-2 py-0.5 hover:border-blue-500 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:text-blue-300"
                        >
                          {refNum ? `[${refNum}]` : cit.paper_id} ({cit.stance})
                        </a>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <h2 className="text-lg font-semibold tracking-tight">
            Interactive evidence map
          </h2>
          {evidenceMap ? (
            <EvidenceMap data={evidenceMap} />
          ) : (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Evidence Map is unavailable.
            </p>
          )}
        </section>

        {methodologyComparisons.length > 0 && (
          <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
            <h2 className="text-lg font-semibold tracking-tight">
              Methodology &amp; dataset comparison
            </h2>
            <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Ref</th>
                    <th className="px-3 py-2 font-semibold">Methodology</th>
                    <th className="px-3 py-2 font-semibold">Datasets</th>
                    <th className="px-3 py-2 font-semibold">Limitations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {methodologyComparisons.map((item) => (
                    <tr key={item.paper_id} className="align-top">
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                        {item.ref_number ? (
                          <a
                            href={`#ref-${item.ref_number}`}
                            className="text-blue-700 underline underline-offset-2 dark:text-blue-400"
                          >
                            [{item.ref_number}]
                          </a>
                        ) : (
                          item.paper_id
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300">
                        {item.methodology}
                      </td>
                      <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300">
                        {item.datasets.length > 0
                          ? item.datasets.join(", ")
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300">
                        {item.limitations.length > 0
                          ? item.limitations.join("; ")
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <h2 className="text-lg font-semibold tracking-tight">
            Contradictions
          </h2>
          {report.contradictions.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No major contradictions detected across retrieved studies.
            </p>
          ) : (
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
                      Sources:{" "}
                      {contradiction.paper_ids
                        .map((pid) => {
                          const num = refNumByPaperId.get(pid);
                          return num ? `[${num}]` : pid;
                        })
                        .join(", ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <h2 className="text-lg font-semibold tracking-tight">
            Research gaps
          </h2>
          {report.research_gaps.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No specific research gaps recorded.
            </p>
          ) : (
            <ul className="list-disc space-y-2 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
              {report.research_gaps.map((gap, index) => (
                <li key={index}>{gap}</li>
              ))}
            </ul>
          )}
        </section>

        <section
          id="references"
          className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800"
        >
          <h2 className="text-lg font-semibold tracking-tight">References</h2>
          {report.references.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No references cited.
            </p>
          ) : (
            <ul className="space-y-3">
              {report.references.map((reference, index) => {
                const refNum = getRefNumber(reference, index);
                return (
                  <li
                    key={reference.paper_id}
                    id={`ref-${refNum}`}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <div className="flex items-start gap-2">
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        [{refNum}]
                      </span>
                      <div className="space-y-1">
                        {!USE_MOCK && reference.url ? (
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
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          {reference.authors.join(", ")}
                          {reference.year ? ` (${reference.year})` : ""}
                          {reference.venue ? ` · ${reference.venue}` : ""}
                          {reference.doi ? ` · DOI: ${reference.doi}` : ""}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

export default function ResearchReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <main className="w-full max-w-4xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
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
