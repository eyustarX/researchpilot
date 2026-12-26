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
  ref_number?: number;
}

export interface ClaimRecord {
  claim_id: string;
  statement: string;
  confidence: "low" | "moderate" | "high";
  citations: ClaimCitation[];
  ref_numbers?: number[];
}

export interface ContradictionRecord {
  topic: string;
  summary: string;
  paper_ids: string[];
  ref_numbers?: number[];
}

export interface PaperRecord {
  number?: number;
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
    "Machine learning enables low-cost road condition monitoring in developing countries by running lightweight object detection models on consumer smartphones instead of expensive survey vehicles [1]. Across paved urban corridors in daylight, mobile vision pipelines identify major cracks and potholes with practical accuracy and support faster municipal maintenance prioritization [1][3]. However, performance can degrade substantially when models trained on foreign highway datasets encounter unpaved surfaces, shadows, or dust without local fine-tuning [1][2]. Pairing dashcam imagery with inertial sensor data helps filter false alarms, though broader local benchmark datasets and multi-season field validations remain essential [2][3].",
  claims: [
    {
      claim_id: "c1",
      statement:
        "Lightweight object detection models deployed on consumer smartphones can screen paved urban roads for cracks and potholes at much lower cost than dedicated inspection vehicles.",
      confidence: "high",
      ref_numbers: [1, 3],
      citations: [
        { paper_id: "doi:10.1000/mock001", stance: "supports", ref_number: 1 },
        { paper_id: "doi:10.1000/mock003", stance: "supports", ref_number: 3 },
      ],
    },
    {
      claim_id: "c2",
      statement:
        "Models pre-trained solely on foreign highway datasets retain reliable detection accuracy when deployed directly in developing countries without local fine-tuning.",
      confidence: "low",
      ref_numbers: [2, 1],
      citations: [
        { paper_id: "doi:10.1000/mock002", stance: "supports", ref_number: 2 },
        {
          paper_id: "doi:10.1000/mock001",
          stance: "contradicts",
          ref_number: 1,
        },
      ],
    },
    {
      claim_id: "c3",
      statement:
        "Combining dashcam imagery with smartphone accelerometer signals helps reduce false positives from shadows, dust, and surface patches on variable road surfaces.",
      confidence: "moderate",
      ref_numbers: [3, 2],
      citations: [
        { paper_id: "doi:10.1000/mock003", stance: "supports", ref_number: 3 },
        {
          paper_id: "doi:10.1000/mock002",
          stance: "contextual",
          ref_number: 2,
        },
      ],
    },
  ],
  contradictions: [
    {
      topic: "Zero-shot cross-regional transfer learning",
      summary:
        "One study reports usable zero-shot transfer across countries on well-maintained arterial roads [2], whereas another observes a sharp drop in F1-score on mixed local streets unless the model is fine-tuned with locally annotated imagery [1].",
      paper_ids: ["doi:10.1000/mock001", "doi:10.1000/mock002"],
      ref_numbers: [1, 2],
    },
  ],
  research_gaps: [
    "Few standardized, open benchmark datasets represent unpaved, gravel, and laterite rural roads common across developing regions.",
    "Limited field evaluations measure detector robustness during heavy rain, low-light dusk or nighttime capture, and dust occlusion.",
    "Insufficient longitudinal cost-benefit studies quantify actual maintenance savings from crowdsourced municipal road monitoring programs.",
  ],
  references: [
    {
      number: 1,
      paper_id: "doi:10.1000/mock001",
      title:
        "Lightweight Object Detection for Smartphone-Based Road Damage Monitoring (Mock Data)",
      authors: ["A. Bekele", "M. Tesfaye"],
      year: 2024,
      venue: "Journal of Transportation Engineering (Mock)",
      source: "openalex",
      doi: "10.1000/mock001",
      url: "https://doi.org/10.1000/mock001",
      abstract:
        "Mock abstract evaluating quantized YOLOv8 models running on mid-range Android smartphones mounted on urban vehicles, comparing paved arterial corridors against a locally annotated subset.",
    },
    {
      number: 2,
      paper_id: "doi:10.1000/mock002",
      title:
        "Cross-Regional Generalization of Automated Pavement Distress Models (Mock Data)",
      authors: ["S. Okafor", "R. Patel"],
      year: 2023,
      venue: "IEEE Access (Mock)",
      source: "crossref",
      doi: "10.1000/mock002",
      url: "https://doi.org/10.1000/mock002",
      abstract:
        "Mock abstract benchmarking how pavement defect detectors pre-trained on international highway datasets transfer across regions with differing road materials and camera angles.",
    },
    {
      number: 3,
      paper_id: "doi:10.1000/mock003",
      title:
        "Multimodal Vision and Accelerometer Screening for Unpaved Rural Roads (Mock Data)",
      authors: ["L. Nguyen", "D. Morales"],
      year: 2025,
      venue: "arXiv preprint (Mock)",
      source: "arxiv",
      doi: "10.1000/mock003",
      url: "https://doi.org/10.1000/mock003",
      abstract:
        "Mock abstract proposing a mobile fusion pipeline that pairs compressed dashcam imagery with smartphone accelerometer spikes to suppress false alarms caused by shadows and surface discoloration.",
    },
  ],
};

