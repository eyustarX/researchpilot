"""FastAPI application entrypoint for ResearchPilot (owned by Mikiyas)."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
import logging
import os
import time
from typing import Any
from uuid import UUID

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.agents.graph import build_research_graph
from app.agents.literature import discover_literature
from app.agents.state import ResearchState
from app.db.crud import (
    create_session,
    get_session,
    list_sessions,
    mark_session_failed,
    save_evidence_records,
    save_papers,
    save_planner_output,
    save_results,
    update_session_progress,
)
from app.db.database import SessionLocal, check_db_connection, get_db, init_db
from app.db.models import ResearchSession
from app.schemas import (
    ErrorDetailResponse,
    EvidenceMapResponse,
    HealthResponse,
    PaperSearchItem,
    PaperSearchResponse,
    ResearchAcceptedResponse,
    ResearchLibraryItem,
    ResearchLibraryResponse,
    ResearchNotReadyResponse,
    ResearchReportResponse,
    ResearchRequest,
    ResearchStatusResponse,
)

logger = logging.getLogger(__name__)

DEFAULT_CORS_ORIGINS: tuple[str, ...] = ("http://localhost:3000",)
NEXT_STEP_PROGRESS: dict[str, tuple[str, int]] = {
    "planner": ("literature", 30),
    "literature": ("evidence", 55),
    "evidence": ("reviewer", 75),
    "reviewer": ("reporter", 95),
}
MAX_ERROR_MESSAGE_LENGTH = 1000


def get_cors_origins() -> list[str]:
    """Parse allowed CORS origins from ``CORS_ORIGINS`` (with ``FRONTEND_URL`` fallback)."""
    raw_origins = os.getenv("CORS_ORIGINS", "").strip()
    if not raw_origins:
        raw_origins = os.getenv("FRONTEND_URL", "").strip()

    if not raw_origins:
        return list(DEFAULT_CORS_ORIGINS)

    origins: list[str] = []
    for item in raw_origins.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)

    return origins or list(DEFAULT_CORS_ORIGINS)


def _format_error_message(exc: Exception) -> str:
    """Format an exception into a concise, readable message for PostgreSQL."""
    detail = " ".join(str(exc).split())
    message = f"{type(exc).__name__}: {detail}" if detail else type(exc).__name__
    if len(message) > MAX_ERROR_MESSAGE_LENGTH:
        return message[: MAX_ERROR_MESSAGE_LENGTH - 3] + "..."
    return message


def _collect_node_errors(update: dict[str, Any], collected: list[str]) -> None:
    """Collect unique non-fatal errors reported by agent nodes in order."""
    raw_errors = update.get("errors")
    if isinstance(raw_errors, list):
        for item in raw_errors:
            text = str(item).strip()
            if text and text not in collected:
                collected.append(text)


def _persist_node_output(
    db: Session,
    session_id: UUID,
    node_name: str,
    update: dict[str, Any],
) -> None:
    """Persist intermediate outputs emitted by a completed LangGraph node."""
    if node_name == "planner":
        sub_questions = update.get("sub_questions")
        search_queries = update.get("search_queries")
        if sub_questions is not None or search_queries is not None:
            save_planner_output(
                db,
                session_id,
                sub_questions=list(sub_questions) if sub_questions is not None else [],
                search_queries=list(search_queries) if search_queries is not None else None,
            )
    elif node_name == "literature":
        papers = update.get("papers")
        if papers:
            save_papers(db, session_id, papers)
    elif node_name == "evidence":
        evidence = update.get("evidence")
        if evidence:
            save_evidence_records(db, session_id, evidence)


def _record_session_failure(session_id: UUID, error_message: str, current_step: str) -> None:
    """Persist failed session status using a clean, independent database session."""
    try:
        with SessionLocal() as err_db:
            mark_session_failed(
                err_db,
                session_id,
                error_message,
                current_step=current_step,
            )
    except Exception:
        logger.exception("Failed to persist error state for research session %s.", session_id)


def run_research_job(session_id: UUID, question: str) -> None:
    """Execute the compiled LangGraph research pipeline in the background.

    Streams per-node updates so PostgreSQL tracks live step progress
    (``planner`` 10 -> ``literature`` 30 -> ``evidence`` 55 -> ``reviewer`` 75
    -> ``reporter`` 95 -> ``done`` 100), persists intermediate artifacts as
    each node completes, and atomically records completion or failure.
    """
    current_step = "planner"
    collected_errors: list[str] = []
    report: Any = None
    evidence_map: Any = None

    try:
        with SessionLocal() as db:
            started = update_session_progress(
                db,
                session_id,
                status="running",
                current_step="planner",
                progress=10,
                error_message=None,
            )
            if started is None:
                logger.warning("Research session %s not found; skipping background job.", session_id)
                return

            initial_state: ResearchState = {
                "session_id": str(session_id),
                "question": question,
                "sub_questions": [],
                "search_queries": [],
                "papers": [],
                "evidence": [],
                "claims": [],
                "contradictions": [],
                "research_gaps": [],
                "errors": [],
            }

            graph = build_research_graph()
            for chunk in graph.stream(initial_state, stream_mode="updates"):
                if not isinstance(chunk, dict):
                    continue
                for node_name, raw_update in chunk.items():
                    if node_name in NEXT_STEP_PROGRESS or node_name == "reporter":
                        current_step = node_name
                    update = raw_update if isinstance(raw_update, dict) else {}

                    _collect_node_errors(update, collected_errors)
                    _persist_node_output(db, session_id, node_name, update)

                    if node_name == "reporter":
                        if "report" in update:
                            report = update["report"]
                        if "evidence_map" in update:
                            evidence_map = update["evidence_map"]
                    elif node_name in NEXT_STEP_PROGRESS:
                        next_step, next_progress = NEXT_STEP_PROGRESS[node_name]
                        current_step = next_step
                        progressed = update_session_progress(
                            db,
                            session_id,
                            status="running",
                            current_step=next_step,
                            progress=next_progress,
                        )
                        if progressed is None:
                            logger.warning(
                                "Research session %s disappeared during execution; stopping.",
                                session_id,
                            )
                            return

            if not isinstance(report, dict):
                if collected_errors:
                    raise RuntimeError(
                        "Pipeline did not produce a report. Errors: "
                        + "; ".join(collected_errors)
                    )
                raise RuntimeError("Pipeline completed without producing a valid report object.")

            if evidence_map is not None and not isinstance(evidence_map, dict):
                raise RuntimeError(
                    "Pipeline produced an invalid evidence_map payload (expected JSON object)."
                )

            if collected_errors:
                logger.warning(
                    "Research session %s completed with non-fatal error(s): %s",
                    session_id,
                    "; ".join(collected_errors),
                )

            save_results(
                db,
                session_id,
                report=report,
                evidence_map=(
                    evidence_map if evidence_map is not None else {"nodes": [], "edges": []}
                ),
                status="completed",
                current_step="done",
                progress=100,
            )
    except Exception as exc:
        logger.exception("Research session %s failed during step '%s'.", session_id, current_step)
        _record_session_failure(session_id, _format_error_message(exc), current_step)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Ensure required PostgreSQL tables exist on application startup."""
    init_db()
    yield


