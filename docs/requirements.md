# ResearchPilot — Full Team MVP Requirements & Scope Specification (Week 1)

This document defines **what must be built** and **what is out of scope** for **every team member** during the 1-week ResearchPilot MVP sprint. All modules must follow these scope boundaries alongside the JSON/API shapes in [`docs/contracts.md`](contracts.md).

---

## 1. Global MVP Product Decisions (Applies to Everyone)

1. **No User Login / Accounts (v1):**
   - Anyone can submit a research question without signing up or logging in.
   - Each run creates a `session_id` (UUID) in PostgreSQL and is accessed via `/research/{session_id}` (plus optional browser `localStorage` recent-session history).
2. **Metadata & Abstracts Only (No Full-PDF Scraping or OCR):**
   - Academic analysis relies on titles, metadata, DOIs, URLs, and **abstracts** returned by OpenAlex, Crossref, and arXiv (capped at ~10–15 deduplicated papers per run for speed and LLM cost control).
3. **Demo Benchmark Query:**
   - Every component must be tested end-to-end against: *"How can machine learning improve road damage detection in developing countries?"*

---

## 2. System-Wide Functional Requirements (FR1–FR7)

- **FR1 — Submit Query:** User submits a research question (or clicks a demo prompt); backend queues the run (`202 Accepted`) and returns `session_id`.
- **FR2 — Live Progress Tracking:** Frontend polls `GET /api/research/{session_id}/status` while LangGraph advances through `planner` → `literature` → `evidence` → `reviewer` → `reporter` → `done` (or `failed`).
- **FR3 — Question Decomposition:** Planner breaks the main question into 3–5 focused sub-questions and search queries.
- **FR4 — Multi-Source Literature Search:** Literature Agent fetches, normalizes, and deduplicates papers from OpenAlex, Crossref, and arXiv.
- **FR5 — Evidence Extraction:** Evidence Agent extracts methodology, datasets, key findings, and limitations per paper, tagged with `paper_id`.
- **FR6 — Critical Review & Evidence Map Graph:** Critical Reviewer compares studies, flags contradictions and research gaps, verifies claim support, and outputs `claim ↔ paper` edges (`supports`, `contradicts`, `contextual`).
- **FR7 — Cited Report & Interactive Visualization:** Report Compiler outputs structured report sections with numbered citations; Frontend renders the report (with Markdown export) and an interactive Evidence Map.

---

## 3. Role-by-Role Scope & Requirements (All 6 Members)

### A. Eyob — LangGraph Orchestration (`backend/app/agents/state.py`, `graph.py`)
- **In Scope (Must Build):**
  - Shared `ResearchState` TypedDict matching [`docs/contracts.md`](contracts.md).
  - Sequential LangGraph state machine (`planner → literature → evidence → reviewer → reporter`) with error capture (`errors` list) and step-progress callbacks so FastAPI updates DB status live.
  - Mock node flag/mode for Day 1–2 parallel development + maximum retry guard (`<= 2` retries per LLM/API step) so runs cannot loop indefinitely.
- **Out of Scope (Do NOT Build):**
  - Human-in-the-loop pause/approval prompts mid-pipeline.
  - Complex dynamic multi-branch sub-agent spawning or autonomous web browsing.

### B. Mussie — Research Planner, Report Compiler & Cloud (`planner.py`, `reporter.py`, Docker/AWS)
- **In Scope (Must Build):**
  - `planner.py`: Single Gemini structured-JSON call decomposing the query into 3–5 academic sub-questions and search queries.
  - `reporter.py`: Compiles reviewed claims, methodology comparisons, contradictions, research gaps, and a numbered **References** section (each item mapped to real `paper_id`, DOI, and URL) plus the final Evidence Map node/edge payload.
  - Docker & AWS: Working `Dockerfile` and `docker-compose.yml`; production deployment using **AWS RDS (PostgreSQL)**, **EC2 (Ubuntu + Docker + Nginx)** for backend, and **AWS Amplify** (or EC2) for Next.js, plus billing alarms and `.env` secrets.
- **Out of Scope (Do NOT Build):**
  - Recursive multi-step planning loops or user-editable sub-question prompts before search starts.
  - Server-side `.pdf` / `.docx` binary export engines (browser Print-to-PDF and Markdown download are sufficient).
  - Kubernetes (EKS), multi-region AWS failover, or Terraform/complex CI/CD pipelines.

