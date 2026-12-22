"""Shared LangGraph ResearchState definition (owned by Eyob)."""

from typing import Any, TypedDict


class ResearchState(TypedDict, total=False):
    """Shared state passed between ResearchPilot agents."""

    session_id: str
    question: str
    sub_questions: list[str]
    search_queries: list[str]
    papers: list[dict[str, Any]]
    evidence: list[dict[str, Any]]
    claims: list[dict[str, Any]]
    contradictions: list[dict[str, Any]]
    research_gaps: list[str]
    report: dict[str, Any]
    evidence_map: dict[str, Any]
    errors: list[str]