export interface EvidenceMapClaimNode {
  id: string;
  type: "claim";
  claim_id: string;
  label: string;
  confidence: "low" | "moderate" | "high";
  ref_numbers: number[];
}

export interface EvidenceMapPaperNode {
  id: string;
  type: "paper";
  paper_id: string;
  label: string;
  ref_number: number | null;
  authors: string[];
  year: number | null;
  venue: string;
  source: string;
  doi: string | null;
  url: string;
  methodology: string;
  datasets: string[];
  key_findings: string[];
  limitations: string[];
}

export type EvidenceMapNode = EvidenceMapClaimNode | EvidenceMapPaperNode;

export interface EvidenceMapEdge {
  id: string;
  source: string;
  target: string;
  claim_id: string;
  paper_id: string;
  stance: CitationStance;
  ref_number: number | null;
}

export interface EvidenceMapData {
  nodes: EvidenceMapNode[];
  edges: EvidenceMapEdge[];
}

// Mock Evidence Map payload matching backend/app/agents/reporter.py (_build_evidence_map).
// Claim IDs, paper IDs, reference numbers, and stances match mockResearchReport above.
export const mockEvidenceMap: EvidenceMapData = {
  nodes: [
    {
      id: "claim:c1",
      type: "claim",
      claim_id: "c1",
      label:
        "Lightweight object detection models deployed on consumer smartphones can screen paved urban roads for cracks and potholes at much lower cost than dedicated inspection vehicles.",
      confidence: "high",
      ref_numbers: [1, 3],
    },
    {
      id: "claim:c2",
      type: "claim",
      claim_id: "c2",
      label:
        "Models pre-trained solely on foreign highway datasets retain reliable detection accuracy when deployed directly in developing countries without local fine-tuning.",
      confidence: "low",
      ref_numbers: [2, 1],
    },
    {
      id: "claim:c3",
      type: "claim",
      claim_id: "c3",
      label:
        "Combining dashcam imagery with smartphone accelerometer signals helps reduce false positives from shadows, dust, and surface patches on variable road surfaces.",
      confidence: "moderate",
      ref_numbers: [3, 2],
    },
    {
      id: "paper:doi:10.1000/mock001",
      type: "paper",
      paper_id: "doi:10.1000/mock001",
      label:
        "Lightweight Object Detection for Smartphone-Based Road Damage Monitoring (Mock Data)",
      ref_number: 1,
      authors: ["A. Bekele", "M. Tesfaye"],
      year: 2024,
      venue: "Journal of Transportation Engineering (Mock)",
      source: "openalex",
      doi: "10.1000/mock001",
      url: "https://doi.org/10.1000/mock001",
      methodology:
        "Mock methodology: Quantized YOLOv8 models deployed on mid-range Android dashcams across urban corridors.",
      datasets: ["RDD2022 (Mock subset)", "Local Urban Road Survey (Mock)"],
      key_findings: [
        "Achieved practical daylight detection accuracy on paved streets at low hardware cost.",
        "Observed sharp accuracy drop without fine-tuning on locally captured imagery.",
      ],
      limitations: [
        "Reduced performance on unpaved rural roads and low-light captures.",
      ],
    },
    {
      id: "paper:doi:10.1000/mock002",
      type: "paper",
      paper_id: "doi:10.1000/mock002",
      label:
        "Cross-Regional Generalization of Automated Pavement Distress Models (Mock Data)",
      ref_number: 2,
      authors: ["S. Okafor", "R. Patel"],
      year: 2023,
      venue: "IEEE Access (Mock)",
      source: "crossref",
      doi: "10.1000/mock002",
      url: "https://doi.org/10.1000/mock002",
      methodology:
        "Mock methodology: Cross-region evaluation comparing zero-shot highway pre-training against fine-tuned baselines.",
      datasets: ["International Highway Benchmark (Mock)", "Arterial Test Set (Mock)"],
      key_findings: [
        "Zero-shot transfer remained usable on well-paved arterial roads with consistent markings.",
      ],
      limitations: [
        "Evaluation excluded gravel, laterite, and heavily weathered secondary roads.",
      ],
    },
    {
      id: "paper:doi:10.1000/mock003",
      type: "paper",
      paper_id: "doi:10.1000/mock003",
      label:
        "Multimodal Vision and Accelerometer Screening for Unpaved Rural Roads (Mock Data)",
      ref_number: 3,
      authors: ["L. Nguyen", "D. Morales"],
      year: 2025,
      venue: "arXiv preprint (Mock)",
      source: "arxiv",
      doi: "10.1000/mock003",
      url: "https://doi.org/10.1000/mock003",
      methodology:
        "Mock methodology: On-device fusion combining compressed vision inference with smartphone accelerometer spikes.",
      datasets: ["Mixed Rural & Urban Dashcam Set (Mock)"],
      key_findings: [
        "Multimodal filtering reduced false positives caused by shadows and surface discoloration.",
      ],
      limitations: [
        "Sensor calibration varies across vehicle suspensions and phone mounting rigs.",
      ],
    },
  ],
  edges: [
    {
      id: "c1->doi:10.1000/mock001:supports",
      source: "claim:c1",
      target: "paper:doi:10.1000/mock001",
      claim_id: "c1",
      paper_id: "doi:10.1000/mock001",
      stance: "supports",
      ref_number: 1,
    },
    {
      id: "c1->doi:10.1000/mock003:supports",
      source: "claim:c1",
      target: "paper:doi:10.1000/mock003",
      claim_id: "c1",
      paper_id: "doi:10.1000/mock003",
      stance: "supports",
      ref_number: 3,
    },
    {
      id: "c2->doi:10.1000/mock002:supports",
      source: "claim:c2",
      target: "paper:doi:10.1000/mock002",
      claim_id: "c2",
      paper_id: "doi:10.1000/mock002",
      stance: "supports",
      ref_number: 2,
    },
    {
      id: "c2->doi:10.1000/mock001:contradicts",
      source: "claim:c2",
      target: "paper:doi:10.1000/mock001",
      claim_id: "c2",
      paper_id: "doi:10.1000/mock001",
      stance: "contradicts",
      ref_number: 1,
    },
    {
      id: "c3->doi:10.1000/mock003:supports",
      source: "claim:c3",
      target: "paper:doi:10.1000/mock003",
      claim_id: "c3",
      paper_id: "doi:10.1000/mock003",
      stance: "supports",
      ref_number: 3,
    },
    {
      id: "c3->doi:10.1000/mock002:contextual",
      source: "claim:c3",
      target: "paper:doi:10.1000/mock002",
      claim_id: "c3",
      paper_id: "doi:10.1000/mock002",
      stance: "contextual",
      ref_number: 2,
    },
  ],
};