### C. Samuel — Literature Discovery & Academic APIs (`backend/app/agents/literature.py`)
- **In Scope (Must Build):**
  - HTTP clients (`httpx`) for **OpenAlex**, **Crossref**, and **arXiv** APIs (using polite-pool `OPENALEX_EMAIL`, timeouts, and basic rate-limit safety).
  - Normalizer converting all responses into `PaperRecord` (`paper_id`, `title`, `authors`, `year`, `venue`, `source`, `doi`, `url`, `abstract`).
  - Deduplication by DOI and normalized lowercase title, keeping the richest record (preferring entries that include an abstract) and capping results at ~10–15 top papers per run.
  - Fault tolerance: if one API fails or times out, log and continue using the remaining sources.
- **Out of Scope (Do NOT Build):**
  - Scraping Google Scholar, ResearchGate, Semantic Scholar paywalls, or paid publisher APIs.
  - Downloading, unzipping, or OCR-parsing full-text PDF files.
  - Citation-graph recursive snowballing across hundreds of papers.

### D. Ermiyas — Evidence Extraction & Critical Reviewer (`evidence.py`, `reviewer.py`)
- **In Scope (Must Build):**
  - `evidence.py`: Extracts `methodology`, `datasets`, `key_findings`, and `limitations` from each paper's title + abstract using Gemini structured JSON output, skipping or marking papers that lack abstracts gracefully.
  - `reviewer.py`: Compares extracted evidence across papers to produce `claims` (each strictly referencing ≥1 `paper_id`), `contradictions` (where findings conflict across studies), `research_gaps`, and Evidence Map relationships (`supports`, `contradicts`, `contextual`).
- **Out of Scope (Do NOT Build):**
  - Quantitative statistical meta-analysis, effect-size recalculation, or chart/table parsing from PDFs.
  - Fact-checking against external web search outside the retrieved academic papers.
  - Uncited or ungrounded claims lacking a matching `paper_id`.

### E. Mikiyas — PostgreSQL Database & FastAPI Backend (`backend/app/db/`, `backend/app/main.py`)
- **In Scope (Must Build):**
  - PostgreSQL schema (`research_sessions`, `papers`, `evidence_records`) with UUID primary keys, `TIMESTAMPTZ`, cascading foreign keys, and no `users` / auth tables.
  - REST endpoints: `GET /health`, `POST /api/research` (`202`), `GET /api/research/{id}/status`, `GET /api/research/{id}/report`, and `GET /api/research/{id}/evidence-map`.
  - Async execution using FastAPI `BackgroundTasks` so `POST /api/research` never blocks or hits HTTP timeouts while LangGraph runs.
  - Input validation (Pydantic), CORS config for Next.js, and RDS PostgreSQL connection support via `DATABASE_URL`.
- **Out of Scope (Do NOT Build):**
  - User registration, login, JWT/OAuth authentication, or role-based access control.
  - WebSockets or Server-Sent Events (frontend polling `GET /status` every 2–3s is sufficient).
  - Celery/Redis/RabbitMQ distributed task queues or admin dashboards.

### F. Chirstain — Next.js Frontend & Interactive Evidence Map (`frontend/`)
- **In Scope (Must Build):**
  - Four core UI flows inside Next.js (App Router + TypeScript + Tailwind):
    1. **Home / Query Page:** Input form, one-click demo question button, and optional `localStorage` list of recent `session_id` runs.
    2. **Live Progress View:** Polls `GET /api/research/{id}/status` and displays active pipeline stages (`planner` through `reporter`) + clean error retry state.
    3. **Research Report Viewer:** Renders executive summary, methodology comparisons, key findings, contradictions, research gaps, clickable numbered references, and Markdown export/print button.
    4. **Interactive Evidence Map:** Visual graph/network connecting Claim nodes to Paper nodes (`supports` vs. `contradicts` edges); clicking a claim or paper inspects supporting details and paper links.
- **Out of Scope (Do NOT Build):**
  - Login/signup pages, user account settings, or profile screens.
  - Multi-turn follow-up Q&A chat inside reports.
  - Rich-text inline report editing, dark-mode theme builders, or collaborative commenting.

---

## 4. Non-Functional & Quality Rules

- **Strict Grounding:** Every claim shown in the report or Evidence Map must trace to at least one retrieved `paper_id`.
- **Persistence:** Reloading `/research/{session_id}` must retrieve saved results directly from PostgreSQL.
- **Secret Safety:** Never commit `.env`, `GEMINI_API_KEY`, or RDS credentials to GitHub.
