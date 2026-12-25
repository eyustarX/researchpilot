"""Unit tests for the Citation-Backed Report Compiler agent (Mussie)."""

from types import SimpleNamespace

from app.agents.reporter import ExecutiveSummaryOutput, compile_report_and_map, run_reporter


def _sample_state():
    return {
        "question": "How can machine learning improve road damage detection in developing countries?",
        "sub_questions": [
            "Which lightweight object detectors run on low-cost smartphones?",
            "How well do road-damage models transfer across regions?",
        ],
        "papers": [
            {
                "paper_id": "doi:10.1000/xyz123",
                "title": "Deep Learning for Road Damage Detection in Low-Resource Settings",
                "authors": ["A. Researcher", "B. Author"],
                "year": 2024,
                "venue": "IEEE Access",
                "source": "openalex",
                "doi": "10.1000/xyz123",
                "url": "https://doi.org/10.1000/xyz123",
                "abstract": "Lightweight YOLOv8 trained on smartphone dashcam imagery.",
            },
            {
                "paper_id": "arxiv:2401.00001",
                "title": "Cross-Region Transferability of Pavement Crack Detectors",
                "authors": ["C. Scientist"],
                "year": 2024,
                "venue": "arXiv",
                "source": "arxiv",
                "doi": None,
                "url": "https://arxiv.org/abs/2401.00001",
                "abstract": "Evaluates domain shift across three countries.",
            },
        ],
        "evidence": [
            {
                "paper_id": "doi:10.1000/xyz123",
                "methodology": "Lightweight YOLOv8 trained on smartphone dashcam imagery",
                "datasets": ["RDD2022", "Local African Road Subset (1,200 images)"],
                "key_findings": ["Achieved 84.2% F1-score on paved roads under daylight conditions."],
                "limitations": ["Accuracy dropped significantly on unpaved roads and low-light captures."],
            },
            {
                "paper_id": "arxiv:2401.00001",
                "methodology": "Cross-country fine-tuning benchmark using MobileNetV3-SSD",
                "datasets": ["RDD2022", "Rural Dirt Road Benchmark"],
                "key_findings": ["Observed 22% F1 drop when transferring without local fine-tuning."],
                "limitations": ["Small rural test split."],
            },
        ],
        "claims": [
            {
                "claim_id": "c1",
                "statement": "Lightweight object detectors can run on low-cost smartphones for road crack detection.",
                "confidence": "moderate",
                "citations": [
                    {"paper_id": "doi:10.1000/xyz123", "stance": "supports"},
                    {"paper_id": "doi:10.9999/hallucinated", "stance": "supports"},
                ],
            },
            {
                "claim_id": "c2",
                "statement": "Unsupported claim with no valid paper.",
                "confidence": "low",
                "citations": [{"paper_id": "doi:10.9999/missing", "stance": "supports"}],
            },
        ],
        "contradictions": [
            {
                "topic": "Transfer learning across countries",
                "summary": "Models lose accuracy across regions without local fine-tuning.",
                "paper_ids": ["doi:10.1000/xyz123", "arxiv:2401.00001"],
            }
        ],
        "research_gaps": [
            "Lack of standardized benchmark datasets covering unpaved rural roads in developing countries."
        ],
    }


def test_compile_report_enforces_strict_grounding(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")
    state = _sample_state()

    report, evidence_map, warnings = compile_report_and_map(state)

    # Hallucinated citation and fully ungrounded claim c2 must be filtered out
    assert len(report["claims"]) == 1
    assert report["claims"][0]["claim_id"] == "c1"
    assert [c["paper_id"] for c in report["claims"][0]["citations"]] == ["doi:10.1000/xyz123"]
    assert any("ungrounded citation" in w for w in warnings)
    assert any("excluded claim 'c2'" in w for w in warnings)

    # References must be numbered [1..2] and mapped to real paper_id, doi, and url
    assert len(report["references"]) == 2
    ref1, ref2 = report["references"]
    assert ref1["number"] == 1
    assert ref1["paper_id"] == "doi:10.1000/xyz123"
    assert ref1["doi"] == "10.1000/xyz123"
    assert ref1["url"] == "https://doi.org/10.1000/xyz123"
    assert ref2["number"] == 2
    assert ref2["paper_id"] == "arxiv:2401.00001"
    assert ref2["url"] == "https://arxiv.org/abs/2401.00001"

    # Methodology comparison, contradictions, gaps, and markdown must be populated
    assert len(report["methodology_comparisons"]) == 2
    assert len(report["contradictions"]) == 1
    assert report["contradictions"][0]["ref_numbers"] == [1, 2]
    assert len(report["research_gaps"]) == 1
    assert "## References" in report["markdown"]
    assert "doi:10.1000/xyz123" in report["markdown"]

    # Evidence map nodes & edges must match docs/contracts.md
    node_ids = {node["id"] for node in evidence_map["nodes"]}
    assert "claim:c1" in node_ids
    assert "paper:doi:10.1000/xyz123" in node_ids
    assert "claim:c2" not in node_ids
    assert len(evidence_map["edges"]) == 1
    edge = evidence_map["edges"][0]
    assert edge["claim_id"] == "c1"
    assert edge["paper_id"] == "doi:10.1000/xyz123"
    assert edge["stance"] == "supports"
    assert edge["source"] in node_ids
    assert edge["target"] in node_ids


def test_compile_report_sanitizes_bedrock_summary_citations(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    monkeypatch.delenv("USE_MOCK_AGENTS", raising=False)

    class _FakeBedrockClient:
        def converse(self, **kwargs):
            return {
                "output": {
                    "message": {
                        "content": [
                            {
                                "text": (
                                    '{"executive_summary": "Lightweight smartphone detectors show '
                                    "promise [1], though cross-region transfer degrades without "
                                    'local data [2] and fabricated source [99]."}'
                                )
                            }
                        ]
                    }
                }
            }

    report, _, warnings = compile_report_and_map(_sample_state(), client=_FakeBedrockClient())

    assert "[1]" in report["executive_summary"]
    assert "[2]" in report["executive_summary"]
    assert "[99]" not in report["executive_summary"]
    assert not any("summary fallback" in w for w in warnings)


def test_run_reporter_preserves_prior_errors(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")
    state = _sample_state()
    state["errors"] = ["Literature warning: arXiv timed out"]

    result = run_reporter(state)

    assert result["report"]["title"] == state["question"]
    assert result["evidence_map"]["edges"]
    assert result["errors"][0] == "Literature warning: arXiv timed out"
