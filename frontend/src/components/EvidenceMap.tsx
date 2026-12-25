"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CitationStance,
  EvidenceMapEdge,
  EvidenceMapNode,
  EvidenceMapResponse,
} from "@/lib/api";

interface EdgeLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stance: CitationStance;
  highlighted: boolean;
  dimmed: boolean;
}

const STANCE_STYLES: Record<
  CitationStance,
  { stroke: string; dash?: string; badge: string; label: string }
> = {
  supports: {
    stroke: "#059669",
    badge:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    label: "Supports",
  },
  contradicts: {
    stroke: "#dc2626",
    dash: "6 4",
    badge:
      "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800",
    label: "Contradicts",
  },
  contextual: {
    stroke: "#d97706",
    dash: "3 4",
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    label: "Contextual",
  },
};

export default function EvidenceMap({ data }: { data: EvidenceMapResponse }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lines, setLines] = useState<EdgeLine[]>([]);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });

  const claimNodes = useMemo(
    () => data.nodes.filter((node) => node.type === "claim"),
    [data.nodes]
  );
  const paperNodes = useMemo(
    () => data.nodes.filter((node) => node.type === "paper"),
    [data.nodes]
  );
  const nodeById = useMemo(() => {
    const map = new Map<string, EvidenceMapNode>();
    for (const node of data.nodes) map.set(node.id, node);
    return map;
  }, [data.nodes]);

  const connectedNodeIds = useMemo(() => {
    if (!selectedId) return null;
    const connected = new Set<string>([selectedId]);
    for (const edge of data.edges) {
      if (edge.source === selectedId) connected.add(edge.target);
      if (edge.target === selectedId) connected.add(edge.source);
    }
    return connected;
  }, [data.edges, selectedId]);

  const selectedNode = selectedId ? nodeById.get(selectedId) ?? null : null;
  const selectedEdges: EvidenceMapEdge[] = useMemo(() => {
    if (!selectedId) return [];
    return data.edges.filter(
      (edge) => edge.source === selectedId || edge.target === selectedId
    );
  }, [data.edges, selectedId]);

  const recomputeLines = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    setSvgSize({ width: cRect.width, height: cRect.height });

    const nextLines: EdgeLine[] = [];
    for (const edge of data.edges) {
      const srcEl = nodeRefs.current[edge.source];
      const dstEl = nodeRefs.current[edge.target];
      if (!srcEl || !dstEl) continue;

      const sRect = srcEl.getBoundingClientRect();
      const dRect = dstEl.getBoundingClientRect();
      const isConnected =
        selectedId !== null &&
        (edge.source === selectedId || edge.target === selectedId);

      nextLines.push({
        id: edge.id,
        x1: sRect.right - cRect.left,
        y1: sRect.top + sRect.height / 2 - cRect.top,
        x2: dRect.left - cRect.left,
        y2: dRect.top + dRect.height / 2 - cRect.top,
        stance: edge.stance,
        highlighted: isConnected,
        dimmed: selectedId !== null && !isConnected,
      });
    }
    setLines(nextLines);
  }, [data.edges, selectedId]);

  useEffect(() => {
    recomputeLines();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(recomputeLines);
    observer.observe(container);
    window.addEventListener("resize", recomputeLines);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", recomputeLines);
    };
  }, [recomputeLines]);

  if (claimNodes.length === 0 || paperNodes.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        No grounded claim-to-paper relationships available for this session.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(Object.keys(STANCE_STYLES) as CitationStance[]).map((stance) => (
            <span
              key={stance}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${STANCE_STYLES[stance].badge}`}
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: STANCE_STYLES[stance].stroke }}
              />
              {STANCE_STYLES[stance].label}
            </span>
          ))}
        </div>
        {selectedId && (
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="text-xs font-medium text-zinc-600 underline underline-offset-2 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 print:hidden"
          >
            Clear selection
          </button>
        )}
      </div>

      <div
        ref={containerRef}
        className="relative grid grid-cols-1 gap-4 md:grid-cols-[1fr_72px_1fr] md:gap-0"
      >
        <div className="z-10 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Research Claims ({claimNodes.length})
          </div>
          {claimNodes.map((node) => {
            const isSelected = selectedId === node.id;
            const isDimmed =
              connectedNodeIds !== null && !connectedNodeIds.has(node.id);
            return (
              <button
                key={node.id}
                ref={(el) => {
                  nodeRefs.current[node.id] = el;
                }}
                type="button"
                onClick={() =>
                  setSelectedId((prev) => (prev === node.id ? null : node.id))
                }
                className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                  isSelected
                    ? "border-blue-600 bg-blue-50 shadow-sm dark:border-blue-400 dark:bg-blue-950/40"
                    : "border-zinc-200 bg-white hover:border-blue-400 dark:border-zinc-700 dark:bg-zinc-900"
                } ${isDimmed ? "opacity-35" : "opacity-100"}`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase text-blue-700 dark:text-blue-300">
                    {node.claim_id ?? node.id}
                  </span>
                  {node.confidence && (
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {node.confidence}
                    </span>
                  )}
                </div>
                <p className="leading-snug text-zinc-800 dark:text-zinc-200">
                  {node.label}
                </p>
              </button>
            );
          })}
        </div>

        <div className="hidden md:block" aria-hidden="true" />

        <div className="z-10 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Supporting Papers ({paperNodes.length})
          </div>
          {paperNodes.map((node) => {
            const isSelected = selectedId === node.id;
            const isDimmed =
              connectedNodeIds !== null && !connectedNodeIds.has(node.id);
            return (
              <button
                key={node.id}
                ref={(el) => {
                  nodeRefs.current[node.id] = el;
                }}
                type="button"
                onClick={() =>
                  setSelectedId((prev) => (prev === node.id ? null : node.id))
                }
                className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                  isSelected
                    ? "border-teal-600 bg-teal-50 shadow-sm dark:border-teal-400 dark:bg-teal-950/40"
                    : "border-zinc-200 bg-white hover:border-teal-400 dark:border-zinc-700 dark:bg-zinc-900"
                } ${isDimmed ? "opacity-35" : "opacity-100"}`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-semibold text-teal-700 dark:text-teal-300">
                    {node.ref_number ? `[${node.ref_number}]` : "Paper"}
                  </span>
                  {node.year && (
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                      {node.year}
                    </span>
                  )}
                </div>
                <p className="font-medium leading-snug text-zinc-800 dark:text-zinc-200">
                  {node.label}
                </p>
                {node.venue && (
                  <p className="mt-1 truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                    {node.venue}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {svgSize.width > 0 && (
          <svg
            width={svgSize.width}
            height={svgSize.height}
            className="pointer-events-none absolute inset-0 z-0 hidden md:block"
            aria-hidden="true"
          >
            {lines.map((line) => {
              const style = STANCE_STYLES[line.stance] ?? STANCE_STYLES.contextual;
              const dx = Math.max(24, (line.x2 - line.x1) * 0.5);
              const d = `M ${line.x1} ${line.y1} C ${line.x1 + dx} ${line.y1}, ${line.x2 - dx} ${line.y2}, ${line.x2} ${line.y2}`;
              return (
                <path
                  key={line.id}
                  d={d}
                  fill="none"
                  stroke={style.stroke}
                  strokeWidth={line.highlighted ? 2.8 : 1.7}
                  strokeDasharray={style.dash}
                  opacity={line.dimmed ? 0.14 : line.highlighted ? 0.95 : 0.65}
                />
              );
            })}
          </svg>
        )}
      </div>

      {selectedNode && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-700 dark:bg-zinc-950">
          {selectedNode.type === "claim" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Selected Claim ({selectedNode.claim_id ?? selectedNode.id})
                </span>
                {selectedNode.confidence && (
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-medium capitalize text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                    {selectedNode.confidence} confidence
                  </span>
                )}
              </div>
              <p className="text-zinc-700 dark:text-zinc-300">
                {selectedNode.label}
              </p>
              <ul className="space-y-1 pt-1 text-xs">
                {selectedEdges.map((edge) => {
                  const target = nodeById.get(edge.target);
                  const style =
                    STANCE_STYLES[edge.stance] ?? STANCE_STYLES.contextual;
                  return (
                    <li
                      key={edge.id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <span
                        className={`rounded-full border px-2 py-0.5 font-medium ${style.badge}`}
                      >
                        {style.label}
                      </span>
                      <span className="text-zinc-700 dark:text-zinc-300">
                        {target?.ref_number ? `[${target.ref_number}] ` : ""}
                        {target?.label ?? edge.target}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                {selectedNode.ref_number ? `[${selectedNode.ref_number}] ` : ""}
                {selectedNode.label}
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {(selectedNode.authors ?? []).join(", ")}
                {selectedNode.year ? ` (${selectedNode.year})` : ""}
                {selectedNode.venue ? ` · ${selectedNode.venue}` : ""}
              </p>
              {selectedNode.methodology && (
                <p className="text-xs text-zinc-700 dark:text-zinc-300">
                  <strong>Methodology:</strong> {selectedNode.methodology}
                </p>
              )}
              {selectedNode.datasets && selectedNode.datasets.length > 0 && (
                <p className="text-xs text-zinc-700 dark:text-zinc-300">
                  <strong>Datasets:</strong> {selectedNode.datasets.join(", ")}
                </p>
              )}
              {selectedNode.limitations &&
                selectedNode.limitations.length > 0 && (
                  <p className="text-xs text-zinc-700 dark:text-zinc-300">
                    <strong>Limitations:</strong>{" "}
                    {selectedNode.limitations.join("; ")}
                  </p>
                )}
              {selectedNode.url && (
                <a
                  href={selectedNode.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 dark:text-blue-400"
                >
                  Open source publication &rarr;
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
