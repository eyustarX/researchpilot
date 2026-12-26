"""Unit tests for the shared multi-provider LLM helper (Gemini + Amazon Bedrock)."""

from __future__ import annotations

import json

import pytest
from pydantic import BaseModel

import app.agents.llm as llm_mod
from app.agents.llm import (
    DEFAULT_AWS_REGION,
    DEFAULT_BEDROCK_MODEL_ID,
    DEFAULT_GEMINI_MODEL,
    DEFAULT_LLM_PROVIDER,
    extract_gemini_text,
    extract_json_object,
    extract_response_text,
    get_aws_region,
    get_bedrock_model_id,
    get_gemini_model_id,
    get_llm_provider,
    invoke_structured_json,
)


class _SamplePayload(BaseModel):
    topic: str
    items: list[str]


class _FakeBedrockClient:
    def __init__(self, text: str) -> None:
        self._text = text
        self.calls: list[dict] = []

    def converse(self, **kwargs):
        self.calls.append(kwargs)
        return {"output": {"message": {"content": [{"text": self._text}]}}}


class _FakeHttpResponse:
    def __init__(self, status_code: int, payload: dict) -> None:
        self.status_code = status_code
        self._payload = payload
        self.text = json.dumps(payload)

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")

    def json(self) -> dict:
        return self._payload


class _FakeHttpxClient:
    def __init__(self, responses: list[_FakeHttpResponse]) -> None:
        self._responses = list(responses)
        self.calls: list[dict] = []

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def post(self, url: str, headers: dict, json: dict):  # noqa: A002
        self.calls.append({"url": url, "headers": headers, "json": json})
        return self._responses.pop(0)


def test_defaults_resolve_for_gemini_and_bedrock(monkeypatch) -> None:
    for var in (
        "LLM_PROVIDER",
        "GEMINI_API_KEY",
        "GOOGLE_API_KEY",
        "GEMINI_MODEL",
        "AWS_REGION",
        "AWS_DEFAULT_REGION",
        "BEDROCK_MODEL_ID",
    ):
        monkeypatch.delenv(var, raising=False)

    assert get_llm_provider() == DEFAULT_LLM_PROVIDER == "gemini"
    assert get_gemini_model_id() == DEFAULT_GEMINI_MODEL == "gemini-3.5-flash-lite"
    assert get_gemini_model_id("eu.amazon.nova-lite-v1:0") == DEFAULT_GEMINI_MODEL
    assert get_gemini_model_id("gemini-3.8-flash") == "gemini-3.8-flash"
    assert get_aws_region() == DEFAULT_AWS_REGION == "eu-central-1"
    assert get_bedrock_model_id() == DEFAULT_BEDROCK_MODEL_ID == "eu.amazon.nova-lite-v1:0"


def test_extract_json_object_handles_fences_and_surrounding_text() -> None:
    fenced = 'Sure, here is the JSON:\n```json\n{"topic": "roads", "items": ["a"]}\n```\nDone.'
    assert json.loads(extract_json_object(fenced)) == {"topic": "roads", "items": ["a"]}


def test_extract_response_text_rejects_empty_payload() -> None:
    with pytest.raises(ValueError, match="missing output.message.content"):
        extract_response_text({})


def test_extract_gemini_text_skips_thought_parts() -> None:
    payload = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": "internal thinking...", "thought": True},
                        {"text": '{"topic": "roads", "items": ["YOLO"]}'},
                    ]
                }
            }
        ]
    }
    assert extract_gemini_text(payload) == '{"topic": "roads", "items": ["YOLO"]}'


def test_invoke_structured_json_calls_converse_and_validates() -> None:
    client = _FakeBedrockClient('{"topic": "potholes", "items": ["YOLO", "CNN"]}')
    result = invoke_structured_json(
        "Extract topic and items",
        _SamplePayload,
        client=client,
        model_id="eu.amazon.nova-lite-v1:0",
        temperature=0.1,
    )

    assert result == _SamplePayload(topic="potholes", items=["YOLO", "CNN"])
    assert len(client.calls) == 1
    call = client.calls[0]
    assert call["modelId"] == "eu.amazon.nova-lite-v1:0"
    assert call["messages"][0]["role"] == "user"
    assert "JSON Schema" in call["system"][0]["text"]


def test_invoke_structured_json_routes_to_gemini_rest(monkeypatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)

    fake_http = _FakeHttpxClient(
        [
            _FakeHttpResponse(
                200,
                {
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {"text": '{"topic": "roads", "items": ["RDD2022"]}'}
                                ]
                            }
                        }
                    ]
                },
            )
        ]
    )

    import httpx

    monkeypatch.setattr(httpx, "Client", lambda **_kwargs: fake_http)

    # Even when an agent passes a Bedrock model ID, Gemini mode resolves a Gemini model.
    result = invoke_structured_json(
        "Extract topic and items",
        _SamplePayload,
        model_id="eu.amazon.nova-lite-v1:0",
        temperature=0.1,
    )

    assert result == _SamplePayload(topic="roads", items=["RDD2022"])
    assert len(fake_http.calls) == 1
    call = fake_http.calls[0]
    assert f"/{DEFAULT_GEMINI_MODEL}:generateContent" in call["url"]
    assert call["headers"]["x-goog-api-key"] == "test-gemini-key"
    assert "test-gemini-key" not in call["url"]
    assert call["json"]["generationConfig"]["responseMimeType"] == "application/json"


def test_invoke_gemini_requires_api_key(monkeypatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    with pytest.raises(RuntimeError, match="GEMINI_API_KEY is not set"):
        llm_mod.get_gemini_api_key()
