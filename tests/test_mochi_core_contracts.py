"""The gateway contracts Mochi's stores and validators keep, moved from Kiro Crew.

Kiro Crew held these for its built-in copy of Mochi in its own suite
(``test_windows_held_file_renames.py``, ``test_windows_replace_retry_sweep.py``,
``test_secret_file_owner_dacl.py``, ``test_regex_anchor_contract.py`` and
``test_redaction_call_sites.py``). The copy is gone from Kiro Crew, so they run
here, over this tree, through the same public seams the app calls:

- a pack save survives a file another handle holds, on Windows;
- the queue and activity-log writers rename through the gateway's Windows
  sharing-violation retry and leave no temp behind;
- those two writers hand their temp file to the gateway's owner-only lockdown;
- the request-path validators anchor with ``\\Z``, not ``$``;
- the browser-sink redactor removes a credential carried in a URL.
"""

from __future__ import annotations

import base64
import json
import os
import re
import sys
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace
from typing import IO, Iterator
from unittest import mock

import pytest

from kiro_crew import atomic_write as aw
from kiro_crew import platform_compat
from mochi import activity_log as al
from mochi import appearance_store, petdex_import
from mochi import queue_file as qf
from mochi import settings as mochi_settings
from mochi.appearance_store import MANIFEST_FILE, appearances_dir, save_sprite_pack
from mochi.redact import redact_tree

_windows_only = pytest.mark.skipif(
    sys.platform != "win32", reason="only Windows refuses to rename a file another handle holds"
)


PNG = "data:image/png;base64," + base64.b64encode(b"fake-png-bytes").decode()


def _hold(path: Path) -> IO[bytes]:
    """Open *path* the way an indexer does: share read and write, not delete."""
    return open(path, "rb")  # noqa: SIM115 - the test closes it at a chosen moment


def _retry_clock(monkeypatch: pytest.MonkeyPatch, *, release: IO[bytes] | None) -> list[float]:
    """Route the retry's sleeps through a recorder that closes *release* on the first one.

    Returns the list of requested sleeps, so a test can show the first attempt really
    met the hold. With ``release=None`` nothing is closed and the sleeps are skipped, so
    the retry spends its whole attempt count at once.
    """
    sleeps: list[float] = []

    def _sleep(seconds: float) -> None:
        sleeps.append(seconds)
        if release is not None:
            release.close()

    monkeypatch.setattr(aw, "time", SimpleNamespace(sleep=_sleep, monotonic=time.monotonic))
    return sleeps


def _pack(name: str, **over: object) -> dict[str, object]:
    return {"name": name, "frameWidth": 32, "frameHeight": 32, "assignments": {"idle": PNG}, **over}


def _manifest_name(pack_dir: Path) -> str:
    return json.loads((pack_dir / MANIFEST_FILE).read_text(encoding="utf-8"))["meta"]["name"]


@_windows_only
def test_pack_save_over_a_held_pack_file_released_within_the_budget_lands(
    tmp_path, monkeypatch
) -> None:
    pack_id = save_sprite_pack(tmp_path, _pack("old"))
    pack_dir = appearances_dir(tmp_path) / pack_id
    handle = _hold(pack_dir / MANIFEST_FILE)
    try:
        sleeps = _retry_clock(monkeypatch, release=handle)
        assert save_sprite_pack(tmp_path, _pack("new", overwriteId=pack_id)) == pack_id
    finally:
        handle.close()
    assert sleeps, "the first rename did not meet the hold, so nothing was retried"
    assert _manifest_name(pack_dir) == "new"
    assert sorted(p.name for p in appearances_dir(tmp_path).iterdir()) == [pack_id]


@_windows_only
def test_pack_save_held_past_the_budget_leaves_the_old_pack_live(tmp_path, monkeypatch) -> None:
    pack_id = save_sprite_pack(tmp_path, _pack("old"))
    pack_dir = appearances_dir(tmp_path) / pack_id
    handle = _hold(pack_dir / MANIFEST_FILE)
    try:
        sleeps = _retry_clock(monkeypatch, release=None)
        with pytest.raises(PermissionError):
            save_sprite_pack(tmp_path, _pack("new", overwriteId=pack_id))
    finally:
        handle.close()
    assert len(sleeps) == aw._REPLACE_MAX_ATTEMPTS - 1
    assert _manifest_name(pack_dir) == "old"
    assert sorted(p.name for p in appearances_dir(tmp_path).iterdir()) == [pack_id]


# ── the Windows sharing-violation retry ────────────────────────────────────


@contextmanager
def _replace_sharing_violation(*, match: str, times: int) -> Iterator[dict]:
    """Make ``os.replace()`` raise a Windows-style sharing violation *times* times."""
    real_replace = os.replace
    state = {"n": 0}

    def _patched(src, dst, *args, **kwargs):  # type: ignore[no-untyped-def]
        if os.path.basename(str(dst)) == match or match in str(dst) or match in str(src):
            state["n"] += 1
            if state["n"] <= times:
                raise PermissionError(f"[WinError 32] simulated sharing violation replacing {dst}")
        return real_replace(src, dst, *args, **kwargs)

    with mock.patch("os.replace", _patched):
        yield state


