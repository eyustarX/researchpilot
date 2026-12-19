"""SQLAlchemy 2.0 ORM models matching backend/app/db/schema.sql."""

from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base

VALID_STATUSES: tuple[str, ...] = ("queued", "running", "completed", "failed")
VALID_STEPS: tuple[str, ...] = (
    "planner",
    "literature",
    "evidence",
    "reviewer",
    "reporter",
    "done",
)


class ResearchSession(Base):
    """Top-level research run identified by UUID (no user/auth ownership)."""

    __tablename__ = "research_sessions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('queued', 'running', 'completed', 'failed')",
            name="chk_research_sessions_status",
        ),
        CheckConstraint(
            "current_step IN ('planner', 'literature', 'evidence', 'reviewer', 'reporter', 'done')",
            name="chk_research_sessions_current_step",
        ),
        CheckConstraint(
            "progress >= 0 AND progress <= 100",
            name="chk_research_sessions_progress",
        ),
        Index("idx_research_sessions_status", "status"),
        Index("idx_research_sessions_created_at", text("created_at DESC")),
    )

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="queued",
        server_default=text("'queued'"),
    )
    current_step: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="planner",
        server_default=text("'planner'"),
    )
    progress: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
    )
    sub_questions: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    search_queries: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    report: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    evidence_map: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    papers: Mapped[list["Paper"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    evidence_records: Mapped[list["EvidenceRecord"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Paper(Base):
    """Normalized academic paper retrieved for a research session."""

    __tablename__ = "papers"
    __table_args__ = (
        UniqueConstraint(
            "session_id",
            "external_id",
            name="uq_papers_session_external_id",
        ),
        Index("idx_papers_session_id", "session_id"),
    )

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("research_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    external_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    authors: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    publication_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    venue: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(32), nullable=False)
    doi: Mapped[str | None] = mapped_column(Text, nullable=True)
    url: Mapped[str | None] = mapped_column(Text, nullable=True)
    abstract: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    session: Mapped["ResearchSession"] = relationship(back_populates="papers")
    evidence_records: Mapped[list["EvidenceRecord"]] = relationship(
        back_populates="paper",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class EvidenceRecord(Base):
    """Structured evidence extracted from a paper within a research session."""

    __tablename__ = "evidence_records"
    __table_args__ = (
        UniqueConstraint(
            "session_id",
            "paper_id",
            name="uq_evidence_session_paper_id",
        ),
        Index("idx_evidence_session_id", "session_id"),
        Index("idx_evidence_paper_id", "paper_id"),
    )

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("research_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    paper_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("papers.id", ondelete="CASCADE"),
        nullable=False,
    )
    methodology: Mapped[str | None] = mapped_column(Text, nullable=True)
    datasets: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    key_findings: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    limitations: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    session: Mapped["ResearchSession"] = relationship(back_populates="evidence_records")
    paper: Mapped["Paper"] = relationship(back_populates="evidence_records")
