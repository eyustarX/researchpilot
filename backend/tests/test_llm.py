"""Unit tests for the shared Amazon Bedrock LLM helper."""

from __future__ import annotations

import json

import pytest
from pydantic import BaseModel

from app.agents.llm import (
    DEFAULT_AWS_REGION,
    DEFAULT_BEDROCK_MODEL_ID,
    extract_json_object,
    extract_response_text,
    get_aws_region,
    get_bedrock_model_id,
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


def test_defaults_resolve_for_ethiopia_eu_central_1(monkeypatch) -> None:
    monkeypatch.delenv("AWS_REGION", raising=False)
    monkeypatch.delenv("AWS_DEFAULT_REGION", raising=False)
    monkeypatch.delenv("BEDROCK_MODEL_ID", raising=False)

    assert get_aws_region() == DEFAULT_AWS_REGION == "eu-central-1"
    assert get_bedrock_model_id() == DEFAULT_BEDROCK_MODEL_ID == "eu.amazon.nova-lite-v1:0"


def test_extract_json_object_handles_fences_and_surrounding_text() -> None:
    fenced = 'Sure, here is the JSON:\n```json\n{"topic": "roads", "items": ["a"]}\n```\nDone.'
    assert json.loads(extract_json_object(fenced)) == {"topic": "roads", "items": ["a"]}


def test_extract_response_text_rejects_empty_payload() -> None:
    with pytest.raises(ValueError, match="missing output.message.content"):
        extract_response_text({})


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
