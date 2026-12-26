"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import EvidenceMap from "@/components/EvidenceMap";
import { getCoverTheme } from "@/components/CoverArtwork";
import {
  buildBibTeXDocument,
  formatAPA,
  formatBibTeX,
  formatIEEE,
} from "@/lib/citations";
import { getFeaturedBriefBySlug } from "@/lib/featuredBriefs";

function FeaturedBriefReaderContent() {
  const params = useParams<{ slug: string }>();
  const brief = getFeaturedBriefBySlug(params?.slug ?? "");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!brief) {
    notFound();
  }

  const theme = getCoverTheme(brief.category);
  const refNumByPaperId = new Map<string, number>();
  brief.references.forEach((ref, idx) => {
    refNumByPaperId.set(ref.paper_id, ref.number ?? idx + 1);
  });

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts.
    }
  }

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
    if (!brief) return;
    const lines = [
      `# ${brief.title}`,
      "",
      `> Featured Showcase Brief (${brief.category}, ${brief.yearSpan})`,
      "",
      "## Executive Summary",
      brief.executive_summary,
      "",
      "## Key Findings & Claims",
      ...brief.claims.map((c) => `- **[${c.confidence.toUpperCase()}]** ${c.statement}`),
      "",
      "## Contradictions",
      ...brief.contradictions.map((c) => `- **${c.topic}:** ${c.summary}`),
      "",
      "## Research Gaps",
      ...brief.research_gaps.map((g) => `- ${g}`),
    ];
    downloadFile(`${brief.slug}.md`, lines.join("\n") + "\n", "text/markdown;charset=utf-8");
  }

  return (
    <div className="flex min-h-screen flex-col bg-background font-sans text-text print:bg-white print:text-black">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-12 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-4 text-sm">
            <Link
              href="/explore"
              className="font-medium text-text-muted transition-colors hover:text-accent-hover"
            >
              &larr; Library
            </Link>
            <Link
              href="/"
              className="font-medium text-text-muted transition-colors hover:text-accent-hover"
            >
              3D Deck
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  `${brief.slug}.bib`,
                  buildBibTeXDocument(brief.references),
                  "application/x-bibtex;charset=utf-8"
                )
              }
              className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-text transition-colors hover:border-accent hover:text-accent-hover"
            >
              Download .bib
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="rounded-xl border border-accent bg-transparent px-3.5 py-2 text-xs font-medium text-accent transition-colors hover:bg-accent/10"
            >
              Markdown
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-background transition-colors hover:bg-accent-hover"
            >
              Print / PDF
            </button>
          </div>
        </div>

        {/* 3D Editorial Header Banner */}
        <header
          className="relative overflow-hidden rounded-3xl border border-white/15 p-6 text-white shadow-[0_28px_60px_-24px_rgba(0,0,0,0.85)] sm:p-8 print:border-zinc-300 print:bg-white print:text-black print:shadow-none"
          style={{ background: theme.gradient }}
        >
          <div className="rp-cover-spine pointer-events-none absolute inset-0 print:hidden" />
          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-3 py-0.5 text-[11px] font-semibold text-slate-950">
                Featured Brief
              </span>
              <span className="rounded-full border border-white/20 bg-black/25 px-3 py-0.5 text-[11px] font-medium text-white/90">
                {brief.category} · {brief.yearSpan} · {brief.readMinutes} min read
              </span>
            </div>
            <h1 className="font-serif text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              {brief.title}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-white/80 print:text-zinc-700">
              {brief.question}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 print:hidden">
              <Link
                href={`/?q=${encodeURIComponent(brief.question)}#create`}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 shadow-lg transition-transform hover:-translate-y-0.5"
              >
                <span>Run live search on this topic</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
              <span className="text-[11px] text-white/70">
                Curated overview — run live search to fetch fresh OpenAlex,
                Crossref &amp; arXiv DOIs.
              </span>
            </div>
          </div>
        </header>

        <section className="space-y-3 rounded-2xl border border-border bg-surface p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold">Executive summary</h2>
          <p className="text-sm leading-7 text-text/90 print:text-zinc-800">
            {brief.executive_summary}
          </p>
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold">
            Key findings &amp; claims
          </h2>
          <ul className="space-y-3">
            {brief.claims.map((claim) => (
              <li
                key={claim.claim_id}
                className="rounded-xl border border-border bg-background p-4 text-sm print:border-zinc-200 print:bg-white"
              >
                <p className="font-medium leading-relaxed text-text print:text-black">
                  {claim.statement}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 font-medium capitalize">
                    Confidence: {claim.confidence}
                  </span>
                  {claim.citations.map((cit, i) => (
                    <a
                      key={`${claim.claim_id}-${i}`}
                      href={`#ref-${cit.ref_number ?? 1}`}
                      className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-text-muted hover:border-accent hover:text-accent-hover"
                    >
                      [{cit.ref_number}] ({cit.stance})
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold">
            Interactive evidence map
          </h2>
          <div className="overflow-x-auto">
            <EvidenceMap data={brief.evidence_map} />
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold">
            Methodology &amp; dataset comparison
          </h2>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-background text-text">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Ref</th>
                  <th className="px-3 py-2.5 font-semibold">Methodology</th>
                  <th className="px-3 py-2.5 font-semibold">Datasets</th>
                  <th className="px-3 py-2.5 font-semibold">Limitations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {brief.methodology_comparisons.map((row) => (
                  <tr key={row.paper_id} className="align-top">
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-accent">
                      <a href={`#ref-${row.ref_number}`}>[{row.ref_number}]</a>
                    </td>
                    <td className="px-3 py-2.5 text-text-muted">
                      {row.methodology}
                    </td>
                    <td className="px-3 py-2.5 text-text-muted">
                      {row.datasets.join(", ")}
                    </td>
                    <td className="px-3 py-2.5 text-text-muted">
                      {row.limitations.join("; ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold">Contradictions</h2>
          {brief.contradictions.length === 0 ? (
            <p className="text-sm text-text-muted">
              No major contradictions summarized in this showcase brief.
            </p>
          ) : (
            <ul className="space-y-3">
              {brief.contradictions.map((item, i) => (
                <li
                  key={i}
                  className="rounded-xl border border-border bg-background p-4 text-sm"
                >
                  <p className="font-medium text-text">{item.topic}</p>
                  <p className="mt-1.5 leading-relaxed text-text-muted">
                    {item.summary}
                  </p>
                  <p className="mt-2 text-xs text-text-muted">
                    Sources:{" "}
                    {item.paper_ids
                      .map((pid) => `[${refNumByPaperId.get(pid) ?? pid}]`)
                      .join(", ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 print:border-zinc-300 print:bg-white">
          <h2 className="font-serif text-xl font-semibold">
            Research gaps (thesis opportunities)
          </h2>
          <ul className="space-y-3 text-sm">
            {brief.research_gaps.map((gap, index) => (
              <li
                key={index}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center"
              >
                <span className="leading-relaxed text-text-muted">{gap}</span>
                <Link
                  href={`/?q=${encodeURIComponent(gap)}#create`}
                  className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-background print:hidden"
                >
                  Research this gap &rarr;
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="references"
          className="space-y-4 rounded-2xl border border-border bg-surface p-6 print:border-zinc-300 print:bg-white"
        >
          <h2 className="font-serif text-xl font-semibold">
            Sources &amp; citation export
          </h2>
          <ul className="space-y-3">
            {brief.references.map((ref, idx) => {
              const num = ref.number ?? idx + 1;
              return (
                <li
                  key={ref.paper_id}
                  id={`ref-${num}`}
                  className="rounded-xl border border-border bg-background p-4 text-sm"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="font-semibold text-accent">[{num}]</span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="font-medium text-text">{ref.title}</p>
                      <p className="text-xs text-text-muted">
                        {ref.authors.join(", ")} ({ref.year}) · {ref.venue}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1 print:hidden">
                        {(
                          [
                            ["APA", formatAPA(ref)],
                            ["IEEE", formatIEEE(ref, num)],
                            ["BibTeX", formatBibTeX(ref, num)],
                          ] as const
                        ).map(([label, text]) => {
                          const key = `${ref.paper_id}-${label}`;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => copyText(key, text)}
                              className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] text-text-muted transition-colors hover:border-accent hover:text-accent-hover"
                            >
                              {copiedKey === key ? `Copied ${label}!` : `Copy ${label}`}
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
        </section>
      </main>
    </div>
  );
}

export default function FeaturedBriefReaderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background font-sans text-sm text-text-muted">
          Loading brief...
        </div>
      }
    >
      <FeaturedBriefReaderContent />
    </Suspense>
  );
}
