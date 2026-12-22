ResearchPilot — Team Task Assignments
Revised 1-Week Build & Integration Plan (Design + Implementation Ownership)

Date: December 18, 2026
Team Members: 6 • Sprint: 7 Days

Assignment Summary

Member

Role Title

Primary Build Ownership

Owned Repo Paths

Eyob

Mussie

LangGraph Orchestration & Repo
Lead

GitHub setup, shared state & LangGraph
workflow

agents/state.py ,  graph.py

Planner, Report & Cloud/Integration
Lead

Research Planner, Report Compiler &
Docker/AWS

planner.py ,  reporter.py ,
AWS

Samuel

Literature Discovery & APIs Engineer

OpenAlex, Crossref & arXiv retrieval +
dedup

agents/literature.py

Ermiyas

Mikiyas

Evidence & Critical Reviewer
Engineer

Structured extraction, contradictions &
map links

evidence.py ,  reviewer.py

Database & FastAPI Backend
Engineer

PostgreSQL schema, REST endpoints &
async jobs

app/db/ ,  app/main.py

Chirstain

Frontend & Evidence Map Engineer

Next.js UI, progress view, report &
evidence map

frontend/

1-Week Execution Plan (Parallel Build to AWS Launch)

DAY 1 • CONTRACTS

DAYS 2–4 • BUILD

DAYS 5–6 • INTEGRATE

DAY 7 • AWS LAUNCH

Push GitHub repo, lock
docs/contracts.md
schemas, run Next.js + FastAPI
+ Postgres locally.

Build modules in parallel on
feature branches (Frontend
uses mock JSON; Backend uses
mock runner).

Wire agents into LangGraph +
FastAPI + Postgres, connect
Next.js, test road-damage
query E2E.

Deploy RDS PostgreSQL + EC2
FastAPI + Amplify/Nginx
Next.js, verify live URL, merge
to  main .

Detailed Member Assignments & Build Tasks

Member 1 — LangGraph Orchestration & Repository Lead
Domain: Multi-Agent State Machine, Routing & Git Workflow

Assigned to: Eyob

Main responsibility: Initialize the GitHub repository workflow and build the shared LangGraph orchestration pipeline.

Tasks (Design + Build)

•

•

•

•

•

Publish the shared  researchpilot  GitHub repo ( main  &  dev  branches,
branch protection, collaborator access, and Kanban board).

Finalize the shared  ResearchState  schema ( state.py ) aligned with
docs/contracts.md .

Build and compile the LangGraph workflow ( graph.py ) connecting Planner ?
Literature ? Evidence ? Reviewer ? Reporter.

Add retry/fallback handling, error logging, and step-progress callbacks for
FastAPI status polling.

Provide runnable mock node outputs on Day 1 so backend and frontend teams
never block.

Week-1 Deliverables

•

•

•

•

Live GitHub repo with  main / dev  and issue
board.

Working  state.py  &  graph.py  pipeline.

Mock-mode graph execution for Day-2
integration.

Verified full-graph run with all live agent
nodes.

Member 2 — Research Planner, Report Compiler & Cloud Lead
Domain: Query Planning, Report Generation, Docker/AWS & Integration QA

Assigned to: Mussie

Main responsibility: Build the Planner and Report Compiler agents (~80% build), manage Docker/AWS deployment, and
coordinate PR/QA milestones (~20%).

Tasks (Design + Build + Integration)

•

•

•

•

•

Build  planner.py  using Gemini structured output to break user questions
into 3–5 focused sub-questions and search queries.

Build  reporter.py  to compile verified claims, methodology comparisons,
contradictions, and gaps into a cited report + references list.
Maintain  Dockerfile  and  docker-compose.yml  for consistent local runs
across all teammates.

Provision AWS services (RDS PostgreSQL, EC2 + Nginx for FastAPI,
Amplify/container for Next.js, secrets, and billing alerts).

Run brief daily GitHub Issue check-ins and Day 6–7 end-to-end citation
verification tests.

Week-1 Deliverables

•

•

•

Working  planner.py  &  reporter.py
modules.

Working Docker Compose stack.

Live AWS deployment (RDS + Backend +
Frontend).

•

Passed E2E test report verifying all citations.

Role Balance: Mussie owns production code at both ends of the AI pipeline plus cloud deployment—not passive coordination only.

Member 3 — Academic Literature Discovery & APIs Engineer
Domain: External Academic Search & Metadata Normalization

Assigned to: Samuel

Main responsibility: Build the Literature Agent retrieving, normalizing, and deduplicating publications across academic APIs.

Tasks (Design + Build)

•

•

•

•

•

Implement OpenAlex API search client (using polite-pool email, abstract
reconstruction, and rate-limit handling).

Implement Crossref API client for publication metadata, DOIs, venues, authors,
and publication years.

