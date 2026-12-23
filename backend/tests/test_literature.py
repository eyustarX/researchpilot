"""Unit tests for the Literature Discovery Agent (backend/app/agents/literature.py)."""

from __future__ import annotations

from pathlib import Path
import sys
from unittest.mock import patch

import httpx

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agents.literature import (  # noqa: E402
    PaperRecord,
    deduplicate_papers,
    discover_literature,
    normalize_crossref_item,
    normalize_doi,
    normalize_openalex_work,
    normalize_title,
    parse_arxiv_feed,
    reconstruct_openalex_abstract,
    run_literature,
    search_arxiv,
    search_crossref,
    search_openalex,
)

SAMPLE_ARXIV_XML = """<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"
      xmlns:arxiv="http://arxiv.org/schemas/atom">
  <entry>
    <id>http://arxiv.org/abs/2402.04190v2</id>
    <published>2024-02-07T12:00:00Z</published>
    <title>Few-Shot Transfer Learning for
      Low-Resource Municipal Pavement Maintenance</title>
    <summary>  Fine-tuning pretrained detectors with 600 locally annotated road frames
      recovers cross-region precision for pothole detection.  </summary>
    <author><name>S. Tesfaye</name></author>
    <author><name>D. Bekele</name></author>
    <link rel="alternate" type="text/html" href="https://arxiv.org/abs/2402.04190"/>
  </entry>
  <entry>
    <id>http://arxiv.org/abs/2311.09999v1</id>
    <published>2023-11-15T08:30:00Z</published>
    <title>Cross-Country Road Damage Benchmark</title>
    <summary>Evaluates YOLO variants across unpaved roads.</summary>
    <author><name>A. Mensah</name></author>
    <arxiv:doi>10.1109/ACCESS.2023.1001</arxiv:doi>
    <arxiv:journal_ref>IEEE Access 2023</arxiv:journal_ref>
  </entry>
</feed>
"""


def test_reconstruct_openalex_abstract_orders_positions() -> None:
    inverted = {
        "road": [3],
        "Deep": [0],
        "for": [2],
        "learning": [1],
        "damage": [4],
        "detection.": [5],
    }
    assert reconstruct_openalex_abstract(inverted) == "Deep learning for road damage detection."
    assert reconstruct_openalex_abstract(None) is None
    assert reconstruct_openalex_abstract({}) is None


def test_normalize_doi_and_title() -> None:
    assert normalize_doi("https://doi.org/10.1109/ACCESS.2023.1001") == "10.1109/access.2023.1001"
    assert normalize_doi("DOI: 10.1000/XYZ") == "10.1000/xyz"
    assert normalize_doi("") is None
    assert (
        normalize_title("Road-Damage Detection: A Survey!")
        == normalize_title("road damage detection a survey")
    )


def test_normalize_openalex_work_handles_missing_fields() -> None:
    full_work = {
        "id": "https://openalex.org/W123456789",
        "doi": "https://doi.org/10.1000/XYZ123",
        "title": "Deep Learning for Road Damage Detection",
        "publication_year": 2024,
        "primary_location": {
            "landing_page_url": "https://example.org/paper",
            "source": {"display_name": "IEEE Access"},
        },
        "authorships": [
            {"author": {"display_name": "A. Researcher"}},
            {"author": {"display_name": "B. Author"}},
        ],
        "abstract_inverted_index": {"Smartphone": [0], "road": [1], "detection.": [2]},
    }
    record = normalize_openalex_work(full_work)
    assert record is not None
    assert record.paper_id == "doi:10.1000/xyz123"
    assert record.doi == "10.1000/xyz123"
    assert record.venue == "IEEE Access"
    assert record.year == 2024
    assert record.authors == ["A. Researcher", "B. Author"]
    assert record.abstract == "Smartphone road detection."

    minimal_work = {
        "id": "https://openalex.org/W999",
        "title": "Minimal OpenAlex Work",
        "primary_location": None,
        "authorships": [],
        "abstract_inverted_index": None,
    }
    minimal = normalize_openalex_work(minimal_work)
    assert minimal is not None
    assert minimal.paper_id == "openalex:W999"
    assert minimal.abstract is None
    assert minimal.venue is None


def test_normalize_crossref_item_strips_jats_and_handles_missing_abstract() -> None:
    item = {
        "DOI": "10.1016/j.autcon.2024.1052",
        "title": ["Cross-Region Domain Shift in Road Inspection"],
        "author": [
            {"given": "L.", "family": "Morales"},
            {"name": "Road AI Consortium"},
        ],
        "container-title": ["Automation in Construction"],
        "published-online": {"date-parts": [[2024, 3, 1]]},
        "abstract": (
            "<jats:title>Abstract</jats:title>"
            "<jats:p>Models degrade by 21% on unpaved roads &amp; rural tracks.</jats:p>"
        ),
    }
    record = normalize_crossref_item(item)
    assert record is not None
    assert record.paper_id == "doi:10.1016/j.autcon.2024.1052"
    assert record.authors == ["L. Morales", "Road AI Consortium"]
    assert record.year == 2024
    assert record.venue == "Automation in Construction"
    assert record.abstract == "Models degrade by 21% on unpaved roads & rural tracks."

    no_abstract = normalize_crossref_item({"DOI": "10.1/noabs", "title": ["No Abstract Paper"]})
    assert no_abstract is not None
    assert no_abstract.abstract is None
    assert no_abstract.year is None


def test_parse_arxiv_feed() -> None:
    records = parse_arxiv_feed(SAMPLE_ARXIV_XML)
    assert len(records) == 2

    first = records[0]
    assert first.paper_id == "arxiv:2402.04190"
    assert first.source == "arxiv"
    assert first.doi is None
    assert first.venue == "arXiv"
    assert first.year == 2024
    assert first.authors == ["S. Tesfaye", "D. Bekele"]
    assert "600 locally annotated road frames" in (first.abstract or "")

    second = records[1]
    assert second.paper_id == "doi:10.1109/access.2023.1001"
    assert second.doi == "10.1109/access.2023.1001"
    assert second.venue == "IEEE Access 2023"