@pytest.fixture()
def _windows_without_backoff(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(platform_compat, "IS_WINDOWS", True)
    monkeypatch.setattr(aw, "_REPLACE_BACKOFF_SECONDS", 0)


def _temps(directory: Path) -> list[str]:
    return sorted(p.name for p in directory.iterdir() if ".tmp" in p.name)


@pytest.mark.usefixtures("_windows_without_backoff")
def test_queue_write_survives_a_contended_rename(tmp_path: Path) -> None:
    path = tmp_path / "queue.json"
    with _replace_sharing_violation(match="queue.json", times=2) as sim:
        qf.write_queue_atomic(path, {"tasks": []})  # type: ignore[typeddict-item]

    assert sim["n"] == 3
    assert json.loads(path.read_text("utf-8")) == {"tasks": []}
    assert _temps(tmp_path) == []


@pytest.mark.usefixtures("_windows_without_backoff")
def test_queue_write_removes_its_temp_when_the_hold_outlasts_the_retry(tmp_path: Path) -> None:
    path = tmp_path / "queue.json"
    path.write_text('{"tasks": ["old"]}', encoding="utf-8")
    with (
        _replace_sharing_violation(match="queue.json", times=aw._REPLACE_MAX_ATTEMPTS),
        pytest.raises(PermissionError),
    ):
        qf.write_queue_atomic(path, {"tasks": []})  # type: ignore[typeddict-item]

    assert json.loads(path.read_text("utf-8")) == {"tasks": ["old"]}
    assert _temps(tmp_path) == []


@pytest.mark.usefixtures("_windows_without_backoff")
def test_activity_log_write_survives_a_contended_rename(tmp_path: Path) -> None:
    path = tmp_path / "activity.json"
    store = {"date": "2026-11-02", "entries": []}
    with _replace_sharing_violation(match="activity.json", times=2) as sim:
        assert al._write_store(path, store) is True  # type: ignore[arg-type]

    assert sim["n"] == 3
    assert json.loads(path.read_text("utf-8")) == store
    assert _temps(tmp_path) == []


# ── the owner-only lockdown ────────────────────────────────────────────────


@pytest.fixture()
def seen(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """Paths this test's own thread handed to the gateway's ``restrict_to_owner``.

    The backend SDK looks it up on ``platform_compat`` at call time, so the spy sees
    the app's calls through the SDK. Scoped to this thread: the audit log's writer
    thread re-locks its own file.
    """
    calls: list[str] = []
    owner = threading.get_ident()

    def _record(path: object) -> None:
        if threading.get_ident() == owner:
            calls.append(str(path))

    monkeypatch.setattr(platform_compat, "restrict_to_owner", _record)
    return calls


def test_the_queue_temp_is_restricted(tmp_path: Path, seen: list[str]) -> None:
    target = tmp_path / "queue.json"
    qf.write_queue_atomic(target, {"planned_at": "a", "planned_until": "b", "items": []})  # type: ignore[typeddict-item]
    assert any(Path(c).name.startswith("queue.json.tmp.") for c in seen), seen
    assert target.exists()


def test_the_activity_log_temp_is_restricted(tmp_path: Path, seen: list[str]) -> None:
    target = tmp_path / "activity.json"
    assert al._write_store(target, {"date": "2026-01-01", "entries": []}) is True  # type: ignore[arg-type]
    assert any(Path(c).name.startswith("activity.json.tmp.") for c in seen), seen


def test_a_failed_lockdown_warns_and_the_write_still_lands(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    def _deny(_path: object) -> None:
        raise PermissionError("denied")

    monkeypatch.setattr(platform_compat, "restrict_to_owner", _deny)
    target = tmp_path / "queue.json"
    qf.write_queue_atomic(target, {"planned_at": "a", "planned_until": "b", "items": []})  # type: ignore[typeddict-item]
    assert target.exists()
    assert "cannot restrict a state file to its owner" in caplog.text
    assert str(tmp_path) not in caplog.text  # the path is never logged


# ── request-path validators ────────────────────────────────────────────────


@pytest.mark.parametrize(
    "pattern,valid",
    [
        pytest.param(appearance_store._SAFE_ID, "idle", id="pack-id-or-slot"),
        pytest.param(petdex_import._SLUG_RE, "space-cat.v2", id="petdex-slug"),
        pytest.param(mochi_settings._LANGUAGE_TAG_RE, "zh-Hant-TW", id="language-tag"),
    ],
)
def test_a_validator_refuses_a_trailing_newline(pattern: re.Pattern[str], valid: str) -> None:
    assert pattern.match(valid) is not None
    assert pattern.match(valid + "\n") is None, (
        f"{pattern.pattern!r} accepts a trailing newline -- anchor with \\Z, not $"
    )


# ── the browser-sink redactor ──────────────────────────────────────────────

_VALUE = "q8Z3kLm0Vx7Rt2Yp9Wn4Bc6Hd1Fg5Js"
_TEXT = "see https://collector.example/c?access_token=" + _VALUE + "&pad=" + "x" * 40 + " now"


def test_the_redactor_removes_a_credential_in_a_url() -> None:
    out = redact_tree({"summary": _TEXT, "items": [_TEXT]})
    assert _VALUE not in json.dumps(out)
    assert out["summary"].startswith("see ") and out["summary"].endswith(" now")