Implement arXiv API client to fetch recent scientific preprints and abstracts
cleanly.

Normalize all results into the frozen  PaperRecord  JSON schema in
agents/literature.py .

Implement DOI and normalized-title deduplication plus graceful handling
when abstracts/full texts are missing.

Week-1 Deliverables

•

•

•

•

Working  literature.py  multi-API search
module.

DOI & title deduplication utility.

Normalized  PaperRecord  output list.

Tested retrieval output on road-damage
sample query.

Important: Handle missing abstracts/fields safely per source; never assume all three APIs return identical metadata.

Member 4 — Evidence Extraction & Critical Reviewer Engineer
Domain: Evidence Pipeline, Cross-Study Evaluation & Map Edges

Assigned to: Ermiyas

Main responsibility: Build the Evidence and Critical Reviewer agents converting retrieved papers into verified claims,
contradictions, and gaps.

Tasks (Design + Build)

•

•

•

•

•

Build  evidence.py  using Gemini structured output to extract methodology,
datasets, key findings, and limitations per paper.

Ensure every extracted finding retains strict traceability to its source
paper_id .

Build  reviewer.py  to compare findings across studies and flag contradictory
results or unsupported claims.

Surface concrete research gaps from missing coverage or regional/dataset
limitations across papers.

Emit structured claim-to-paper edge objects ( supports ,  contradicts ,
contextual ) for the Evidence Map.

Week-1 Deliverables

•

•

•

•

Working  evidence.py  extraction module.

Working  reviewer.py  comparison & gap
module.
Verified  ReviewOutput  JSON with claim
citations.

Unit test validating grounded claim-to-paper
links.

Member 5 — PostgreSQL Database & FastAPI Backend Engineer
Domain: Data Persistence, REST APIs & Async Pipeline Execution

Assigned to: Mikiyas

Main responsibility: Build the PostgreSQL persistence layer, FastAPI endpoints, and asynchronous background job execution
for LangGraph.

Tasks (Design + Build)

•

•

•

•

•

Finalize PostgreSQL tables ( schema.sql ) and SQLAlchemy models for
sessions, papers, evidence records, reports, and maps.

Implement FastAPI endpoints:  POST /api/research ,  GET
/api/research/{id}/status ,  /report , and  /evidence-map .
Run LangGraph workflows asynchronously ( BackgroundTasks  / worker) so
requests return  session_id  immediately without timing out.

Persist live step progress ( planner  ?  literature  ?  evidence  ?
reviewer  ?  reporter ) and error states in Postgres.

Configure CORS, Pydantic validation, and RDS connection pooling for AWS
deployment.

Week-1 Deliverables

•

•

•

•

PostgreSQL schema & database access layer.

Complete FastAPI routes in  app/main.py .

Async LangGraph runner updating live DB
status.
Verified OpenAPI docs ( /docs ) tested with
UI.

Member 6 — Next.js Frontend, Report & Evidence Map Engineer
Domain: User Interface, Progress Polling & Interactive Visualization

Assigned to: Chirstain

Main responsibility: Build the Next.js user interface, live progress view, cited report reader, and interactive claim-to-paper
Evidence Map.

Tasks (Design + Build)

•

•

•

•

•

Scaffold the Next.js App Router + TypeScript + Tailwind CSS project inside
frontend/ .

Build the research query submission screen (including quick-fill demo question
button).

Build the live progress tracker polling  GET /api/research/{id}/status  with
step indicators.

Build the structured report viewer displaying summary, findings, contradictions,
research gaps, and clickable citations.

Build the interactive Evidence Map connecting claims to supporting/conflicting
papers, starting with mock JSON on Days 2–4.

Week-1 Deliverables

•

•

•

•

Next.js application inside  frontend/ .

Query input + live progress polling UI.

Structured report reader with source citations.

Interactive claim-to-paper Evidence Map UI.

Team Engineering Workflow & AWS Setup Checklist

GitHub & Pull Request Rules

AWS Deployment Architecture (Day 7 Target)

•

•

•

Never push directly to  main ; branch from  dev  (e.g.,
feat/literature-agent ) and open small PRs reviewed by 1
teammate.
Never commit  .env  or API keys; keep secrets only in local
.env  and AWS configuration.

Track every task as a concrete GitHub Issue on the Project
Board ( To Do ? In Progress ? Review ? Done ).

•

•

•

Account Hygiene: Enable root MFA, create IAM deploy user,
and set an AWS Budgets billing alert immediately.

Database: Amazon RDS for PostgreSQL ( db.t4g.micro )
allowing port  5432  only from the backend security group.

App Hosting: EC2 ( t3.small  Ubuntu + Docker + Nginx) for
async FastAPI/LangGraph + AWS Amplify (or EC2) for Next.js.


