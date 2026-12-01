"""Shared credential / exfiltration-URL redactor for agent-authored data.

Agent-authored content (the plan queue, watch items, notify summaries, pin
labels) is persisted verbatim and can reach browser surfaces — an AKIA key or
webhook URL an LLM wrote into a free-text field must be scrubbed at every such
sink. This is the ONE canonical recursive redactor that both the HTTP routes
(``backend.routes``) and the in-process ``hooks`` import, so the two paths
cannot drift. It is a leaf module (it depends only on the backend SDK's
``scrub_outbound``), so both importers can take it at module scope without a
circular import.

``scrub_outbound`` is the gateway's own outbound pass (``ctx.scrub.outbound``):
credentials and exfiltration URLs through the active policy, so an edition
companion's extra patterns apply too. It raises on a host whose companion could
not compose, and that propagates: the caller sends nothing rather than text the
active policy never saw.
"""

from __future__ import annotations

from typing import Any

from ._host import sdk

scrub_outbound = sdk("scrub_outbound")


def redact_tree(value: Any) -> Any:
    """Recursively redact credentials + exfiltration URLs in a JSON-like value.

    Mirrors the activity-log sink, which redacts the same two ways at its write
    chokepoint. Strings are scrubbed; lists/dicts are walked; other scalars pass
    through unchanged.
    """
    if isinstance(value, str):
        return redact(value)
    if isinstance(value, list):
        return [redact_tree(item) for item in value]
    if isinstance(value, dict):
        return {key: redact_tree(item) for key, item in value.items()}
    return value


def redact(text: str) -> str:
    """*text* as the gateway's outbound pass leaves it (``scrub_outbound(text).text``)."""
    return scrub_outbound(text).text
