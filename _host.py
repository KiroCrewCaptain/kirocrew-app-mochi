"""Every place Mochi reaches into the Kiro Crew gateway, in one module.

Mochi's Python runs inside the gateway process (its hooks and routes) or as a
child the gateway starts with its own interpreter (the stdio MCP server,
``backend/mcp_launch.py``). It needs two kinds of host surface, and both are
public:

1. **The App Kit context** handed to its hooks (``ctx``): the data directory
   (``ctx.data_dir``), the owner gate (``ctx.require_owner``, level 1), its event
   bus (``ctx.events``), its spawn capability (``ctx.spawn``), its own switch
   (``ctx.lifecycle``, level 2), the folder its skills are registered in
   (``ctx.skills_dir``, level 22), the rewrite of its own agents
   (``ctx.refresh_agents``, level 22) and the operator's MCP server and tool names
   with a consent-checked probe (``ctx.mcp_inventory``, level 25, declared as
   ``permissions.mcpInventory``). Each is read off the context with ``getattr``,
   and a missing one refuses: no owner gate refuses every caller, the owner
   included; no ``refresh_agents`` leaves the MCP policy unapplied, which the
   caller treats as a failure.

2. **The backend SDK**, ``kiro_crew.apps.backend_sdk`` (App Kit ``api-reference.md``,
   "Backend SDK"): the gateway's own atomic write and its Windows retries, the
   owner-only lockdown, its cross-process file lock and lock-file open, its
   outbound redaction, its sensitive-path gate, its link-refusing reader, its
   raster sniffer, the Windows device names, the spawn error class and the stdio
   MCP server (``serve_mcp_tools``, level 28). Each is a delegate to the control
   the gateway itself enforces, so a check tightened later reaches the app with
   the wheel.

:func:`sdk` resolves a backend SDK name when the importing module binds it, so a
test that patches the binding on the app's module still reaches it. Every name
used here was published by App Kit level :data:`HOST_SDK_LEVEL` at the latest,
and the package's own ``SDK_LEVEL`` is checked as well as each name: on an older
gateway the whole package reads as absent. When a name is missing, :func:`sdk`
returns a stand-in that REFUSES: calling it, reading an attribute off it,
iterating it or entering it raises :class:`HostCapabilityMissing`, so the
operation that needed it stops instead of running some other way (a missing
redactor never becomes unredacted text, a missing lock never becomes an
unlocked write). An exception class falls back to a fresh subclass of
:class:`HostCapabilityMissing`, so an ``except`` clause naming it still works; a
pure literal constant falls back to the host's current literal, which carries
no policy. :func:`require_sdk` is the call-time form.

Nothing else in this app names ``kiro_crew`` (``tests/test_no_host_imports.py``
pins that), and this module names one host module, the backend SDK, lazily and
by name through :func:`_host_attr` (``importlib``), so a missing one never breaks
the load.
"""

from __future__ import annotations

import importlib
import logging
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Awaitable, Callable

logger = logging.getLogger("kirocrew.app.mochi")

APP_NAME = "mochi"

#: The public backend SDK package, the one host module this app names.
SDK = "kiro_crew.apps.backend_sdk"

#: The App Kit seam level that publishes every host name this app uses. Level 28
#: added ``serve_mcp_tools`` and the ``neutralizeAmbient`` policy key the MCP
#: reach policy relies on; every other name used here is older (``ctx.skills_dir``,
#: ``ctx.refresh_agents``, ``open_create_or_existing`` and ``SpawnError`` are 22,
#: ``ctx.mcp_inventory`` is 25).
HOST_SDK_LEVEL = 28


# ── host resolution ─────────────────────────────────────────────────────────


def _host_attr(module: str, name: str) -> Any | None:
    """``module.name`` from the running gateway, or ``None`` when it has none.

    The one seam tests replace to model an older or stripped-down gateway. A name
    whose binding fails is not provided.
    """
    try:
        mod = importlib.import_module(module)
        return getattr(mod, name, None)
    except Exception:  # noqa: BLE001 - any import or binding failure means "not provided"
        return None


