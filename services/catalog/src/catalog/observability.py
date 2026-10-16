"""Error tracking (Sentry free tier). Off unless SENTRY_DSN is set.

Errors only (no tracing), no default PII, credential headers stripped. Unexpected errors are
reported explicitly from the 500 handler with their request id, so auto-instrumentation and
log-to-event capture are off (they would report the same error twice, without the id).
"""

from typing import Any

import sentry_sdk
from sentry_sdk.integrations.logging import LoggingIntegration

SECRET_HEADERS = frozenset(
    {"authorization", "cookie", "set-cookie", "x-service-key", "x-web-key", "x-turnstile-token"}
)


def scrub_event(event: Any, _hint: Any) -> Any:
    request = event.get("request") or {}
    request.pop("cookies", None)
    request.pop("data", None)
    headers = request.get("headers") or {}
    for name in list(headers):
        if name.lower() in SECRET_HEADERS:
            headers[name] = "[REDACTED]"
    return event


def init_sentry(dsn: str, environment: str, release: str | None, transport: Any = None) -> bool:
    if not dsn:
        return False
    options: dict[str, Any] = {}
    if transport is not None:
        options["transport"] = transport  # tests only
    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        release=release or None,
        send_default_pii=False,
        # Frame locals can hold raw request headers (the service key): never send them.
        include_local_variables=False,
        traces_sample_rate=0,
        auto_enabling_integrations=False,
        integrations=[LoggingIntegration(event_level=None)],
        before_send=scrub_event,
        **options,
    )
    sentry_sdk.set_tag("service", "catalog")
    return True


def capture_error(exc: BaseException, request_id: str) -> None:
    """Report an unexpected (5xx) error; a no-op when Sentry is off."""
    with sentry_sdk.new_scope() as scope:
        scope.set_tag("requestId", request_id)
        sentry_sdk.capture_exception(exc)
