"""Research Planner Agent (owned by Mussie)."""

from app.agents.state import ResearchState


def run_planner(state: ResearchState) -> ResearchState:
    """Decompose the user's research question into targeted sub-questions and search queries."""
    question = state.get("question", "")
    # TODO (Mussie): Replace stub with Gemini structured output decomposition.
    return {
        "sub_questions": [question],
        "search_queries": [question],
    }