def sdk_package_level() -> int:
    """The backend SDK's own ``SDK_LEVEL``; 0 when the package is absent."""
    level = _host_attr(SDK, "SDK_LEVEL")
    return level if isinstance(level, int) and not isinstance(level, bool) else 0


def _sdk(name: str) -> Any | None:
    """One backend SDK name, or ``None`` when the package is absent or too old.

    A name an older gateway spells the same way may not be the control this app
    was written against, so below :data:`HOST_SDK_LEVEL` every name reads as
    absent.
    """
    if sdk_package_level() < HOST_SDK_LEVEL:
        return None
    return _host_attr(SDK, name)


class HostCapabilityMissing(ImportError):
    """The gateway does not provide a service this operation requires.

    An ``ImportError``, because it stands for a host name that could not be
    imported: a caller that guarded the lookup with ``except ImportError`` (or
    ``except Exception``) keeps its fail-closed branch.
    """


_missing_lock = threading.Lock()
#: Every host name a lookup could not resolve.
_missing: set[str] = set()


def _note_missing(qualified: str) -> None:
    with _missing_lock:
        first = qualified not in _missing
        _missing.add(qualified)
    if first:
        logger.warning("%s: the gateway does not provide %s", APP_NAME, qualified)


class Unavailable:
    """What :func:`sdk` binds for a host name the gateway does not provide.

    Every use refuses with :class:`HostCapabilityMissing`, and it is falsy, so a
    caller that feature-detects (``if name:``) reads it as absent.
    """

    __slots__ = ("_qualified",)

    def __init__(self, qualified: str) -> None:
        object.__setattr__(self, "_qualified", qualified)

    def _refuse(self, *_args: Any, **_kwargs: Any) -> Any:
        raise HostCapabilityMissing(
            f"the Kiro Crew gateway does not provide {self._qualified}, which "
            f"{APP_NAME} needs for this operation"
        )

    __call__ = _refuse
    __iter__ = _refuse
    __enter__ = _refuse
    __exit__ = _refuse
    __getitem__ = _refuse
    __contains__ = _refuse

    def __getattr__(self, name: str) -> Any:
        if name.startswith("__") and name.endswith("__"):
            raise AttributeError(name)
        return self._refuse()

    def __bool__(self) -> bool:
        return False

    def __repr__(self) -> str:
        return f"<unavailable host name {self._qualified}>"


#: Pure constants the app reads from the backend SDK, with the host's current
#: literal as the fallback. Each is a name or a platform fact, never a policy, so a
#: gateway without the name still runs with the value it had.
_LITERALS: dict[str, Any] = {
    "WINDOWS_DEVICE_STEMS": frozenset(
        {"con", "prn", "aux", "nul"}
        | {f"com{n}" for n in range(1, 10)}
        | {f"lpt{n}" for n in range(1, 10)}
    ),
    "RASTER_SNIFF_BYTES": 16,
}

#: Exception classes the app names in an ``except`` clause. Without the gateway's
#: own class the stand-in is a fresh :class:`HostCapabilityMissing` subclass, which
#: the code that would have raised it (also the gateway's) never raises.
_EXCEPTIONS = frozenset({"FileTooLargeError", "SpawnError"})


def sdk(name: str) -> Any:
    """The backend SDK's *name*, or a stand-in.

    The stand-in refuses every use (:class:`Unavailable`), except for the pure
    constants in :data:`_LITERALS` (the host's current literal) and the exception
    classes in :data:`_EXCEPTIONS` (a :class:`HostCapabilityMissing` subclass, so an
    ``except`` clause naming it still works).
    """
    value = _sdk(name)
    if value is not None:
        return value
    _note_missing(f"{SDK}.{name}")
    if name in _LITERALS:
        return _LITERALS[name]
    if name in _EXCEPTIONS:
        return type(name, (HostCapabilityMissing,), {"__module__": __name__})
    return Unavailable(f"{SDK}.{name}")


