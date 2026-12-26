"""Evidence Extraction Agent (Amazon Bedrock Converse API / Gemini)."""

from __future__ import annotations

import logging
import re
import time
from typing import Any

from pydantic import BaseModel, Field

from app.agents.llm import get_bedrock_model_id, invoke_structured_json
from app.agents.state import ResearchState

logger = logging.getLogger(__name__)

_TRANSIENT_MARKERS = ("429", "503", "504", "timeout", "timed out", "temporarily unavailable")
_DATASET_CANONICAL_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\brdd[\s\-_]*2022\b", re.IGNORECASE), "RDD2022"),
    (re.compile(r"\brdd[\s\-_]*2020\b", re.IGNORECASE), "RDD2020"),
    (re.compile(r"\bcoco\b", re.IGNORECASE), "COCO"),
    (re.compile(r"\bimagenet\b", re.IGNORECASE), "ImageNet"),
    (re.compile(r"\bkitti\b", re.IGNORECASE), "KITTI"),
    (re.compile(r"\bcityscapes\b", re.IGNORECASE), "Cityscapes"),
    (re.compile(r"\bpothole[\s\-_]*600\b", re.IGNORECASE), "Pothole-600"),
)
_METRIC_RE = re.compile(
    r"\b\d+(?:,\d{3})*(?:\.\d+)?\s*(?:%|fps|ms|mAP|f1(?:-score)?|images?|frames?|samples?)\b",
    re.IGNORECASE,
)
_CONTEXT_KEYWORDS = (
    "unpaved",
    "rural",
    "urban",
    "paved",
    "night",
    "low-light",
    "rain",
    "smartphone",
    "mobile",
    "edge",
    "developing",
    "low-resource",
)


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


def _normalize_dataset_name(name: str) -> str:
    """Normalize common dataset name variants for cleaner cross-paper matching."""
    cleaned = " ".join(name.split()).strip()
    if not cleaned:
        return ""
    for pattern, canonical in _DATASET_CANONICAL_PATTERNS:
        if pattern.fullmatch(cleaned):
            return canonical
        cleaned = pattern.sub(canonical, cleaned)
    return cleaned


def _dedupe_strings(items: list[str]) -> list[str]:
    """Deduplicate non-empty strings case-insensitively while preserving order."""
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        cleaned = " ".join(str(item).split()).strip()
        if not cleaned:
            continue
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            result.append(cleaned)
    return result


def _extract_abstract_signals(abstract: str) -> dict[str, list[str]]:
    """Deterministically extract metrics and context keywords from an abstract."""
    metrics = _dedupe_strings(_METRIC_RE.findall(abstract))
    lower_abs = abstract.lower()
    contexts = [kw for kw in _CONTEXT_KEYWORDS if kw in lower_abs]
    return {"metrics": metrics, "contexts": contexts}


def _clean_evidence_record(record: EvidenceRecord, paper_id: str) -> EvidenceRecord:
    """Normalize datasets, deduplicate lists, and enforce source paper_id."""
    normalized_datasets = _dedupe_strings(
        [_normalize_dataset_name(d) for d in record.datasets]
    )
    return EvidenceRecord(
        paper_id=paper_id,
        methodology=" ".join(record.methodology.split()).strip()
        or "Not reported in available metadata.",
        datasets=normalized_datasets,
        key_findings=_dedupe_strings(record.key_findings),
        limitations=_dedupe_strings(record.limitations),
    )


def _is_transient_error(exc: Exception) -> bool:
    """Return True if an exception looks like a transient API/network error."""
    if isinstance(exc, (TimeoutError, ConnectionError)):
        return True
    msg = str(exc).lower()
    return any(marker in msg for marker in _TRANSIENT_MARKERS)


def _build_extraction_prompt(paper: dict[str, Any], question: str) -> str:
    """Build a focused prompt for extracting structured evidence from one paper."""
    authors = ", ".join(paper.get("authors") or []) or "Unknown"
    abstract = str(paper.get("abstract") or "")
    signals = _extract_abstract_signals(abstract)
    signal_lines: list[str] = []
    if signals["metrics"]:
        signal_lines.append(f"Detected Metrics in Abstract: {', '.join(signals['metrics'])}")
    if signals["contexts"]:
        signal_lines.append(f"Detected Contexts in Abstract: {', '.join(signals['contexts'])}")
    signal_block = ("\n" + "\n".join(signal_lines)) if signal_lines else ""

    return (
        "You are an academic evidence extraction agent.\n"
        "Extract only facts explicitly supported by the paper metadata and abstract below. "
        "Preserve exact metrics and context conditions (e.g., paved vs. unpaved, daylight vs. night). "
        "Do not invent metrics, datasets, or findings.\n\n"
        f"Research Question: {question}\n"
        f"paper_id: {paper.get('paper_id', '')}\n"
        f"Title: {paper.get('title', '')}\n"
        f"Authors: {authors}\n"
        f"Year: {paper.get('year', 'Unknown')}\n"
        f"Venue: {paper.get('venue', 'Unknown')}\n"
        f"Abstract: {abstract}"
        f"{signal_block}\n"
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
    """Extract structured EvidenceRecord fields for a single PaperRecord."""
    paper_id = str(paper.get("paper_id") or "").strip()
    if not paper_id:
        raise ValueError("PaperRecord is missing required 'paper_id'.")

    abstract = str(paper.get("abstract") or "").strip()
    if not abstract:
        return _missing_abstract_record(paper_id)

    prompt = _build_extraction_prompt(paper, question)
    model_id = get_bedrock_model_id(model)

    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            record = invoke_structured_json(
                prompt,
                EvidenceRecord,
                client=client,
                model_id=model_id,
                temperature=0.1,
                max_tokens=1024,
            )
            cleaned = _clean_evidence_record(record, paper_id)
            return cleaned.model_dump()
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            if attempt == 0 and _is_transient_error(exc):
                logger.warning("Transient error extracting evidence for %s, retrying: %s", paper_id, exc)
                time.sleep(0.5)
                continue
            raise

    raise last_exc  # pragma: no cover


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
