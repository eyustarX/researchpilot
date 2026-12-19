"""Integration verification tests for ResearchPilot PostgreSQL DB layer.

Runs against the PostgreSQL instance configured by DATABASE_URL and cleans up
every test session it creates. Uses stdlib unittest (no extra dependencies).
"""

from pathlib import Path
import sys
import unittest

from sqlalchemy import inspect, text

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db import (  # noqa: E402
    SessionLocal,
    check_db_connection,
    create_session,
    delete_session,
    engine,
    get_evidence_by_session,
    get_papers_by_session,
    get_session,
    get_session_results,
    init_db,
    mark_session_failed,
    normalize_database_url,
    save_evidence_map,
    save_evidence_records,
    save_papers,
    save_planner_output,
    save_report,
    save_results,
    update_session_progress,
)

BENCHMARK_QUESTION = (
    "How can machine learning improve road damage detection in developing countries?"
)

SAMPLE_PAPERS = [
    {
        "paper_id": "doi:10.1000/xyz123",
        "title": "Deep Learning for Road Damage Detection in Low-Resource Settings",
        "authors": ["A. Researcher", "B. Author"],
        "year": 2024,
        "venue": "IEEE Access",
        "source": "openalex",
        "doi": "10.1000/xyz123",
        "url": "https://doi.org/10.1000/xyz123",
        "abstract": "Initial abstract text.",
    },
    {
        "paper_id": "arxiv:2401.00001",
        "title": "Cross-Region Transfer Learning for Smartphone Road Inspection",
        "authors": ["C. Scientist"],
        "year": 2024,
        "venue": "arXiv",
        "source": "arxiv",
        "doi": None,
        "url": "https://arxiv.org/abs/2401.00001",
        "abstract": "Evaluation of transfer learning across developing regions.",
    },
]

SAMPLE_EVIDENCE = [
    {
        "paper_id": "doi:10.1000/xyz123",
        "methodology": "Lightweight YOLOv8 trained on smartphone dashcam imagery",
        "datasets": ["RDD2022", "Local African Road Subset (1,200 images)"],
        "key_findings": [
            "Achieved 84.2% F1-score on paved roads under daylight conditions."
        ],
        "limitations": [
            "Accuracy dropped significantly on unpaved roads and low-light captures."
        ],
    },
    {
        "paper_id": "arxiv:2401.00001",
        "methodology": "Domain-adapted object detector fine-tuned on local road imagery",
        "datasets": ["RDD2022"],
        "key_findings": [
            "Showed a 22% F1 drop without local fine-tuning."
        ],
        "limitations": ["Small regional validation split."],
    },
]

