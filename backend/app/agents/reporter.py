"""Citation-Backed Report Compiler (owned by Mussie)."""

from __future__ import annotations

import logging
import os
import re
from typing import Any

from pydantic import BaseModel, Field

try:
    from google import genai
    from google.genai import types
except ImportError:  # pragma: no cover - allows mock/offline execution without google-genai
    genai = None  # type: ignore[assignment]
    types = None  # type: ignore[assignment]

from app.agents.planner import DEFAULT_GEMINI_MODEL, _get_api_key, _is_mock_mode
from app.agents.state import ResearchState

logger = logging.getLogger(__name__)

VALID_STANCES = {"supports", "contradicts", "contextual"}


class ExecutiveSummaryOutput(BaseModel):
    """Structured Gemini output for grounded executive synthesis."""

    executive_summary: str = Field(
        ...,
        description=(
            "A concise 1-2 paragraph academic synthesis grounded strictly in the provided "
            "verified claims, contradictions, and research gaps, citing sources only with [n] markers."
        ),
    )


def _clean_str(value: Any) -> str:
    return " ".join(str(value or "").split()).strip()


def _clean_str_list(values: Any) -> list[str]:
    if not isinstance(values, list):
        return []
    result: list[str] = []
    seen: set[str] = set()
    for item in values:
        text = _clean_str(item)
        if text and text.lower() not in seen:
            seen.add(text.lower())
            result.append(text)
    return result


def _resolve_paper_url(paper: dict[str, Any]) -> str:
    url = _clean_str(paper.get("url"))
    if url:
        return url
    doi = _clean_str(paper.get("doi"))
    if doi:
        clean_doi = doi.removeprefix("https://doi.org/").removeprefix("http://doi.org/").removeprefix("doi:")
        return f"https://doi.org/{clean_doi}"
    paper_id = _clean_str(paper.get("paper_id"))
    if paper_id.startswith("arxiv:"):
        return f"https://arxiv.org/abs/{paper_id.removeprefix('arxiv:')}"
    return ""


def _format_citation_markers(ref_numbers: list[int]) -> str:
    if not ref_numbers:
        return ""
    return " ".join(f"[{num}]" for num in ref_numbers)


