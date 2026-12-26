import type { ReportReference } from "@/lib/api";

function firstAuthorSurname(authors: string[]): string {
  const first = authors[0]?.trim() ?? "research";
  const parts = first.split(/\s+/);
  const raw = parts[parts.length - 1] ?? "research";
  return raw.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "research";
}

export function formatAPA(ref: ReportReference): string {
  const authors =
    ref.authors.length > 0 ? ref.authors.join(", ") : "Unknown author";
  const year = ref.year ? `(${ref.year}).` : "(n.d.).";
  const venue = ref.venue ? ` ${ref.venue}.` : "";
  const doi = ref.doi ? ` https://doi.org/${ref.doi}` : "";
  return `${authors} ${year} ${ref.title}.${venue}${doi}`.trim();
}

export function formatIEEE(ref: ReportReference, number: number): string {
  const authors =
    ref.authors.length > 0 ? ref.authors.join(", ") : "Unknown author";
  const venue = ref.venue ? `, ${ref.venue}` : "";
  const year = ref.year ? `, ${ref.year}` : "";
  const doi = ref.doi ? `, doi: ${ref.doi}` : "";
  return `[${number}] ${authors}, "${ref.title}"${venue}${year}${doi}.`.trim();
}

export function formatBibTeX(ref: ReportReference, number: number): string {
  const key = `${firstAuthorSurname(ref.authors)}${ref.year ?? "nd"}_${number}`;
  const lines = [
    `@article{${key},`,
    `  title = {${ref.title}},`,
    `  author = {${ref.authors.join(" and ") || "Unknown"}},`,
  ];
  if (ref.year) lines.push(`  year = {${ref.year}},`);
  if (ref.venue) lines.push(`  journal = {${ref.venue}},`);
  if (ref.doi) lines.push(`  doi = {${ref.doi}},`);
  if (ref.url) lines.push(`  url = {${ref.url}},`);
  lines.push("}");
  return lines.join("\n");
}

export function buildBibTeXDocument(refs: ReportReference[]): string {
  return (
    refs
      .map((ref, idx) =>
        formatBibTeX(ref, ref.number ?? ref.ref_number ?? idx + 1)
      )
      .join("\n\n") + "\n"
  );
}
