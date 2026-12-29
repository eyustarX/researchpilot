# ResearchPilot

An AI-powered multi-agent research assistant that investigates academic research questions, searches OpenAlex, Crossref, and arXiv, extracts and evaluates cross-study evidence, and generates citation-backed reports paired with an interactive evidence map.

## Team Assignments (1-Week Build Plan)

| Member | Role & Ownership | Primary Modules |
| :--- | :--- | :--- |
| **Eyob** | LangGraph Orchestration & Repo Setup | `backend/app/agents/state.py`, `graph.py`, GitHub workflow |
| **Mussie** | Research Planner, Report Compiler & Docker/AWS | `planner.py`, `reporter.py`, `docker-compose.yml`, AWS deploy |
| **Samuel** | Literature Discovery & Academic APIs | `literature.py` (OpenAlex, Crossref, arXiv, deduplication) |
| **Ermiyas** | Evidence Extraction & Critical Review | `evidence.py`, `reviewer.py` (contradictions, gaps, map edges) |
| **Mikiyas** | PostgreSQL Database & FastAPI Backend | `backend/app/db/`, `backend/app/main.py`, async job runner |
| **Chirstain** | Next.js Frontend & Interactive Evidence Map | `frontend/` (query form, progress view, report, evidence map) |

## Repository Structure

```text
researchpilot/
├── frontend/            # Next.js web UI (Chirstain)
├── backend/             # FastAPI + PostgreSQL + LangGraph agents
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py      # FastAPI entrypoint# ResearchPilot

An AI-powered multi-agent research assistant that investigates academic research questions, searches OpenAlex, Crossref, and arXiv, extracts and evaluates cross-study evidence, and generates citation-backed reports paired with an interactive evidence map.

## Team Assignments (1-Week Build Plan)

| Member | Role & Ownership | Primary Modules |
| :--- | :--- | :--- |
| **Eyob** | LangGraph Orchestration & Repo Setup | `backend/app/agents/state.py`, `graph.py`, GitHub workflow |
| **Mussie** | Research Planner, Report Compiler & Docker/AWS | `planner.py`, `reporter.py`, `docker-compose.yml`, AWS deploy |
| **Samuel** | Literature Discovery & Academic APIs | `literature.py` (OpenAlex, Crossref, arXiv, deduplication) |
| **Ermiyas** | Evidence Extraction & Critical Review | `evidence.py`, `reviewer.py` (contradictions, gaps, map edges) |
| **Mikiyas** | PostgreSQL Database & FastAPI Backend | `backend/app/db/`, `backend/app/main.py`, async job runner |
| **Chirstain** | Next.js Frontend & Interactive Evidence Map | `frontend/` (query form, progress view, report, evidence map) |

## Repository Structure

```text
researchpilot/
├── frontend/            # Next.js web UI (Chirstain)
├── backend/             # FastAPI + PostgreSQL + LangGraph agents
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py      # FastAPI entrypoint
│       ├── db/          # PostgreSQL schema & models (Mikiyas)
│       └── agents/      # LangGraph state, graph & 4+1 agent modules
├── docs/
│   └── contracts.md     # Day-1 frozen JSON/API contracts
├── .env.example         # Environment variable template
└── docker-compose.yml   # Local PostgreSQL + backend stack
```

## Quick Start

1. Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` and `OPENALEX_EMAIL`.
2. Review shared schemas in [`docs/contracts.md`](docs/contracts.md) before writing module code.
3. Run PostgreSQL and the backend locally (or with `docker compose up --build`).
4. Create a feature branch from `dev` for your task (e.g., `git checkout -b feat/literature-agent dev`) and open a Pull Request when ready.

│       ├── db/          # PostgreSQL schema & models (Mikiyas)
│       └── agents/      # LangGraph state, graph & 4+1 agent modules
├── docs/
│   └── contracts.md     # Day-1 frozen JSON/API contracts
├── .env.example         # Environment variable template
└── docker-compose.yml   # Local PostgreSQL + backend stack
```

## Quick Start

1. Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` and `OPENALEX_EMAIL`.
2. Review shared schemas in [`docs/contracts.md`](docs/contracts.md) before writing module code.
3. Run PostgreSQL and the backend locally (or with `docker compose up --build`).
4. Create a feature branch from `dev` for your task (e.g., `git checkout -b feat/literature-agent dev`) and open a Pull Request when ready.
