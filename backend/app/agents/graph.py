"""LangGraph workflow assembly (owned by Eyob)."""

from __future__ import annotations

import os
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

PIPELINE_STEPS: tuple[str, ...] = (
    "planner",
    "literature",
    "evidence",
    "reviewer",
    "reporter",
)

_TRUTHY_VALUES = {"1", "true", "yes", "on"}


def is_mock_mode(use_mock: bool | None = None) -> bool:
    """Return True when the pipeline should execute Day-1 mock agent nodes."""
    if use_mock is not None:
        return use_mock
    return os.getenv("USE_MOCK_AGENTS", "false").strip().lower() in _TRUTHY_VALUES


def build_research_graph(use_mock: bool | None = None):
    """Construct and compile the ResearchPilot multi-agent LangGraph pipeline.

    Set ``use_mock=True`` or ``USE_MOCK_AGENTS=true`` to run with deterministic
    Day-1 sample data aligned with ``docs/contracts.md``.
    """
    mock_enabled = is_mock_mode(use_mock)
    nodes = (
        {
            "planner": mock_planner,
            "literature": mock_literature,
            "evidence": mock_evidence,
            "reviewer": mock_reviewer,
            "reporter": mock_reporter,
        }
        if mock_enabled
        else {
            "planner": run_planner,
            "literature": run_literature,
            "evidence": run_evidence,
            "reviewer": run_reviewer,
            "reporter": run_reporter,
        }
    )

    graph = StateGraph(ResearchState)
    for step_name in PIPELINE_STEPS:
        graph.add_node(step_name, nodes[step_name])

    graph.add_edge(START, PIPELINE_STEPS[0])
    for current_step, next_step in zip(PIPELINE_STEPS, PIPELINE_STEPS[1:]):
        graph.add_edge(current_step, next_step)
    graph.add_edge(PIPELINE_STEPS[-1], END)

    return graph.compile()


def run_mock_research(question: str, session_id: str = "mock-session") -> ResearchState:
    """Execute the full pipeline in mock mode for local smoke testing."""
    graph = build_research_graph(use_mock=True)
    return graph.invoke(create_initial_state(question=question, session_id=session_id))
