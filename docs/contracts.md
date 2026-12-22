# ResearchPilot — Frozen Day-1 Contracts

All 6 team members build against these shared data structures so frontend, backend, database, and agents integrate cleanly.

---

## 1. Normalized Paper Object (`PaperRecord`)
Returned by **Samuel (`literature.py`)** from OpenAlex, Crossref, and arXiv after deduplication.

```json
{
  "paper_id": "doi:10.1000/xyz123",
  "title": "Deep Learning for Road Damage Detection in Low-Resource Settings",
  "authors": ["A. Researcher", "B. Author"],
  "year": 2024,
  "venue": "IEEE Access",
  "source": "openalex",
  "doi": "10.1000/xyz123",
  "url": "https://doi.org/10.1000/xyz123",
  "abstract": "Paper abstract text..."
}
```

---

## 2. Extracted Evidence (`EvidenceRecord`)
Returned by **Ermiyas (`evidence.py`)** for each retrieved paper.

```json
{
  "paper_id": "doi:10.1000/xyz123",
  "methodology": "Lightweight YOLOv8 trained on smartphone dashcam imagery",
  "datasets": ["RDD2022", "Local African Road Subset (1,200 images)"],
  "key_findings": [
    "Achieved 84.2% F1-score on paved roads under daylight conditions."
  ],
  "limitations": [
    "Accuracy dropped significantly on unpaved roads and low-light captures."
  ]
}
```

---

## 3. Critical Review & Evidence Map Graph (`ReviewOutput`)
Returned by **Ermiyas (`reviewer.py`)** for **Mussie (`reporter.py`)** and **Chirstain (`Evidence Map UI`)**.

```json
{
  "claims": [
    {
      "claim_id": "c1",
      "statement": "Lightweight object detectors can run on low-cost smartphones for road crack detection.",
      "confidence": "moderate",
      "citations": [
        { "paper_id": "doi:10.1000/xyz123", "stance": "supports" }
      ]
    }
  ],
  "contradictions": [
    {
      "topic": "Transfer learning across countries",
      "summary": "Study A reports strong cross-region transfer, whereas Study B shows a 22% drop without local fine-tuning.",
      "paper_ids": ["doi:10.1000/xyz123", "arxiv:2401.00001"]
    }
  ],
  "research_gaps": [
    "Lack of standardized benchmark datasets covering unpaved rural roads in developing countries."
  ]
}
```

---

## 4. FastAPI Endpoints (Backend <-> Frontend)

- `POST /api/research`
  - Request: `{ "question": "How can machine learning improve road damage detection in developing countries?" }`
  - Response (`202 Accepted`): `{ "session_id": "uuid", "status": "queued" }`
- `GET /api/research/{session_id}/status`
  - Response: `{ "session_id": "uuid", "status": "running", "current_step": "literature", "progress": 40 }`
  - Valid `status`: `queued` | `running` | `completed` | `failed`
  - Valid `current_step`: `planner` | `literature` | `evidence` | `reviewer` | `reporter` | `done`
- `GET /api/research/{session_id}/report`
  - Response: Full structured report sections, citations/references list, contradictions, and research gaps.
- `GET /api/research/{session_id}/evidence-map`
  - Response: `{ "nodes": [...], "edges": [...] }` connecting claims (`claim_id`) to source papers (`paper_id`, `stance`: `supports` | `contradicts` | `contextual`).
