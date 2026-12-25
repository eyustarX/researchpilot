"""Unit tests for the Research Planner agent (Amazon Bedrock)."""

import json

from app.agents.planner import PlannerPlan, plan_research_question, run_planner


class _FakeBedrockClient:
    def __init__(self, responses):
        self._responses = list(responses)
        self.calls = []

    def converse(self, **kwargs):
        self.calls.append(kwargs)
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item
        text = item if isinstance(item, str) else json.dumps(item)
        return {"output": {"message": {"content": [{"text": text}]}}}


def test_run_planner_mock_mode(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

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


def test_plan_research_question_uses_bedrock_structured_output(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    monkeypatch.delenv("USE_MOCK_AGENTS", raising=False)
    monkeypatch.delenv("RESEARCHPILOT_MOCK_MODE", raising=False)

    payload = {
        "sub_questions": [
            "Which lightweight CNNs work on smartphone road imagery?",
            "What datasets exist for developing-country roads?",
            "How well do models generalize across regions?",
            "What deployment constraints affect low-bandwidth settings?",
        ],
        "search_queries": [
            "lightweight CNN smartphone road damage detection",
            "pothole crack detection dataset developing countries",
            "cross region domain adaptation road surface inspection",
            "edge AI pavement distress monitoring",
        ],
    }
    fake_client = _FakeBedrockClient([payload])

    plan, warnings = plan_research_question(
        "How can machine learning improve road damage detection in developing countries?",
        client=fake_client,
        model="eu.amazon.nova-lite-v1:0",
    )

    assert warnings == []
    assert plan.sub_questions == payload["sub_questions"]
    assert plan.search_queries == payload["search_queries"]
    assert len(fake_client.calls) == 1
    assert fake_client.calls[0]["modelId"] == "eu.amazon.nova-lite-v1:0"


def test_plan_research_question_retries_then_succeeds(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    payload = PlannerPlan(
        sub_questions=["Q1?", "Q2?", "Q3?"],
        search_queries=["q1", "q2", "q3"],
    ).model_dump()
    fake_client = _FakeBedrockClient(
        [
            RuntimeError("temporary throttling"),
            payload,
        ]
    )

    plan, warnings = plan_research_question("Road damage ML?", client=fake_client, max_retries=2)

    assert warnings == []
    assert len(fake_client.calls) == 2
    assert 3 <= len(plan.sub_questions) <= 5
    assert 3 <= len(plan.search_queries) <= 5


def test_plan_research_question_falls_back_when_all_attempts_fail(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    fake_client = _FakeBedrockClient(
        [
            RuntimeError("err1"),
            RuntimeError("err2"),
            RuntimeError("err3"),
        ]
    )

    plan, warnings = plan_research_question("Road damage ML?", client=fake_client, max_retries=2)

    assert len(fake_client.calls) == 3
    assert len(warnings) == 1
    assert "Planner fallback" in warnings[0]
    assert 3 <= len(plan.sub_questions) <= 5
    assert 3 <= len(plan.search_queries) <= 5


def test_run_planner_missing_boto3_falls_back_with_warning(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    monkeypatch.delenv("USE_MOCK_AGENTS", raising=False)
    monkeypatch.delenv("RESEARCHPILOT_MOCK_MODE", raising=False)

    def _fail_client(*_args, **_kwargs):
        raise RuntimeError("boto3 is not installed")

    monkeypatch.setattr("app.agents.llm.get_bedrock_client", _fail_client)

    result = run_planner({"question": "How can ML improve road damage detection?"})

    assert 3 <= len(result["sub_questions"]) <= 5
    assert 3 <= len(result["search_queries"]) <= 5
    assert len(result["errors"]) == 1
    assert "Planner fallback" in result["errors"][0]
