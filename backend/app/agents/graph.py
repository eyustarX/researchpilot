"""LangGraph workflow assembly with retry guards and progress callbacks (owned by Eyob)."""

from __future__ import annotations

from collections.abc import Callable, Mapping
import logging
import os
from typing import Any

from langgraph.graph import END, START, StateGraph

from app.agents.evidence import run_evidence
from app.agents.literature import run_literature
from app.agents.mock_data import (
    mock_evidence,
    mock_literature,
    mock_planner,
    mock_reporter,
    mock_reviewer,
)
from app.agents.planner import run_planner
from app.agents.reporter import run_reporter
from app.agents.reviewer import run_reviewer
from app.agents.state import ResearchState, create_initial_state

logger = logging.getLogger(__name__)

AgentNodeFn = Callable[[ResearchState], ResearchState]
ProgressCallback = Callable[[str, int], None]

PIPELINE_STEPS: tuple[str, ...] = (
    "planner",
    "literature",
    "evidence",
    "reviewer",
    "reporter",
)

STEP_PROGRESS_PCT: dict[str, int] = {
    "planner": 10,
    "literature": 30,
    "evidence": 55,
    "reviewer": 75,
    "reporter": 95,
    "done": 100,
}

MAX_ALLOWED_RETRIES = 2
_TRUTHY_VALUES = {"1", "true", "yes", "on"}


def is_mock_mode(use_mock: bool | None = None) -> bool:
    """Return True when the pipeline should execute Day-1 mock agent nodes."""
    if use_mock is not None:
        return use_mock
    return any(
        os.getenv(var_name, "").strip().lower() in _TRUTHY_VALUES
        for var_name in ("USE_MOCK_AGENTS", "MOCK_MODE", "RESEARCHPILOT_MOCK_MODE")
    )


def _clamp_retries(max_retries: int) -> int:
    """Clamp retry count between 0 and MAX_ALLOWED_RETRIES (2)."""
    return max(0, min(max_retries, MAX_ALLOWED_RETRIES))


def _notify_step(
    on_step: ProgressCallback | None,
    step_name: str,
    progress_pct: int,
) -> None:
    """Safely invoke the progress callback without crashing pipeline execution."""
    if on_step is None:
        return
    try:
        on_step(step_name, progress_pct)
    except Exception:
        logger.exception("Progress callback failed at step '%s'.", step_name)


def _fallback_for_step(step_name: str, state: ResearchState) -> dict[str, Any]:
    """Return safe fallback state updates when an agent fails after all retries."""
    question = str(state.get("question") or "").strip()
    fallback_queries = [question] if question else []
    fallbacks: dict[str, dict[str, Any]] = {
        "planner": {"sub_questions": fallback_queries, "search_queries": fallback_queries},
        "literature": {"papers": []},
        "evidence": {"evidence": []},
        "reviewer": {"claims": [], "contradictions": [], "research_gaps": []},
        "reporter": {},
    }
    return fallbacks.get(step_name, {})


def _wrap_agent_node(
    step_name: str,
    node_fn: AgentNodeFn,
    *,
    retries: int,
    on_step: ProgressCallback | None,
) -> AgentNodeFn:
    """Wrap an agent node with bounded retries, error capture, and step callbacks."""
    attempts = retries + 1

    def _wrapped(state: ResearchState) -> ResearchState:
        _notify_step(on_step, step_name, STEP_PROGRESS_PCT[step_name])
        last_exc: Exception | None = None

        for attempt in range(1, attempts + 1):
            try:
                raw_update = node_fn(state)
                update: dict[str, Any] = dict(raw_update) if isinstance(raw_update, dict) else {}
                if step_name == PIPELINE_STEPS[-1]:
                    _notify_step(on_step, "done", STEP_PROGRESS_PCT["done"])
                return update  # type: ignore[return-value]
            except Exception as exc:  # noqa: BLE001 - retry bounded transient errors per node
                last_exc = exc
                logger.warning(
                    "Agent '%s' failed (attempt %d/%d): %s",
                    step_name,
                    attempt,
                    attempts,
                    exc,
                )

        existing_errors = list(state.get("errors") or [])
        err_msg = (
            f"{step_name} failed after {attempts} attempt(s): "
            f"{type(last_exc).__name__}: {last_exc}"
        )
        fallback = _fallback_for_step(step_name, state)
        return {**fallback, "errors": [*existing_errors, err_msg]}  # type: ignore[return-value]

    return _wrapped


def _resolve_nodes(
    use_mock: bool | None,
    node_overrides: Mapping[str, AgentNodeFn] | None,
) -> dict[str, AgentNodeFn]:
    """Resolve the active node callables for mock or live orchestration."""
    nodes: dict[str, AgentNodeFn] = (
        {
            "planner": mock_planner,
            "literature": mock_literature,
            "evidence": mock_evidence,
            "reviewer": mock_reviewer,
            "reporter": mock_reporter,
        }
        if is_mock_mode(use_mock)
        else {
            "planner": run_planner,
            "literature": run_literature,
            "evidence": run_evidence,
            "reviewer": run_reviewer,
            "reporter": run_reporter,
        }
    )

    if node_overrides:
        unknown_steps = set(node_overrides) - set(PIPELINE_STEPS)
        if unknown_steps:
            raise ValueError(f"Unknown pipeline step override(s): {sorted(unknown_steps)}")
        nodes.update(node_overrides)

    return nodes


def build_research_graph(
    use_mock: bool | None = None,
    *,
    max_retries: int = MAX_ALLOWED_RETRIES,
    on_step: ProgressCallback | None = None,
    node_overrides: Mapping[str, AgentNodeFn] | None = None,
):
    """Construct and compile the ResearchPilot multi-agent LangGraph pipeline.

    - Supports zero-arg invocation (``build_research_graph()``) for FastAPI runner.
    - Wraps every node with bounded retries (clamped to ``<= 2`` retries).
    - Emits step progress callbacks across ``planner`` -> ``literature`` ->
      ``evidence`` -> ``reviewer`` -> ``reporter`` -> ``done``.
    """
    retries = _clamp_retries(max_retries)
    resolved_nodes = _resolve_nodes(use_mock, node_overrides)

    graph = StateGraph(ResearchState)
    for step_name in PIPELINE_STEPS:
        wrapped_fn = _wrap_agent_node(
            step_name,
            resolved_nodes[step_name],
            retries=retries,
            on_step=on_step,
        )
        graph.add_node(step_name, wrapped_fn)

    graph.add_edge(START, PIPELINE_STEPS[0])
    for current_step, next_step in zip(PIPELINE_STEPS, PIPELINE_STEPS[1:]):
        graph.add_edge(current_step, next_step)
    graph.add_edge(PIPELINE_STEPS[-1], END)

    return graph.compile()


def run_research_pipeline(
    question: str,
    session_id: str = "",
    *,
    use_mock: bool | None = None,
    max_retries: int = MAX_ALLOWED_RETRIES,
    on_step: ProgressCallback | None = None,
    node_overrides: Mapping[str, AgentNodeFn] | None = None,
) -> ResearchState:
    """Execute the full compiled ResearchPilot pipeline for a research question."""
    graph = build_research_graph(
        use_mock=use_mock,
        max_retries=max_retries,
        on_step=on_step,
        node_overrides=node_overrides,
    )
    return graph.invoke(create_initial_state(question=question, session_id=session_id))


def run_mock_research(question: str, session_id: str = "mock-session") -> ResearchState:
    """Execute the full pipeline in mock mode for local smoke testing."""
    return run_research_pipeline(question=question, session_id=session_id, use_mock=True)