SAMPLE_REPORT = {
    "executive_summary": "ML enables low-cost road damage detection via smartphones.",
    "claims": [
        {
            "claim_id": "c1",
            "statement": "Lightweight object detectors can run on low-cost smartphones.",
            "confidence": "moderate",
            "citations": [{"paper_id": "doi:10.1000/xyz123", "stance": "supports"}],
        }
    ],
    "contradictions": [
        {
            "topic": "Transfer learning across countries",
            "summary": "Transfer performance drops without local fine-tuning.",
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
}

SAMPLE_EVIDENCE_MAP = {
    "nodes": [
        {"id": "c1", "type": "claim", "label": "Lightweight smartphone detectors"},
        {"id": "doi:10.1000/xyz123", "type": "paper", "label": "YOLOv8 road study"},
    ],
    "edges": [
        {"source": "c1", "target": "doi:10.1000/xyz123", "stance": "supports"}
    ],
}


class TestDatabaseLayer(unittest.TestCase):
    def setUp(self) -> None:
        self.created_session_ids: list[str] = []

    def tearDown(self) -> None:
        with SessionLocal() as db:
            for sid in self.created_session_ids:
                delete_session(db, sid)

    def test_url_normalization(self) -> None:
        self.assertEqual(
            normalize_database_url("postgres://u:p@host:5432/db"),
            "postgresql+psycopg://u:p@host:5432/db",
        )
        self.assertEqual(
            normalize_database_url("postgresql://u:p@host:5432/db?sslmode=require"),
            "postgresql+psycopg://u:p@host:5432/db?sslmode=require",
        )
        self.assertEqual(
            normalize_database_url("postgresql+psycopg://u:p@host:5432/db"),
            "postgresql+psycopg://u:p@host:5432/db",
        )

    def test_connection_and_schema_tables(self) -> None:
        self.assertTrue(check_db_connection())
        init_db()
        tables = set(inspect(engine).get_table_names())
        self.assertTrue({"research_sessions", "papers", "evidence_records"}.issubset(tables))
        self.assertFalse(tables & {"users", "accounts", "login_sessions", "roles"})

    def test_full_session_persistence_and_reload(self) -> None:
        with SessionLocal() as db:
            session = create_session(db, BENCHMARK_QUESTION)
            sid = str(session.id)
            self.created_session_ids.append(sid)
            self.assertEqual(session.status, "queued")
            self.assertEqual(session.current_step, "planner")
            self.assertEqual(session.progress, 0)

            with self.assertRaises(ValueError):
                update_session_progress(db, sid, status="invalid")
            with self.assertRaises(ValueError):
                update_session_progress(db, sid, current_step="invalid")
            with self.assertRaises(ValueError):
                update_session_progress(db, sid, progress=101)

            updated = update_session_progress(
                db, sid, status="running", current_step="literature", progress=40
            )
            self.assertIsNotNone(updated)
            assert updated is not None
            self.assertEqual(updated.status, "running")
            self.assertEqual(updated.current_step, "literature")
            self.assertEqual(updated.progress, 40)

            save_planner_output(
                db,
                sid,
                sub_questions=["Which ML models work on low-cost smartphones?"],
                search_queries=["smartphone road damage detection YOLO"],
            )

            first_papers = save_papers(db, sid, SAMPLE_PAPERS)
            self.assertEqual(len(first_papers), 2)
            original_uuid = {p.external_id: p.id for p in first_papers}["doi:10.1000/xyz123"]

            # Retry with duplicate external_id in the same batch + updated abstract.
            retry_papers = [
                {**SAMPLE_PAPERS[0], "abstract": "Intermediate abstract."},
                {**SAMPLE_PAPERS[0], "abstract": "Updated abstract after retry."},
            ]
            after_retry = save_papers(db, sid, retry_papers)
            self.assertEqual(len(after_retry), 2)
            by_ext = {p.external_id: p for p in after_retry}
            self.assertEqual(by_ext["doi:10.1000/xyz123"].id, original_uuid)
            self.assertEqual(
                by_ext["doi:10.1000/xyz123"].abstract, "Updated abstract after retry."
            )

            # Strict grounding: unknown paper_id must raise ValueError.
            with self.assertRaises(ValueError):
                save_evidence_records(
                    db, sid, [{"paper_id": "doi:missing/999", "methodology": "N/A"}]
                )

            saved_ev = save_evidence_records(db, sid, SAMPLE_EVIDENCE)
            self.assertEqual(len(saved_ev), 2)

            # Idempotent evidence upsert on retry.
            updated_ev = [
                {
                    **SAMPLE_EVIDENCE[0],
                    "key_findings": ["Achieved 85.1% F1-score after retry."],
                }
            ]
            after_ev_retry = save_evidence_records(db, sid, updated_ev)
            self.assertEqual(len(after_ev_retry), 2)

            save_report(db, sid, SAMPLE_REPORT)
            save_evidence_map(db, sid, SAMPLE_EVIDENCE_MAP)
            completed = save_results(
                db,
                sid,
                report=SAMPLE_REPORT,
                evidence_map=SAMPLE_EVIDENCE_MAP,
            )
            self.assertIsNotNone(completed)
            assert completed is not None
            self.assertEqual(completed.status, "completed")
            self.assertEqual(completed.current_step, "done")
            self.assertEqual(completed.progress, 100)
            self.assertGreaterEqual(completed.updated_at, completed.created_at)

        # Reload with a brand-new DB session (simulates page reload / new request).
        with SessionLocal() as fresh_db:
            reloaded = get_session_results(fresh_db, sid)
            self.assertIsNotNone(reloaded)
            assert reloaded is not None
            self.assertEqual(reloaded["session_id"], sid)
            self.assertEqual(reloaded["question"], BENCHMARK_QUESTION)
            self.assertEqual(reloaded["status"], "completed")
            self.assertEqual(reloaded["current_step"], "done")
            self.assertEqual(reloaded["progress"], 100)
            self.assertEqual(
                reloaded["search_queries"], ["smartphone road damage detection YOLO"]
            )
            self.assertEqual(len(reloaded["papers"]), 2)
            self.assertEqual(len(reloaded["evidence"]), 2)
            self.assertEqual(reloaded["report"], SAMPLE_REPORT)
            self.assertEqual(reloaded["evidence_map"], SAMPLE_EVIDENCE_MAP)
            self.assertIsNone(reloaded["error_message"])
            self.assertEqual(
                reloaded["evidence"][0]["key_findings"],
                ["Achieved 85.1% F1-score after retry."],
            )

            # Verify delete cascades to papers and evidence_records.
            self.assertTrue(delete_session(fresh_db, sid))
            self.created_session_ids.remove(sid)
            self.assertIsNone(get_session(fresh_db, sid))
            self.assertEqual(get_papers_by_session(fresh_db, sid), [])
            self.assertEqual(get_evidence_by_session(fresh_db, sid), [])
            orphan_papers = fresh_db.execute(
                text("SELECT COUNT(*) FROM papers WHERE session_id = :sid"),
                {"sid": sid},
            ).scalar_one()
            orphan_evidence = fresh_db.execute(
                text("SELECT COUNT(*) FROM evidence_records WHERE session_id = :sid"),
                {"sid": sid},
            ).scalar_one()
            self.assertEqual(orphan_papers, 0)
            self.assertEqual(orphan_evidence, 0)

    def test_mark_session_failed_persists_error_message(self) -> None:
        with SessionLocal() as db:
            session = create_session(db, "Test failure run question")
            sid = str(session.id)
            self.created_session_ids.append(sid)

            failed = mark_session_failed(
                db, sid, "Gemini API timeout after 2 retries", current_step="evidence"
            )
            self.assertIsNotNone(failed)
            assert failed is not None
            self.assertEqual(failed.status, "failed")
            self.assertEqual(failed.current_step, "evidence")
            self.assertEqual(failed.error_message, "Gemini API timeout after 2 retries")

            # Verify clearing error_message explicitly works.
            cleared = update_session_progress(
                db, sid, status="running", error_message=None
            )
            self.assertIsNotNone(cleared)
            assert cleared is not None
            self.assertIsNone(cleared.error_message)


if __name__ == "__main__":
    unittest.main(verbosity=2)
