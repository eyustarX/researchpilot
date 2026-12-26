"""Unit tests for Evidence Extraction and Critical Reviewer agents."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

# Ensure `app.*` imports resolve when running tests from repo or backend root.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.agents.evidence import EvidenceRecord, run_evidence
from app.agents.reviewer import ReviewOutput, run_reviewer


class _FakeBedrockClient:
    def __init__(self, payloads: list[dict]) -> None:
        self._payloads = payloads
        self._idx = 0

    def converse(self, **_kwargs):
        payload = self._payloads[self._idx]
        self._idx += 1
        return {"output": {"message": {"content": [{"text": json.dumps(payload)}]}}}


SAMPLE_PAPERS = [
    {
        "paper_id": "doi:10.1000/road1",
        "title": "Lightweight YOLOv8 for Pothole Detection",
        "authors": ["A. Researcher"],
        "year": 2024,
        "venue": "IEEE Access",
        "source": "openalex",
        "doi": "10.1000/road1",
        "url": "https://doi.org/10.1000/road1",
        "abstract": "We train YOLOv8 on RDD2022 and local dashcam images, achieving 84% F1 on paved roads.",
    },
    {
        "paper_id": "arxiv:2401.00001",
        "title": "Domain Shift in Unpaved Rural Road Damage Detection",
        "authors": ["B. Author"],
        "year": 2024,
        "venue": "arXiv",
        "source": "arxiv",
        "doi": None,
        "url": "https://arxiv.org/abs/2401.00001",
        "abstract": "Cross-country transfer drops F1 by 22% on unpaved roads without local fine-tuning.",
    },
    {
        "paper_id": "doi:10.1000/noabstract",
        "title": "Paper Without Abstract",
        "authors": ["C. Author"],
        "year": 2023,
        "venue": "Workshop",
        "source": "crossref",
        "doi": "10.1000/noabstract",
        "url": "https://doi.org/10.1000/noabstract",
        "abstract": "",
    },
]


class TestEvidenceAndReviewer(unittest.TestCase):
    def test_run_evidence_enforces_traceability_and_handles_missing_abstract(self) -> None:
        fake_client = _FakeBedrockClient(
            [
                {
                    # Deliberately wrong paper_id from model to verify code-level override.
                    "paper_id": "wrong-id",
                    "methodology": "YOLOv8 trained on dashcam imagery",
                    "datasets": ["RDD2022"],
                    "key_findings": ["84% F1 on paved roads"],
                    "limitations": ["Tested mainly on paved roads"],
                },
                {
                    "paper_id": "arxiv:2401.00001",
                    "methodology": "Cross-region transfer learning evaluation",
                    "datasets": ["Rural Road Dataset"],
                    "key_findings": ["22% F1 drop on unpaved roads without fine-tuning"],
                    "limitations": ["Small rural sample size"],
                },
            ]
        )

        result = run_evidence(
            {
                "question": "How can ML improve road damage detection in developing countries?",
                "papers": SAMPLE_PAPERS,
            },
            client=fake_client,
        )

        evidence = result["evidence"]
        self.assertEqual(len(evidence), 3)
        self.assertEqual(
            [e["paper_id"] for e in evidence],
            ["doi:10.1000/road1", "arxiv:2401.00001", "doi:10.1000/noabstract"],
        )
        for item in evidence:
            EvidenceRecord.model_validate(item)

        self.assertEqual(evidence[2]["key_findings"], [])
        self.assertIn("Abstract unavailable", evidence[2]["limitations"][0])

    def test_run_reviewer_filters_hallucinated_citations_and_contradictions(self) -> None:
        fake_client = _FakeBedrockClient(
            [
                {
                    "claims": [
                        {
                            "claim_id": "c1",
                            "statement": "Lightweight detectors work well on paved roads.",
                            "confidence": "moderate",
                            "citations": [
                                {"paper_id": "doi:10.1000/road1", "stance": "supports"},
                                {"paper_id": "doi:hallucinated/999", "stance": "supports"},
                            ],
                        },
                        {
                            "claim_id": "c2",
                            "statement": "Fully ungrounded claim.",
                            "confidence": "low",
                            "citations": [
                                {"paper_id": "doi:hallucinated/888", "stance": "supports"}
                            ],
                        },
                    ],
                    "contradictions": [
                        {
                            "topic": "Cross-country transferability",
                            "summary": "Performance drops significantly on unpaved roads without local fine-tuning.",
                            "paper_ids": [
                                "doi:10.1000/road1",
                                "arxiv:2401.00001",
                                "doi:hallucinated/999",
                            ],
                        },
                        {
                            "topic": "Invalid single-paper contradiction",
                            "summary": "Should be dropped because only one valid paper remains.",
                            "paper_ids": ["doi:10.1000/road1", "doi:hallucinated/999"],
                        },
                    ],
                    "research_gaps": [
                        "Lack of standardized unpaved rural road benchmarks in developing countries."
                    ],
                }
            ]
        )

        state = {
            "question": "How can ML improve road damage detection in developing countries?",
            "papers": SAMPLE_PAPERS,
            "evidence": [
                {
                    "paper_id": "doi:10.1000/road1",
                    "methodology": "YOLOv8",
                    "datasets": ["RDD2022"],
                    "key_findings": ["84% F1 on paved roads"],
                    "limitations": [],
                },
                {
                    "paper_id": "arxiv:2401.00001",
                    "methodology": "Transfer learning",
                    "datasets": ["Rural Road Dataset"],
                    "key_findings": ["22% drop on unpaved roads"],
                    "limitations": [],
                },
            ],
        }

        result = run_reviewer(state, client=fake_client)
        ReviewOutput.model_validate(result)

        valid_ids = {p["paper_id"] for p in SAMPLE_PAPERS}
        self.assertEqual(len(result["claims"]), 1)
        self.assertEqual(result["claims"][0]["claim_id"], "c1")
        self.assertEqual(
            [c["paper_id"] for c in result["claims"][0]["citations"]],
            ["doi:10.1000/road1"],
        )

        self.assertEqual(len(result["contradictions"]), 1)
        self.assertEqual(
            result["contradictions"][0]["paper_ids"],
            ["doi:10.1000/road1", "arxiv:2401.00001"],
        )
        for claim in result["claims"]:
            for citation in claim["citations"]:
                self.assertIn(citation["paper_id"], valid_ids)

        self.assertEqual(len(result["research_gaps"]), 1)

    def test_road_gap_taxonomy_skipped_for_unrelated_topics(self) -> None:
        from app.agents.reviewer import _compute_coverage_gaps

        battery_evidence = [
            {
                "paper_id": "doi:10.1000/bat1",
                "methodology": "Techno-economic modeling of lithium-iron-phosphate storage",
                "datasets": ["Microgrid Load Dataset"],
                "key_findings": ["LFP lowers lifecycle cost for rural microgrids."],
                "limitations": [],
            }
        ]
        self.assertEqual(
            _compute_coverage_gaps(
                battery_evidence,
                "What are the most effective battery storage technologies for rural microgrids?",
            ),
            [],
        )

        road_evidence = [
            {
                "paper_id": "doi:10.1000/road1",
                "methodology": "YOLOv8 on paved urban highway imagery",
                "datasets": ["RDD2022"],
                "key_findings": ["High precision on potholes."],
                "limitations": [],
            }
        ]
        self.assertGreater(
            len(
                _compute_coverage_gaps(
                    road_evidence,
                    "How can ML improve road damage detection in developing countries?",
                )
            ),
            0,
        )


if __name__ == "__main__":
    unittest.main()
