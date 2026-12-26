"""Critical Reviewer Agent (Amazon Bedrock Converse API / Gemini)."""

from __future__ import annotations

import json
import re
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.agents.llm import get_bedrock_model_id, invoke_structured_json
from app.agents.state import ResearchState

_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
    "in", "into", "is", "it", "of", "on", "or", "that", "the", "to",
    "using", "with", "under", "across", "based", "via", "when", "without",
}
_TOKEN_RE = re.compile(r"[a-z0-9]{3,}")

_POSITIVE_CUES = {"achieve", "achieves", "achieved", "improve", "improves", "improved", "high", "effective", "outperform", "accurate"}
_NEGATIVE_CUES = {"drop", "drops", "dropped", "degrade", "degraded", "fail", "fails", "poor", "low", "lower", "worse", "limit", "limited"}

_GAP_TAXONOMY: tuple[tuple[str, tuple[str, ...], str], ...] = (
    (
        "unpaved_rural",
        ("unpaved", "rural", "gravel", "dirt", "mixed-surface"),
        "Limited evaluation on unpaved and rural road surfaces common in developing regions.",
    ),
    (
        "lighting_weather",
        ("night", "low-light", "dark", "rain", "fog", "weather", "shadow"),
        "Insufficient validation under nighttime, low-light, and adverse weather conditions.",
    ),
    (
        "edge_deployment",
        ("smartphone", "mobile", "android", "edge", "jetson", "raspberry", "fps", "quantiz"),
        "Limited benchmarking of inference latency and energy use on low-cost mobile/edge hardware.",
    ),
    (
        "developing_regions",
        ("developing", "africa", "asia", "latin america", "low-resource", "local"),
        "Scarcity of standardized, publicly available datasets collected directly in developing countries.",
    ),
)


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


def _tokenize(text: str) -> set[str]:
    """Extract normalized non-stopword tokens for lightweight similarity matching."""
    return {t for t in _TOKEN_RE.findall(text.lower()) if t not in _STOPWORDS}


def _evidence_text(item: dict[str, Any]) -> str:
    """Flatten one EvidenceRecord into searchable text."""
    parts = [
        str(item.get("methodology") or ""),
        " ".join(str(x) for x in (item.get("datasets") or [])),
        " ".join(str(x) for x in (item.get("key_findings") or [])),
        " ".join(str(x) for x in (item.get("limitations") or [])),
    ]
    return " ".join(parts)


