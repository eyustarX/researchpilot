from __future__ import annotations

import json
import os
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.agents.state import ResearchState

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass

DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")


class Citation(BaseModel):
    """Grounded link between a synthesized claim and a source paper."""

    paper_id: str = Field(description="Exact paper_id from the retrieved papers.")
    stance: Literal["supports", "contradicts", "contextual"] = Field(
        description="How the cited paper relates to the claim."
    )


class Claim(BaseModel):
    """Synthesized cross-study research claim with grounded citations."""

    claim_id: str = Field(description="Short unique identifier such as c1, c2.")
    statement: str = Field(description="Clear, evidence-backed research claim.")
    confidence: Literal["high", "moderate", "low"] = Field(
        description="Confidence level based on agreement and study quality."
    )
    citations: list[Citation] = Field(
        default_factory=list,
        description="Supporting, contradicting, or contextual paper citations.",
    )


class Contradiction(BaseModel):
    """Conflicting findings identified across two or more studies."""

    topic: str = Field(description="Specific topic or variable where studies disagree.")
    summary: str = Field(description="Concise explanation of the conflicting results.")
    paper_ids: list[str] = Field(
        default_factory=list,
        description="Exact paper_ids involved in the contradiction.",
    )


class ReviewOutput(BaseModel):
    """Critical review output matching docs/contracts.md."""

    claims: list[Claim] = Field(default_factory=list)
    contradictions: list[Contradiction] = Field(default_factory=list)
    research_gaps: list[str] = Field(default_factory=list)


def _get_gemini_client(client: Any | None = None) -> Any:
    """Return an existing Gemini client or initialize one from GEMINI_API_KEY."""
    if client is not None:
        return client
    from google import genai

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not set in the environment.")
    return genai.Client(api_key=api_key)


def _build_json_config() -> Any:
    """Build Gemini structured JSON config when google-genai is installed."""
    try:
        from google.genai import types

        return types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=ReviewOutput,
            temperature=0.1,
        )
    except ImportError:
        return {
            "response_mime_type": "application/json",
            "response_schema": ReviewOutput,
            "temperature": 0.1,
        }


def _build_review_prompt(
    question: str,
    papers: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
) -> str:
    """Build a compact cross-study comparison prompt from extracted evidence."""
    paper_index = {
        p.get("paper_id"): {
            "title": p.get("title"),
            "year": p.get("year"),
            "venue": p.get("venue"),
        }
        for p in papers
        if p.get("paper_id")
    }
    payload = {
        "research_question": question,
        "paper_metadata": paper_index,
        "extracted_evidence": evidence,
    }
    return (
        "You are a critical academic reviewer.\n"
        "Compare the extracted evidence across all studies to:\n"
        "1. Synthesize canonical claims with confidence (high, moderate, low) and "
        "cite exact paper_ids with stance (supports, contradicts, contextual).\n"
        "2. Identify concrete contradictions across two or more studies.\n"
        "3. Surface specific research gaps (missing regions, datasets, evaluation settings).\n"
        "Only cite paper_id values present in the input. Never invent paper_ids.\n\n"
        f"{json.dumps(payload, ensure_ascii=False, indent=2)}"
    )


def filter_grounded_review(
    review: ReviewOutput,
    valid_paper_ids: set[str],
) -> ReviewOutput:
    """Drop hallucinated paper_ids and keep only grounded claims and contradictions."""
    grounded_claims: list[Claim] = []
    for idx, claim in enumerate(review.claims, start=1):
        valid_citations = [
            c for c in claim.citations if c.paper_id in valid_paper_ids
        ]
        if not valid_citations:
            continue
        grounded_claims.append(
            Claim(
                claim_id=claim.claim_id or f"c{idx}",
                statement=claim.statement,
                confidence=claim.confidence,
                citations=valid_citations,
            )
        )

    grounded_contradictions: list[Contradiction] = []
    for contradiction in review.contradictions:
        unique_valid_ids = list(
            dict.fromkeys(
                pid for pid in contradiction.paper_ids if pid in valid_paper_ids
            )
        )
        if len(unique_valid_ids) < 2:
            continue
        grounded_contradictions.append(
            Contradiction(
                topic=contradiction.topic,
                summary=contradiction.summary,
                paper_ids=unique_valid_ids,
            )
        )

    cleaned_gaps = [gap.strip() for gap in review.research_gaps if gap and gap.strip()]
    return ReviewOutput(
        claims=grounded_claims,
        contradictions=grounded_contradictions,
        research_gaps=cleaned_gaps,
    )


def run_reviewer(state: ResearchState, *, client: Any | None = None) -> ResearchState:
    """Compare evidence across studies, detect contradictions, verify citations, and surface gaps."""
    evidence = state.get("evidence") or []
    if not evidence:
        return {
            "claims": [],
            "contradictions": [],
            "research_gaps": [],
        }

    papers = state.get("papers") or []
    question = state.get("question", "")
    valid_paper_ids = {
        str(p["paper_id"]).strip()
        for p in papers
        if p.get("paper_id")
    } or {
        str(e["paper_id"]).strip()
        for e in evidence
        if e.get("paper_id")
    }

    errors = list(state.get("errors") or [])
    try:
        genai_client = _get_gemini_client(client)
        prompt = _build_review_prompt(question, papers, evidence)
        response = genai_client.models.generate_content(
            model=DEFAULT_GEMINI_MODEL,
            contents=prompt,
            config=_build_json_config(),
        )

        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, ReviewOutput):
            raw_review = parsed
        elif isinstance(parsed, dict):
            raw_review = ReviewOutput.model_validate(parsed)
        else:
            raw_review = ReviewOutput.model_validate_json(response.text)

        grounded = filter_grounded_review(raw_review, valid_paper_ids)
        result: ResearchState = {
            "claims": [c.model_dump() for c in grounded.claims],
            "contradictions": [c.model_dump() for c in grounded.contradictions],
            "research_gaps": grounded.research_gaps,
        }
        if errors:
            result["errors"] = errors
        return result
    except Exception as exc:  # noqa: BLE001
        errors.append(f"reviewer: {exc}")
        return {
            "claims": [],
            "contradictions": [],
            "research_gaps": [],
            "errors": errors,
        }
