"""FastAPI application entrypoint for ResearchPilot (owned by Mikiyas)."""

from uuid import uuid4
from fastapi import FastAPI, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="ResearchPilot API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ResearchRequest(BaseModel):
    question: str = Field(..., min_length=5, description="Research question to investigate")


# Temporary in-memory store until Mikiyas wires PostgreSQL persistence.
_SESSIONS: dict[str, dict] = {}


@app.get("/health")
def health_check() -> dict[str, str]:
    """Liveness probe for local Docker and AWS load balancers."""
    return {"status": "ok"}


@app.post("/api/research", status_code=202)
def start_research(payload: ResearchRequest, background_tasks: BackgroundTasks) -> dict[str, str]:
    """Queue a new multi-agent research session."""
    session_id = str(uuid4())
    _SESSIONS[session_id] = {
        "session_id": session_id,
        "question": payload.question,
        "status": "queued",
        "current_step": "planner",
        "progress": 0,
    }
    # TODO (Mikiyas + Eyob): Trigger LangGraph pipeline asynchronously in background_tasks.
    return {"session_id": session_id, "status": "queued"}


@app.get("/api/research/{session_id}/status")
def get_research_status(session_id: str) -> dict:
    """Return progress state for a running or completed research session."""
    session = _SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Research session not found")
    return session
