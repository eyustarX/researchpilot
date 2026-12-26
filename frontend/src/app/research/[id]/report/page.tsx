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
      <div className="flex min-h-full w-full flex-1 items-center justify-center overflow-x-hidden bg-background px-4 py-8 font-sans text-text sm:py-12">
        <main className="w-full min-w-0 max-w-[680px] rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <p className="text-sm text-text-muted">
            Loading report and Evidence Map...
          </p>
        </main>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex min-h-full w-full flex-1 items-center justify-center overflow-x-hidden bg-background px-4 py-8 font-sans text-text sm:py-12">
        <main className="w-full min-w-0 max-w-[680px] space-y-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-text">
            {error?.notReady
              ? "Report is still being prepared"
              : "Report unavailable"}
          </h1>
          <p className="text-sm text-text-muted">
            {error?.message ?? "No report was found for this session."}
          </p>
          <div className="flex flex-wrap gap-3">
            {error?.notReady && (
              <Link
                href={`/research/${encodeURIComponent(sessionId)}`}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
              >
                View progress
              </Link>
            )}
            <Link
              href="/"
              className="rounded-xl border border-border bg-transparent px-4 py-2 text-sm font-medium text-text transition-colors hover:border-accent hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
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
    <div className="flex min-h-full w-full flex-1 justify-center overflow-x-hidden bg-background px-4 py-8 font-sans text-text sm:py-12 print:bg-white print:p-0 print:text-black">
      <main className="w-full min-w-0 max-w-[680px] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/"
              className="text-sm font-medium text-text-muted transition-colors hover:text-accent-hover"
            >
              &larr; New question
            </Link>
            <Link
              href={`/research/${encodeURIComponent(sessionId)}`}
              className="text-sm font-medium text-text-muted transition-colors hover:text-accent-hover"
            >
              Progress
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="rounded-xl border border-accent bg-transparent px-3.5 py-2 text-xs font-medium text-accent transition-colors hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
            >
              Download Markdown
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-background transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
            >
              Print / Save PDF
            </button>
          </div>
        </div>

        <header className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-7 print:border-0 print:bg-white print:p-0">
          <div className="flex flex-wrap items-start gap-2.5">
            <h1 className="min-w-0 flex-1 break-words font-serif text-2xl font-semibold leading-tight tracking-tight text-text sm:text-3xl print:text-black">
              {report.title || report.question}
            </h1>
            {USE_MOCK && (
              <span className="shrink-0 rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-text-muted print:hidden">
                Mock data
              </span>
            )}
          </div>
          <p className="break-words text-sm leading-relaxed text-text-muted print:text-zinc-600">
            {report.question}
          </p>
        </header>

        <section className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-text print:text-black">
            Executive summary
          </h2>
          <p className="break-words text-sm leading-7 text-text/90 print:text-zinc-800">
            {report.executive_summary || "No executive summary generated."}
          </p>
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-text print:text-black">
            Key findings &amp; verified claims
          </h2>
          {report.claims.length === 0 ? (
            <p className="text-sm text-text-muted">
              No grounded claims were produced.
            </p>
          ) : (
            <ul className="space-y-3">
              {report.claims.map((claim) => (
                <li
                  key={claim.claim_id}
                  className="rounded-xl border border-border bg-background p-4 text-sm print:border-zinc-200 print:bg-white"
                >
                  <p className="break-words font-medium leading-relaxed text-text print:text-black">
                    {claim.statement}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 font-medium capitalize text-text print:border-zinc-300 print:bg-zinc-100 print:text-black">
                      Confidence: {claim.confidence}
                    </span>
                    {claim.citations.map((cit, idx) => {
                      const refNum =
                        cit.ref_number ?? refNumByPaperId.get(cit.paper_id);
                      return (
                        <a
                          key={`${claim.claim_id}-${cit.paper_id}-${idx}`}
                          href={refNum ? `#ref-${refNum}` : "#references"}
                          className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-text-muted transition-colors hover:border-accent hover:bg-accent/10 hover:text-accent-hover print:border-zinc-300 print:bg-white print:text-black"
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

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-text print:text-black">
            Interactive evidence map
          </h2>
          <div className="min-w-0 overflow-x-auto">
            {evidenceMap ? (
              <EvidenceMap data={evidenceMap} />
            ) : (
              <p className="text-sm text-text-muted">
                Evidence Map is unavailable.
              </p>
            )}
          </div>
        </section>

        {methodologyComparisons.length > 0 && (
          <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 print:border-zinc-300 print:bg-white">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-text print:text-black">
              Methodology &amp; dataset comparison
            </h2>
            <div className="overflow-x-auto rounded-xl border border-border print:border-zinc-300">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-background text-text print:bg-zinc-100 print:text-black">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Ref</th>
                    <th className="px-3 py-2 font-semibold">Methodology</th>
                    <th className="px-3 py-2 font-semibold">Datasets</th>
                    <th className="px-3 py-2 font-semibold">Limitations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border print:divide-zinc-200">
                  {methodologyComparisons.map((item) => (
                    <tr key={item.paper_id} className="align-top">
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                        {item.ref_number ? (
                          <a
                            href={`#ref-${item.ref_number}`}
                            className="text-accent underline underline-offset-2 hover:text-accent-hover print:text-black"
                          >
                            [{item.ref_number}]
                          </a>
                        ) : (
                          item.paper_id
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-text-muted print:text-zinc-800">
                        {item.methodology}
                      </td>
                      <td className="px-3 py-2.5 text-text-muted print:text-zinc-800">
                        {item.datasets.length > 0
                          ? item.datasets.join(", ")
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-text-muted print:text-zinc-800">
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

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-text print:text-black">
            Contradictions
          </h2>
          {report.contradictions.length === 0 ? (
            <p className="text-sm text-text-muted">
              No major contradictions detected across retrieved studies.
            </p>
          ) : (
            <ul className="space-y-3">
              {report.contradictions.map((contradiction, index) => (
                <li
                  key={`${contradiction.topic}-${index}`}
                  className="rounded-xl border border-border bg-background p-4 text-sm print:border-zinc-200 print:bg-white"
                >
                  <p className="break-words font-medium text-text print:text-black">
                    {contradiction.topic}
                  </p>
                  <p className="mt-1.5 break-words leading-relaxed text-text-muted print:text-zinc-800">
                    {contradiction.summary}
                  </p>
                  {contradiction.paper_ids.length > 0 && (
                    <p className="mt-2 text-xs text-text-muted">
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

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-text print:text-black">
            Research gaps
          </h2>
          {report.research_gaps.length === 0 ? (
            <p className="text-sm text-text-muted">
              No specific research gaps recorded.
            </p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {report.research_gaps.map((gap, index) => (
                <li
                  key={index}
                  className="flex gap-3 rounded-xl border border-border bg-background p-4 leading-relaxed text-text-muted print:border-zinc-200 print:bg-white print:text-zinc-800"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                  />
                  <span className="min-w-0 break-words">{gap}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          id="references"
          className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 print:border-zinc-300 print:bg-white"
        >
          <h2 className="font-serif text-xl font-semibold tracking-tight text-text print:text-black">
            References
          </h2>
          {report.references.length === 0 ? (
            <p className="text-sm text-text-muted">No references cited.</p>
          ) : (
            <ul className="space-y-3">
              {report.references.map((reference, index) => {
                const refNum = getRefNumber(reference, index);
                return (
                  <li
                    key={reference.paper_id}
                    id={`ref-${refNum}`}
                    className="rounded-xl border border-border bg-background p-4 text-sm print:border-zinc-200 print:bg-white"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="shrink-0 font-semibold text-accent print:text-black">
                        [{refNum}]
                      </span>
                      <div className="min-w-0 space-y-1">
                        {!USE_MOCK && reference.url ? (
                          <a
                            href={reference.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="break-words font-medium text-text underline decoration-border underline-offset-2 transition-colors hover:text-accent-hover hover:decoration-accent print:text-black"
                          >
                            {reference.title}
                          </a>
                        ) : (
                          <p className="break-words font-medium text-text print:text-black">
                            {reference.title}
                          </p>
                        )}
                        <p className="break-words text-xs text-text-muted print:text-zinc-700">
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
        <div className="flex min-h-full w-full flex-1 items-center justify-center overflow-x-hidden bg-background px-4 py-8 font-sans text-text sm:py-12">
          <main className="w-full min-w-0 max-w-[680px] rounded-2xl border border-border bg-surface p-6 sm:p-8">
            <p className="text-sm text-text-muted">Loading report...</p>
          </main>
        </div>
      }
    >
      <ResearchReportContent />
    </Suspense>
  );
}
