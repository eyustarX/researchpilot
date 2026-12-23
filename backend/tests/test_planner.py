"""Unit tests for the Research Planner agent (Mussie)."""

from types import SimpleNamespace

from app.agents.planner import PlannerPlan, plan_research_question, run_planner


class _FakeModels:
    def __init__(self, responses):
        self._responses = list(responses)
        self.calls = []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


class _FakeClient:
    def __init__(self, responses):
        self.models = _FakeModels(responses)


def test_run_planner_mock_mode(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    result = run_planner(
        {"question": "How can machine learning improve road damage detection in developing countries?"}
    )

    assert 3 <= len(result["sub_questions"]) <= 5
    assert 3 <= len(result["search_queries"]) <= 5
    assert "errors" not in result


def test_run_planner_empty_question():
    result = run_planner({"question": "   ", "errors": ["prior error"]})

    assert result["sub_questions"] == []
    assert result["search_queries"] == []
    assert len(result["errors"]) == 2
    assert "must not be empty" in result["errors"][1]


def test_plan_research_question_uses_gemini_structured_output(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    monkeypatch.delenv("RESEARCHPILOT_MOCK_MODE", raising=False)

    parsed_plan = PlannerPlan(
        sub_questions=[
            "Which lightweight CNNs work on smartphone road imagery?",
            "What datasets exist for developing-country roads?",
            "How well do models generalize across regions?",
            "What deployment constraints affect low-bandwidth settings?",
        ],
        search_queries=[
            "lightweight CNN smartphone road damage detection",
            "pothole crack detection dataset developing countries",
            "cross region domain adaptation road surface inspection",
            "edge AI pavement distress monitoring",
        ],
    )
    fake_client = _FakeClient([SimpleNamespace(parsed=parsed_plan)])

    plan, warnings = plan_research_question(
        "How can machine learning improve road damage detection in developing countries?",
        client=fake_client,
        model="gemini-2.5-flash",
    )

    assert warnings == []
    assert plan.sub_questions == parsed_plan.sub_questions
    assert plan.search_queries == parsed_plan.search_queries
    assert len(fake_client.models.calls) == 1
    call = fake_client.models.calls[0]
    assert call["model"] == "gemini-2.5-flash"
    cfg = call["config"]
    mime_type = cfg["response_mime_type"] if isinstance(cfg, dict) else cfg.response_mime_type
    schema = cfg["response_schema"] if isinstance(cfg, dict) else cfg.response_schema
    assert mime_type == "application/json"
    assert schema is PlannerPlan


def test_plan_research_question_retries_then_succeeds(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    parsed_plan = PlannerPlan(
        sub_questions=["Q1?", "Q2?", "Q3?"],
        search_queries=["q1", "q2", "q3"],
    )
    fake_client = _FakeClient(
        [
            RuntimeError("temporary timeout"),
            SimpleNamespace(parsed=parsed_plan),
        ]
    )

    plan, warnings = plan_research_question("Road damage ML?", client=fake_client, max_retries=2)

    assert warnings == []
    assert len(fake_client.models.calls) == 2
    assert 3 <= len(plan.sub_questions) <= 5
    assert 3 <= len(plan.search_queries) <= 5


def test_plan_research_question_falls_back_when_all_attempts_fail(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    fake_client = _FakeClient(
        [
            RuntimeError("err1"),
            RuntimeError("err2"),
            RuntimeError("err3"),
        ]
    )

    plan, warnings = plan_research_question("Road damage ML?", client=fake_client, max_retries=2)

    assert len(fake_client.models.calls) == 3
    assert len(warnings) == 1
    assert "Planner fallback" in warnings[0]
    assert 3 <= len(plan.sub_questions) <= 5
    assert 3 <= len(plan.search_queries) <= 5


def test_run_planner_missing_key_falls_back_with_warning(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "your_gemini_api_key_here")

    result = run_planner({"question": "How can ML improve road damage detection?"})

    assert 3 <= len(result["sub_questions"]) <= 5
    assert 3 <= len(result["search_queries"]) <= 5
    assert len(result["errors"]) == 1
    assert "GEMINI_API_KEY" in result["errors"][0]
