"""End-to-end citation verification tests for the ResearchPilot pipeline (Mussie QA)."""

import re

from app.agents.planner import run_planner
from app.agents.reporter import run_reporter
from app.agents.state import ResearchState

BENCHMARK_QUESTION = (
    "How can machine learning improve road damage detection in developing countries?"
)


def _mock_literature(state: ResearchState) -> ResearchState:
    return {
        "papers": [
            {
                "paper_id": "doi:10.1109/access.2024.001",
                "title": "Smartphone-Based YOLOv8 Road Distress Detection in East Africa",
                "authors": ["A. Bekele", "M. Tadesse"],
                "year": 2024,
                "venue": "IEEE Access",
                "source": "openalex",
                "doi": "10.1109/access.2024.001",
                "url": "https://doi.org/10.1109/access.2024.001",
                "abstract": "Evaluates quantized YOLOv8n on dashcam images from paved and unpaved roads.",
            },
            {
                "paper_id": "arxiv:2402.12345",
                "title": "Domain Shift in Cross-Country Road Crack Segmentation",
                "authors": ["L. Chen", "R. Patel"],
                "year": 2024,
                "venue": "arXiv",
                "source": "arxiv",
                "doi": None,
                "url": "https://arxiv.org/abs/2402.12345",
                "abstract": "Shows 22% F1 drop across countries without local target-domain fine-tuning.",
            },
            {
                "paper_id": "doi:10.1016/j.autcon.2023.104900",
                "title": "Low-Cost Crowdsourced Accelerometer and Vision Fusion for Pothole Mapping",
                "authors": ["S. Mensah"],
                "year": 2023,
                "venue": "Automation in Construction",
                "source": "crossref",
                "doi": "10.1016/j.autcon.2023.104900",
                "url": "https://doi.org/10.1016/j.autcon.2023.104900",
                "abstract": "Combines mobile accelerometer spikes with lightweight CNN confirmation.",
            },
        ]
    }


def _mock_evidence(state: ResearchState) -> ResearchState:
    return {
        "evidence": [
            {
                "paper_id": "doi:10.1109/access.2024.001",
                "methodology": "Quantized YOLOv8n deployed on mid-range Android smartphones",
                "datasets": ["RDD2022", "East Africa Road Subset (1,500 images)"],
                "key_findings": ["Achieved 84.2% F1-score on paved urban roads at 24 FPS."],
                "limitations": ["Performance degraded on dusty unpaved roads and dusk lighting."],
            },
            {
                "paper_id": "arxiv:2402.12345",
                "methodology": "Cross-domain evaluation using SegFormer-B0 and MobileNet-SSD",
                "datasets": ["RDD2022", "Global South Rural Road Benchmark"],
                "key_findings": ["Zero-shot transfer suffered a 22% F1 drop compared to local fine-tuning."],
                "limitations": ["Limited rainy-season samples."],
            },
            {
                "paper_id": "doi:10.1016/j.autcon.2023.104900",
                "methodology": "Sensor fusion of smartphone IMU telemetry and MobileNetV2 classifier",
                "datasets": ["Accra Municipal Pothole Dataset"],
                "key_findings": ["Reduced false positives by 31% while lowering cellular upload bandwidth."],
                "limitations": ["Suspension differences across vehicle types affect IMU thresholds."],
            },
        ]
    }


def _mock_reviewer(state: ResearchState) -> ResearchState:
    return {
        "claims": [
            {
                "claim_id": "c1",
                "statement": "Quantized object detectors can run in real time on low-cost smartphones for road crack detection.",
                "confidence": "high",
                "citations": [{"paper_id": "doi:10.1109/access.2024.001", "stance": "supports"}],
            },
            {
                "claim_id": "c2",
                "statement": "Local fine-tuning is required to avoid severe cross-country accuracy degradation.",
                "confidence": "high",
                "citations": [
                    {"paper_id": "arxiv:2402.12345", "stance": "supports"},
                    {"paper_id": "doi:10.1109/access.2024.001", "stance": "contextual"},
                ],
            },
            {
                "claim_id": "c3",
                "statement": "Fusing smartphone IMU sensors with vision models improves pothole precision in bandwidth-limited regions.",
                "confidence": "moderate",
                "citations": [{"paper_id": "doi:10.1016/j.autcon.2023.104900", "stance": "supports"}],
            },
        ],
        "contradictions": [
            {
                "topic": "Zero-shot cross-region generalization",
                "summary": "Pretrained global datasets perform well on paved urban benchmarks but drop up to 22% F1 on local rural roads.",
                "paper_ids": ["doi:10.1109/access.2024.001", "arxiv:2402.12345"],
            }
        ],
        "research_gaps": [
            "Lack of open, standardized datasets covering unpaved rural and rainy-season roads in developing regions."
        ],
    }


def _assert_valid_citations(final_state: ResearchState) -> None:
    assert 3 <= len(final_state["sub_questions"]) <= 5
    assert 3 <= len(final_state["search_queries"]) <= 5

    report = final_state["report"]
    evidence_map = final_state["evidence_map"]
    paper_ids = {p["paper_id"] for p in final_state["papers"]}

    # Verify all references correspond to retrieved papers with valid URL or DOI
    ref_numbers = set()
    for ref in report["references"]:
        assert ref["paper_id"] in paper_ids
        assert ref["url"] or ref["doi"]
        ref_numbers.add(ref["number"])

    assert len(ref_numbers) == 3

    # Verify every [n] marker in markdown resolves to a real reference
    markers_in_markdown = {int(m) for m in re.findall(r"\[(\d+)\]", report["markdown"])}
    assert markers_in_markdown.issubset(ref_numbers)
    assert markers_in_markdown == ref_numbers

    # Verify every Evidence Map edge connects valid claim & paper nodes
    node_by_id = {node["id"]: node for node in evidence_map["nodes"]}
    assert len(evidence_map["edges"]) == 4
    for edge in evidence_map["edges"]:
        assert edge["source"] in node_by_id
        assert edge["target"] in node_by_id
        assert edge["paper_id"] in paper_ids
        assert edge["stance"] in {"supports", "contradicts", "contextual"}


def test_e2e_road_damage_citation_verification_sequential(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    state: ResearchState = {"question": BENCHMARK_QUESTION}
    for node_fn in (run_planner, _mock_literature, _mock_evidence, _mock_reviewer, run_reporter):
        state.update(node_fn(state))

    _assert_valid_citations(state)


def test_e2e_road_damage_citation_verification_langgraph(monkeypatch):
    import pytest

    langgraph_graph = pytest.importorskip("langgraph.graph")
    StateGraph = langgraph_graph.StateGraph
    START = langgraph_graph.START
    END = langgraph_graph.END

    monkeypatch.setenv("MOCK_MODE", "true")

    graph = StateGraph(ResearchState)
    graph.add_node("planner", run_planner)
    graph.add_node("literature", _mock_literature)
    graph.add_node("evidence", _mock_evidence)
    graph.add_node("reviewer", _mock_reviewer)
    graph.add_node("reporter", run_reporter)

    graph.add_edge(START, "planner")
    graph.add_edge("planner", "literature")
    graph.add_edge("literature", "evidence")
    graph.add_edge("evidence", "reviewer")
    graph.add_edge("reviewer", "reporter")
    graph.add_edge("reporter", END)

    compiled = graph.compile()
    final_state = compiled.invoke({"question": BENCHMARK_QUESTION})
    _assert_valid_citations(final_state)
