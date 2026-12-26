"""Shared multi-provider LLM client helper (Gemini API and Amazon Bedrock).

Defaults to the Google Gemini REST API (``LLM_PROVIDER=gemini`` with
``GEMINI_API_KEY``) for zero-AWS deployments on Render + Neon + Vercel, and
still supports Amazon Bedrock (``LLM_PROVIDER=bedrock`` via EC2 IAM Role or
injected ``boto3`` client).
"""

from __future__ import annotations

import json
import os
import re
import time
from typing import Any, TypeVar

from pydantic import BaseModel

try:
    from dotenv import load_dotenv

    load_dotenv(override=False)
except ImportError:  # pragma: no cover - optional in minimal test environments
    pass

DEFAULT_LLM_PROVIDER = "gemini"
SUPPORTED_LLM_PROVIDERS = {"gemini", "bedrock"}

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

DEFAULT_AWS_REGION = "eu-central-1"
DEFAULT_BEDROCK_MODEL_ID = "eu.amazon.nova-lite-v1:0"
_BEDROCK_MODEL_PREFIXES = ("eu.", "us.", "ap.", "amazon.", "anthropic.", "meta.", "mistral.")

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


def get_llm_provider(provider: str | None = None) -> str:
    """Resolve the active LLM provider (``gemini`` or ``bedrock``)."""
    candidate = (provider or os.getenv("LLM_PROVIDER", "")).strip().lower()
    if candidate in SUPPORTED_LLM_PROVIDERS:
        return candidate
    if candidate:
        raise ValueError(
            f"Unsupported LLM_PROVIDER '{candidate}'. Expected one of: gemini, bedrock."
        )
    if os.getenv("GEMINI_API_KEY", "").strip() or os.getenv("GOOGLE_API_KEY", "").strip():
        return "gemini"
    return DEFAULT_LLM_PROVIDER


def get_gemini_api_key() -> str:
    """Read GEMINI_API_KEY (or GOOGLE_API_KEY fallback) from the environment."""
    api_key = (
        os.getenv("GEMINI_API_KEY", "").strip()
        or os.getenv("GOOGLE_API_KEY", "").strip()
    )
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Set GEMINI_API_KEY in .env / Render, "
            "or set LLM_PROVIDER=bedrock to use Amazon Bedrock."
        )
    return api_key


def get_gemini_model_id(model_id: str | None = None) -> str:
    """Resolve the Gemini model ID, ignoring Bedrock model IDs passed by callers."""
    cleaned = (model_id or "").strip()
    if cleaned and not cleaned.startswith(_BEDROCK_MODEL_PREFIXES):
        return cleaned
    return os.getenv("GEMINI_MODEL", "").strip() or DEFAULT_GEMINI_MODEL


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


def extract_gemini_text(response: dict[str, Any]) -> str:
    """Extract non-thought assistant text blocks from a Gemini generateContent response."""
    candidates = response.get("candidates") if isinstance(response, dict) else None
    if not isinstance(candidates, list) or not candidates:
        raise ValueError("Gemini API response is missing candidates.")
    first = candidates[0] if isinstance(candidates[0], dict) else {}
    content = first.get("content") if isinstance(first.get("content"), dict) else {}
    parts = content.get("parts")
    if not isinstance(parts, list):
        raise ValueError("Gemini API response is missing content.parts.")

    texts = [
        part["text"]
        for part in parts
        if isinstance(part, dict)
        and isinstance(part.get("text"), str)
        and not part.get("thought")
    ]
    text = "".join(texts).strip()
    if not text:
        raise ValueError("Gemini API returned an empty text response.")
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


def _invoke_gemini_raw(
    prompt: str,
    system_prompt: str,
    *,
    model_id: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 2048,
    http_client: Any | None = None,
) -> dict[str, Any]:
    """Call Google Gemini generateContent REST API using x-goog-api-key header."""
    api_key = get_gemini_api_key()
    target_model = get_gemini_model_id(model_id)
    url = f"{GEMINI_API_BASE_URL}/{target_model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
            "responseMimeType": "application/json",
        },
    }
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }

    def _send(active_http: Any) -> dict[str, Any]:
        last_exc: Exception | None = None
        for attempt in range(2):
            resp = active_http.post(url, headers=headers, json=payload)
            if resp.status_code in (429, 503) and attempt == 0:
                time.sleep(1.5)
                continue
            try:
                resp.raise_for_status()
            except Exception as exc:
                last_exc = exc
                detail = ""
                try:
                    detail = resp.text[:300]
                except Exception:
                    pass
                raise RuntimeError(
                    f"Gemini API request failed (HTTP {resp.status_code}, model={target_model}): {detail or exc}"
                ) from exc
            return resp.json()
        raise RuntimeError(f"Gemini API request failed after retries: {last_exc}")

    if http_client is not None:
        return _send(http_client)

    import httpx

    with httpx.Client(timeout=60.0) as owned_client:
        return _send(owned_client)


def invoke_structured_json(
    prompt: str,
    response_model: type[ModelT],
    *,
    client: Any | None = None,
    model_id: str | None = None,
    region: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 2048,
    provider: str | None = None,
) -> ModelT:
    """Invoke the configured LLM provider and validate output against a Pydantic model."""
    schema_json = json.dumps(response_model.model_json_schema(), ensure_ascii=False)
    system_prompt = (
        "Return ONLY a single valid JSON object conforming strictly to the JSON Schema below. "
        "Do not include markdown code fences, commentary, or extra keys outside the schema.\n\n"
        f"JSON Schema:\n{schema_json}"
    )

    # An injected client with a `converse` method always uses the Bedrock path
    # (preserving compatibility with existing agent unit tests).
    if client is not None or get_llm_provider(provider) == "bedrock":
        active_client = get_bedrock_client(client, region=region)
        target_model = get_bedrock_model_id(model_id)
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
    else:
        response = _invoke_gemini_raw(
            prompt,
            system_prompt,
            model_id=model_id,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        raw_text = extract_gemini_text(response)

    json_payload = extract_json_object(raw_text)
    return response_model.model_validate_json(json_payload)