def require_sdk(name: str) -> Any:
    """The backend SDK's *name*; raise when the gateway has none.

    For a name resolved at CALL time: the caller's own ``try``/``except`` is its
    fail-closed branch, so a missing name raises :class:`HostCapabilityMissing`
    there. A pure constant still falls back to the host's literal.
    """
    value = _sdk(name)
    if value is not None:
        return value
    _note_missing(f"{SDK}.{name}")
    if name in _LITERALS:
        return _LITERALS[name]
    raise HostCapabilityMissing(
        f"the Kiro Crew gateway does not provide {SDK}.{name}, which {APP_NAME} needs "
        "for this operation"
    )


def restrict_file_to_owner_soft(path: Any) -> bool:
    """Owner-only an existing FILE on every platform; warn and go on if it fails.

    The backend SDK's ``restrict_to_owner`` (level 21): ``chmod 0o600`` on POSIX and
    an owner-only, non-inherited DACL on Windows, both only ever narrowing access.
    Fail-soft as the gateway's own ``restrict_file_to_owner_soft`` is: an
    ``OSError`` is logged and ``False`` returned, so the write around it still goes
    ahead. A gateway without the name raises :class:`HostCapabilityMissing`, so the
    write refuses instead of landing at the umask default. The path is not logged.
    """
    restrict = require_sdk("restrict_to_owner")
    try:
        restrict(path)
    except OSError:
        logger.warning("%s: cannot restrict a state file to its owner", APP_NAME, exc_info=True)
        return False
    return True


def missing_names() -> list[str]:
    """Every host name a lookup could not resolve, sorted."""
    with _missing_lock:
        return sorted(_missing)


# ── the bound app context ───────────────────────────────────────────────────

_ctx: Any | None = None
_ctx_lock = threading.Lock()


def bind(ctx: Any) -> None:
    """Remember the context the gateway handed to ``register_routes`` or ``on_startup``.

    Mochi's prompt rendering names its skills folder from places no request
    passes through (the owner loop's planner and watch prompts), so the context
    they read ``ctx.skills_dir`` from is the one the gateway last handed the app.
    """
    global _ctx
    with _ctx_lock:
        _ctx = ctx


def bound_ctx() -> Any | None:
    """The context :func:`bind` last recorded, or ``None``."""
    with _ctx_lock:
        return _ctx


def skills_dir() -> Path:
    """Where the gateway registered this app's skills (``ctx.skills_dir``, level 22).

    Raises :class:`HostCapabilityMissing` when no context is bound or it has no
    skills folder: a prompt that cannot name its skill files is not rendered.
    """
    ctx = bound_ctx()
    if ctx is None or sdk_level(ctx) < HOST_SDK_LEVEL:
        raise HostCapabilityMissing(
            f"the Kiro Crew gateway does not provide ctx.skills_dir, which {APP_NAME} "
            "needs to name its skill files"
        )
    try:
        value = getattr(ctx, "skills_dir", None)
    except Exception as exc:  # noqa: BLE001 - an unreadable folder is no folder
        raise HostCapabilityMissing(f"ctx.skills_dir could not be read: {exc}") from exc
    if not value:
        raise HostCapabilityMissing(
            f"the Kiro Crew gateway does not provide ctx.skills_dir, which {APP_NAME} "
            "needs to name its skill files"
        )
    return Path(value)


def lifecycle_enabled(ctx: Any) -> bool:
    """Whether this app is installed and switched on (``ctx.lifecycle``, level 2).

    A context without the switch reads as off, so the routes that need the app on
    refuse rather than serve. Blocking: the read touches disk.
    """
    lifecycle = getattr(ctx, "lifecycle", None) if ctx is not None else None
    check = getattr(lifecycle, "is_enabled", None)
    if not callable(check):
        return False
    try:
        return bool(check())
    except Exception:  # noqa: BLE001 - an unreadable switch is off
        logger.warning("%s: could not read whether the app is enabled", APP_NAME)
        return False


