"""Fixtures shared by the ported suites.

``backend/routes.py`` reaches the owner gate through the app context the
gateway's ``RouteRegistry`` hands each handler (``ctx.require_owner``). The
built-in's suites call handlers directly, as aiohttp handlers, so every test runs
with the context a registry dispatch would carry: the gateway's own
``AppContext`` for ``mochi``, whose ``require_owner`` is the host's owner gate.
A test that dispatches through :func:`routes_harness.mount` gets the same one.
It is also the context ``_host`` is bound to, as ``register_routes`` binds it.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Iterator

import pytest

TESTS = Path(__file__).resolve().parent
if str(TESTS) not in sys.path:
    sys.path.insert(0, str(TESTS))


@pytest.fixture(autouse=True)
def _registry_ctx(tmp_path_factory: pytest.TempPathFactory) -> Iterator[object]:
    from routes_harness import app_context

    from mochi import _host
    from mochi.backend import routes

    ctx = app_context(tmp_path_factory.mktemp("mochi-ctx"))
    token = routes._request_ctx.set(ctx)
    # The context the owner loop's prompts read ``ctx.skills_dir`` from, as
    # ``register_routes`` and ``on_startup`` bind it.
    bound = _host.bound_ctx()
    _host.bind(ctx)
    try:
        yield ctx
    finally:
        _host.bind(bound)
        routes._request_ctx.reset(token)


@pytest.fixture(autouse=True)
def _no_policy_rewrite_carried_over() -> Iterator[None]:
    """No test inherits another's deferred agent rewrite or its refusal.

    ``hooks.on_startup`` keeps the rewrite it scheduled in module state; one left
    by a test whose event loop is gone would otherwise hold the next test's spawns.
    """
    from mochi import hooks

    hooks._policy_refresh = None
    hooks._policy_refused = ""
    yield
    hooks._policy_refresh = None
    hooks._policy_refused = ""