def _ground_claims(
    raw_claims: list[dict[str, Any]],
    paper_by_id: dict[str, dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[str]]:
    """Filter claims so every kept claim has >= 1 valid retrieved paper_id."""
    verified: list[dict[str, Any]] = []
    warnings: list[str] = []

    for idx, claim in enumerate(raw_claims, start=1):
        if not isinstance(claim, dict):
            continue
        claim_id = _clean_str(claim.get("claim_id")) or f"c{idx}"
        statement = _clean_str(claim.get("statement"))
        confidence = _clean_str(claim.get("confidence")).lower() or "moderate"
        if confidence not in {"high", "moderate", "low"}:
            confidence = "moderate"

        raw_citations = claim.get("citations") or []
        valid_citations: list[dict[str, Any]] = []
        seen_pairs: set[tuple[str, str]] = set()
        for cit in raw_citations:
            if not isinstance(cit, dict):
                continue
            paper_id = _clean_str(cit.get("paper_id"))
            if not paper_id or paper_id not in paper_by_id:
                if paper_id:
                    warnings.append(
                        f"Reporter dropped ungrounded citation '{paper_id}' on claim '{claim_id}'."
                    )
                continue
            stance = _clean_str(cit.get("stance")).lower() or "supports"
            if stance not in VALID_STANCES:
                stance = "contextual"
            pair = (paper_id, stance)
            if pair in seen_pairs:
                continue
            seen_pairs.add(pair)
            valid_citations.append({"paper_id": paper_id, "stance": stance})

        if not statement or not valid_citations:
            warnings.append(
                f"Reporter excluded claim '{claim_id}' because it lacked a statement or valid paper_id."
            )
            continue

        verified.append(
            {
                "claim_id": claim_id,
                "statement": statement,
                "confidence": confidence,
                "citations": valid_citations,
            }
        )

    return verified, warnings


def _ground_contradictions(
    raw_contradictions: list[dict[str, Any]],
    paper_by_id: dict[str, dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[str]]:
    """Filter contradiction paper_ids to retrieved papers."""
    grounded: list[dict[str, Any]] = []
    warnings: list[str] = []

    for idx, item in enumerate(raw_contradictions, start=1):
        if not isinstance(item, dict):
            continue
        topic = _clean_str(item.get("topic")) or f"Cross-study contradiction {idx}"
        summary = _clean_str(item.get("summary"))
        if not summary:
            continue

        valid_ids: list[str] = []
        seen: set[str] = set()
        for raw_pid in item.get("paper_ids") or []:
            pid = _clean_str(raw_pid)
            if pid in paper_by_id and pid not in seen:
                seen.add(pid)
                valid_ids.append(pid)
            elif pid and pid not in paper_by_id:
                warnings.append(
                    f"Reporter dropped ungrounded paper_id '{pid}' from contradiction '{topic}'."
                )

        if not valid_ids:
            warnings.append(
                f"Reporter excluded contradiction '{topic}' because it lacked valid paper_id references."
            )
            continue

        grounded.append(
            {
                "topic": topic,
                "summary": summary,
                "paper_ids": valid_ids,
            }
        )

    return grounded, warnings


def _assign_reference_numbers(
    verified_claims: list[dict[str, Any]],
    contradictions: list[dict[str, Any]],
    evidence_records: list[dict[str, Any]],
    paper_by_id: dict[str, dict[str, Any]],
) -> tuple[dict[str, int], list[dict[str, Any]]]:
    """Assign deterministic [1..N] numbers to cited/compared retrieved papers."""
    ordered_ids: list[str] = []
    seen: set[str] = set()

    def _add(pid: str) -> None:
        if pid in paper_by_id and pid not in seen:
            seen.add(pid)
            ordered_ids.append(pid)

    for claim in verified_claims:
        for cit in claim["citations"]:
            _add(cit["paper_id"])

    for contra in contradictions:
        for pid in contra["paper_ids"]:
            _add(pid)

    for ev in evidence_records:
        if isinstance(ev, dict):
            _add(_clean_str(ev.get("paper_id")))

    if not ordered_ids and paper_by_id:
        for pid in paper_by_id:
            _add(pid)

    ref_number_by_id = {pid: i for i, pid in enumerate(ordered_ids, start=1)}
    references: list[dict[str, Any]] = []
    for pid in ordered_ids:
        paper = paper_by_id[pid]
        references.append(
            {
                "number": ref_number_by_id[pid],
                "paper_id": pid,
                "title": _clean_str(paper.get("title")) or pid,
                "authors": _clean_str_list(paper.get("authors")),
                "year": paper.get("year"),
                "venue": _clean_str(paper.get("venue")),
                "source": _clean_str(paper.get("source")),
                "doi": _clean_str(paper.get("doi")) or None,
                "url": _resolve_paper_url(paper),
            }
        )

    return ref_number_by_id, references


def _build_methodology_comparisons(
    evidence_records: list[dict[str, Any]],
    paper_by_id: dict[str, dict[str, Any]],
    ref_number_by_id: dict[str, int],
) -> list[dict[str, Any]]:
    """Build methodology/dataset/limitation comparison entries linked to ref numbers."""
    comparisons: list[dict[str, Any]] = []
    seen: set[str] = set()

    for ev in evidence_records:
        if not isinstance(ev, dict):
            continue
        pid = _clean_str(ev.get("paper_id"))
        if not pid or pid not in paper_by_id or pid in seen:
            continue
        seen.add(pid)
        paper = paper_by_id[pid]
        comparisons.append(
            {
                "paper_id": pid,
                "ref_number": ref_number_by_id.get(pid),
                "title": _clean_str(paper.get("title")) or pid,
                "year": paper.get("year"),
                "venue": _clean_str(paper.get("venue")),
                "methodology": _clean_str(ev.get("methodology")) or "Not specified in abstract.",
                "datasets": _clean_str_list(ev.get("datasets")),
                "key_findings": _clean_str_list(ev.get("key_findings")),
                "limitations": _clean_str_list(ev.get("limitations")),
            }
        )

    return comparisons


def _deterministic_summary(
    question: str,
    verified_claims: list[dict[str, Any]],
    contradictions: list[dict[str, Any]],
    research_gaps: list[str],
    references: list[dict[str, Any]],
) -> str:
    """Build a concise, strictly grounded executive summary without an LLM call."""
    if not references:
        return (
            f"No retrieved academic papers were available to synthesize evidence for: {question}."
            if question
            else "No retrieved academic papers were available to compile a report."
        )

    parts = [
        f"This synthesis evaluates {len(references)} peer-reviewed and preprint source(s) "
        f"addressing: {question}."
    ]
    if verified_claims:
        top_claims = []
        for claim in verified_claims[:3]:
            markers = _format_citation_markers(claim["ref_numbers"])
            top_claims.append(f"{claim['statement'].rstrip('.')} {markers}".strip() + ".")
        parts.append("Key evidence indicates: " + " ".join(top_claims))

    if contradictions:
        first_contra = contradictions[0]
        markers = _format_citation_markers(first_contra["ref_numbers"])
        parts.append(
            f"Cross-study analysis identified {len(contradictions)} area(s) of tension, "
            f"notably regarding {first_contra['topic']} {markers}.".replace(" .", ".")
        )

    if research_gaps:
        parts.append(
            f"Critical gaps remain, including: {research_gaps[0].rstrip('.')}."
        )

    return " ".join(parts)


def _sanitize_citation_markers(text: str, max_ref: int) -> str:
    """Remove any out-of-range [n] citation markers that do not map to references."""

    def _replace(match: re.Match[str]) -> str:
        num = int(match.group(1))
        return match.group(0) if 1 <= num <= max_ref else ""

    cleaned = re.sub(r"\[(\d+)\]", _replace, text)
    return " ".join(cleaned.split()).strip()


def _generate_executive_summary(
    question: str,
    verified_claims: list[dict[str, Any]],
    contradictions: list[dict[str, Any]],
    research_gaps: list[str],
    references: list[dict[str, Any]],
    *,
    client: Any | None = None,
    model: str | None = None,
) -> tuple[str, list[str]]:
    """Use Gemini (when configured) to write a grounded executive summary, with safe fallback."""
    fallback = _deterministic_summary(
        question, verified_claims, contradictions, research_gaps, references
    )
    warnings: list[str] = []

    if not references or (not verified_claims and not contradictions):
        return fallback, warnings

    if _is_mock_mode() and client is None:
        return fallback, warnings

    api_key = _get_api_key()
    if client is None and not api_key:
        return fallback, warnings

    if client is None and genai is None:
        return fallback, warnings

    active_client = client or genai.Client(api_key=api_key)
    target_model = model or os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    config_kwargs = {
        "temperature": 0.2,
        "response_mime_type": "application/json",
        "response_schema": ExecutiveSummaryOutput,
    }
    config = types.GenerateContentConfig(**config_kwargs) if types is not None else config_kwargs

    claim_lines = [
        f"- ({c['confidence']}) {c['statement']} {_format_citation_markers(c['ref_numbers'])}"
        for c in verified_claims
    ]
    contra_lines = [
        f"- {c['topic']}: {c['summary']} {_format_citation_markers(c['ref_numbers'])}"
        for c in contradictions
    ]
    gap_lines = [f"- {g}" for g in research_gaps]

    prompt = (
        "You are an academic research report compiler.\n"
        "Write a concise, objective executive summary (1 to 2 paragraphs) answering the research question "
        "STRICTLY from the verified claims, contradictions, and research gaps below.\n"
        f"Only use citation markers between [1] and [{len(references)}]. Do NOT invent citations, numbers, or claims.\n\n"
        f"Research Question: {question}\n\n"
        "Verified Claims:\n" + ("\n".join(claim_lines) or "- None") + "\n\n"
        "Contradictions:\n" + ("\n".join(contra_lines) or "- None") + "\n\n"
        "Research Gaps:\n" + ("\n".join(gap_lines) or "- None")
    )

    try:
        response = active_client.models.generate_content(
            model=target_model,
            contents=prompt,
            config=config,
        )
        parsed = getattr(response, "parsed", None)
        summary_text = ""
        if isinstance(parsed, ExecutiveSummaryOutput):
            summary_text = parsed.executive_summary
        elif isinstance(parsed, dict):
            summary_text = ExecutiveSummaryOutput.model_validate(parsed).executive_summary
        elif isinstance(getattr(response, "text", None), str) and response.text.strip():
            summary_text = ExecutiveSummaryOutput.model_validate_json(response.text).executive_summary

        sanitized = _sanitize_citation_markers(summary_text, len(references))
        if sanitized:
            return sanitized, warnings
    except Exception as exc:  # pragma: no cover - exercised in unit tests
        msg = f"Reporter summary fallback used after Gemini error: {exc}"
        logger.warning(msg)
        warnings.append(msg)

    return fallback, warnings


def _render_markdown(
    title: str,
    question: str,
    sub_questions: list[str],
    executive_summary: str,
    verified_claims: list[dict[str, Any]],
    methodology_comparisons: list[dict[str, Any]],
    contradictions: list[dict[str, Any]],
    research_gaps: list[str],
    references: list[dict[str, Any]],
) -> str:
    """Render a clean GitHub-flavored Markdown report with numbered References."""
    lines: list[str] = [f"# {title}", ""]
    if question:
        lines.extend([f"**Research Question:** {question}", ""])

    if sub_questions:
        lines.append("## Sub-Questions Investigated")
        for idx, sq in enumerate(sub_questions, start=1):
            lines.append(f"{idx}. {sq}")
        lines.append("")

    lines.extend(["## Executive Summary", executive_summary, ""])

    lines.append("## Key Findings & Verified Claims")
    if verified_claims:
        for claim in verified_claims:
            markers = _format_citation_markers(claim["ref_numbers"])
            lines.append(
                f"- **[{claim['confidence'].upper()}]** {claim['statement']} {markers}".rstrip()
            )
    else:
        lines.append("- No verified claims met strict grounding criteria.")
    lines.append("")

    lines.append("## Methodology & Dataset Comparison")
    if methodology_comparisons:
        lines.append("| Ref | Study | Methodology | Datasets | Key Limitations |")
        lines.append("| :--- | :--- | :--- | :--- | :--- |")
        for row in methodology_comparisons:
            ref_label = f"[{row['ref_number']}]" if row.get("ref_number") else "-"
            study = row["title"].replace("|", "\\|")
            method = row["methodology"].replace("|", "\\|")
            datasets = (", ".join(row["datasets"]) or "Not specified").replace("|", "\\|")
            limits = ("; ".join(row["limitations"]) or "Not specified").replace("|", "\\|")
            lines.append(f"| {ref_label} | {study} | {method} | {datasets} | {limits} |")
    else:
        lines.append("No extracted study methodologies available.")
    lines.append("")

    lines.append("## Contradictions & Cross-Study Tensions")
    if contradictions:
        for contra in contradictions:
            markers = _format_citation_markers(contra["ref_numbers"])
            lines.append(f"- **{contra['topic']}:** {contra['summary']} {markers}".rstrip())
    else:
        lines.append("- No direct contradictions identified across the reviewed studies.")
    lines.append("")

    lines.append("## Research Gaps & Future Directions")
    if research_gaps:
        for gap in research_gaps:
            lines.append(f"- {gap}")
    else:
        lines.append("- No explicit research gaps recorded.")
    lines.append("")

    lines.append("## References")
    if references:
        for ref in references:
            authors_str = ", ".join(ref["authors"][:4])
            if len(ref["authors"]) > 4:
                authors_str += " et al."
            meta_parts = [p for p in [authors_str, str(ref["year"]) if ref.get("year") else "", ref.get("venue", "")] if p]
            meta = " — ".join(meta_parts)
            doi_part = f" DOI: `{ref['doi']}`." if ref.get("doi") else ""
            url_part = f" ({ref['url']})" if ref.get("url") else ""
            lines.append(
                f"{ref['number']}. **{ref['title']}**{f' — {meta}' if meta else ''}.{doi_part}{url_part} `[id: {ref['paper_id']}]`"
            )
    else:
        lines.append("No references cited.")

    return "\n".join(lines).strip() + "\n"


def _build_evidence_map(
    verified_claims: list[dict[str, Any]],
    paper_by_id: dict[str, dict[str, Any]],
    evidence_by_id: dict[str, dict[str, Any]],
    ref_number_by_id: dict[str, int],
) -> dict[str, Any]:
    """Build Evidence Map nodes and claim-to-paper edges matching docs/contracts.md."""
    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []
    linked_paper_ids: list[str] = []
    seen_papers: set[str] = set()

    for claim in verified_claims:
        claim_id = claim["claim_id"]
        nodes.append(
            {
                "id": f"claim:{claim_id}",
                "type": "claim",
                "claim_id": claim_id,
                "label": claim["statement"],
                "confidence": claim["confidence"],
                "ref_numbers": claim["ref_numbers"],
            }
        )
        for cit in claim["citations"]:
            pid = cit["paper_id"]
            stance = cit["stance"]
            if pid not in seen_papers:
                seen_papers.add(pid)
                linked_paper_ids.append(pid)
            edges.append(
                {
                    "id": f"{claim_id}->{pid}:{stance}",
                    "source": f"claim:{claim_id}",
                    "target": f"paper:{pid}",
                    "claim_id": claim_id,
                    "paper_id": pid,
                    "stance": stance,
                    "ref_number": ref_number_by_id.get(pid),
                }
            )

    for pid in linked_paper_ids:
        paper = paper_by_id[pid]
        ev = evidence_by_id.get(pid, {})
        nodes.append(
            {
                "id": f"paper:{pid}",
                "type": "paper",
                "paper_id": pid,
                "label": _clean_str(paper.get("title")) or pid,
                "ref_number": ref_number_by_id.get(pid),
                "authors": _clean_str_list(paper.get("authors")),
                "year": paper.get("year"),
                "venue": _clean_str(paper.get("venue")),
                "source": _clean_str(paper.get("source")),
                "doi": _clean_str(paper.get("doi")) or None,
                "url": _resolve_paper_url(paper),
                "methodology": _clean_str(ev.get("methodology")),
                "datasets": _clean_str_list(ev.get("datasets")),
                "key_findings": _clean_str_list(ev.get("key_findings")),
                "limitations": _clean_str_list(ev.get("limitations")),
            }
        )

    return {"nodes": nodes, "edges": edges}


def compile_report_and_map(
    state: ResearchState,
    *,
    client: Any | None = None,
    model: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any], list[str]]:
    """Compile a strictly grounded cited report and Evidence Map payload from state."""
    warnings: list[str] = []
    question = _clean_str(state.get("question"))
    sub_questions = _clean_str_list(state.get("sub_questions"))
    papers = [p for p in (state.get("papers") or []) if isinstance(p, dict) and _clean_str(p.get("paper_id"))]
    evidence_records = [e for e in (state.get("evidence") or []) if isinstance(e, dict)]

    paper_by_id = {_clean_str(p["paper_id"]): p for p in papers}
    evidence_by_id = {
        _clean_str(e["paper_id"]): e for e in evidence_records if _clean_str(e.get("paper_id"))
    }

    verified_claims, claim_warnings = _ground_claims(state.get("claims") or [], paper_by_id)
    contradictions, contra_warnings = _ground_contradictions(
        state.get("contradictions") or [], paper_by_id
    )
    warnings.extend(claim_warnings)
    warnings.extend(contra_warnings)

    research_gaps = _clean_str_list(state.get("research_gaps"))
    ref_number_by_id, references = _assign_reference_numbers(
        verified_claims, contradictions, evidence_records, paper_by_id
    )

    for claim in verified_claims:
        ref_nums: list[int] = []
        for cit in claim["citations"]:
            num = ref_number_by_id[cit["paper_id"]]
            cit["ref_number"] = num
            if num not in ref_nums:
                ref_nums.append(num)
        claim["ref_numbers"] = ref_nums

    for contra in contradictions:
        contra["ref_numbers"] = [ref_number_by_id[pid] for pid in contra["paper_ids"]]

    methodology_comparisons = _build_methodology_comparisons(
        evidence_records, paper_by_id, ref_number_by_id
    )

    executive_summary, summary_warnings = _generate_executive_summary(
        question,
        verified_claims,
        contradictions,
        research_gaps,
        references,
        client=client,
        model=model,
    )
    warnings.extend(summary_warnings)

    title = question or "ResearchPilot Synthesis Report"
    markdown = _render_markdown(
        title=title,
        question=question,
        sub_questions=sub_questions,
        executive_summary=executive_summary,
        verified_claims=verified_claims,
        methodology_comparisons=methodology_comparisons,
        contradictions=contradictions,
        research_gaps=research_gaps,
        references=references,
    )

    claims_text = "\n".join(
        f"- [{c['confidence'].upper()}] {c['statement']} {_format_citation_markers(c['ref_numbers'])}"
        for c in verified_claims
    )
    methods_text = "\n".join(
        f"- [{m['ref_number']}] {m['title']}: {m['methodology']}" for m in methodology_comparisons
    )
    contra_text = "\n".join(
        f"- {c['topic']}: {c['summary']} {_format_citation_markers(c['ref_numbers'])}"
        for c in contradictions
    )
    gaps_text = "\n".join(f"- {g}" for g in research_gaps)

    report: dict[str, Any] = {
        "title": title,
        "question": question,
        "sub_questions": sub_questions,
        "executive_summary": executive_summary,
        "sections": [
            {
                "id": "executive_summary",
                "heading": "Executive Summary",
                "content": executive_summary,
                "items": [],
            },
            {
                "id": "key_findings",
                "heading": "Key Findings & Verified Claims",
                "content": claims_text,
                "items": verified_claims,
            },
            {
                "id": "methodology_comparison",
                "heading": "Methodology & Dataset Comparison",
                "content": methods_text,
                "items": methodology_comparisons,
            },
            {
                "id": "contradictions",
                "heading": "Contradictions & Cross-Study Tensions",
                "content": contra_text,
                "items": contradictions,
            },
            {
                "id": "research_gaps",
                "heading": "Research Gaps & Future Directions",
                "content": gaps_text,
                "items": research_gaps,
            },
        ],
        "claims": verified_claims,
        "methodology_comparisons": methodology_comparisons,
        "contradictions": contradictions,
        "research_gaps": research_gaps,
        "references": references,
        "markdown": markdown,
        "stats": {
            "total_papers_retrieved": len(paper_by_id),
            "total_references_cited": len(references),
            "verified_claims_count": len(verified_claims),
            "contradictions_count": len(contradictions),
            "research_gaps_count": len(research_gaps),
        },
    }

    evidence_map = _build_evidence_map(
        verified_claims, paper_by_id, evidence_by_id, ref_number_by_id
    )
    return report, evidence_map, warnings


def run_reporter(state: ResearchState) -> ResearchState:
    """Compile verified claims, contradictions, gaps, and citations into report + evidence map."""
    existing_errors = list(state.get("errors", []))
    report, evidence_map, warnings = compile_report_and_map(state)

    result: ResearchState = {
        "report": report,
        "evidence_map": evidence_map,
    }
    if warnings or existing_errors:
        result["errors"] = existing_errors + warnings
    return result
