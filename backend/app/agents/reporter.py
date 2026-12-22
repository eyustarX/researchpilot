"""Citation-Backed Report Compiler (owned by Mussie)."""

from app.agents.state import ResearchState


def run_reporter(state: ResearchState) -> ResearchState:
    """Compile verified claims, contradictions, gaps, and citations into report + evidence map."""
    # TODO (Mussie): Implement markdown/structured report assembly and evidence-map edge generation.
    return {
        "report": {"title": state.get("question", ""), "sections": [], "references": []},
        "evidence_map": {"nodes": [], "edges": []},
    }
