"""SQLAlchemy 2.0 engine and session lifecycle management for ResearchPilot."""

from collections.abc import Generator
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

# Load environment variables from .env for local development without overriding
# variables already injected by Docker or AWS runtime environments.
load_dotenv(override=False)


def normalize_database_url(url: str) -> str:
    """Normalize PostgreSQL URLs to use the psycopg v3 SQLAlchemy dialect.

    Accepts ``postgres://...`` and ``postgresql://...`` (matching ``.env``,
    ``docker-compose.yml``, and AWS RDS defaults) and rewrites them to
    ``postgresql+psycopg://...`` when no explicit driver is specified.
    """
    cleaned = url.strip()
    if not cleaned:
        raise ValueError("DATABASE_URL cannot be empty.")
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://"):]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://"):]
    return cleaned


def get_database_url() -> str:
    """Read and normalize DATABASE_URL from the environment."""
    raw_url = os.getenv("DATABASE_URL")
    if not raw_url:
        raise RuntimeError(
            "DATABASE_URL is not set. Configure it in .env or the runtime environment."
        )
    return normalize_database_url(raw_url)


class Base(DeclarativeBase):
    """Declarative base class for all ResearchPilot SQLAlchemy ORM models."""


DATABASE_URL = get_database_url()

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
)

SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


def get_db() -> Generator[Session, None, None]:
    """Yield a synchronous SQLAlchemy session and ensure it is closed."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_db_connection() -> bool:
    """Execute a lightweight connectivity check against PostgreSQL."""
    with engine.connect() as conn:
        result = conn.execute(text("SELECT 1"))
        return result.scalar_one() == 1


def init_db() -> None:
    """Create missing tables defined on Base.metadata.

    ``backend/app/db/schema.sql`` remains the source of truth (including the
    PostgreSQL ``updated_at`` trigger); this helper is provided for local scripts,
    tests, and bootstrapping empty databases such as a fresh RDS instance.
    """
    from app.db import models as _models  # noqa: F401

    Base.metadata.create_all(bind=engine)
