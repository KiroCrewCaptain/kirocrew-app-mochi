"""A check interval the person sets on a watch item becomes the cadence the checks keep.

The mochi-watch skill backs the interval off after quiet checks and resets it on a
change, always to ``baseIntervalMins``, "the cadence the user asked for". Creating
an item stores that base. Editing the interval in the watch panel must move it too,
or the next check snaps the item back to the cadence the person replaced.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from test_mochi_routes import _json_request, _live_runtime, _owner_request

from mochi import hooks
from mochi import watchlist_file as wf
from mochi.backend import routes


@pytest.fixture(autouse=True)
def _enabled(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(routes, "is_app_enabled", lambda name: True)
    hooks._runtime = None
    yield
    hooks._runtime = None


async def _post(body: dict) -> None:
    resp = await routes._handle_watchlist_update(
        _json_request("POST", "/api/apps/mochi/watchlist/update", body)
    )
    assert resp.status == 200


async def _item() -> dict:
    resp = await routes._handle_watchlist_get(_owner_request("GET", "/api/apps/mochi/watchlist"))
    return json.loads(resp.body)["items"][0]


async def _add_hourly() -> str:
    await _post(
        {
            "add": [
                {
                    "label": "Site",
                    "kind": "url",
                    "target": "https://example.com",
                    "checkIntervalMins": 60,
                }
            ]
        }
    )
    return (await _item())["id"]


@pytest.mark.asyncio
async def test_an_edited_interval_below_the_floor_clamps_the_base_too(tmp_path: Path) -> None:
    async with _live_runtime(tmp_path):
        item_id = await _add_hourly()
        await _post(
            {"update": [{"id": item_id, "checkIntervalMins": wf.MIN_CHECK_INTERVAL_MINS - 1}]}
        )
        item = await _item()
        floor = wf.MIN_CHECK_INTERVAL_MINS
        assert (item["checkIntervalMins"], item["baseIntervalMins"]) == (floor, floor)


@pytest.mark.asyncio
@pytest.mark.parametrize("minutes", [15, 720])
async def test_an_interval_edited_in_the_panel_moves_the_base_cadence(
    tmp_path: Path, minutes: int
) -> None:
    async with _live_runtime(tmp_path):
        item_id = await _add_hourly()
        await _post({"update": [{"id": item_id, "checkIntervalMins": minutes}]})
        item = await _item()
        assert (item["checkIntervalMins"], item["baseIntervalMins"]) == (minutes, minutes)


@pytest.mark.asyncio
@pytest.mark.parametrize("history_entry", [{"result": "no change", "changed": False}, {}, None])
async def test_a_check_result_backing_the_interval_off_keeps_the_base_cadence(
    tmp_path: Path, history_entry: dict | None
) -> None:
    async with _live_runtime(tmp_path):
        item_id = await _add_hourly()
        await _post(
            {
                "update": [
                    {
                        "id": item_id,
                        "checkIntervalMins": 105,
                        "historyEntry": history_entry,
                    }
                ]
            }
        )
        item = await _item()
        assert (item["checkIntervalMins"], item["baseIntervalMins"]) == (105, 60)
