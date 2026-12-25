"""Shared Amazon Bedrock LLM client helper using the Converse API.

Authenticates via the standard AWS credential chain (EC2 IAM Role in
production, or local AWS CLI credentials) so no LLM API key is stored in .env.
"""

from __future__ import annotations

import json
import os
import re
from typing import Any, TypeVar

from pydantic import BaseModel

try:
    from dotenv import load_dotenv

    load_dotenv(override=False)
except ImportError:  # pragma: no cover - optional in minimal test environments
    pass

DEFAULT_AWS_REGION = "eu-central-1"
DEFAULT_BEDROCK_MODEL_ID = "eu.amazon.nova-lite-v1:0"
_TRUTHY_VALUES = {"1", "true", "yes", "on"}
_MOCK_ENV_VARS = ("USE_MOCK_AGENTS", "MOCK_MODE", "RESEARCHPILOT_MOCK_MODE")
_CODE_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)\s*```", re.IGNORECASE)

ModelT = TypeVar("ModelT", bound=BaseModel)


def is_mock_mode(use_mock: bool | None = None) -> bool:
    """Return True when mock execution mode is enabled via argument or env vars."""
    if use_mock is not None:
        return use_mock
    return any(
        os.getenv(name, "").strip().lower() in _TRUTHY_VALUES
        for name in _MOCK_ENV_VARS
    )


def get_aws_region(region: str | None = None) -> str:
    """Resolve the AWS region for Amazon Bedrock calls."""
    if region and region.strip():
        return region.strip()
    return (
        os.getenv("AWS_REGION", "").strip()
        or os.getenv("AWS_DEFAULT_REGION", "").strip()
        or DEFAULT_AWS_REGION
    )


def get_bedrock_model_id(model_id: str | None = None) -> str:
    """Resolve the Amazon Bedrock model or cross-region inference profile ID."""
    if model_id and model_id.strip():
        return model_id.strip()
    return os.getenv("BEDROCK_MODEL_ID", "").strip() or DEFAULT_BEDROCK_MODEL_ID


def get_bedrock_client(client: Any | None = None, *, region: str | None = None) -> Any:
    """Return an injected client or construct a boto3 bedrock-runtime client."""
    if client is not None:
        return client
    try:
        import boto3
    except ImportError as exc:
        raise RuntimeError(
            "boto3 is not installed. Run `pip install -r backend/requirements.txt`."
        ) from exc
    return boto3.client("bedrock-runtime", region_name=get_aws_region(region))


def extract_response_text(response: dict[str, Any]) -> str:
    """Extract concatenated assistant text blocks from a Bedrock Converse response."""
    output = response.get("output") if isinstance(response, dict) else None
    message = output.get("message") if isinstance(output, dict) else None
    content = message.get("content") if isinstance(message, dict) else None
    if not isinstance(content, list):
        raise ValueError("Bedrock Converse response is missing output.message.content.")

    parts = [
        block["text"]
        for block in content
        if isinstance(block, dict) and isinstance(block.get("text"), str)
    ]
    text = "".join(parts).strip()
    if not text:
        raise ValueError("Bedrock Converse returned an empty text response.")
    return text


def extract_json_object(raw_text: str) -> str:
    """Extract a JSON object string from raw model output (handling code fences)."""
    cleaned = raw_text.strip()
    if not cleaned:
        raise ValueError("Model returned empty text where JSON was expected.")

    fence_match = _CODE_FENCE_RE.search(cleaned)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    if cleaned.startswith("{") and cleaned.endswith("}"):
        return cleaned

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("Model response did not contain a valid JSON object.")
    return cleaned[start : end + 1]


def invoke_structured_json(
    prompt: str,
    response_model: type[ModelT],
    *,
    client: Any | None = None,
    model_id: str | None = None,
    region: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 2048,
) -> ModelT:
    """Invoke Amazon Bedrock Converse API and validate output against a Pydantic model."""
    active_client = get_bedrock_client(client, region=region)
    target_model = get_bedrock_model_id(model_id)
    schema_json = json.dumps(response_model.model_json_schema(), ensure_ascii=False)
    system_prompt = (
        "Return ONLY a single valid JSON object conforming strictly to the JSON Schema below. "
        "Do not include markdown code fences, commentary, or extra keys outside the schema.\n\n"
        f"JSON Schema:\n{schema_json}"
    )

    response = active_client.converse(
        modelId=target_model,
        system=[{"text": system_prompt}],
        messages=[{"role": "user", "content": [{"text": prompt}]}],
        inferenceConfig={
            "temperature": temperature,
            "maxTokens": max_tokens,
        },
    )
    raw_text = extract_response_text(response)
    json_payload = extract_json_object(raw_text)
    return response_model.model_validate_json(json_payload)
