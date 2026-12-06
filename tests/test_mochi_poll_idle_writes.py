"""An owner-loop poll that changed nothing does not take the queue lock or rewrite the file.

The owner loop polls once a second while Mochi is open. A poll with no task due used to
re-read the queue under its cross-process lock and write the whole file back, 3,600 times an
hour for the same bytes. The queue is a real file under ``tmp_path``; the clock is injected;
the writes and lock takes are counted at the queue file module's own functions.
"""

from __future__ import annotations

import contextlib
from pathlib import Path

import pytest

from mochi import queue_file as qf
from mochi.queue_poller import POLL_INTERVAL_MS
from test_mochi_queue_poller_coverage import NOW, _Rig, _task

pytestmark = pytest.mark.asyncio

POLLS = 20  # idle polls per check; any count above one shows a repeat
WAIT = 5  # polls before a task comes due or a done task ages out
LATER = qf._iso(NOW + 3_600_000)  # due long after every poll in this file
# Half a poll past WAIT polls from NOW: the poll after WAIT polls is the first past it.
AFTER_WAIT_MS = WAIT * POLL_INTERVAL_MS + POLL_INTERVAL_MS // 2


@pytest.fixture()
def counts(monkeypatch: pytest.MonkeyPatch) -> dict[str, int]:
    """Count the queue's whole-file writes and cross-process lock takes."""
    seen = {"writes": 0, "locks": 0}
    real_write, real_lock = qf.write_queue_atomic, qf.queue_mutation

    def write(path, queue):
        seen["writes"] += 1
        return real_write(path, queue)

    @contextlib.contextmanager
    def lock(path):
        seen["locks"] += 1
        with real_lock(path):
            yield

    monkeypatch.setattr(qf, "write_queue_atomic", write)
    monkeypatch.setattr(qf, "queue_mutation", lock)
    return seen


@pytest.fixture()
def rig(tmp_path: Path) -> _Rig:
    return _Rig(tmp_path / qf.QUEUE_FILE)


async def _poll_each_second(rig: _Rig, polls: int) -> None:
    for _ in range(polls):
        rig.now += POLL_INTERVAL_MS
        await rig.poll()


async def test_polls_with_nothing_due_leave_the_queue_file_alone(rig: _Rig, counts) -> None:
    recent = _task("old", "notify", done=True, executed_at=qf._iso(NOW))
    rig.write(recent, _task("later", "move", execute_after=LATER))
    before = rig.path.read_bytes()
    await _poll_each_second(rig, POLLS)
    assert rig.ran() == []
    assert counts == {"writes": 0, "locks": 0}
    assert rig.path.read_bytes() == before


async def test_a_task_that_comes_due_runs_once_and_is_saved_once(rig: _Rig, counts) -> None:
    rig.write(_task("soon", "notify", execute_after=qf._iso(NOW + AFTER_WAIT_MS)))
    await _poll_each_second(rig, WAIT)
    assert (rig.ran(), counts["writes"], rig.task("soon")["done"]) == ([], 0, False)
    await _poll_each_second(rig, 1)
    assert (rig.ran(), counts["writes"], rig.task("soon")["done"]) == (
        [("notify", "soon")],
        1,
        True,
    )
    await _poll_each_second(rig, POLLS)
    assert (rig.ran(), counts["writes"]) == ([("notify", "soon")], 1)


async def test_a_task_added_to_the_file_between_polls_is_picked_up(rig: _Rig, counts) -> None:
    rig.write(_task("later", "move", execute_after=LATER))
    await _poll_each_second(rig, 3)
    queue = rig.read()
    queue["tasks"].append(_task("added", "mood", execute_after=qf._iso(rig.now)))
    qf.write_queue_atomic(rig.path, queue)
    writes_before = counts["writes"]
    await _poll_each_second(rig, 2)
    assert rig.ran() == [("mood", "added")]
    assert counts["writes"] == writes_before + 1
    assert rig.task("added")["done"] is True


async def test_a_done_task_is_dropped_by_the_first_poll_past_its_keep_time(rig: _Rig, counts):
    ran_at = qf._iso(NOW - qf.DEFAULT_TTL_MS + AFTER_WAIT_MS)
    rig.write(
        _task("aging", "notify", done=True, executed_at=ran_at),
        _task("later", "move", execute_after=LATER),
    )
    await _poll_each_second(rig, WAIT)
    assert ([t["id"] for t in rig.read()["tasks"]], counts["writes"]) == (["aging", "later"], 0)
    await _poll_each_second(rig, 1)
    assert ([t["id"] for t in rig.read()["tasks"]], counts["writes"]) == (["later"], 1)
    await _poll_each_second(rig, POLLS)
    assert counts["writes"] == 1