app = FastAPI(
    title="ResearchPilot API",
    version="0.1.0",
    description=(
        "PostgreSQL-backed REST API for ResearchPilot multi-agent literature "
        "review and evidence mapping."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_session_or_404(db: Session, session_id: UUID) -> ResearchSession:
    session = get_session(db, session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Research session not found.",
        )
    return session


def _build_not_ready_response(session: ResearchSession, resource_name: str) -> JSONResponse:
    if session.status == "failed":
        detail = f"Research session failed before {resource_name} was generated."
    elif session.status == "completed":
        detail = f"{resource_name.capitalize()} is not available for this completed session."
    else:
        detail = f"{resource_name.capitalize()} is not ready yet (session status: {session.status})."

    body = ResearchNotReadyResponse(
        detail=detail,
        session_id=session.id,
        status=session.status,
        current_step=session.current_step,
        progress=session.progress,
        error_message=session.error_message,
    )
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content=body.model_dump(mode="json"),
    )


@app.get(
    "/health",
    response_model=HealthResponse,
    responses={
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "model": HealthResponse,
            "description": "PostgreSQL database is unreachable.",
        }
    },
    tags=["Health"],
)
def health_check() -> JSONResponse | HealthResponse:
    """Liveness and PostgreSQL readiness probe for local Docker and AWS."""
    try:
        is_ready = check_db_connection()
    except Exception:
        logger.exception("Database connectivity check failed in /health.")
        is_ready = False

    if not is_ready:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=HealthResponse(status="error", database="unavailable").model_dump(),
        )
    return HealthResponse(status="ok", database="ok")


