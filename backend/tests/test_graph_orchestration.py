"""Orchestration tests for retry guards, progress callbacks, and node wiring."""

from __future__ import annotations

import pytest

from app.agents.graph import (
    PIPELINE_STEPS,
    STEP_PROGRESS_PCT,
    build_research_graph,
    run_research_pipeline,
)
from app.agents.mock_data import DEFAULT_DEMO_QUESTION
from app.agents.state import ResearchState, create_initial_state


def test_progress_callbacks_fire_in_order_from_planner_to_done() -> None:
    """All pipeline step callbacks must fire sequentially ending at ('done', 100)."""
    events: list[tuple[str, int]] = []

    result = run_research_pipeline(
        DEFAULT_DEMO_QUESTION,
        session_id="sess-cb",
        use_mock=True,
        on_step=lambda step, pct: events.append((step, pct)),
    )

    assert result["report"]["question"] == DEFAULT_DEMO_QUESTION
    assert events == [
        ("planner", STEP_PROGRESS_PCT["planner"]),
        ("literature", STEP_PROGRESS_PCT["literature"]),
        ("evidence", STEP_PROGRESS_PCT["evidence"]),
        ("reviewer", STEP_PROGRESS_PCT["reviewer"]),
        ("reporter", STEP_PROGRESS_PCT["reporter"]),
        ("done", STEP_PROGRESS_PCT["done"]),
    ]


def test_retry_guard_recovers_after_transient_failures() -> None:
    """Nodes failing transiently within the <=2 retry budget should recover and finish."""
    attempts = {"literature": 0}

    def flaky_literature(_state: ResearchState) -> ResearchState:
        attempts["literature"] += 1
        if attempts["literature"] < 3:
            raise TimeoutError("Temporary OpenAlex timeout")
        return {
            "papers": [
                {
                    "paper_id": "doi:10.1000/test",
                    "title": "Test Paper",
                    "authors": ["A. Author"],
                    "year": 2024,
                    "venue": "TestConf",
                    "source": "openalex",
                    "doi": "10.1000/test",
                    "url": "https://doi.org/10.1000/test",
                    "abstract": "Test abstract.",
                }
            ]
        }

    result = run_research_pipeline(
        DEFAULT_DEMO_QUESTION,
        use_mock=True,
        max_retries=5,  # Must clamp to MAX_ALLOWED_RETRIES == 2 (3 total attempts)
        node_overrides={"literature": flaky_literature},
    )

    assert attempts["literature"] == 3
    assert len(result["papers"]) == 1
    assert result["errors"] == []


def test_exhausted_node_retries_record_error_and_apply_fallback() -> None:
    """Exhausting retries must clamp at 2 retries, record error, and avoid crashing."""
    attempts = {"planner": 0}

    def broken_planner(_state: ResearchState) -> ResearchState:
        attempts["planner"] += 1
        raise RuntimeError("Gemini quota exceeded")

    result = run_research_pipeline(
        DEFAULT_DEMO_QUESTION,
        use_mock=True,
        max_retries=10,  # Clamped to 2 retries => 3 attempts max
        node_overrides={"planner": broken_planner},
    )

    assert attempts["planner"] == 3
    assert result["search_queries"] == [DEFAULT_DEMO_QUESTION]
    assert any("planner failed after 3 attempt(s)" in err for err in result["errors"])
    assert "Gemini quota exceeded" in result["errors"][0]


def test_broken_reporter_omits_report_and_records_error() -> None:
    """Terminal reporter failure must record errors without emitting a fake report."""
    events: list[tuple[str, int]] = []

    def broken_reporter(_state: ResearchState) -> ResearchState:
        raise ValueError("Report compilation failed")

    result = run_research_pipeline(
        DEFAULT_DEMO_QUESTION,
        use_mock=True,
        max_retries=1,
        on_step=lambda step, pct: events.append((step, pct)),
        node_overrides={"reporter": broken_reporter},
    )

    assert result["report"] == {}
    assert any("reporter failed after 2 attempt(s)" in err for err in result["errors"])
    assert ("done", 100) not in events


def test_live_wiring_streams_all_pipeline_steps_cleanly(monkeypatch) -> None:
    """Default live graph wiring (non-mock) must compile and stream all 5 steps."""
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("USE_MOCK_AGENTS", "false")
    monkeypatch.setattr(
        "app.agents.graph.run_literature",
        lambda state: {"papers": []},
    )
    monkeypatch.setattr(
        "app.agents.llm.get_bedrock_client",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(RuntimeError("Bedrock offline in unit test")),
    )

    graph = build_research_graph(use_mock=False)
    initial = create_initial_state(DEFAULT_DEMO_QUESTION, session_id="sess-live-stubs")

    streamed_steps: list[str] = []
    for chunk in graph.stream(initial, stream_mode="updates"):
        streamed_steps.extend(chunk.keys())

    assert tuple(streamed_steps) == PIPELINE_STEPS


def test_faulty_progress_callback_does_not_crash_pipeline() -> None:
    """Progress callback exceptions must be swallowed safely."""

    def noisy_callback(_step: str, _pct: int) -> None:
        raise ConnectionError("DB telemetry unreachable")

    result = run_research_pipeline(
        DEFAULT_DEMO_QUESTION,
        use_mock=True,
        on_step=noisy_callback,
    )

    assert result["report"]["question"] == DEFAULT_DEMO_QUESTION


def test_unknown_node_override_raises_value_error() -> None:
    """Passing an invalid node name override should fail fast with ValueError."""
    with pytest.raises(ValueError, match="Unknown pipeline step override"):
        build_research_graph(node_overrides={"nonexistent": lambda state: state})
