"""CRUD repository helpers for ResearchPilot PostgreSQL persistence."""

from collections.abc import Sequence
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.db.models import (
    EvidenceRecord,
    Paper,
    ResearchSession,
    VALID_STATUSES,
    VALID_STEPS,
)

_UNSET: Any = object()


def _coerce_uuid(value: UUID | str) -> UUID:
    """Parse a string or UUID into a UUID instance."""
    return value if isinstance(value, UUID) else UUID(str(value))


def _validate_status(status: str) -> None:
    if status not in VALID_STATUSES:
        raise ValueError(f"Invalid status '{status}'. Must be one of {VALID_STATUSES}.")


def _validate_step(step: str) -> None:
    if step not in VALID_STEPS:
        raise ValueError(f"Invalid current_step '{step}'. Must be one of {VALID_STEPS}.")


def _validate_progress(progress: int) -> None:
    if not 0 <= progress <= 100:
        raise ValueError(f"Invalid progress {progress}. Must be between 0 and 100.")


def _commit_and_refresh(db: Session, obj: Any) -> Any:
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(obj)
    return obj


def create_session(
    db: Session,
    question: str,
    *,
    session_id: UUID | str | None = None,
) -> ResearchSession:
    """Create and persist a new queued research session."""
    cleaned_question = question.strip()
    if not cleaned_question:
        raise ValueError("Research question cannot be empty.")

    record = ResearchSession(
        id=_coerce_uuid(session_id) if session_id is not None else uuid4(),
        question=cleaned_question,
        status="queued",
        current_step="planner",
        progress=0,
        sub_questions=[],
        search_queries=[],
    )
    db.add(record)
    return _commit_and_refresh(db, record)


def get_session(db: Session, session_id: UUID | str) -> ResearchSession | None:
    """Retrieve a single research session by UUID."""
    return db.get(ResearchSession, _coerce_uuid(session_id))


def update_session_progress(
    db: Session,
    session_id: UUID | str,
    *,
    status: str | None = None,
    current_step: str | None = None,
    progress: int | None = None,
    error_message: Any = _UNSET,
) -> ResearchSession | None:
    """Update status, current_step, progress, and optionally error_message.

    Pass ``error_message=None`` explicitly to clear a previous error message.
    """
    session = get_session(db, session_id)
    if session is None:
        return None

    if status is not None:
        _validate_status(status)
        session.status = status
    if current_step is not None:
        _validate_step(current_step)
        session.current_step = current_step
    if progress is not None:
        _validate_progress(progress)
        session.progress = progress
    if error_message is not _UNSET:
        session.error_message = error_message

    return _commit_and_refresh(db, session)


def mark_session_failed(
    db: Session,
    session_id: UUID | str,
    error_message: str,
    *,
    current_step: str | None = None,
) -> ResearchSession | None:
    """Mark a research session as failed and record its error_message."""
    return update_session_progress(
        db,
        session_id,
        status="failed",
        current_step=current_step,
        error_message=error_message,
    )


def save_planner_output(
    db: Session,
    session_id: UUID | str,
    *,
    sub_questions: Sequence[str],
    search_queries: Sequence[str] | None = None,
) -> ResearchSession | None:
    """Persist planner sub_questions and optional search_queries."""
    session = get_session(db, session_id)
    if session is None:
        return None

    session.sub_questions = list(sub_questions)
    if search_queries is not None:
        session.search_queries = list(search_queries)

    return _commit_and_refresh(db, session)


def save_papers(
    db: Session,
    session_id: UUID | str,
    papers: Sequence[dict[str, Any]],
) -> list[Paper]:
    """Idempotently upsert PaperRecord dicts for a session.

    Deduplicates on ``(session_id, external_id)`` so pipeline retries never
    create duplicate paper rows. Accepts contract key ``paper_id`` (or
    ``external_id``) and ``year`` (or ``publication_year``).
    """
    sid = _coerce_uuid(session_id)
    if not papers:
        return []

    # Deduplicate in-memory first (last entry wins) to prevent PostgreSQL
    # CardinalityViolation when one INSERT ... ON CONFLICT touches the same key twice.
    rows_by_external_id: dict[str, dict[str, Any]] = {}
    for paper in papers:
        external_id = paper.get("paper_id") or paper.get("external_id")
        if not external_id or not isinstance(external_id, str):
            raise ValueError("Each paper must include a non-empty string 'paper_id'.")
        title = paper.get("title")
        if not title or not isinstance(title, str):
            raise ValueError(f"Paper '{external_id}' must include a non-empty string 'title'.")
        source = paper.get("source")
        if not source or not isinstance(source, str):
            raise ValueError(f"Paper '{external_id}' must include a non-empty string 'source'.")

        year_value = paper["year"] if "year" in paper else paper.get("publication_year")
        rows_by_external_id[external_id] = {
            "id": uuid4(),
            "session_id": sid,
            "external_id": external_id,
            "title": title,
            "authors": list(paper.get("authors") or []),
            "publication_year": year_value,
            "venue": paper.get("venue"),
            "source": source,
            "doi": paper.get("doi"),
            "url": paper.get("url"),
            "abstract": paper.get("abstract"),
        }

    stmt = pg_insert(Paper).values(list(rows_by_external_id.values()))
    stmt = stmt.on_conflict_do_update(
        constraint="uq_papers_session_external_id",
        set_={
            "title": stmt.excluded.title,
            "authors": stmt.excluded.authors,
            "publication_year": stmt.excluded.publication_year,
            "venue": stmt.excluded.venue,
            "source": stmt.excluded.source,
            "doi": stmt.excluded.doi,
            "url": stmt.excluded.url,
            "abstract": stmt.excluded.abstract,
        },
    )

    try:
        db.execute(stmt)
        db.commit()
    except Exception:
        db.rollback()
        raise

    return get_papers_by_session(db, sid)


