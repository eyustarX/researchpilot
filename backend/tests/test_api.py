"""Integration tests for ResearchPilot FastAPI REST endpoints.

Runs against the PostgreSQL instance configured by DATABASE_URL and cleans up
every test session it creates. Uses stdlib unittest + FastAPI TestClient.
"""

import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db import (  # noqa: E402
    SessionLocal,
    delete_session,
    get_session,
    mark_session_failed,
    save_results,
    update_session_progress,
)
from app.main import app, get_cors_origins  # noqa: E402

BENCHMARK_QUESTION = (
    "How can machine learning improve road damage detection in developing countries?"
)

SAMPLE_REPORT = {
    "title": BENCHMARK_QUESTION,
    "executive_summary": "ML enables low-cost road damage detection via smartphones.",
    "sections": [{"heading": "Overview", "content": "Summary content."}],
    "claims": [
        {
            "claim_id": "c1",
            "statement": "Lightweight detectors can run on low-cost smartphones.",
            "confidence": "moderate",
            "citations": [{"paper_id": "doi:10.1000/xyz123", "stance": "supports"}],
        }
    ],
    "contradictions": [
        {
            "topic": "Transfer learning across countries",
            "summary": "Performance drops without local fine-tuning.",
            "paper_ids": ["doi:10.1000/xyz123", "arxiv:2401.00001"],
        }
    ],
    "research_gaps": [
        "Lack of standardized benchmark datasets covering unpaved rural roads."
    ],
    "references": [
        {
            "index": 1,
            "paper_id": "doi:10.1000/xyz123",
            "doi": "10.1000/xyz123",
            "url": "https://doi.org/10.1000/xyz123",
        }
    ],
    "custom_reporter_field": "preserved",
}

SAMPLE_EVIDENCE_MAP = {
    "nodes": [
        {"id": "c1", "type": "claim", "label": "Smartphone detectors"},
        {"id": "doi:10.1000/xyz123", "type": "paper", "label": "YOLOv8 study"},
    ],
    "edges": [
        {"source": "c1", "target": "doi:10.1000/xyz123", "stance": "supports"}
    ],
}


