"""Best-effort persistence for privacy-conscious AI request metrics."""
from typing import Any

from auth import supabase


def _token_counts(usage: Any) -> tuple[int | None, int | None, int | None]:
    if not usage:
        return None, None, None
    if not isinstance(usage, dict):
        usage = getattr(usage, "__dict__", {}) or {}

    input_tokens = usage.get("input_tokens", usage.get("prompt_token_count"))
    output_tokens = usage.get("output_tokens", usage.get("candidates_token_count"))
    total_tokens = usage.get("total_tokens", usage.get("total_token_count"))

    def valid(value):
        try:
            return max(0, int(value)) if value is not None else None
        except (TypeError, ValueError):
            return None

    input_tokens = valid(input_tokens)
    output_tokens = valid(output_tokens)
    total_tokens = valid(total_tokens)
    if total_tokens is None and (input_tokens is not None or output_tokens is not None):
        total_tokens = (input_tokens or 0) + (output_tokens or 0)
    return input_tokens, output_tokens, total_tokens


def record_ai_usage(
    *,
    user_id: str,
    route: str,
    provider: str,
    model: str | None,
    latency_ms: int | None,
    status: str,
    usage: Any = None,
    error_category: str | None = None,
) -> None:
    """Persist aggregate-friendly metadata only; never store prompts or answers."""
    input_tokens, output_tokens, total_tokens = _token_counts(usage)
    event = {
        "user_id": user_id,
        "route": route,
        "provider": provider,
        "model": model,
        "latency_ms": latency_ms,
        "status": status,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "total_tokens": total_tokens,
        "error_category": error_category,
    }
    try:
        supabase.table("ai_usage_events").insert(event).execute()
    except Exception as error:
        # Telemetry must never break an employee's chat request.
        print("AI telemetry persistence warning:", str(error))
