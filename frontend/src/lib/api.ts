export type ResearchSessionStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed";

export type ResearchStep =
  | "planner"
  | "literature"
  | "evidence"
  | "reviewer"
  | "reporter"
  | "done";

export type CitationStance = "supports" | "contradicts" | "contextual";
export type ConfidenceLevel = "low" | "moderate" | "high";

export interface ResearchAcceptedResponse {
  session_id: string;
  status: "queued";
}

export interface ResearchStatusResponse {
  session_id: string;
  status: ResearchSessionStatus;
  current_step: ResearchStep;
  progress: number;
  question: string;
  error_message: string | null;
}

export interface ClaimCitation {
  paper_id: string;
  stance: CitationStance;
  ref_number?: number;
}

export interface ClaimRecord {
  claim_id: string;
  statement: string;
  confidence: ConfidenceLevel;
  citations: ClaimCitation[];
  ref_numbers?: number[];
}

export interface ContradictionRecord {
  topic: string;
  summary: string;
  paper_ids: string[];
  ref_numbers?: number[];
}

export interface MethodologyComparison {
  paper_id: string;
  ref_number?: number | null;
  title?: string;
  year?: number | null;
  venue?: string | null;
  methodology: string;
  datasets: string[];
  key_findings?: string[];
  limitations: string[];
}

export interface ReportReference {
  number?: number;
  ref_number?: number;
  paper_id: string;
  title: string;
  authors: string[];
  year?: number | null;
  venue?: string | null;
  source?: string | null;
  doi?: string | null;
  url?: string | null;
}

export interface ResearchReportResponse {
  session_id: string;
  question: string;
  status: ResearchSessionStatus;
  title?: string | null;
  executive_summary?: string | null;
  claims: ClaimRecord[];
  methodology_comparisons?: MethodologyComparison[];
  contradictions: ContradictionRecord[];
  research_gaps: string[];
  references: ReportReference[];
  markdown?: string | null;
}

export interface EvidenceMapNode {
  id: string;
  type: "claim" | "paper";
  label: string;
  claim_id?: string;
  paper_id?: string;
  confidence?: ConfidenceLevel;
  ref_number?: number | null;
  ref_numbers?: number[];
  authors?: string[];
  year?: number | null;
  venue?: string | null;
  doi?: string | null;
  url?: string | null;
  methodology?: string;
  datasets?: string[];
  key_findings?: string[];
  limitations?: string[];
}

export interface EvidenceMapEdge {
  id: string;
  source: string;
  target: string;
  stance: CitationStance;
  claim_id?: string;
  paper_id?: string;
  ref_number?: number | null;
}

export interface EvidenceMapResponse {
  nodes: EvidenceMapNode[];
  edges: EvidenceMapEdge[];
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  const base = configured || "http://localhost:8000";
  return base.replace(/\/+$/, "");
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}.`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload?.detail) detail = payload.detail;
    } catch {
      // Keep default status message when body is not JSON.
    }
    throw new ApiError(detail, response.status);
  }

  return (await response.json()) as T;
}

export function startResearch(
  question: string
): Promise<ResearchAcceptedResponse> {
  return requestJson<ResearchAcceptedResponse>("/api/research", {
    method: "POST",
    body: JSON.stringify({ question }),
  });
}

export function fetchResearchStatus(
  sessionId: string
): Promise<ResearchStatusResponse> {
  return requestJson<ResearchStatusResponse>(
    `/api/research/${encodeURIComponent(sessionId)}/status`
  );
}

export function fetchResearchReport(
  sessionId: string
): Promise<ResearchReportResponse> {
  return requestJson<ResearchReportResponse>(
    `/api/research/${encodeURIComponent(sessionId)}/report`
  );
}

export function fetchEvidenceMap(
  sessionId: string
): Promise<EvidenceMapResponse> {
  return requestJson<EvidenceMapResponse>(
    `/api/research/${encodeURIComponent(sessionId)}/evidence-map`
  );
}
