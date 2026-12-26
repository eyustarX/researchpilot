import {
  mockEvidenceMap,
  mockResearchReport,
  mockResearchStatus,
} from "@/lib/mockResearch";

export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

const SESSION_STORAGE_PREFIX = "researchpilot-session-";
const MOCK_STEP_SEQUENCE: Array<{ step: ResearchStep; progress: number }> = [
  { step: "planner", progress: 15 },
  { step: "literature", progress: 35 },
  { step: "evidence", progress: 60 },
  { step: "reviewer", progress: 80 },
  { step: "reporter", progress: 95 },
  { step: "done", progress: 100 },
];
const mockStatusBySession = new Map<string, ResearchStatusResponse>();

function generateSessionId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return String(Date.now());
}

function readStoredMockQuestion(sessionId: string): string {
  if (typeof window === "undefined" || !sessionId) return "";
  try {
    return localStorage.getItem(`${SESSION_STORAGE_PREFIX}${sessionId}`) ?? "";
  } catch {
    return "";
  }
}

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

export interface AcademicPaper {
  paper_id: string;
  title: string;
  authors: string[];
  year?: number | null;
  venue?: string | null;
  source: string;
  doi?: string | null;
  url?: string | null;
  abstract?: string | null;
}

export interface PaperSearchResponse {
  query: string;
  items: AcademicPaper[];
  total: number;
  cached?: boolean;
  warnings?: string[];
}

export interface ResearchLibraryItem {
  session_id: string;
  question: string;
  title: string;
  executive_summary: string;
  category: string;
  status: ResearchSessionStatus;
  paper_count: number;
  claim_count: number;
  contradiction_count: number;
  gap_count: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ResearchLibraryResponse {
  items: ResearchLibraryItem[];
  total: number;
}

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
  source?: string | null;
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

export function fetchAcademicPapers(
  query: string,
  limit = 12
): Promise<PaperSearchResponse> {
  const params = new URLSearchParams();
  params.set("q", query.trim());
  params.set("limit", String(limit));
  return requestJson<PaperSearchResponse>(`/api/papers?${params.toString()}`);
}

export function fetchResearchLibrary(params?: {
  q?: string;
  limit?: number;
}): Promise<ResearchLibraryResponse> {
  if (USE_MOCK) {
    return Promise.resolve({ items: [], total: 0 });
  }

  const query = new URLSearchParams();
  query.set("status_filter", "completed");
  query.set("limit", String(params?.limit ?? 24));
  if (params?.q?.trim()) {
    query.set("q", params.q.trim());
  }

  return requestJson<ResearchLibraryResponse>(
    `/api/research?${query.toString()}`
  );
}

export function startResearch(
  question: string
): Promise<ResearchAcceptedResponse> {
  if (USE_MOCK) {
    return Promise.resolve({
      session_id: generateSessionId(),
      status: "queued",
    });
  }

  return requestJson<ResearchAcceptedResponse>("/api/research", {
    method: "POST",
    body: JSON.stringify({ question }),
  });
}

export function fetchResearchStatus(
  sessionId: string
): Promise<ResearchStatusResponse> {
  if (USE_MOCK) {
    const storedQuestion = readStoredMockQuestion(sessionId);
    const existing = mockStatusBySession.get(sessionId);

    if (!existing) {
      const initial: ResearchStatusResponse = {
        ...mockResearchStatus,
        session_id: sessionId,
        question: storedQuestion || mockResearchStatus.question,
      };
      mockStatusBySession.set(sessionId, initial);
      return Promise.resolve(initial);
    }

    if (existing.status === "completed" || existing.status === "failed") {
      return Promise.resolve(existing);
    }

    const currentIdx = MOCK_STEP_SEQUENCE.findIndex(
      (item) => item.step === existing.current_step
    );
    const next = MOCK_STEP_SEQUENCE[currentIdx + 1];
    const updated: ResearchStatusResponse = next
      ? {
          ...existing,
          status: next.step === "done" ? "completed" : "running",
          current_step: next.step,
          progress: next.progress,
        }
      : {
          ...existing,
          status: "completed",
          current_step: "done",
          progress: 100,
        };

    mockStatusBySession.set(sessionId, updated);
    return Promise.resolve(updated);
  }

  return requestJson<ResearchStatusResponse>(
    `/api/research/${encodeURIComponent(sessionId)}/status`
  );
}

export function fetchResearchReport(
  sessionId: string
): Promise<ResearchReportResponse> {
  if (USE_MOCK) {
    const storedQuestion = readStoredMockQuestion(sessionId);
    return Promise.resolve({
      ...mockResearchReport,
      session_id: sessionId,
      question: storedQuestion || mockResearchReport.question,
      title: storedQuestion || mockResearchReport.title,
    });
  }

  return requestJson<ResearchReportResponse>(
    `/api/research/${encodeURIComponent(sessionId)}/report`
  );
}

export function fetchEvidenceMap(
  sessionId: string
): Promise<EvidenceMapResponse> {
  if (USE_MOCK) {
    return Promise.resolve(mockEvidenceMap);
  }

  return requestJson<EvidenceMapResponse>(
    `/api/research/${encodeURIComponent(sessionId)}/evidence-map`
  );
}
