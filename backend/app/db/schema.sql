-- ResearchPilot PostgreSQL starter schema (owned by Mikiyas)

CREATE TABLE IF NOT EXISTS research_sessions (
    id UUID PRIMARY KEY,
    question TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    current_step VARCHAR(32) NOT NULL DEFAULT 'planner',
    progress INTEGER NOT NULL DEFAULT 0,
    sub_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    report JSONB,
    evidence_map JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_session_id ON evidence_records(session_id);
CREATE INDEX IF NOT EXISTS idx_evidence_paper_id ON evidence_records(paper_id);
