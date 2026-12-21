"""Shared LangGraph ResearchState and contract definitions (owned by Eyob)."""

from __future__ import annotations

from typing import Any, Literal, TypedDict

CitationStance = Literal["supports", "contradicts", "contextual"]
ConfidenceLevel = Literal["high", "moderate", "low"]


class PaperRecordDict(TypedDict):
    """Normalized academic publication schema matching docs/contracts.md."""

    paper_id: str
    title: str
    authors: list[str]
    year: int | None
    venue: str | None
    source: str
    doi: str | None
    url: str | None
    abstract: str | None


class EvidenceRecordDict(TypedDict):
    """Structured empirical evidence extracted from a single paper."""

    paper_id: str
    methodology: str
    datasets: list[str]
    key_findings: list[str]
    limitations: list[str]


class CitationRefDict(TypedDict):
    """Grounded citation linking a synthesized claim to a retrieved paper."""

    paper_id: str
    stance: CitationStance


class ClaimRecordDict(TypedDict):
    """Synthesized research claim backed by one or more source papers."""

    claim_id: str
    statement: str
    confidence: ConfidenceLevel
    citations: list[CitationRefDict]


class ContradictionRecordDict(TypedDict):
    """Detected tension or disagreement between retrieved publications."""

    topic: str
    summary: str
    paper_ids: list[str]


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


REQUIRED_RESEARCH_STATE_KEYS: tuple[str, ...] = (
    "session_id",
    "question",
    "sub_questions",
    "search_queries",
    "papers",
    "evidence",
    "claims",
    "contradictions",
    "research_gaps",
    "report",
    "evidence_map",
    "errors",
)


def create_initial_state(question: str, session_id: str = "") -> ResearchState:
    """Create a normalized initial ResearchState matching docs/contracts.md."""
    return {
        "session_id": session_id,
        "question": question.strip(),
        "sub_questions": [],
        "search_queries": [],
        "papers": [],
        "evidence": [],
        "claims": [],
        "contradictions": [],
        "research_gaps": [],
        "report": {},
        "evidence_map": {"nodes": [], "edges": []},
        "errors": [],
    }
