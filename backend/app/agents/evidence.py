"""Evidence Extraction Agent (owned by Ermiyas)."""

from app.agents.state import ResearchState


def run_evidence(state: ResearchState) -> ResearchState:
    """Extract findings, methodologies, datasets, results, and limitations from retrieved papers."""
    # TODO (Ermiyas): Implement Gemini structured evidence extraction per paper.
    return {"evidence": []}