def test_deduplicate_papers_by_doi_and_title_keeps_richest_and_merges() -> None:
    crossref_no_abs = PaperRecord(
        paper_id="doi:10.1109/access.2023.1001",
        title="Lightweight YOLOv8 Road Crack Detection",
        authors=["A. Mensah"],
        year=2023,
        venue="IEEE Access",
        source="crossref",
        doi="10.1109/ACCESS.2023.1001",
        url="https://doi.org/10.1109/access.2023.1001",
        abstract=None,
    )
    openalex_with_abs = PaperRecord(
        paper_id="openalex:W111",
        title="Lightweight YOLOv8 Road Crack Detection!",
        authors=["A. Mensah", "K. Boateng"],
        year=2023,
        venue=None,
        source="openalex",
        doi=None,
        url="https://openalex.org/W111",
        abstract="Quantized YOLOv8n achieves 84.2% F1-score on smartphone dashcam frames.",
    )
    arxiv_same_doi = PaperRecord(
        paper_id="doi:10.1109/access.2023.1001",
        title="Lightweight YOLOv8 Road Crack Detection (Preprint)",
        authors=["A. Mensah"],
        year=2023,
        venue="arXiv",
        source="arxiv",
        doi="10.1109/access.2023.1001",
        url="https://arxiv.org/abs/2301.00001",
        abstract="Short abstract.",
    )

    deduped = deduplicate_papers([crossref_no_abs, openalex_with_abs, arxiv_same_doi])
    assert len(deduped) == 1
    winner = deduped[0]
    assert winner.paper_id == "doi:10.1109/access.2023.1001"
    assert winner.doi == "10.1109/access.2023.1001"
    assert winner.venue == "IEEE Access"
    assert winner.authors == ["A. Mensah", "K. Boateng"]
    assert "84.2% F1-score" in (winner.abstract or "")


def test_search_clients_retry_on_rate_limit() -> None:
    calls = {"openalex": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        if "api.openalex.org" in request.url.host:
            calls["openalex"] += 1
            if calls["openalex"] == 1:
                return httpx.Response(429, headers={"Retry-After": "0.1"})
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "id": "https://openalex.org/W42",
                            "doi": "https://doi.org/10.1000/road42",
                            "title": "Road Damage Detection via Smartphone CNNs",
                            "publication_year": 2024,
                            "authorships": [{"author": {"display_name": "K. Osei"}}],
                            "abstract_inverted_index": {"Smartphone": [0], "CNNs.": [1]},
                        }
                    ]
                },
            )
        if "api.crossref.org" in request.url.host:
            return httpx.Response(200, json={"message": {"items": []}})
        return httpx.Response(200, text=SAMPLE_ARXIV_XML)

    transport = httpx.MockTransport(handler)
    with patch("app.agents.literature.time.sleep", return_value=None):
        with httpx.Client(transport=transport) as client:
            oa_results = search_openalex("road damage detection", client=client, email="team@uni.edu")
            cr_results = search_crossref("road damage detection", client=client, email="team@uni.edu")
            ax_results = search_arxiv("road damage detection", client=client)

    assert calls["openalex"] == 2
    assert len(oa_results) == 1
    assert oa_results[0].paper_id == "doi:10.1000/road42"
    assert cr_results == []
    assert len(ax_results) == 2


def test_run_literature_fault_tolerant_and_capped() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if "api.openalex.org" in request.url.host:
            return httpx.Response(500, text="Upstream failure")
        if "api.crossref.org" in request.url.host:
            items = [
                {
                    "DOI": f"10.1000/cr{i}",
                    "title": [f"Road Damage Study {i}"],
                    "author": [{"given": "A.", "family": f"Author{i}"}],
                    "container-title": ["Transport AI"],
                    "issued": {"date-parts": [[2024]]},
                    "abstract": (
                        f"<jats:p>Machine learning road damage detection in developing countries study {i}.</jats:p>"
                        if i % 2 == 0
                        else None
                    ),
                }
                for i in range(15)
            ]
            return httpx.Response(200, json={"message": {"items": items}})
        return httpx.Response(200, text=SAMPLE_ARXIV_XML)

    transport = httpx.MockTransport(handler)
    with patch("app.agents.literature.time.sleep", return_value=None):
        with httpx.Client(transport=transport) as client:
            output = run_literature(
                {
                    "question": "How can machine learning improve road damage detection in developing countries?",
                    "search_queries": ["machine learning road damage detection developing countries"],
                    "errors": ["prior: note"],
                },
                client=client,
            )

    papers = output["papers"]
    assert 1 <= len(papers) <= 12
    assert any("literature[openalex]" in err for err in output["errors"])
    assert output["errors"][0] == "prior: note"

    # Validate every returned record against frozen PaperRecord contract
    validated = [PaperRecord.model_validate(item) for item in papers]
    # Papers with abstracts should be prioritized over papers without abstracts
    abstract_flags = [bool(p.abstract) for p in validated]
    assert abstract_flags == sorted(abstract_flags, reverse=True)


def test_discover_literature_empty_queries_falls_back_to_question() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if "export.arxiv.org" in request.url.host:
            return httpx.Response(200, text=SAMPLE_ARXIV_XML)
        return httpx.Response(200, json={"results": [], "message": {"items": []}})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        papers, warnings = discover_literature(
            question="road damage detection developing countries",
            search_queries=[],
            client=client,
        )

    assert warnings == []
    assert len(papers) == 2
