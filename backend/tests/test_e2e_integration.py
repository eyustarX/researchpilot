"""Full cross-module E2E integration tests validating all 5 agents and API schemas."""

from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import httpx

from app.agents.graph import PIPELINE_STEPS, build_research_graph
from app.agents.state import create_initial_state
from app.schemas import EvidenceMapResponse, ResearchReportResponse, ResearchStatusResponse

BENCHMARK_QUESTION = (
    "How can machine learning improve road damage detection in developing countries?"
)


class _FakeGeminiModels:
    def __init__(self, payloads: list[dict]) -> None:
        self._payloads = list(payloads)

    def generate_content(self, **_kwargs):
        if not self._payloads:
            raise AssertionError("Unexpected extra Gemini call during E2E test.")
        payload = self._payloads.pop(0)
        return SimpleNamespace(text=json.dumps(payload), parsed=None)


class _FakeGeminiClient:
    def __init__(self, payloads: list[dict]) -> None:
        self.models = _FakeGeminiModels(payloads)


def test_full_five_agent_pipeline_validates_against_fastapi_schemas(monkeypatch) -> None:
    """Run Planner -> Literature -> Evidence -> Reviewer -> Reporter and validate schemas."""
    monkeypatch.setenv("USE_MOCK_AGENTS", "false")
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key-for-e2e")
    monkeypatch.setenv("OPENALEX_EMAIL", "team@example.com")

    planner_payload = {
        "sub_questions": [
            "Which lightweight models detect road cracks on smartphones?",
            "How well do road damage models generalize across regions?",
            "What data limitations affect developing countries?",
        ],
        "search_queries": [
            "road damage detection machine learning",
            "pothole crack YOLO smartphone",
            "domain shift road inspection",
        ],
    }

    evidence_payload_1 = {
        "paper_id": "doi:10.1000/road-1",
        "methodology": "Quantized YOLOv8n mounted on Android dashcams",
        "datasets": ["RDD2022", "Urban Smartphone Survey"],
        "key_findings": ["Achieved 84.5% F1-score on paved roads in daylight."],
        "limitations": ["Degraded performance on dusty unpaved roads."],
    }
    evidence_payload_2 = {
        "paper_id": "arxiv:2402.99999",
        "methodology": "Cross-country fine-tuned CNN classifier",
        "datasets": ["Regional Unpaved Road Set"],
        "key_findings": ["Zero-shot transfer drops 20% F1 without 500 local samples."],
        "limitations": ["Small regional sample size."],
    }

    reviewer_payload = {
        "claims": [
            {
                "claim_id": "c1",
                "statement": "Lightweight YOLO detectors run effectively on low-cost smartphones.",
                "confidence": "moderate",
                "citations": [{"paper_id": "doi:10.1000/road-1", "stance": "supports"}],
            },
            {
                "claim_id": "c2",
                "statement": "Local fine-tuning is critical for cross-region road generalization.",
                "confidence": "moderate",
                "citations": [
                    {"paper_id": "arxiv:2402.99999", "stance": "supports"},
                    {"paper_id": "doi:10.1000/road-1", "stance": "contextual"},
                ],
            },
        ],
        "contradictions": [
            {
                "topic": "Cross-region generalization",
                "summary": "Urban paved performance does not transfer zero-shot to unpaved rural roads.",
                "paper_ids": ["doi:10.1000/road-1", "arxiv:2402.99999"],
            }
        ],
        "research_gaps": [
            "Lack of open benchmark datasets for unpaved roads in developing regions."
        ],
    }

    reporter_summary_payload = {
        "executive_summary": (
            "Lightweight object detectors run accurately on budget smartphones [1], "
            "but require local fine-tuning to overcome cross-region domain shift [2]."
        )
    }

    openalex_body = {
        "results": [
            {
                "id": "https://openalex.org/W1",
                "display_name": "Smartphone YOLOv8 Road Damage Detection",
                "publication_year": 2024,
                "doi": "https://doi.org/10.1000/road-1",
                "primary_location": {"source": {"display_name": "IEEE Access"}},
                "authorships": [{"author": {"display_name": "A. Author"}}],
                "abstract_inverted_index": {
                    "Quantized": [0],
                    "YOLOv8": [1],
                    "on": [2],
                    "smartphones.": [3],
                },
            }
        ]
    }
    crossref_body = {"message": {"items": []}}
    arxiv_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <id>http://arxiv.org/abs/2402.99999v1</id>
        <published>2024-02-10T00:00:00Z</published>
        <title>Domain Shift in Road Distress Detection</title>
        <summary>Cross-country fine-tuning improves road crack detection.</summary>
        <author><name>B. Researcher</name></author>
      </entry>
    </feed>"""

    def _mock_httpx_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "openalex.org" in url:
            return httpx.Response(200, json=openalex_body)
        if "crossref.org" in url:
            return httpx.Response(200, json=crossref_body)
        if "arxiv.org" in url:
            return httpx.Response(200, text=arxiv_xml)
        return httpx.Response(404)

    http_client = httpx.Client(transport=httpx.MockTransport(_mock_httpx_handler))

    planner_client = _FakeGeminiClient([planner_payload])
    evidence_client = _FakeGeminiClient([evidence_payload_1, evidence_payload_2])
    reviewer_client = _FakeGeminiClient([reviewer_payload])
    reporter_client = _FakeGeminiClient([reporter_summary_payload])

    from app.agents.evidence import run_evidence as real_run_evidence
    from app.agents.literature import run_literature as real_run_literature
    from app.agents.planner import plan_research_question
    from app.agents.reporter import compile_report_and_map
    from app.agents.reviewer import run_reviewer as real_run_reviewer

    def _planner_node(state):
        plan, warnings = plan_research_question(state["question"], client=planner_client)
        out = {"sub_questions": plan.sub_questions, "search_queries": plan.search_queries}
        if warnings:
            out["errors"] = list(state.get("errors") or []) + warnings
        return out

    def _reporter_node(state):
        report, evidence_map, warnings = compile_report_and_map(state, client=reporter_client)
        out = {"report": report, "evidence_map": evidence_map}
        if warnings:
            out["errors"] = list(state.get("errors") or []) + warnings
        return out

    events: list[tuple[str, int]] = []
    with http_client:
        graph = build_research_graph(
            use_mock=False,
            on_step=lambda step, pct: events.append((step, pct)),
            node_overrides={
                "planner": _planner_node,
                "literature": lambda s: real_run_literature(s, client=http_client),
                "evidence": lambda s: real_run_evidence(s, client=evidence_client),
                "reviewer": lambda s: real_run_reviewer(s, client=reviewer_client),
                "reporter": _reporter_node,
            },
        )
        sid = str(uuid4())
        final_state = graph.invoke(create_initial_state(BENCHMARK_QUESTION, session_id=sid))

    assert [s for s, _ in events] == [*PIPELINE_STEPS, "done"]
    assert len(final_state["papers"]) == 2
    assert len(final_state["evidence"]) == 2
    assert len(final_state["claims"]) == 2

    # Validate final state shapes directly against Mikiyas's FastAPI Pydantic schemas
    status_model = ResearchStatusResponse.model_validate(
        {
            "session_id": sid,
            "status": "completed",
            "current_step": "done",
            "progress": 100,
            "question": BENCHMARK_QUESTION,
        }
    )
    assert status_model.progress == 100

    report_model = ResearchReportResponse.model_validate(
        {
            **final_state["report"],
            "session_id": sid,
            "question": BENCHMARK_QUESTION,
            "status": "completed",
        }
    )
    assert len(report_model.references) == 2
    assert len(report_model.claims) == 2
    assert len(report_model.contradictions) == 1

    map_model = EvidenceMapResponse.model_validate(final_state["evidence_map"])
    assert len(map_model.nodes) == 4  # 2 claims + 2 papers
    assert len(map_model.edges) == 3  # 1 + 2 citations
