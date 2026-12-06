"""A background check that finishes after the person cancelled a watch does not bring it back.

The watch-check agent writes ``status: "watching"`` with every result. When the
person cancels an item while its check is running, that write used to read as a
re-watch: the cancelled row got a new id and went back to ``watching``.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from test_mochi_routes import _live_runtime, _owner_request

from mochi import hooks
from mochi import mcp_server as ms
from mochi import watchlist_file as wf
from mochi.backend import routes


@pytest.fixture(autouse=True)
def _enabled(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(routes, "is_app_enabled", lambda name: True)
    hooks._runtime = None
    yield
    hooks._runtime = None


async def _listed() -> list[dict]:
    resp = await routes._handle_watchlist_get(_owner_request("GET", "/api/apps/mochi/watchlist"))
    return json.loads(resp.body)["items"]


async def _add_item() -> dict:
    ms._tool_update_watchlist(
        {"add": [{"label": "Site", "kind": "url", "target": "https://example.com"}]}
    )
    return (await _listed())[0]


def _end(item: dict, ended: str) -> None:
    """End the item the way a person or the system does: cancel, or a status write."""
    if ended == "cancelled":
        ms._tool_update_watchlist({"cancel": [item["id"]]})
    else:
        ms._tool_update_watchlist({"update": [{"id": item["id"], "status": ended}]})


def _check_result(item: dict, **extra: object) -> dict:
    """The patch the mochi-watch skill sends with every check result."""
    patch = {
        "id": item["id"],
        "lastResult": "no change",
        "checkCount": item.get("checkCount", 0) + 1,
        "status": "watching",
        "historyEntry": {"result": "no change", "changed": False},
        **extra,
    }
    return {"update": [patch]}


@pytest.mark.asyncio
async def test_a_check_that_finishes_after_cancel_leaves_the_item_cancelled(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with _live_runtime(tmp_path):
        monkeypatch.setattr(ms, "_data_dir", lambda: tmp_path)
        item = await _add_item()
        _end(item, "cancelled")
        ms._tool_update_watchlist(_check_result(item))
        rows = await _listed()
        assert [(r["id"], r["status"]) for r in rows] == [(item["id"], "cancelled")]


@pytest.mark.asyncio
async def test_a_re_watch_without_a_check_result_still_reopens_the_item(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with _live_runtime(tmp_path):
        monkeypatch.setattr(ms, "_data_dir", lambda: tmp_path)
        item = await _add_item()
        _end(item, "cancelled")
        ms._tool_update_watchlist({"update": [{"id": item["id"], "status": "watching"}]})
        rows = await _listed()
        assert len(rows) == 1
        assert rows[0]["status"] == "watching"
        assert rows[0]["previousId"] == item["id"]


@pytest.mark.asyncio
@pytest.mark.parametrize("ended", wf.TERMINAL_STATUSES)
@pytest.mark.parametrize("late_status", ["watching", "done"])
@pytest.mark.parametrize(
    "history_entry", [{"result": "no change", "changed": False}, {}], ids=["entry", "empty"]
)
async def test_a_late_check_does_not_change_an_item_that_already_ended(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    ended: str,
    late_status: str,
    history_entry: dict,
) -> None:
    async with _live_runtime(tmp_path):
        monkeypatch.setattr(ms, "_data_dir", lambda: tmp_path)
        item = await _add_item()
        _end(item, ended)
        ms._tool_update_watchlist(
            _check_result(item, status=late_status, historyEntry=history_entry)
        )
        rows = await _listed()
        assert [(r["id"], r["status"]) for r in rows] == [(item["id"], ended)]
