"""Tests for shared ResearchState contract and Day-1 mock LangGraph pipeline."""

from __future__ import annotations

from app.agents.graph import PIPELINE_STEPS, build_research_graph, run_mock_research
from app.agents.mock_data import DEFAULT_DEMO_QUESTION
from app.agents.state import REQUIRED_RESEARCH_STATE_KEYS, create_initial_state


def test_create_initial_state_contains_all_contract_keys() -> None:
    """Initial state must expose all ResearchState contract keys."""
    state = create_initial_state(DEFAULT_DEMO_QUESTION, session_id="sess-001")
    for key in REQUIRED_RESEARCH_STATE_KEYS:
        assert key in state
    assert state["session_id"] == "sess-001"
    assert state["question"] == DEFAULT_DEMO_QUESTION


def test_mock_graph_invoke_returns_grounded_contract_output() -> None:
    """Mock graph run should populate papers, evidence, claims, report, and map."""
    result = run_mock_research(DEFAULT_DEMO_QUESTION, session_id="sess-mock")

    assert len(result["sub_questions"]) >= 3
    assert len(result["search_queries"]) >= 3
    assert len(result["papers"]) >= 3
    assert len(result["evidence"]) == len(result["papers"])
    assert len(result["claims"]) >= 1
    assert len(result["contradictions"]) >= 1
    assert len(result["research_gaps"]) >= 1

    paper_ids = {paper["paper_id"] for paper in result["papers"]}
    for item in result["evidence"]:
        assert item["paper_id"] in paper_ids
    for claim in result["claims"]:
        assert len(claim["citations"]) >= 1
        for citation in claim["citations"]:
            assert citation["paper_id"] in paper_ids
            assert citation["stance"] in {"supports", "contradicts", "contextual"}

    report = result["report"]
    assert report["question"] == DEFAULT_DEMO_QUESTION
    assert len(report["references"]) == len(result["papers"])
    assert len(report["sections"]) == 5

    evidence_map = result["evidence_map"]
    assert len(evidence_map["nodes"]) == len(result["claims"]) + len(result["papers"])
    assert len(evidence_map["edges"]) >= len(result["claims"])


def test_env_var_enables_mock_mode_and_streams_all_steps(monkeypatch) -> None:
    """Setting USE_MOCK_AGENTS=true must work with zero-arg build_research_graph()."""
    monkeypatch.setenv("USE_MOCK_AGENTS", "true")
    graph = build_research_graph()
    initial = create_initial_state(DEFAULT_DEMO_QUESTION, session_id="sess-stream")

    emitted_steps: list[str] = []
    for chunk in graph.stream(initial, stream_mode="updates"):
        emitted_steps.extend(chunk.keys())

    assert tuple(emitted_steps) == PIPELINE_STEPS