def _cluster_evidence_findings(evidence: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Group papers with overlapping findings/methodology tokens into topic clusters."""
    entries: list[tuple[str, set[str]]] = []
    for item in evidence:
        pid = str(item.get("paper_id") or "").strip()
        if not pid:
            continue
        findings_text = " ".join(str(x) for x in (item.get("key_findings") or []))
        tokens = _tokenize(findings_text or str(item.get("methodology") or ""))
        if tokens:
            entries.append((pid, tokens))

    clusters: list[dict[str, Any]] = []
    visited: set[int] = set()
    for i, (pid_i, tok_i) in enumerate(entries):
        if i in visited:
            continue
        group_ids = [pid_i]
        group_tokens = set(tok_i)
        visited.add(i)
        for j in range(i + 1, len(entries)):
            if j in visited:
                continue
            pid_j, tok_j = entries[j]
            union_size = len(tok_i | tok_j)
            if union_size and (len(tok_i & tok_j) / union_size) >= 0.15:
                group_ids.append(pid_j)
                group_tokens |= tok_j
                visited.add(j)
        if len(group_ids) >= 2:
            clusters.append(
                {
                    "paper_ids": group_ids,
                    "shared_keywords": sorted(group_tokens)[:8],
                }
            )
    return clusters


def _find_contradiction_candidates(evidence: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Identify pairs of studies sharing datasets/methods with opposing outcome cues."""
    candidates: list[dict[str, Any]] = []
    for i in range(len(evidence)):
        ev_a = evidence[i]
        pid_a = str(ev_a.get("paper_id") or "").strip()
        if not pid_a:
            continue
        text_a = _evidence_text(ev_a)
        tok_a = _tokenize(text_a)
        ds_a = {str(d).strip().lower() for d in (ev_a.get("datasets") or []) if str(d).strip()}
        pos_a = bool(tok_a & _POSITIVE_CUES)
        neg_a = bool(tok_a & _NEGATIVE_CUES)

        for j in range(i + 1, len(evidence)):
            ev_b = evidence[j]
            pid_b = str(ev_b.get("paper_id") or "").strip()
            if not pid_b or pid_b == pid_a:
                continue
            text_b = _evidence_text(ev_b)
            tok_b = _tokenize(text_b)
            ds_b = {str(d).strip().lower() for d in (ev_b.get("datasets") or []) if str(d).strip()}
            pos_b = bool(tok_b & _POSITIVE_CUES)
            neg_b = bool(tok_b & _NEGATIVE_CUES)

            shared_ds = sorted(ds_a & ds_b)
            shared_terms = sorted((tok_a & tok_b) - _POSITIVE_CUES - _NEGATIVE_CUES)
            has_opposing_cues = (pos_a and neg_b) or (neg_a and pos_b)
            if has_opposing_cues and (shared_ds or len(shared_terms) >= 2):
                candidates.append(
                    {
                        "paper_ids": [pid_a, pid_b],
                        "shared_datasets": shared_ds,
                        "shared_topics": shared_terms[:6],
                    }
                )
    return candidates[:6]


_ROAD_DOMAIN_KEYWORDS = (
    "road",
    "pavement",
    "pothole",
    "asphalt",
    "crack detection",
    "highway",
    "street damage",
    "surface distress",
    "rdd2020",
    "rdd2022",
)


def _is_road_damage_domain(question: str, evidence: list[dict[str, Any]]) -> bool:
    """Return True only when the topic involves road/pavement damage detection."""
    corpus = " ".join([question, *(_evidence_text(item) for item in evidence)]).lower()
    return any(keyword in corpus for keyword in _ROAD_DOMAIN_KEYWORDS)


def _compute_coverage_gaps(
    evidence: list[dict[str, Any]],
    question: str = "",
) -> list[str]:
    """Check road-damage evidence against domain taxonomy to surface zero-coverage gaps."""
    if not evidence or not _is_road_damage_domain(question, evidence):
        return []
    combined_texts = [_evidence_text(item).lower() for item in evidence]
    gaps: list[str] = []
    for _key, keywords, gap_text in _GAP_TAXONOMY:
        covered_count = sum(
            1 for text in combined_texts if any(kw in text for kw in keywords)
        )
        if covered_count == 0:
            gaps.append(gap_text)
    return gaps


def _calibrate_confidence(
    citations: list[Citation],
    model_confidence: Literal["high", "moderate", "low"],
) -> Literal["high", "moderate", "low"]:
    """Calibrate claim confidence deterministically from citation support and agreement."""
    supports = sum(1 for c in citations if c.stance == "supports")
    contradicts = sum(1 for c in citations if c.stance == "contradicts")

    if supports >= 3 and contradicts == 0:
        return "high"
    if supports >= 2:
        return "moderate"
    if supports == 1:
        if model_confidence == "high":
            return "moderate"
        return model_confidence
    return "low"


def _build_review_prompt(
    question: str,
    papers: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
) -> str:
    """Build a structured cross-study comparison prompt with algorithmic pre-analysis hints."""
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
        "pre_analysis_hints": {
            "topic_clusters": _cluster_evidence_findings(evidence),
            "contradiction_candidates": _find_contradiction_candidates(evidence),
            "zero_coverage_dimensions": _compute_coverage_gaps(evidence, question),
        },
    }
    return (
        "You are a critical academic reviewer.\n"
        "Compare the extracted evidence across all studies (using pre_analysis_hints to avoid missing papers) to:\n"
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
    """Drop hallucinated paper_ids, deduplicate citations, and calibrate confidence."""
    grounded_claims: list[Claim] = []
    for idx, claim in enumerate(review.claims, start=1):
        seen_edges: set[tuple[str, str]] = set()
        valid_citations: list[Citation] = []
        for citation in claim.citations:
            if citation.paper_id not in valid_paper_ids:
                continue
            edge_key = (citation.paper_id, citation.stance)
            if edge_key in seen_edges:
                continue
            seen_edges.add(edge_key)
            valid_citations.append(citation)

        if not valid_citations:
            continue
        grounded_claims.append(
            Claim(
                claim_id=claim.claim_id or f"c{idx}",
                statement=claim.statement,
                confidence=_calibrate_confidence(valid_citations, claim.confidence),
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


def run_reviewer(
    state: ResearchState,
    *,
    client: Any | None = None,
    model: str | None = None,
) -> ResearchState:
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
        prompt = _build_review_prompt(question, papers, evidence)
        raw_review = invoke_structured_json(
            prompt,
            ReviewOutput,
            client=client,
            model_id=get_bedrock_model_id(model),
            temperature=0.1,
            max_tokens=2048,
        )

        grounded = filter_grounded_review(raw_review, valid_paper_ids)
        final_gaps = grounded.research_gaps or _compute_coverage_gaps(evidence, question)

        result: ResearchState = {
            "claims": [c.model_dump() for c in grounded.claims],
            "contradictions": [c.model_dump() for c in grounded.contradictions],
            "research_gaps": final_gaps,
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