def save_evidence_records(
    db: Session,
    session_id: UUID | str,
    evidence_records: Sequence[dict[str, Any]],
) -> list[EvidenceRecord]:
    """Idempotently upsert EvidenceRecord dicts for a session.

    Resolves each record's external string ``paper_id`` against the session's
    saved ``papers`` rows. Raises ``ValueError`` if any record references a
    ``paper_id`` not present in the session (strict grounding).
    """
    sid = _coerce_uuid(session_id)
    if not evidence_records:
        return []

    paper_rows = get_papers_by_session(db, sid)
    paper_id_map: dict[str, UUID] = {row.external_id: row.id for row in paper_rows}

    missing_paper_ids: list[str] = []
    rows_by_paper_uuid: dict[UUID, dict[str, Any]] = {}

    for record in evidence_records:
        external_id = record.get("paper_id")
        if not external_id or not isinstance(external_id, str):
            raise ValueError("Each evidence record must include a non-empty string 'paper_id'.")
        paper_uuid = paper_id_map.get(external_id)
        if paper_uuid is None:
            missing_paper_ids.append(external_id)
            continue

        rows_by_paper_uuid[paper_uuid] = {
            "id": uuid4(),
            "session_id": sid,
            "paper_id": paper_uuid,
            "methodology": record.get("methodology"),
            "datasets": list(record.get("datasets") or []),
            "key_findings": list(record.get("key_findings") or []),
            "limitations": list(record.get("limitations") or []),
        }

    if missing_paper_ids:
        unique_missing = sorted(set(missing_paper_ids))
        raise ValueError(
            f"Cannot save evidence for unknown paper_id(s) in session {sid}: {unique_missing}"
        )

    stmt = pg_insert(EvidenceRecord).values(list(rows_by_paper_uuid.values()))
    stmt = stmt.on_conflict_do_update(
        constraint="uq_evidence_session_paper_id",
        set_={
            "methodology": stmt.excluded.methodology,
            "datasets": stmt.excluded.datasets,
            "key_findings": stmt.excluded.key_findings,
            "limitations": stmt.excluded.limitations,
        },
    )

    try:
        db.execute(stmt)
        db.commit()
    except Exception:
        db.rollback()
        raise

    return get_evidence_by_session(db, sid)


def save_report(
    db: Session,
    session_id: UUID | str,
    report: dict[str, Any],
) -> ResearchSession | None:
    """Persist the structured JSONB report on a research session."""
    session = get_session(db, session_id)
    if session is None:
        return None
    session.report = report
    return _commit_and_refresh(db, session)


def save_evidence_map(
    db: Session,
    session_id: UUID | str,
    evidence_map: dict[str, Any],
) -> ResearchSession | None:
    """Persist the structured JSONB evidence_map graph on a research session."""
    session = get_session(db, session_id)
    if session is None:
        return None
    session.evidence_map = evidence_map
    return _commit_and_refresh(db, session)


def save_results(
    db: Session,
    session_id: UUID | str,
    *,
    report: dict[str, Any] | None = None,
    evidence_map: dict[str, Any] | None = None,
    status: str = "completed",
    current_step: str = "done",
    progress: int = 100,
) -> ResearchSession | None:
    """Atomically persist final report, evidence_map, and completion status."""
    _validate_status(status)
    _validate_step(current_step)
    _validate_progress(progress)

    session = get_session(db, session_id)
    if session is None:
        return None

    if report is not None:
        session.report = report
    if evidence_map is not None:
        session.evidence_map = evidence_map
    session.status = status
    session.current_step = current_step
    session.progress = progress
    if status == "completed":
        session.error_message = None

    return _commit_and_refresh(db, session)


def get_papers_by_session(db: Session, session_id: UUID | str) -> list[Paper]:
    """Return all papers saved for a research session, ordered by creation."""
    sid = _coerce_uuid(session_id)
    stmt = (
        select(Paper)
        .where(Paper.session_id == sid)
        .order_by(Paper.created_at.asc(), Paper.external_id.asc())
        .execution_options(populate_existing=True)
    )
    return list(db.scalars(stmt).all())


