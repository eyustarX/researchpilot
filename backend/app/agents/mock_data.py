"""Deterministic Day-1 mock agent nodes aligned with docs/contracts.md."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

from app.agents.state import ResearchState

DEFAULT_DEMO_QUESTION = (
    "How can machine learning improve road damage detection in developing countries?"
)

_MOCK_SUB_QUESTIONS: list[str] = [
    "Which lightweight computer vision models perform reliably on low-cost smartphone or dashcam road imagery?",
    "How well do road damage detection models trained in high-income regions transfer to developing-country road conditions?",
    "What dataset and deployment constraints limit automated road monitoring in low-resource municipalities?",
]

_MOCK_SEARCH_QUERIES: list[str] = [
    "machine learning road damage detection developing countries",
    "smartphone dashcam pothole crack detection YOLO CNN",
    "transfer learning road distress dataset generalization",
]

_MOCK_PAPERS: list[dict[str, Any]] = [
    {
        "paper_id": "doi:10.1109/access.2023.1001",
        "title": "Lightweight YOLOv8 Road Crack and Pothole Detection Using Smartphone Imagery",
        "authors": ["A. Mensah", "K. Boateng"],
        "year": 2023,
        "venue": "IEEE Access",
        "source": "openalex",
        "doi": "10.1109/access.2023.1001",
        "url": "https://doi.org/10.1109/access.2023.1001",
        "abstract": (
            "This study evaluates a quantized YOLOv8n detector mounted on budget smartphones "
            "across urban paved roads, reaching an 84.2% F1-score while running near real time."
        ),
    },
    {
        "paper_id": "doi:10.1016/j.autcon.2024.1052",
        "title": "Cross-Region Domain Shift in Deep Learning Road Distress Inspection",
        "authors": ["L. Morales", "R. Silva"],
        "year": 2024,
        "venue": "Automation in Construction",
        "source": "crossref",
        "doi": "10.1016/j.autcon.2024.1052",
        "url": "https://doi.org/10.1016/j.autcon.2024.1052",
        "abstract": (
            "Models trained exclusively on East Asian and European pavement benchmarks suffer a 21% "
            "F1-score degradation when evaluated on unpaved and heavily weathered roads in developing regions."
        ),
    },
    {
        "paper_id": "arxiv:2402.04190",
        "title": "Few-Shot Transfer Learning for Low-Resource Municipal Pavement Maintenance",
        "authors": ["S. Tesfaye", "D. Bekele"],
        "year": 2024,
        "venue": "arXiv",
        "source": "arxiv",
        "doi": None,
        "url": "https://arxiv.org/abs/2402.04190",
        "abstract": (
            "Fine-tuning pretrained detectors with just 600 locally annotated road frames recovers "
            "cross-region precision and enables prioritizing severe potholes under constrained municipal budgets."
        ),
    },
    {
        "paper_id": "doi:10.3390/rs15082114",
        "title": "Crowdsourced Dashcam Video and Edge Inference for Rural Road Monitoring",
        "authors": ["P. Njoroge", "M. Ochieng"],
        "year": 2023,
        "venue": "Remote Sensing",
        "source": "openalex",
        "doi": "10.3390/rs15082114",
        "url": "https://doi.org/10.3390/rs15082114",
        "abstract": (
            "Combining public transit dashcams with compressed MobileNet-SSD models cuts survey costs, "
            "though dust, glare, and camera vibration remain key sources of false positives."
        ),
    },
]

_MOCK_EVIDENCE: list[dict[str, Any]] = [
    {
        "paper_id": "doi:10.1109/access.2023.1001",
        "methodology": "Quantized YOLOv8n object detector deployed on budget dashboard-mounted smartphones",
        "datasets": ["RDD2022", "Urban Paved Smartphone Subset (1,400 frames)"],
        "key_findings": [
            "Achieved 84.2% F1-score on paved roads using commodity smartphone hardware."
        ],
        "limitations": [
            "Evaluated only in daytime conditions on paved urban surfaces."
        ],
    },
    {
        "paper_id": "doi:10.1016/j.autcon.2024.1052",
        "methodology": "Cross-dataset domain shift evaluation comparing foreign vs. regional pavement imagery",
        "datasets": ["RDD2022", "Latin American Unpaved Road Survey"],
        "key_findings": [
            "Zero-shot transfer dropped F1-score by 21% on unpaved and heavily weathered roads."
        ],
        "limitations": [
            "Limited nocturnal and wet-season samples in the regional evaluation set."
        ],
    },
    {
        "paper_id": "arxiv:2402.04190",
        "methodology": "Few-shot transfer learning fine-tuned on small locally labeled municipal road imagery",
        "datasets": ["Addis Municipal Road Sample (600 images)", "RDD2022"],
        "key_findings": [
            "Fine-tuning with 600 local frames significantly recovered cross-region detection accuracy."
        ],
        "limitations": [
            "Preprint study without longitudinal municipal cost-benefit tracking."
        ],
    },
    {
        "paper_id": "doi:10.3390/rs15082114",
        "methodology": "Compressed MobileNet-SSD edge inference on transit-vehicle dashcam streams",
        "datasets": ["East African Transit Dashcam Corpus"],
        "key_findings": [
            "Crowdsourced transit dashcams lowered inspection costs compared with dedicated survey vans."
        ],
        "limitations": [
            "Dust, sun glare, and vehicle vibration increased false-positive detections."
        ],
    },
]

_MOCK_CLAIMS: list[dict[str, Any]] = [
    {
        "claim_id": "c1",
        "statement": (
            "Lightweight edge object detectors enable low-cost road damage screening via "
            "commodity smartphones and transit dashcams."
        ),
        "confidence": "high",
        "citations": [
            {"paper_id": "doi:10.1109/access.2023.1001", "stance": "supports"},
            {"paper_id": "doi:10.3390/rs15082114", "stance": "supports"},
        ],
    },
    {
        "claim_id": "c2",
        "statement": (
            "Models pretrained on foreign datasets generalize poorly to developing-country roads "
            "without local fine-tuning."
        ),
        "confidence": "moderate",
        "citations": [
            {"paper_id": "doi:10.1016/j.autcon.2024.1052", "stance": "supports"},
            {"paper_id": "arxiv:2402.04190", "stance": "contextual"},
        ],
    },
    {
        "claim_id": "c3",
        "statement": (
            "Small locally annotated fine-tuning sets (~600 images) mitigate domain shift "
            "and support practical maintenance prioritization."
        ),
        "confidence": "moderate",
        "citations": [
            {"paper_id": "arxiv:2402.04190", "stance": "supports"},
            {"paper_id": "doi:10.1016/j.autcon.2024.1052", "stance": "contradicts"},
        ],
    },
]

_MOCK_CONTRADICTIONS: list[dict[str, Any]] = [
    {
        "topic": "Cross-region transferability of pretrained road detectors",
        "summary": (
            "Cross-region evaluation reports a 21% F1-score drop under zero-shot transfer, "
            "whereas few-shot adaptation studies report high recovery using 600 local frames."
        ),
        "paper_ids": ["doi:10.1016/j.autcon.2024.1052", "arxiv:2402.04190"],
    }
]

_MOCK_GAPS: list[str] = [
    "Lack of large, standardized benchmark datasets covering unpaved, dusty, and poorly lit roads in developing regions.",
    "Limited longitudinal field evaluations measuring maintenance cost savings after model deployment.",
]


def mock_planner(state: ResearchState) -> ResearchState:
    """Return mock sub-questions and academic search queries."""
    question = (state.get("question") or "").strip() or DEFAULT_DEMO_QUESTION
    return {
        "sub_questions": list(_MOCK_SUB_QUESTIONS),
        "search_queries": [question, *_MOCK_SEARCH_QUERIES[:2]],
    }


def mock_literature(_state: ResearchState) -> ResearchState:
    """Return mock normalized PaperRecord entries across OpenAlex, Crossref, and arXiv."""
    return {"papers": deepcopy(_MOCK_PAPERS)}


def mock_evidence(_state: ResearchState) -> ResearchState:
    """Return mock EvidenceRecord extractions mapped to retrieved papers."""
    return {"evidence": deepcopy(_MOCK_EVIDENCE)}


def mock_reviewer(_state: ResearchState) -> ResearchState:
    """Return mock synthesized claims, contradictions, and research gaps."""
    return {
        "claims": deepcopy(_MOCK_CLAIMS),
        "contradictions": deepcopy(_MOCK_CONTRADICTIONS),
        "research_gaps": list(_MOCK_GAPS),
    }


def mock_reporter(state: ResearchState) -> ResearchState:
    """Compile a contract-compliant mock report and Evidence Map payload."""
    question = (state.get("question") or "").strip() or DEFAULT_DEMO_QUESTION
    papers = state.get("papers") or deepcopy(_MOCK_PAPERS)
    evidence = state.get("evidence") or deepcopy(_MOCK_EVIDENCE)
    claims = state.get("claims") or deepcopy(_MOCK_CLAIMS)
    contradictions = state.get("contradictions") or deepcopy(_MOCK_CONTRADICTIONS)
    research_gaps = state.get("research_gaps") or list(_MOCK_GAPS)
    sub_questions = state.get("sub_questions") or list(_MOCK_SUB_QUESTIONS)

    ref_num_by_id = {p["paper_id"]: idx + 1 for idx, p in enumerate(papers)}
    references = [
        {
            "ref_number": idx + 1,
            "paper_id": p["paper_id"],
            "title": p["title"],
            "authors": p.get("authors", []),
            "year": p.get("year"),
            "venue": p.get("venue"),
            "source": p.get("source"),
            "doi": p.get("doi"),
            "url": p.get("url"),
        }
        for idx, p in enumerate(papers)
    ]

    methodology_comparisons = [
        {
            "ref_number": ref_num_by_id.get(item["paper_id"], 0),
            "paper_id": item["paper_id"],
            "methodology": item["methodology"],
            "datasets": item["datasets"],
            "limitations": item["limitations"],
        }
        for item in evidence
    ]

    executive_summary = (
        "Machine learning enables low-cost road damage detection in developing countries by pairing "
        "lightweight edge detectors (such as quantized YOLOv8n and MobileNet-SSD) with budget "
        "smartphones and transit dashcams [1, 4]. However, models trained exclusively on foreign "
        "benchmarks lose substantial accuracy under local unpaved road and lighting domain shifts [2], "
        "requiring targeted local fine-tuning [3]."
    )

    nodes: list[dict[str, Any]] = [
        {
            "id": claim["claim_id"],
            "type": "claim",
            "label": claim["statement"],
            "confidence": claim["confidence"],
        }
        for claim in claims
    ]
    for paper in papers:
        nodes.append(
            {
                "id": paper["paper_id"],
                "type": "paper",
                "label": paper["title"],
                "year": paper.get("year"),
                "venue": paper.get("venue"),
                "url": paper.get("url"),
                "ref_number": ref_num_by_id[paper["paper_id"]],
            }
        )

    edges: list[dict[str, Any]] = []
    for claim in claims:
        for citation in claim.get("citations", []):
            edges.append(
                {
                    "id": f"{claim['claim_id']}->{citation['paper_id']}",
                    "source": claim["claim_id"],
                    "target": citation["paper_id"],
                    "stance": citation["stance"],
                }
            )

    markdown_lines = [
        f"# {question}",
        "",
        "## Executive Summary",
        executive_summary,
        "",
        "## Key Findings",
        *[f"- [{c['confidence'].upper()}] {c['statement']}" for c in claims],
        "",
        "## Research Gaps",
        *[f"- {gap}" for gap in research_gaps],
    ]

    report: dict[str, Any] = {
        "title": question,
        "question": question,
        "sub_questions": sub_questions,
        "executive_summary": executive_summary,
        "sections": [
            {
                "id": "executive_summary",
                "heading": "Executive Summary",
                "content": executive_summary,
                "items": [],
            },
            {
                "id": "key_findings",
                "heading": "Key Findings & Verified Claims",
                "content": "\n".join(c["statement"] for c in claims),
                "items": claims,
            },
            {
                "id": "methodology_comparison",
                "heading": "Methodology & Dataset Comparison",
                "content": "\n".join(m["methodology"] for m in methodology_comparisons),
                "items": methodology_comparisons,
            },
            {
                "id": "contradictions",
                "heading": "Contradictions & Cross-Study Tensions",
                "content": "\n".join(c["summary"] for c in contradictions),
                "items": contradictions,
            },
            {
                "id": "research_gaps",
                "heading": "Research Gaps & Future Directions",
                "content": "\n".join(research_gaps),
                "items": research_gaps,
            },
        ],
        "claims": claims,
        "methodology_comparisons": methodology_comparisons,
        "contradictions": contradictions,
        "research_gaps": research_gaps,
        "references": references,
        "markdown": "\n".join(markdown_lines),
        "stats": {
            "total_papers_retrieved": len(papers),
            "total_references_cited": len(references),
            "verified_claims_count": len(claims),
            "contradictions_count": len(contradictions),
            "research_gaps_count": len(research_gaps),
        },
    }

    return {
        "report": report,
        "evidence_map": {"nodes": nodes, "edges": edges},
    }
