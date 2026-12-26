"use client";

import { useState } from "react";
import Link from "next/link";
import type { AcademicPaper } from "@/lib/api";
import { getCoverTheme } from "@/components/CoverArtwork";
import { formatAPA, formatBibTeX, formatIEEE } from "@/lib/citations";

function getPdfUrl(paper: AcademicPaper): string | null {
  if (paper.url && paper.url.includes("arxiv.org/abs/")) {
    return paper.url.replace("/abs/", "/pdf/");
  }
  return null;
}

export default function PaperReaderDrawer({
  paper,
  category,
  onClose,
}: {
  paper: AcademicPaper | null;
  category: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);

  if (!paper) return null;

  const theme = getCoverTheme(category);
  const pdfUrl = getPdfUrl(paper);
  const refObj = {
    paper_id: paper.paper_id,
    title: paper.title,
    authors: paper.authors,
    year: paper.year,
    venue: paper.venue,
    source: paper.source,
    doi: paper.doi,
    url: paper.url,
  };

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied((prev) => (prev === label ? null : prev)), 1800);
    } catch {
      // Clipboard may be restricted.
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={paper.title}
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-surface text-text shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Colored Editorial Header */}
        <div
          className="relative space-y-4 p-6 text-white"
          style={{ background: theme.gradient }}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-950">
                {paper.source}
              </span>
              {paper.year && (
                <span className="rounded-full border border-white/25 bg-black/25 px-2.5 py-0.5 font-mono text-[11px] font-medium">
                  {paper.year}
                </span>
              )}
              <span className="rounded-full border border-white/20 bg-black/20 px-2.5 py-0.5 text-[11px]">
                {category}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close paper reader"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 bg-black/30 text-sm text-white hover:bg-black/60"
            >
              &times;
            </button>
          </div>
          <h2 className="font-serif text-2xl font-bold leading-snug tracking-tight">
            {paper.title}
          </h2>
          <p className="text-xs leading-relaxed text-white/85">
            {paper.authors.length > 0
              ? paper.authors.join(", ")
              : "Authors not listed"}
            {paper.venue ? ` · ${paper.venue}` : ""}
          </p>
        </div>

        {/* Body: Real Abstract + Actions + Citations */}
        <div className="flex-1 space-y-6 p-6">
          <div className="flex flex-wrap gap-2.5">
            {paper.url && (
              <a
                href={paper.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-background transition-all hover:bg-accent-hover"
              >
                <span>Open original paper</span>
                <span aria-hidden="true">&nearr;</span>
              </a>
            )}
            {pdfUrl && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-accent/50 bg-accent/10 px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-background"
              >
                <span>Read PDF (arXiv)</span>
                <span aria-hidden="true">&nearr;</span>
              </a>
            )}
            <Link
              href={`/create?q=${encodeURIComponent(paper.title)}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-elevated px-4 py-2 text-xs font-semibold text-text transition-colors hover:border-accent-secondary hover:text-accent-secondary"
            >
              <span>Synthesize with AI Agents &rarr;</span>
            </Link>
          </div>

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-text-muted">
              Full Abstract
            </h3>
            <div className="rounded-2xl border border-border bg-background/80 p-4 text-sm leading-7 text-text/90">
              {paper.abstract && paper.abstract.trim()
                ? paper.abstract
                : "No abstract was provided by the publisher for this record. Use the Open original paper button above to read it directly."}
            </div>
          </section>

          {paper.doi && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-4 py-3 text-xs">
              <span className="font-mono text-text-muted">
                DOI: <span className="text-text">{paper.doi}</span>
              </span>
              <button
                type="button"
                onClick={() => copy("DOI", paper.doi ?? "")}
                className="font-semibold text-accent hover:text-accent-hover"
              >
                {copied === "DOI" ? "Copied!" : "Copy DOI"}
              </button>
            </div>
          )}

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-text-muted">
              Cite This Paper
            </h3>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["APA", formatAPA(refObj)],
                  ["IEEE", formatIEEE(refObj, 1)],
                  ["BibTeX", formatBibTeX(refObj, 1)],
                ] as const
              ).map(([label, text]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => copy(label, text)}
                  className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-medium text-text transition-colors hover:border-accent hover:text-accent-hover"
                >
                  {copied === label ? `Copied ${label}!` : `Copy ${label}`}
                </button>
              ))}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
