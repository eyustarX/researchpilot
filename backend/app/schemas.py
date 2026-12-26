"""Pydantic request and response schemas matching docs/contracts.md."""

from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

ResearchStatus = Literal["queued", "running", "completed", "failed"]
PipelineStep = Literal[
    "planner",
    "literature",
    "evidence",
    "reviewer",
    "reporter",
    "done",
]


class HealthResponse(BaseModel):
    """Health and database readiness probe response."""

    status: Literal["ok", "error"]
    database: Literal["ok", "unavailable"]


class ResearchRequest(BaseModel):
    """Payload to start a new multi-agent research session."""

    question: str = Field(
        ...,
        min_length=5,
        max_length=2000,
        description="Research question to investigate.",
        examples=[
            "How can machine learning improve road damage detection in developing countries?"
        ],
    )

    @field_validator("question")
    @classmethod
    def strip_and_validate_question(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Research question must be at least 5 non-whitespace characters.")
        return cleaned


class ResearchAcceptedResponse(BaseModel):
    """202 Accepted response returned when a research session is queued."""

    session_id: UUID
    status: Literal["queued"] = "queued"


class ResearchStatusResponse(BaseModel):
    """Live progress response for GET /api/research/{session_id}/status."""

    session_id: UUID
    status: ResearchStatus
    current_step: PipelineStep
    progress: int = Field(..., ge=0, le=100)
    question: str
    error_message: str | None = None


class ResearchNotReadyResponse(BaseModel):
    """Structured 409 Conflict body when report or evidence map is not ready."""

    detail: str
    session_id: UUID
    status: ResearchStatus
    current_step: PipelineStep
    progress: int = Field(..., ge=0, le=100)
    error_message: str | None = None


class ErrorDetailResponse(BaseModel):
    """Standard error payload returned on 404 responses."""

    detail: str


class ResearchReportResponse(BaseModel):
    """Structured report response for GET /api/research/{session_id}/report.

    Allows extra keys so additional fields emitted by ``reporter.py`` pass
    through without causing response validation errors.
    """

    model_config = ConfigDict(extra="allow")

    session_id: UUID
    question: str
    status: ResearchStatus
    title: str | None = None
    executive_summary: str | None = None
    sections: list[dict[str, Any]] = Field(default_factory=list)
    claims: list[dict[str, Any]] = Field(default_factory=list)
    contradictions: list[dict[str, Any]] = Field(default_factory=list)
    research_gaps: list[str] = Field(default_factory=list)
    references: list[dict[str, Any]] = Field(default_factory=list)


class ResearchLibraryItem(BaseModel):
    """Lightweight summary item returned by GET /api/research for reading feeds."""

    session_id: UUID
    question: str
    title: str
    executive_summary: str = ""
    category: str = "General"
    status: ResearchStatus
    paper_count: int = 0
    claim_count: int = 0
    contradiction_count: int = 0
    gap_count: int = 0
    created_at: str | None = None
    updated_at: str | None = None


class ResearchLibraryResponse(BaseModel):
    """List response for GET /api/research."""

    items: list[ResearchLibraryItem] = Field(default_factory=list)
    total: int = 0


class PaperSearchItem(BaseModel):
    """Normalized academic paper returned by GET /api/papers."""

    paper_id: str
    title: str
    authors: list[str] = Field(default_factory=list)
    year: int | None = None
    venue: str | None = None
    source: str
    doi: str | None = None
    url: str | None = None
    abstract: str | None = None


class PaperSearchResponse(BaseModel):
    """Live OpenAlex / Crossref / arXiv paper search response."""

    query: str
    items: list[PaperSearchItem] = Field(default_factory=list)
    total: int = 0
    cached: bool = False
    warnings: list[str] = Field(default_factory=list)


class EvidenceMapResponse(BaseModel):
    """Graph payload for GET /api/research/{session_id}/evidence-map."""

    model_config = ConfigDict(extra="allow")

    nodes: list[dict[str, Any]] = Field(
        default_factory=list,
        description="Claim and paper nodes for the interactive Evidence Map.",
    )
    edges: list[dict[str, Any]] = Field(
        default_factory=list,
        description=(
            "Directed edges linking claim_id and paper_id with stance "
            "('supports' | 'contradicts' | 'contextual')."
        ),
    )