_CATEGORY_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("AI & Vision", ("machine learning", "deep learning", "neural", "llm", "vision", "yolo", "ai ", "road damage", "pothole", "transformer")),
    ("Clean Energy", ("solar", "battery", "microgrid", "renewable", "wind", "energy", "grid", "storage", "photovoltaic")),
    ("Climate", ("climate", "heat island", "tree canopy", "urban", "carbon", "flood", "drought", "emissions", "warming")),
    ("Healthcare", ("health", "clinical", "medical", "disease", "patient", "diagnostic", "hospital", "drug", "triage", "cancer")),
    ("Agriculture", ("crop", "soil", "agriculture", "farm", "irrigation", "yield", "pest", "food security", "maize", "coffee")),
    ("Education", ("education", "student", "learning", "curriculum", "classroom", "school", "teacher", "university")),
)


def _infer_category(question: str, title: str) -> str:
    """Assign a clean browse category for a research report card."""
    haystack = f" {question} {title} ".lower()
    for category, keywords in _CATEGORY_RULES:
        if any(keyword in haystack for keyword in keywords):
            return category
    return "General"


_PAPER_CACHE_TTL_SECONDS = 900
_PAPER_SEARCH_CACHE: dict[tuple[str, int], tuple[float, list[dict[str, Any]], list[str]]] = {}


@app.get(
    "/api/papers",
    response_model=PaperSearchResponse,
    tags=["Research"],
)
def search_live_papers(
    q: str = "machine learning road damage detection developing countries",
    limit: int = 12,
) -> PaperSearchResponse:
    """Fetch real academic papers from OpenAlex, Crossref, and arXiv (cached 15 min)."""
    cleaned_query = " ".join(q.split()).strip()
    if len(cleaned_query) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query parameter 'q' must be at least 3 characters.",
        )
    bounded_limit = max(1, min(int(limit), 20))
    cache_key = (cleaned_query.lower(), bounded_limit)
    now = time.monotonic()

    cached_entry = _PAPER_SEARCH_CACHE.get(cache_key)
    if cached_entry and now - cached_entry[0] < _PAPER_CACHE_TTL_SECONDS:
        _, papers, warnings = cached_entry
        return PaperSearchResponse(
            query=cleaned_query,
            items=[PaperSearchItem.model_validate(p) for p in papers],
            total=len(papers),
            cached=True,
            warnings=warnings,
        )

    papers, warnings = discover_literature(
        question=cleaned_query,
        search_queries=[cleaned_query],
        per_source_limit=min(bounded_limit, 8),
        max_papers=bounded_limit,
    )
    if papers:
        # Keep in-memory cache bounded on small free-tier instances.
        if len(_PAPER_SEARCH_CACHE) >= 32:
            oldest_key = min(_PAPER_SEARCH_CACHE, key=lambda k: _PAPER_SEARCH_CACHE[k][0])
            _PAPER_SEARCH_CACHE.pop(oldest_key, None)
        _PAPER_SEARCH_CACHE[cache_key] = (now, papers, warnings)

    return PaperSearchResponse(
        query=cleaned_query,
        items=[PaperSearchItem.model_validate(p) for p in papers],
        total=len(papers),
        cached=False,
        warnings=warnings,
    )