def mcp_inventory(ctx: Any) -> Any | None:
    """``ctx.mcp_inventory`` (level 25), or ``None`` on a host or grant without it."""
    if ctx is None or sdk_level(ctx) < HOST_SDK_LEVEL:
        return None
    return getattr(ctx, "mcp_inventory", None)


# ── route records ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Route:
    """One ``hooks.routes`` record, accepted structurally by the gateway.

    A level-1 ``RouteRegistry`` takes any record with a str ``method``, a str
    ``path`` (relative to ``/api/apps/mochi``) and a callable
    ``handler(request, ctx)``.
    """

    method: str
    path: str
    handler: Callable[[Any, Any], Awaitable[Any]]


def sdk_level(ctx: Any) -> int:
    """The seam level the gateway reports; 0 for a gateway that predates the field."""
    level = getattr(ctx, "sdk_level", 0)
    return level if isinstance(level, int) and not isinstance(level, bool) else 0


# ── public seams ────────────────────────────────────────────────────────────


def owner_denied_response() -> Any:
    from aiohttp import web

    return web.json_response(
        {"error": "owner authorization required", "code": "owner_only"}, status=403
    )


#: The level from which ``ctx.require_owner`` takes ``host_only``. The app runs below it.
HOST_ONLY_SDK_LEVEL = 115


async def require_owner(
    ctx: Any, request: Any, operation: str, *, host_only: bool = False
) -> Any | None:
    """``None`` when the caller is the dashboard owner, else the refusal to return.

    *operation* is bare (``"watchlist_update"``): the host prefixes the app's own
    name when it audits a denial, so the audit row reads ``mochi.watchlist_update``
    as the built-in's did. A gateway without the seam refuses everyone.

    *host_only* asks for the machine's owner alone. A gateway below
    :data:`HOST_ONLY_SDK_LEVEL` does not know the argument and gets the plain call. That
    is on purpose: a refusal there would take the action from its owner too.
    """
    gate = getattr(ctx, "require_owner", None) if ctx is not None else None
    if not callable(gate):
        return owner_denied_response()
    if host_only and sdk_level(ctx) >= HOST_ONLY_SDK_LEVEL:
        return await gate(request, operation, host_only=True)
    return await gate(request, operation)


def report_health(ctx: Any, issues: list[str]) -> None:
    """Mark the app degraded with *issues*; a context without health is skipped."""
    health = getattr(ctx, "health", None)
    mark = getattr(health, "mark_degraded", None)
    if not callable(mark):
        return
    for issue in issues:
        try:
            mark(issue)
        except Exception:  # noqa: BLE001 - reporting must never break registration
            logger.debug("%s: health report failed", APP_NAME, exc_info=True)


#: The App Kit seam level of the context the routes are written against: structural
#: route records and ``ctx.require_owner``.
REQUIRED_SDK_LEVEL = 1


def capability_issues(ctx: Any) -> list[str]:
    """Why this gateway cannot run every part of the app, one sentence each."""
    issues: list[str] = []
    if sdk_level(ctx) < REQUIRED_SDK_LEVEL:
        issues.append(
            f"App Kit level {sdk_level(ctx)} is below {REQUIRED_SDK_LEVEL}: routes may not "
            "register and every owner-only action is refused"
        )
    elif not callable(getattr(ctx, "require_owner", None)):
        issues.append("no ctx.require_owner: every owner-only action is refused")
    if sdk_level(ctx) < HOST_SDK_LEVEL or sdk_package_level() < HOST_SDK_LEVEL:
        issues.append(
            f"this Kiro Crew is below App Kit level {HOST_SDK_LEVEL}, which Mochi needs: "
            "its MCP reach policy, its tools, its file stores and its redaction are "
            "refused. Update Kiro Crew."
        )
    for name in missing_names():
        issues.append(f"the gateway does not provide {name}; the operations that need it refuse")
    return issues
