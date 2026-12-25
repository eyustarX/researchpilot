"""Research Planner Agent (Amazon Bedrock Converse API)."""

from __future__ import annotations

import logging
from typing import Any

from pydantic import BaseModel, Field

from app.agents.llm import (
    DEFAULT_BEDROCK_MODEL_ID,
    get_bedrock_model_id,
    invoke_structured_json,
    is_mock_mode,
)
from app.agents.state import ResearchState

logger = logging.getLogger(__name__)

MIN_PLAN_ITEMS = 3
MAX_PLAN_ITEMS = 5


class PlannerPlan(BaseModel):
    """Structured LLM output decomposing a research question."""

    sub_questions: list[str] = Field(
        ...,
        min_length=MIN_PLAN_ITEMS,
        max_length=MAX_PLAN_ITEMS,
        description=(
            "3 to 5 focused academic sub-questions covering mechanisms, datasets, "
            "evaluation, deployment constraints, and limitations."
        ),
    )
    search_queries: list[str] = Field(
        ...,
        min_length=MIN_PLAN_ITEMS,
        max_length=MAX_PLAN_ITEMS,
        description=(
            "3 to 5 concise keyword-rich academic search queries suitable for "
            "OpenAlex, Crossref, and arXiv (avoid complex boolean operators)."
        ),
    )


def _clean_topic(question: str) -> str:
    cleaned = " ".join(question.strip().split())
    return cleaned.rstrip("?.! ")


def _fallback_plan(question: str) -> PlannerPlan:
    """Deterministic 4-item plan used in mock mode or when Bedrock is unavailable."""
    topic = _clean_topic(question)
    short_topic = " ".join(topic.split()[:10])
    return PlannerPlan(
        sub_questions=[
            f"What primary methods and architectures address: {topic}?",
            f"Which datasets, benchmarks, and evaluation metrics are used for {short_topic}?",
            f"How do approaches for {short_topic} perform in resource-constrained or real-world settings?",
            f"What key limitations, failure modes, and research gaps remain in {short_topic}?",
        ],
        search_queries=[
            short_topic,
            f"{short_topic} benchmark dataset evaluation",
            f"{short_topic} deep learning lightweight deployment",
            f"{short_topic} survey limitations challenges",
        ],
    )


def _normalize_list(items: list[str], fallback_items: list[str]) -> list[str]:
    """Deduplicate, strip, and clamp a list of strings to 3-5 non-empty entries."""
    seen: set[str] = set()
    normalized: list[str] = []

    def _append_unique(source: list[str], limit: int) -> None:
        for raw in source:
            if len(normalized) >= limit:
                break
            item = " ".join(str(raw).split()).strip()
            if not item:
                continue
            key = item.lower()
            if key in seen:
                continue
            seen.add(key)
            normalized.append(item)

    _append_unique(items, MAX_PLAN_ITEMS)
    if len(normalized) < MIN_PLAN_ITEMS:
        _append_unique(fallback_items, MIN_PLAN_ITEMS)

    return normalized


def _build_prompt(question: str) -> str:
    return (
        "You are an expert academic research planner.\n"
        "Decompose the user's research question into 3 to 5 focused academic sub-questions "
        "and 3 to 5 targeted search queries for academic literature databases "
        "(OpenAlex, Crossref, and arXiv).\n\n"
        "Guidelines:\n"
        "- Sub-questions should cover complementary angles: core methods/models, datasets/benchmarks, "
        "real-world or resource-constrained deployment, and limitations/contradictions.\n"
        "- Search queries must be concise academic keyword phrases (4 to 10 words each), "
        "without quotes or complex boolean syntax, optimized for recall across OpenAlex, Crossref, and arXiv.\n\n"
        f"Research question: {question.strip()}"
    )


def plan_research_question(
    question: str,
    *,
    client: Any | None = None,
    model: str | None = None,
    max_retries: int = 2,
) -> tuple[PlannerPlan, list[str]]:
    """Generate 3-5 sub-questions and search queries using Amazon Bedrock."""
    warnings: list[str] = []
    cleaned_question = " ".join(question.split()).strip()
    if not cleaned_question:
        raise ValueError("Research question must not be empty.")

    fallback = _fallback_plan(cleaned_question)

    if is_mock_mode() and client is None:
        return fallback, warnings

    target_model = get_bedrock_model_id(model or DEFAULT_BEDROCK_MODEL_ID) if model else get_bedrock_model_id()
    prompt = _build_prompt(cleaned_question)

    last_error: Exception | None = None
    attempts = max(1, min(max_retries, 2) + 1)
    for attempt in range(attempts):
        try:
            plan = invoke_structured_json(
                prompt,
                PlannerPlan,
                client=client,
                model_id=target_model,
                temperature=0.2,
                max_tokens=1024,
            )
            normalized = PlannerPlan(
                sub_questions=_normalize_list(plan.sub_questions, fallback.sub_questions),
                search_queries=_normalize_list(plan.search_queries, fallback.search_queries),
            )
            return normalized, warnings
        except Exception as exc:  # pragma: no cover - exercised in unit tests
            last_error = exc
            logger.warning("Planner Bedrock call failed (attempt %d/%d): %s", attempt + 1, attempts, exc)

    msg = f"Planner fallback after {attempts} attempt(s): {last_error}"
    warnings.append(msg)
    return fallback, warnings


def run_planner(state: ResearchState) -> ResearchState:
    """Decompose the user's research question into targeted sub-questions and search queries."""
    existing_errors = list(state.get("errors", []))
    question = (state.get("question") or "").strip()
    if not question:
        existing_errors.append("Planner error: Research question must not be empty.")
        return {
            "sub_questions": [],
            "search_queries": [],
            "errors": existing_errors,
        }

    plan, warnings = plan_research_question(question)
    result: ResearchState = {
        "sub_questions": plan.sub_questions,
        "search_queries": plan.search_queries,
    }
    if warnings or existing_errors:
        result["errors"] = existing_errors + warnings
    return result
