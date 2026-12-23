// Mock placeholder data for UI development until the backend endpoints are connected.
// Field names match docs/contracts.md and backend/app/main.py.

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
}

export interface ClaimRecord {
  claim_id: string;
  statement: string;
  confidence: "low" | "moderate" | "high";
  citations: ClaimCitation[];
}

export interface ContradictionRecord {
  topic: string;
  summary: string;
  paper_ids: string[];
}

export interface PaperRecord {
  paper_id: string;
  title: string;
  authors: string[];
  year: number;
  venue: string;
  source: string;
  doi: string;
  url: string;
  abstract: string;
}

export interface ResearchReportResponse {
  session_id: string;
  question: string;
  status: ResearchSessionStatus;
  title: string;
  executive_summary: string;
  claims: ClaimRecord[];
  contradictions: ContradictionRecord[];
  research_gaps: string[];
  references: PaperRecord[];
}

const DEMO_QUESTION =
  "How can machine learning improve road damage detection in developing countries?";

export const mockResearchStatus: ResearchStatusResponse = {
  session_id: "demo-123",
  status: "running",
  current_step: "evidence",
  progress: 60,
  question: DEMO_QUESTION,
  error_message: null,
};

export const mockResearchReport: ResearchReportResponse = {
  session_id: "demo-123",
  question: DEMO_QUESTION,
  status: "completed",
  title: "Placeholder Research Report",
  executive_summary:
    "Placeholder report. The real summary for this question will come from the backend once it is connected.",
  claims: [
    {
      claim_id: "c1",
      statement:
        "Placeholder claim 1. Extracted claims from retrieved sources will appear here once the backend is connected.",
      confidence: "high",
      citations: [
        { paper_id: "doi:10.1000/mock001", stance: "supports" },
        { paper_id: "doi:10.1000/mock003", stance: "supports" },
      ],
    },
    {
      claim_id: "c2",
      statement:
        "Placeholder claim 2. Evidence-backed statements and citation stances will be populated by the reviewer agent.",
      confidence: "low",
      citations: [
        { paper_id: "doi:10.1000/mock002", stance: "supports" },
        { paper_id: "doi:10.1000/mock001", stance: "contradicts" },
      ],
    },
    {
      claim_id: "c3",
      statement:
        "Placeholder claim 3. Confidence levels will reflect agreement across the analyzed placeholder or real sources.",
      confidence: "moderate",
      citations: [
        { paper_id: "doi:10.1000/mock003", stance: "supports" },
        { paper_id: "doi:10.1000/mock002", stance: "contextual" },
      ],
    },
  ],
  contradictions: [
    {
      topic: "Placeholder contradiction topic",
      summary:
        "Placeholder contradiction. Disagreements between retrieved sources will be summarized here once the backend is connected.",
      paper_ids: ["doi:10.1000/mock001", "doi:10.1000/mock002"],
    },
  ],
  research_gaps: [
    "Placeholder research gap 1. Identified gaps from the literature review will appear here once the backend is connected.",
    "Placeholder research gap 2. Areas with limited or inconclusive evidence will be listed here.",
    "Placeholder research gap 3. Suggested directions for future investigation will be added by the reporter agent.",
  ],
  references: [
    {
      paper_id: "doi:10.1000/mock001",
      title: "Sample Reference Source One (Placeholder)",
      authors: ["A. Author", "B. Researcher"],
      year: 2024,
      venue: "Placeholder Journal",
      source: "openalex",
      doi: "10.1000/mock001",
      url: "https://doi.org/10.1000/mock001",
      abstract:
        "Placeholder abstract. Real source metadata and abstracts will come from the backend once it is connected.",
    },
    {
      paper_id: "doi:10.1000/mock002",
      title: "Sample Reference Source Two (Placeholder)",
      authors: ["C. Example", "D. Scholar"],
      year: 2023,
      venue: "Placeholder Proceedings",
      source: "crossref",
      doi: "10.1000/mock002",
      url: "https://doi.org/10.1000/mock002",
      abstract:
        "Placeholder abstract. Real source metadata and abstracts will come from the backend once it is connected.",
    },
    {
      paper_id: "doi:10.1000/mock003",
      title: "Sample Reference Source Three (Placeholder)",
      authors: ["E. Sample", "F. Writer"],
      year: 2025,
      venue: "Placeholder Preprint",
      source: "arxiv",
      doi: "10.1000/mock003",
      url: "https://doi.org/10.1000/mock003",
      abstract:
        "Placeholder abstract. Real source metadata and abstracts will come from the backend once it is connected.",
    },
  ],
};
