"""The 1 s poll's watchlist checks parse the file again only when it changed.

``due_watch_items`` and ``unnotified_watch_items`` run on every owner-loop poll while Mochi is
open. The watchlist is a real file under ``tmp_path``; the reads are counted at the watchlist
file module's own ``read_watchlist``; both clocks (the ms clock items come due by and the
wall clock the settle window reads) are injected, and file mtimes are set from the latter.
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from mochi import hooks
from mochi import watchlist_file as wf
from mochi import queue_file as qf

NOW = 1_800_000_000_000
POLLS = 20
SEC_NS = 1_000_000_000


def _item(item_id: str, **extra: Any) -> dict[str, Any]:
    return {
        "id": item_id,
        "label": f"watch {item_id}",
        "kind": "web",
        "status": "watching",
        "nextCheckAfter": qf._iso(NOW - 1_000),
        **extra,
    }


class _Rig:
    def __init__(self, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
        class _Ctx:
            name = "mochi"
            data_dir = tmp_path
            events = None
            config: dict[str, Any] = {}

        self.path = tmp_path / "mochi-watchlist.json"
        self.now = NOW
        self.wall_ns = time.time_ns()
        self.reads = 0
        real = wf.read_watchlist

        def counted(path: str, *, now_ms: int):
            self.reads += 1
            return real(path, now_ms=now_ms)

        monkeypatch.setattr(wf, "read_watchlist", counted)
        monkeypatch.setattr(hooks, "_now_ms", lambda: self.now)
        monkeypatch.setattr(
            hooks, "time", SimpleNamespace(time=time.time, time_ns=lambda: self.wall_ns)
        )
        self.runtime = hooks.MochiRuntime(_Ctx())

    def write(self, *items: dict[str, Any], age_s: int = 3_600) -> os.stat_result:
        self.path.write_text(json.dumps({"version": 1, "items": list(items)}), encoding="utf-8")
        past = self.wall_ns - age_s * SEC_NS
        os.utime(self.path, ns=(past, past))
        return os.stat(self.path)

    def poll(self, times: int = 1) -> tuple[list[str], list[str]]:
        for _ in range(times):
            due = [i["id"] for i in self.runtime.due_watch_items()]
            missed = [i["id"] for i in self.runtime.unnotified_watch_items()]
        return due, missed


@pytest.fixture()
def rig(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> _Rig:
    return _Rig(tmp_path, monkeypatch)


def test_polls_of_an_unchanged_watchlist_parse_it_once(rig: _Rig) -> None:
    rig.write(_item("a"), _item("b", lastChangedAt="2026-12-06T00:00:00Z"))
    assert rig.poll(POLLS) == (["a", "b"], ["b"])
    assert rig.reads == 1


def test_an_edit_by_another_process_is_seen_on_the_next_poll(rig: _Rig) -> None:
    rig.write(_item("a"))
    assert rig.poll(3) == (["a"], [])
    rig.write(_item("a"), _item("c"), age_s=1_800)
    assert rig.poll() == (["a", "c"], [])
    assert rig.reads == 2


def test_an_edit_that_keeps_the_size_and_moves_the_time_is_seen(rig: _Rig) -> None:
    before = rig.write(_item("a", status="watching"), age_s=3_600)
    assert rig.poll(3) == (["a"], [])
    after = rig.write(_item("a", status="paused  "), age_s=1_800)
    assert after.st_size == before.st_size
    assert rig.poll() == ([], [])


def test_a_file_written_this_second_is_read_every_poll(rig: _Rig) -> None:
    rig.write(_item("a"), age_s=0)
    rig.poll(3)
    rig.write(_item("b"), age_s=0)
    assert rig.poll() == (["b"], [])
    # Both checks parse on each of the 4 polls while the file is under 2 s old.
    unsettled = 2 * (3 + 1)
    assert rig.reads == unsettled
    rig.wall_ns += hooks._WATCHLIST_SETTLE_NS + SEC_NS
    assert rig.poll(POLLS) == (["b"], [])
    # Once settled, the first check parses and keeps it; every later check reuses it.
    assert rig.reads == unsettled + 1


def test_an_item_that_comes_due_with_the_clock_is_found_without_a_new_parse(rig: _Rig) -> None:
    rig.write(_item("later", nextCheckAfter=qf._iso(NOW + 5_000)))
    assert rig.poll(3) == ([], [])
    rig.now += 6_000
    assert rig.poll() == (["later"], [])
    assert rig.reads == 1


def test_a_deleted_watchlist_reads_as_empty_and_a_new_one_is_picked_up(rig: _Rig) -> None:
    old = rig.write(_item("a"))
    assert rig.poll(2) == (["a"], [])
    rig.path.unlink()
    assert rig.poll() == ([], [])
    new = rig.write(_item("z"))
    # The new file even matches the old one's mtime and size; it is still read.
    assert (new.st_mtime_ns, new.st_size) == (old.st_mtime_ns, old.st_size)
    assert rig.poll() == (["z"], [])
