"""Evidence Extraction Agent (Amazon Bedrock Converse API)."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from app.agents.llm import get_bedrock_model_id, invoke_structured_json
from app.agents.state import ResearchState


class EvidenceRecord(BaseModel):
    """Structured evidence extracted from a single academic paper."""

    paper_id: str = Field(description="Exact paper_id from the source PaperRecord.")
    methodology: str = Field(
        description="Primary research method, model architecture, or experimental setup."
    )
    datasets: list[str] = Field(
        default_factory=list,
        description="Datasets, benchmarks, or data sources used in the study.",
    )
    key_findings: list[str] = Field(
        default_factory=list,
        description="Concise, quantitative or qualitative findings reported in the paper.",
    )
    limitations: list[str] = Field(
        default_factory=list,
        description="Reported limitations, edge cases, or scope constraints.",
    )


def _build_extraction_prompt(paper: dict[str, Any], question: str) -> str:
    """Build a focused prompt for extracting structured evidence from one paper."""
    authors = ", ".join(paper.get("authors") or []) or "Unknown"
    return (
        "You are an academic evidence extraction agent.\n"
        "Extract only facts explicitly supported by the paper metadata and abstract below. "
        "Do not invent metrics, datasets, or findings.\n\n"
        f"Research Question: {question}\n"
        f"paper_id: {paper.get('paper_id', '')}\n"
        f"Title: {paper.get('title', '')}\n"
        f"Authors: {authors}\n"
        f"Year: {paper.get('year', 'Unknown')}\n"
        f"Venue: {paper.get('venue', 'Unknown')}\n"
        f"Abstract: {paper.get('abstract', '')}\n"
    )


def _missing_abstract_record(paper_id: str) -> dict[str, Any]:
    """Return a safe fallback record when a paper has no abstract text."""
    return EvidenceRecord(
        paper_id=paper_id,
        methodology="Not reported in available metadata.",
        datasets=[],
        key_findings=[],
        limitations=["Abstract unavailable for automated evidence extraction."],
    ).model_dump()


def extract_paper_evidence(
    paper: dict[str, Any],
    question: str = "",
    *,
    client: Any | None = None,
    model: str | None = None,
) -> dict[str, Any]:
    """Extract structured EvidenceRecord fields for a single PaperRecord via Bedrock."""
    paper_id = str(paper.get("paper_id") or "").strip()
    if not paper_id:
        raise ValueError("PaperRecord is missing required 'paper_id'.")

    abstract = str(paper.get("abstract") or "").strip()
    if not abstract:
        return _missing_abstract_record(paper_id)

    prompt = _build_extraction_prompt(paper, question)
    record = invoke_structured_json(
        prompt,
        EvidenceRecord,
        client=client,
        model_id=get_bedrock_model_id(model),
        temperature=0.1,
        max_tokens=1024,
    )

    # Enforce exact source paper_id traceability regardless of model output.
    record.paper_id = paper_id
    return record.model_dump()


def run_evidence(state: ResearchState, *, client: Any | None = None) -> ResearchState:
    """Extract findings, methodologies, datasets, results, and limitations from retrieved papers."""
    papers = state.get("papers") or []
    question = state.get("question", "")
    errors = list(state.get("errors") or [])
    evidence_records: list[dict[str, Any]] = []

    for paper in papers:
        paper_id = paper.get("paper_id", "<unknown>")
        try:
            evidence_records.append(
                extract_paper_evidence(paper, question=question, client=client)
            )
        except Exception as exc:  # noqa: BLE001 - preserve pipeline resilience per paper
            errors.append(f"evidence[{paper_id}]: {exc}")

    result: ResearchState = {"evidence": evidence_records}
    if errors:
        result["errors"] = errors
    return result
