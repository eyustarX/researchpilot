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
  title: "Machine Learning for Road Damage Detection in Developing Countries",
  executive_summary:
    "Placeholder synthesis: Smartphone-based lightweight object detection models offer a low-cost path for monitoring road surface defects where dedicated inspection vehicles are unavailable. While detection accuracy is promising on paved urban roads in daylight, performance drops substantially on unpaved rural surfaces and under poor lighting, highlighting the need for localized datasets and transfer-learning adaptation.",
  claims: [
    {
      claim_id: "c1",
      statement:
        "Lightweight object detectors can run on low-cost smartphones to detect cracks and potholes on paved urban roads.",
      confidence: "high",
      citations: [
        { paper_id: "doi:10.1000/mock001", stance: "supports" },
        { paper_id: "doi:10.1000/mock003", stance: "supports" },
      ],
    },
    {
      claim_id: "c2",
      statement:
        "Models trained solely on foreign highway datasets maintain strong accuracy when deployed directly in developing regions without fine-tuning.",
      confidence: "low",
      citations: [
        { paper_id: "doi:10.1000/mock002", stance: "supports" },
        { paper_id: "doi:10.1000/mock001", stance: "contradicts" },
      ],
    },
    {
      claim_id: "c3",
      statement:
        "Combining dashcam imagery with smartphone accelerometer signals reduces false positives caused by shadows and surface patches.",
      confidence: "moderate",
      citations: [
        { paper_id: "doi:10.1000/mock003", stance: "supports" },
        { paper_id: "doi:10.1000/mock002", stance: "contextual" },
      ],
    },
  ],
  contradictions: [
    {
      topic: "Cross-region transfer learning performance",
      summary:
        "One placeholder study reports strong zero-shot transfer across countries on paved arterial roads, whereas another observes a steep drop in F1-score without fine-tuning on locally captured road imagery.",
      paper_ids: ["doi:10.1000/mock001", "doi:10.1000/mock002"],
    },
  ],
  research_gaps: [
    "Lack of standardized benchmark datasets covering unpaved, gravel, and laterite rural roads in developing countries.",
    "Limited field evaluations of model robustness during rainy seasons, nighttime capture, and dust occlusion.",
    "Few cost-benefit studies measuring long-term maintenance savings from crowdsourced municipal road monitoring.",
  ],
  references: [
    {
      paper_id: "doi:10.1000/mock001",
      title:
        "Deep Learning for Road Damage Detection in Low-Resource Settings (Placeholder)",
      authors: ["A. Researcher", "B. Author"],
      year: 2024,
      venue: "IEEE Access",
      source: "openalex",
      doi: "10.1000/mock001",
      url: "https://doi.org/10.1000/mock001",
      abstract:
        "Placeholder abstract evaluating lightweight YOLOv8 models trained on smartphone dashcam imagery across paved urban streets and a small local road subset.",
    },
    {
      paper_id: "doi:10.1000/mock002",
      title:
        "Cross-Regional Generalization of Automated Pavement Inspection Models (Placeholder)",
      authors: ["C. Example", "D. Scholar"],
      year: 2023,
      venue: "Journal of Transportation Engineering",
      source: "crossref",
      doi: "10.1000/mock002",
      url: "https://doi.org/10.1000/mock002",
      abstract:
        "Placeholder abstract investigating how road defect detectors pre-trained on international highway benchmarks transfer to newly sampled arterial roads.",
    },
    {
      paper_id: "doi:10.1000/mock003",
      title:
        "Fusing Smartphone Vision and Accelerometer Data for Pothole Screening (Placeholder)",
      authors: ["E. Sample", "F. Writer"],
      year: 2025,
      venue: "arXiv preprint",
      source: "arxiv",
      doi: "10.1000/mock003",
      url: "https://doi.org/10.1000/mock003",
      abstract:
        "Placeholder abstract proposing a multimodal mobile pipeline that pairs compressed vision inference with inertial sensor spikes to cut false alarms.",
    },
  ],
};
