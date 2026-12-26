"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import EvidenceMap from "@/components/EvidenceMap";
import { getCoverTheme } from "@/components/CoverArtwork";
import {
  ApiError,
  USE_MOCK,
  fetchEvidenceMap,
  fetchResearchReport,
  type EvidenceMapResponse,
  type ReportReference,
  type ResearchReportResponse,
} from "@/lib/api";
import {
  buildBibTeXDocument,
  formatAPA,
  formatBibTeX,
  formatIEEE,
} from "@/lib/citations";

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

function inferReportCategory(text: string): string {
  const lower = ` ${text} `.toLowerCase();
  if (/machine learning|deep learning|neural|llm|vision|yolo|road damage|pothole/.test(lower)) return "AI & Vision";
  if (/solar|battery|microgrid|renewable|energy|storage|photovoltaic/.test(lower)) return "Clean Energy";
  if (/climate|heat island|tree canopy|carbon|flood|drought|emissions/.test(lower)) return "Climate";
  if (/health|clinical|medical|disease|patient|diagnostic|triage/.test(lower)) return "Healthcare";
  if (/crop|soil|agriculture|farm|irrigation|yield|pest/.test(lower)) return "Agriculture";
  if (/education|student|learning|curriculum|classroom|school/.test(lower)) return "Education";
  return "General";
}

function ResearchReportContent() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id ?? "";

  const [report, setReport] = useState<ResearchReportResponse | null>(null);
  const [evidenceMap, setEvidenceMap] = useState<EvidenceMapResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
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

  function downloadFile(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function handleDownloadMarkdown() {
    if (!report) return;
    const content = report.markdown || buildFallbackMarkdown(report);
    downloadFile(
      `researchpilot-${sessionId.slice(0, 8)}.md`,
      content,
      "text/markdown;charset=utf-8"
    );
  }

  function handleDownloadBib() {
    if (!report) return;
    downloadFile(
      `researchpilot-${sessionId.slice(0, 8)}.bib`,
      buildBibTeXDocument(report.references),
      "application/x-bibtex;charset=utf-8"
    );
  }

  async function copyCitation(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts.
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-background font-sans text-text">
        <Navbar />
        <div className="flex flex-1 items-center justify-center px-4 py-12">
          <main className="w-full max-w-xl rounded-2xl border border-border bg-surface p-8 text-center">
            <p className="text-sm text-text-muted">
              Loading report and Evidence Map...
            </p>
          </main>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex min-h-screen flex-col bg-background font-sans text-text">
        <Navbar />
        <div className="flex flex-1 items-center justify-center px-4 py-12">
          <main className="w-full max-w-xl space-y-4 rounded-2xl border border-border bg-surface p-8">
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
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-accent-hover"
                >
                  View progress
                </Link>
              )}
              <Link
                href="/"
                className="rounded-xl border border-border bg-transparent px-4 py-2 text-sm font-medium text-text transition-colors hover:border-accent hover:text-accent-hover"
              >
                Back to Discover
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  const refNumByPaperId = new Map<string, number>();
  report.references.forEach((ref, idx) => {
    refNumByPaperId.set(ref.paper_id, getRefNumber(ref, idx));
  });

  const methodologyComparisons = report.methodology_comparisons ?? [];
  const category = inferReportCategory(`${report.title ?? ""} ${report.question}`);
  const theme = getCoverTheme(category);

  return (
    <div className="flex min-h-screen w-full flex-col bg-background font-sans text-text print:bg-white print:text-black">
      <Navbar />

      <main className="mx-auto w-full min-w-0 max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-12 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              href="/explore"
              className="font-medium text-text-muted transition-colors hover:text-accent-hover"
            >
              &larr; Library
            </Link>
            <Link
              href={`/research/${encodeURIComponent(sessionId)}`}
              className="font-medium text-text-muted transition-colors hover:text-accent-hover"
            >
              Progress
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {report.references.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadBib}
                className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-text transition-colors hover:border-accent hover:text-accent-hover"
              >
                Download .bib
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="rounded-xl border border-accent bg-transparent px-3.5 py-2 text-xs font-medium text-accent transition-colors hover:bg-accent/10 hover:text-accent-hover"
            >
              Download Markdown
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-background transition-colors hover:bg-accent-hover"
            >
              Print / Save PDF
            </button>
          </div>
        </div>

        {/* 3D Editorial Header Banner */}
        <header
          className="relative overflow-hidden rounded-3xl border border-white/15 p-6 text-white shadow-[0_28px_60px_-24px_rgba(0,0,0,0.85)] sm:p-8 print:border-0 print:bg-white print:p-0 print:text-black print:shadow-none"
          style={{ background: theme.gradient }}
        >
          <div className="rp-cover-spine pointer-events-none absolute inset-0 print:hidden" />
          <div className="relative z-10 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-3 py-0.5 text-[11px] font-semibold text-slate-950">
                {USE_MOCK ? "Mock Report" : "Live Report"}
              </span>
              <span className="rounded-full border border-white/20 bg-black/25 px-3 py-0.5 text-[11px] font-medium text-white/90">
                {category} · {report.references.length} papers ·{" "}
                {report.claims.length} claims
              </span>
            </div>
            <h1 className="break-words font-serif text-2xl font-bold leading-tight tracking-tight sm:text-4xl print:text-black">
              {report.title || report.question}
            </h1>
            <p className="max-w-2xl break-words text-sm leading-relaxed text-white/80 print:text-zinc-600">
              {report.question}
            </p>
          </div>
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
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background p-4 leading-relaxed text-text-muted sm:flex-row sm:items-center print:border-zinc-200 print:bg-white print:text-zinc-800"
                >
                  <span className="min-w-0 break-words">{gap}</span>
                  <Link
                    href={`/?q=${encodeURIComponent(gap)}#create`}
                    className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-background print:hidden"
                  >
                    Research this gap &rarr;
                  </Link>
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
                      <div className="min-w-0 flex-1 space-y-1.5">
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
                        <div className="flex flex-wrap gap-1.5 pt-1 print:hidden">
                          {(
                            [
                              ["APA", formatAPA(reference)],
                              ["IEEE", formatIEEE(reference, refNum)],
                              ["BibTeX", formatBibTeX(reference, refNum)],
                            ] as const
                          ).map(([label, text]) => {
                            const key = `${reference.paper_id}-${label}`;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => copyCitation(key, text)}
                                className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] text-text-muted transition-colors hover:border-accent hover:text-accent-hover"
                              >
                                {copiedKey === key
                                  ? `Copied ${label}!`
                                  : `Copy ${label}`}
                              </button>
                            );
                          })}
                        </div>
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
        <div className="flex min-h-screen items-center justify-center bg-background font-sans text-sm text-text-muted">
          Loading report...
        </div>
      }
    >
      <ResearchReportContent />
    </Suspense>
  );
}
