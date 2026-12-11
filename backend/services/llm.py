import json
import math
import threading
import time
from typing import TypeVar

import openai
from openai import OpenAI
from pydantic import BaseModel, ValidationError

from config import Settings
from exceptions import (
    AppError,
    ContextLengthExceededError,
    LLMOutputParseError,
    LLMTimeoutError,
    LLMUpstreamError,
    RateLimitExceededError,
)
from logger import get_logger

logger = get_logger("llm")

T = TypeVar("T", bound=BaseModel)

_client_lock = threading.Lock()
_shared_client: OpenAI | None = None
_shared_client_key: tuple[str, float, int] | None = None


def get_openai_client(settings: Settings) -> OpenAI:
    global _shared_client, _shared_client_key
    key = (
        settings.openai_api_key.get_secret_value(),
        settings.llm_timeout_sec,
        settings.llm_max_retries,
    )
    with _client_lock:
        if _shared_client is None or _shared_client_key != key:
            if _shared_client is not None:
                _shared_client.close()
            _shared_client = OpenAI(
                api_key=key[0],
                timeout=key[1],
                max_retries=key[2],
            )
            _shared_client_key = key
        return _shared_client


def close_openai_client() -> None:
    global _shared_client, _shared_client_key
    with _client_lock:
        if _shared_client is not None:
            _shared_client.close()
            _shared_client = None
            _shared_client_key = None


def _map_openai_error(exc: Exception) -> AppError:
    if isinstance(exc, openai.RateLimitError):
        return RateLimitExceededError("LLM rate limit reached. Please retry shortly.")
    if isinstance(exc, openai.APITimeoutError):
        return LLMTimeoutError("LLM request timed out. Please retry.")
    if isinstance(exc, openai.BadRequestError):
        msg = str(exc).lower()
        if "context_length" in msg or "maximum context" in msg or "too many tokens" in msg:
            return ContextLengthExceededError(
                "Input exceeds the model context window limit."
            )
        return LLMUpstreamError("LLM rejected the request.")
    return LLMUpstreamError("Upstream LLM service failed. Please retry.")


_NO_TEMPERATURE_MODELS: set[str] = set()
_FIXED_TEMP_PREFIXES = ("o1", "o3", "o4", "gpt-5", "gpt-6")


def _supports_custom_temperature(model: str) -> bool:
    lower = model.lower()
    if model in _NO_TEMPERATURE_MODELS:
        return False
    return not lower.startswith(_FIXED_TEMP_PREFIXES)


def generate_structured_json(
    *,
    system_prompt: str,
    user_prompt: str,
    response_model: type[T],
    settings: Settings,
    temperature: float | None = None,
) -> T:
    """Call OpenAI in JSON mode and validate output against a Pydantic model (with 1 retry)."""
    client = get_openai_client(settings)
    temp = settings.llm_temperature if temperature is None else temperature

    last_error: Exception | None = None
    for attempt in range(2):
        start = time.perf_counter()
        request_kwargs: dict[str, object] = {
            "model": settings.llm_model,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        if _supports_custom_temperature(settings.llm_model):
            request_kwargs["temperature"] = temp

        logger.info(
            "OpenAI JSON call started | model=%s | schema=%s | attempt=%d",
            settings.llm_model,
            response_model.__name__,
            attempt + 1,
        )

        try:
            response = client.chat.completions.create(**request_kwargs)
        except openai.BadRequestError as exc:
            if "temperature" in str(exc).lower() and "temperature" in request_kwargs:
                _NO_TEMPERATURE_MODELS.add(settings.llm_model)
                logger.info(
                    "Model %s does not support custom temperature; retrying with default",
                    settings.llm_model,
                )
                request_kwargs.pop("temperature", None)
                try:
                    response = client.chat.completions.create(**request_kwargs)
                except Exception as retry_exc:
                    logger.exception(
                        "OpenAI generation failed after temperature fallback | attempt=%d | model=%s",
                        attempt + 1,
                        settings.llm_model,
                    )
                    raise _map_openai_error(retry_exc) from retry_exc
            else:
                logger.exception(
                    "OpenAI generation failed | attempt=%d | model=%s",
                    attempt + 1,
                    settings.llm_model,
                    extra={"attempt": attempt + 1, "error_type": type(exc).__name__},
                )
                raise _map_openai_error(exc) from exc
        except Exception as exc:
            logger.exception(
                "OpenAI generation failed | attempt=%d | model=%s",
                attempt + 1,
                settings.llm_model,
                extra={"attempt": attempt + 1, "error_type": type(exc).__name__},
            )
            raise _map_openai_error(exc) from exc

        latency_sec = round(time.perf_counter() - start, 3)
        raw_content = (response.choices[0].message.content or "").strip()

        usage = response.usage
        in_tok = int(getattr(usage, "prompt_tokens", 0) or 0)
        out_tok = int(getattr(usage, "completion_tokens", 0) or 0)

        try:
            data = json.loads(raw_content)
            parsed = response_model.model_validate(data)
            logger.info(
                "OpenAI JSON call ok | schema=%s | in_tok=%d | out_tok=%d | latency=%.3fs",
                response_model.__name__,
                in_tok,
                out_tok,
                latency_sec,
                extra={
                    "schema": response_model.__name__,
                    "input_tokens": in_tok,
                    "output_tokens": out_tok,
                    "latency_sec": latency_sec,
                },
            )
            return parsed
        except (json.JSONDecodeError, ValidationError) as exc:
            last_error = exc
            logger.warning(
                "OpenAI JSON validation failed | schema=%s | attempt=%d | err=%s",
                response_model.__name__,
                attempt + 1,
                str(exc)[:200],
            )

    raise LLMOutputParseError(
        f"LLM returned invalid structured output for {response_model.__name__}."
    ) from last_error


def get_embeddings(texts: list[str], settings: Settings) -> list[list[float]]:
    """Generate vector embeddings in one batched OpenAI call."""
    if not texts:
        return []
    client = get_openai_client(settings)
    start = time.perf_counter()
    try:
        response = client.embeddings.create(
            model=settings.embedding_model,
            input=texts,
        )
    except Exception as exc:
        logger.exception(
            "OpenAI embedding call failed | model=%s | count=%d",
            settings.embedding_model,
            len(texts),
            extra={"error_type": type(exc).__name__},
        )
        raise _map_openai_error(exc) from exc

    latency_sec = round(time.perf_counter() - start, 3)
    vectors = [item.embedding for item in sorted(response.data, key=lambda d: d.index)]
    logger.info(
        "OpenAI embeddings ok | model=%s | count=%d | latency=%.3fs",
        settings.embedding_model,
        len(vectors),
        latency_sec,
        extra={
            "model": settings.embedding_model,
            "count": len(vectors),
            "latency_sec": latency_sec,
        },
    )
    return vectors


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)
