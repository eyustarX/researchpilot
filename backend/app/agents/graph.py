"""LangGraph workflow assembly (owned by Eyob)."""

from langgraph.graph import END, START, StateGraph

from app.agents.evidence import run_evidence
from app.agents.literature import run_literature
from app.agents.planner import run_planner
from app.agents.reporter import run_reporter
from app.agents.reviewer import run_reviewer
from app.agents.state import ResearchState


def build_research_graph():
    """Construct and compile the ResearchPilot multi-agent LangGraph pipeline."""
    graph = StateGraph(ResearchState)
    graph.add_node("planner", run_planner)
    graph.add_node("literature", run_literature)
    graph.add_node("evidence", run_evidence)
    graph.add_node("reviewer", run_reviewer)
    graph.add_node("reporter", run_reporter)

    graph.add_edge(START, "planner")
    graph.add_edge("planner", "literature")
    graph.add_edge("literature", "evidence")
    graph.add_edge("evidence", "reviewer")
    graph.add_edge("reviewer", "reporter")
    graph.add_edge("reporter", END)
    return graph.compile()