def get_evidence_by_session(db: Session, session_id: UUID | str) -> list[EvidenceRecord]:
    """Return all evidence records saved for a research session."""
    sid = _coerce_uuid(session_id)
    stmt = (
        select(EvidenceRecord)
        .where(EvidenceRecord.session_id == sid)
        .order_by(EvidenceRecord.created_at.asc())
        .execution_options(populate_existing=True)
    )
    return list(db.scalars(stmt).all())


def serialize_paper(paper: Paper) -> dict[str, Any]:
    """Serialize a Paper ORM row to the frozen docs/contracts.md PaperRecord shape."""
    return {
        "paper_id": paper.external_id,
        "title": paper.title,
        "authors": list(paper.authors or []),
        "year": paper.publication_year,
        "venue": paper.venue,
        "source": paper.source,
        "doi": paper.doi,
        "url": paper.url,
        "abstract": paper.abstract,
    }


def serialize_evidence(record: EvidenceRecord, external_paper_id: str) -> dict[str, Any]:
    """Serialize an EvidenceRecord ORM row to the docs/contracts.md shape."""
    return {
        "paper_id": external_paper_id,
        "methodology": record.methodology,
        "datasets": list(record.datasets or []),
        "key_findings": list(record.key_findings or []),
        "limitations": list(record.limitations or []),
    }


def get_session_results(db: Session, session_id: UUID | str) -> dict[str, Any] | None:
    """Reload a session and all persisted JSONB/relational outputs by UUID."""
    sid = _coerce_uuid(session_id)
    session = get_session(db, sid)
    if session is None:
        return None

    papers = get_papers_by_session(db, sid)
    evidence_records = get_evidence_by_session(db, sid)
    uuid_to_external: dict[UUID, str] = {p.id: p.external_id for p in papers}

    return {
        "session_id": str(session.id),
        "question": session.question,
        "status": session.status,
        "current_step": session.current_step,
        "progress": session.progress,
        "sub_questions": list(session.sub_questions or []),
        "search_queries": list(session.search_queries or []),
        "papers": [serialize_paper(p) for p in papers],
        "evidence": [
            serialize_evidence(e, uuid_to_external[e.paper_id])
            for e in evidence_records
            if e.paper_id in uuid_to_external
        ],
        "report": session.report,
        "evidence_map": session.evidence_map,
        "error_message": session.error_message,
        "created_at": session.created_at.isoformat() if session.created_at else None,
        "updated_at": session.updated_at.isoformat() if session.updated_at else None,
    }


def list_sessions(
    db: Session,
    *,
    status: str | None = "completed",
    search: str | None = None,
    limit: int = 24,
) -> list[dict[str, Any]]:
    """List research sessions with summary counts for the Discover / Library feed."""
    bounded_limit = max(1, min(int(limit), 100))
    stmt = select(ResearchSession)

    if status and status != "all":
        _validate_status(status)
        stmt = stmt.where(ResearchSession.status == status)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                ResearchSession.question.ilike(pattern),
            )
        )

    stmt = (
        stmt.order_by(ResearchSession.updated_at.desc(), ResearchSession.created_at.desc())
        .limit(bounded_limit)
    )
    sessions = list(db.scalars(stmt).all())
    if not sessions:
        return []

    session_ids = [s.id for s in sessions]
    count_rows = db.execute(
        select(Paper.session_id, func.count(Paper.id))
        .where(Paper.session_id.in_(session_ids))
        .group_by(Paper.session_id)
    ).all()
    paper_counts = {row[0]: int(row[1]) for row in count_rows}

    items: list[dict[str, Any]] = []
    for session in sessions:
        report = session.report if isinstance(session.report, dict) else {}
        summary = str(report.get("executive_summary") or "").strip()
        if len(summary) > 280:
            summary = summary[:277].rstrip() + "..."
        references = report.get("references") if isinstance(report.get("references"), list) else []
        claims = report.get("claims") if isinstance(report.get("claims"), list) else []
        contradictions = (
            report.get("contradictions")
            if isinstance(report.get("contradictions"), list)
            else []
        )
        gaps = report.get("research_gaps") if isinstance(report.get("research_gaps"), list) else []

        items.append(
            {
                "session_id": session.id,
                "question": session.question,
                "title": str(report.get("title") or session.question).strip(),
                "executive_summary": summary,
                "status": session.status,
                "paper_count": max(paper_counts.get(session.id, 0), len(references)),
                "claim_count": len(claims),
                "contradiction_count": len(contradictions),
                "gap_count": len(gaps),
                "created_at": session.created_at.isoformat() if session.created_at else None,
                "updated_at": session.updated_at.isoformat() if session.updated_at else None,
            }
        )
    return items


def delete_session(db: Session, session_id: UUID | str) -> bool:
    """Delete a research session (cascading papers and evidence_records)."""
    session = get_session(db, session_id)
    if session is None:
        return False
    try:
        db.delete(session)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return True