@app.get(
    "/api/research",
    response_model=ResearchLibraryResponse,
    tags=["Research"],
)
def get_research_library(
    status_filter: str | None = "completed",
    q: str | None = None,
    limit: int = 24,
    db: Session = Depends(get_db),
) -> ResearchLibraryResponse:
    """List persisted research reports for the Discover & Read library."""
    rows = list_sessions(db, status=status_filter, search=q, limit=limit)
    items = [
        ResearchLibraryItem(
            **row,
            category=_infer_category(row["question"], row["title"]),
        )
        for row in rows
    ]
    return ResearchLibraryResponse(items=items, total=len(items))


@app.post(
    "/api/research",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResearchAcceptedResponse,
    tags=["Research"],
)
def start_research(
    payload: ResearchRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> ResearchAcceptedResponse:
    """Validate a research question, persist a queued session, and schedule execution."""
    session = create_session(db, payload.question)
    background_tasks.add_task(run_research_job, session.id, session.question)
    return ResearchAcceptedResponse(session_id=session.id, status="queued")


@app.get(
    "/api/research/{session_id}/status",
    response_model=ResearchStatusResponse,
    responses={
        status.HTTP_404_NOT_FOUND: {
            "model": ErrorDetailResponse,
            "description": "Research session not found.",
        }
    },
    tags=["Research"],
)
def get_research_status(
    session_id: UUID,
    db: Session = Depends(get_db),
) -> ResearchStatusResponse:
    """Return live progress state for a queued, running, completed, or failed session."""
    session = _get_session_or_404(db, session_id)
    return ResearchStatusResponse(
        session_id=session.id,
        status=session.status,
        current_step=session.current_step,
        progress=session.progress,
        question=session.question,
        error_message=session.error_message,
    )


@app.get(
    "/api/research/{session_id}/report",
    response_model=ResearchReportResponse,
    responses={
        status.HTTP_404_NOT_FOUND: {
            "model": ErrorDetailResponse,
            "description": "Research session not found.",
        },
        status.HTTP_409_CONFLICT: {
            "model": ResearchNotReadyResponse,
            "description": "Session exists, but its report is not ready yet or the run failed.",
        },
    },
    tags=["Research"],
)
def get_research_report(
    session_id: UUID,
    db: Session = Depends(get_db),
) -> JSONResponse | ResearchReportResponse:
    """Return the persisted structured research report for a completed session."""
    session = _get_session_or_404(db, session_id)
    if session.status != "completed" or session.report is None:
        return _build_not_ready_response(session, "report")

    if not isinstance(session.report, dict):
        return _build_not_ready_response(session, "report")

    report_payload = {
        **session.report,
        "session_id": session.id,
        "question": session.question,
        "status": session.status,
    }
    return ResearchReportResponse.model_validate(report_payload)


@app.get(
    "/api/research/{session_id}/evidence-map",
    response_model=EvidenceMapResponse,
    responses={
        status.HTTP_404_NOT_FOUND: {
            "model": ErrorDetailResponse,
            "description": "Research session not found.",
        },
        status.HTTP_409_CONFLICT: {
            "model": ResearchNotReadyResponse,
            "description": "Session exists, but its evidence map is not ready yet or the run failed.",
        },
    },
    tags=["Research"],
)
def get_research_evidence_map(
    session_id: UUID,
    db: Session = Depends(get_db),
) -> JSONResponse | EvidenceMapResponse:
    """Return the persisted claim-to-paper Evidence Map graph for a completed session."""
    session = _get_session_or_404(db, session_id)
    if session.status != "completed" or session.evidence_map is None:
        return _build_not_ready_response(session, "evidence map")

    if not isinstance(session.evidence_map, dict):
        return _build_not_ready_response(session, "evidence map")

    return EvidenceMapResponse.model_validate(session.evidence_map)
