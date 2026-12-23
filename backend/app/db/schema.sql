-- ResearchPilot PostgreSQL schema (owned by Mikiyas)
-- Strictly session-based persistence (no users, auth, or RBAC tables).

CREATE TABLE IF NOT EXISTS research_sessions (
    id UUID PRIMARY KEY,
    question TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    current_step VARCHAR(32) NOT NULL DEFAULT 'planner',
    progress INTEGER NOT NULL DEFAULT 0,
    sub_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    search_queries JSONB NOT NULL DEFAULT '[]'::jsonb,
    report JSONB,
    evidence_map JSONB,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_research_sessions_status
        CHECK (status IN ('queued', 'running', 'completed', 'failed')),
    CONSTRAINT chk_research_sessions_current_step
        CHECK (current_step IN ('planner', 'literature', 'evidence', 'reviewer', 'reporter', 'done')),
    CONSTRAINT chk_research_sessions_progress
        CHECK (progress >= 0 AND progress <= 100)
);

CREATE INDEX IF NOT EXISTS idx_research_sessions_status ON research_sessions(status);
CREATE INDEX IF NOT EXISTS idx_research_sessions_created_at ON research_sessions(created_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_research_sessions_updated_at ON research_sessions;
CREATE TRIGGER trg_research_sessions_updated_at
BEFORE UPDATE ON research_sessions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS papers (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
    external_id TEXT NOT NULL,
    title TEXT NOT NULL,
    authors JSONB NOT NULL DEFAULT '[]'::jsonb,
    publication_year INTEGER,
    venue TEXT,
    source VARCHAR(32) NOT NULL,
    doi TEXT,
    url TEXT,
    abstract TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_papers_session_external_id UNIQUE (session_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_papers_session_id ON papers(session_id);

CREATE TABLE IF NOT EXISTS evidence_records (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
    paper_id UUID NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
    methodology TEXT,
    datasets JSONB NOT NULL DEFAULT '[]'::jsonb,
    key_findings JSONB NOT NULL DEFAULT '[]'::jsonb,
    limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_evidence_session_paper_id UNIQUE (session_id, paper_id)
);

CREATE INDEX IF NOT EXISTS idx_evidence_session_id ON evidence_records(session_id);
CREATE INDEX IF NOT EXISTS idx_evidence_paper_id ON evidence_records(paper_id);
