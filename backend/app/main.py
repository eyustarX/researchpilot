"""FastAPI application entrypoint for ResearchPilot (owned by Mikiyas)."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
import logging
import os
from uuid import UUID

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.db.crud import create_session, get_session
from app.db.database import check_db_connection, get_db, init_db
from app.db.models import ResearchSession
from app.schemas import (
    ErrorDetailResponse,
    EvidenceMapResponse,
    HealthResponse,
    ResearchAcceptedResponse,
    ResearchNotReadyResponse,
    ResearchReportResponse,
    ResearchRequest,
    ResearchStatusResponse,
)

logger = logging.getLogger(__name__)

DEFAULT_CORS_ORIGINS: tuple[str, ...] = ("http://localhost:3000",)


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


def run_research_pipeline_task(session_id: UUID) -> None:
    """Background task hook for running the LangGraph research pipeline.

    Currently a no-op while agent nodes are being implemented. When ready,
    open a fresh database session via ``SessionLocal()`` (never reuse the
    request-scoped session), invoke ``build_research_graph()``, persist step
    progress with ``update_session_progress()``, and call ``save_results()``
    or ``mark_session_failed()`` in a ``try / except / finally`` block.
    """
    logger.info("Queued research session %s (pipeline runner hook not yet wired).", session_id)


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
    background_tasks.add_task(run_research_pipeline_task, session.id)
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