class TestResearchPilotAPI(unittest.TestCase):
    """End-to-end tests covering all 5 contract endpoints and error handling."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.client_cm = TestClient(app)
        cls.client = cls.client_cm.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.client_cm.__exit__(None, None, None)

    def setUp(self) -> None:
        self._created_session_ids: list[str] = []

    def tearDown(self) -> None:
        with SessionLocal() as db:
            for sid in self._created_session_ids:
                delete_session(db, sid)

    def _create_tracked_session(self, question: str = BENCHMARK_QUESTION) -> str:
        response = self.client.post("/api/research", json={"question": question})
        self.assertEqual(response.status_code, 202, response.text)
        data = response.json()
        session_id = data["session_id"]
        self._created_session_ids.append(session_id)
        return session_id

    def test_health_ok_and_unavailable(self) -> None:
        ok_resp = self.client.get("/health")
        self.assertEqual(ok_resp.status_code, 200)
        self.assertEqual(ok_resp.json(), {"status": "ok", "database": "ok"})

        with patch("app.main.check_db_connection", return_value=False):
            down_resp = self.client.get("/health")
            self.assertEqual(down_resp.status_code, 503)
            self.assertEqual(
                down_resp.json(), {"status": "error", "database": "unavailable"}
            )

        with patch("app.main.check_db_connection", side_effect=RuntimeError("db down")):
            err_resp = self.client.get("/health")
            self.assertEqual(err_resp.status_code, 503)
            self.assertEqual(
                err_resp.json(), {"status": "error", "database": "unavailable"}
            )

    def test_post_research_creates_queued_session_and_schedules_hook(self) -> None:
        with patch("app.main.run_research_pipeline_task") as mock_hook:
            resp = self.client.post(
                "/api/research",
                json={"question": f"  {BENCHMARK_QUESTION}  "},
            )
            self.assertEqual(resp.status_code, 202)
            body = resp.json()
            self.assertEqual(body["status"], "queued")
            parsed_id = UUID(body["session_id"])
            self._created_session_ids.append(str(parsed_id))
            mock_hook.assert_called_once_with(parsed_id)

        with SessionLocal() as db:
            row = get_session(db, parsed_id)
            self.assertIsNotNone(row)
            assert row is not None
            self.assertEqual(row.question, BENCHMARK_QUESTION)
            self.assertEqual(row.status, "queued")
            self.assertEqual(row.current_step, "planner")
            self.assertEqual(row.progress, 0)

    def test_post_research_validation_errors(self) -> None:
        for bad_payload in [{}, {"question": ""}, {"question": "   abc  "}, {"question": "hi"}]:
            resp = self.client.post("/api/research", json=bad_payload)
            self.assertEqual(resp.status_code, 422, f"Expected 422 for {bad_payload}")

    def test_status_report_and_evidence_map_lifecycle(self) -> None:
        session_id = self._create_tracked_session()

        # Queued state
        status_resp = self.client.get(f"/api/research/{session_id}/status")
        self.assertEqual(status_resp.status_code, 200)
        self.assertEqual(
            status_resp.json(),
            {
                "session_id": session_id,
                "status": "queued",
                "current_step": "planner",
                "progress": 0,
                "question": BENCHMARK_QUESTION,
                "error_message": None,
            },
        )
        for endpoint in ("report", "evidence-map"):
            not_ready = self.client.get(f"/api/research/{session_id}/{endpoint}")
            self.assertEqual(not_ready.status_code, 409)
            body = not_ready.json()
            self.assertEqual(body["session_id"], session_id)
            self.assertEqual(body["status"], "queued")
            self.assertEqual(body["current_step"], "planner")
            self.assertEqual(body["progress"], 0)
            self.assertIsNone(body["error_message"])

        # Running state
        with SessionLocal() as db:
            update_session_progress(
                db,
                session_id,
                status="running",
                current_step="literature",
                progress=40,
            )

        running_status = self.client.get(f"/api/research/{session_id}/status").json()
        self.assertEqual(running_status["status"], "running")
        self.assertEqual(running_status["current_step"], "literature")
        self.assertEqual(running_status["progress"], 40)

        running_report = self.client.get(f"/api/research/{session_id}/report")
        self.assertEqual(running_report.status_code, 409)
        self.assertEqual(running_report.json()["status"], "running")
        self.assertEqual(running_report.json()["current_step"], "literature")
        self.assertEqual(running_report.json()["progress"], 40)

        # Failed state
        with SessionLocal() as db:
            mark_session_failed(db, session_id, "Upstream API timeout", current_step="evidence")

        failed_status = self.client.get(f"/api/research/{session_id}/status").json()
        self.assertEqual(failed_status["status"], "failed")
        self.assertEqual(failed_status["error_message"], "Upstream API timeout")

        failed_report = self.client.get(f"/api/research/{session_id}/report")
        self.assertEqual(failed_report.status_code, 409)
        self.assertEqual(failed_report.json()["status"], "failed")
        self.assertEqual(failed_report.json()["error_message"], "Upstream API timeout")

        # Completed without outputs -> still 409
        with SessionLocal() as db:
            update_session_progress(
                db,
                session_id,
                status="completed",
                current_step="done",
                progress=100,
                error_message=None,
            )
        missing_report = self.client.get(f"/api/research/{session_id}/report")
        self.assertEqual(missing_report.status_code, 409)
        missing_map = self.client.get(f"/api/research/{session_id}/evidence-map")
        self.assertEqual(missing_map.status_code, 409)

        # Completed with outputs -> 200 OK
        with SessionLocal() as db:
            save_results(
                db,
                session_id,
                report={**SAMPLE_REPORT, "session_id": "should-be-overridden"},
                evidence_map=SAMPLE_EVIDENCE_MAP,
            )

        report_resp = self.client.get(f"/api/research/{session_id}/report")
        self.assertEqual(report_resp.status_code, 200)
        report_json = report_resp.json()
        self.assertEqual(report_json["session_id"], session_id)
        self.assertEqual(report_json["question"], BENCHMARK_QUESTION)
        self.assertEqual(report_json["status"], "completed")
        self.assertEqual(report_json["executive_summary"], SAMPLE_REPORT["executive_summary"])
        self.assertEqual(report_json["claims"], SAMPLE_REPORT["claims"])
        self.assertEqual(report_json["contradictions"], SAMPLE_REPORT["contradictions"])
        self.assertEqual(report_json["research_gaps"], SAMPLE_REPORT["research_gaps"])
        self.assertEqual(report_json["references"], SAMPLE_REPORT["references"])
        self.assertEqual(report_json["custom_reporter_field"], "preserved")

        map_resp = self.client.get(f"/api/research/{session_id}/evidence-map")
        self.assertEqual(map_resp.status_code, 200)
        self.assertEqual(map_resp.json(), SAMPLE_EVIDENCE_MAP)

    def test_unknown_and_invalid_uuid_errors(self) -> None:
        unknown_id = str(uuid4())
        for endpoint in ("status", "report", "evidence-map"):
            not_found = self.client.get(f"/api/research/{unknown_id}/{endpoint}")
            self.assertEqual(not_found.status_code, 404, endpoint)
            self.assertIn("detail", not_found.json())

            invalid = self.client.get(f"/api/research/not-a-uuid/{endpoint}")
            self.assertEqual(invalid.status_code, 422, endpoint)

    def test_cors_and_openapi_routes(self) -> None:
        preflight = self.client.options(
            "/api/research",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(preflight.status_code, 200)
        self.assertEqual(
            preflight.headers.get("access-control-allow-origin"),
            "http://localhost:3000",
        )

        with patch.dict(
            os.environ,
            {
                "CORS_ORIGINS": "http://localhost:3000/, https://app.example.com/, http://localhost:3000",
                "FRONTEND_URL": "",
            },
            clear=False,
        ):
            self.assertEqual(
                get_cors_origins(),
                ["http://localhost:3000", "https://app.example.com"],
            )

        with patch.dict(
            os.environ,
            {"CORS_ORIGINS": "", "FRONTEND_URL": "https://prod.example.com/"},
            clear=False,
        ):
            self.assertEqual(get_cors_origins(), ["https://prod.example.com"])

        schema = self.client.get("/openapi.json").json()
        expected_paths = {
            "/health",
            "/api/research",
            "/api/research/{session_id}/status",
            "/api/research/{session_id}/report",
            "/api/research/{session_id}/evidence-map",
        }
        self.assertTrue(expected_paths.issubset(set(schema["paths"].keys())))


if __name__ == "__main__":
    unittest.main()
