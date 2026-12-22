"""Critical Reviewer Agent (owned by Ermiyas)."""

from app.agents.state import ResearchState


def run_reviewer(state: ResearchState) -> ResearchState:
    """Compare evidence across studies, detect contradictions, verify citations, and surface gaps."""
    # TODO (Ermiyas): Implement cross-study comparison, contradiction checks, and gap detection.
    return {
        "claims": [],
        "contradictions": [],
        "research_gaps": [],
    }
