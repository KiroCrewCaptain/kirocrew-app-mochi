"""``_host.py``: the public seams it reads, and how it refuses without them.

On a gateway that provides every name, each backend SDK binding is the SDK's own
delegate. On an older or stripped-down one (modelled by replacing
``_host._host_attr``), every name reads as absent and the stand-in refuses each
use, so an operation that needed it stops instead of running some other way.
"""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from mochi import _host


@pytest.fixture(autouse=True)
def _no_missing_names():
    with _host._missing_lock:
        before = set(_host._missing)
        _host._missing.clear()
    yield
    with _host._missing_lock:
        _host._missing.clear()
        _host._missing.update(before)


def _host_without_sdk(monkeypatch: pytest.MonkeyPatch, level: int | None = None) -> None:
    """A gateway with no backend SDK, or one whose SDK reports *level*."""

    def _attr(module: str, name: str) -> Any:
        if level is not None and module == _host.SDK and name == "SDK_LEVEL":
            return level
        return None

    monkeypatch.setattr(_host, "_host_attr", _attr)


class TestOnThisGateway:
    def test_the_sdk_is_at_the_level_this_app_needs(self) -> None:
        assert _host.sdk_package_level() >= _host.HOST_SDK_LEVEL

    def test_a_name_is_the_sdks_own_delegate(self) -> None:
        from kiro_crew.apps import backend_sdk

        assert _host.sdk("atomic_write") is backend_sdk.atomic_write
        assert _host.require_sdk("serve_mcp_tools") is backend_sdk.serve_mcp_tools
        assert _host.missing_names() == []

    def test_the_error_classes_are_the_gateways(self) -> None:
        from kiro_crew.apps import backend_sdk

        assert _host.sdk("SpawnError") is backend_sdk.SpawnError
        assert _host.sdk("FileTooLargeError") is backend_sdk.FileTooLargeError


class TestOnAnOlderGateway:
    @pytest.mark.parametrize("level", [None, _host.HOST_SDK_LEVEL - 1], ids=["absent", "older"])
    def test_every_name_refuses(self, monkeypatch, level) -> None:
        _host_without_sdk(monkeypatch, level)
        write = _host.sdk("atomic_write")
        assert not write
        with pytest.raises(_host.HostCapabilityMissing):
            write(Path("x"), "y")
        with pytest.raises(_host.HostCapabilityMissing):
            _host.require_sdk("serve_mcp_tools")
        assert _host.missing_names() == [
            f"{_host.SDK}.atomic_write",
            f"{_host.SDK}.serve_mcp_tools",
        ]

    def test_a_lock_stand_in_refuses_to_be_entered(self, monkeypatch) -> None:
        _host_without_sdk(monkeypatch)
        lock = _host.sdk("file_lock")
        with pytest.raises(_host.HostCapabilityMissing):
            with lock(0, exclusive=True):
                pass  # pragma: no cover - never entered

    def test_a_pure_constant_keeps_the_hosts_literal(self, monkeypatch) -> None:
        _host_without_sdk(monkeypatch)
        assert "con" in _host.sdk("WINDOWS_DEVICE_STEMS")
        assert _host.sdk("RASTER_SNIFF_BYTES") == 16

    def test_an_exception_class_stays_catchable(self, monkeypatch) -> None:
        _host_without_sdk(monkeypatch)
        error = _host.sdk("SpawnError")
        assert issubclass(error, _host.HostCapabilityMissing)
        try:
            raise error("x")
        except error:
            pass

    def test_the_health_report_names_the_level(self, monkeypatch) -> None:
        _host_without_sdk(monkeypatch)
        ctx = SimpleNamespace(sdk_level=27, require_owner=lambda *_a: None)
        issues = _host.capability_issues(ctx)
        assert any(f"App Kit level {_host.HOST_SDK_LEVEL}" in issue for issue in issues)


class TestContextSeams:
    def test_skills_dir_reads_the_bound_context(self, tmp_path) -> None:
        bound = _host.bound_ctx()
        try:
            _host.bind(SimpleNamespace(sdk_level=28, skills_dir=str(tmp_path)))
            assert _host.skills_dir() == tmp_path
        finally:
            _host.bind(bound)

    @pytest.mark.parametrize(
        "ctx",
        [None, SimpleNamespace(sdk_level=21, skills_dir="/x"), SimpleNamespace(sdk_level=28)],
        ids=["unbound", "older", "no-folder"],
    )
    def test_no_skills_dir_refuses(self, ctx) -> None:
        bound = _host.bound_ctx()
        try:
            _host.bind(ctx)
            with pytest.raises(_host.HostCapabilityMissing):
                _host.skills_dir()
        finally:
            _host.bind(bound)

    def test_the_inventory_is_read_only_at_level_28(self) -> None:
        inventory = object()
        assert _host.mcp_inventory(SimpleNamespace(sdk_level=28, mcp_inventory=inventory)) is inventory
        assert _host.mcp_inventory(SimpleNamespace(sdk_level=25, mcp_inventory=inventory)) is None
        assert _host.mcp_inventory(None) is None

    def test_a_context_without_the_switch_reads_as_off(self) -> None:
        assert _host.lifecycle_enabled(SimpleNamespace()) is False
        on = SimpleNamespace(lifecycle=SimpleNamespace(is_enabled=lambda: True))
        assert _host.lifecycle_enabled(on) is True

        def _boom() -> bool:
            raise OSError("unreadable")

        assert _host.lifecycle_enabled(SimpleNamespace(lifecycle=SimpleNamespace(is_enabled=_boom))) is False


class TestOwnerOnlyLockdown:
    def test_a_failed_lockdown_is_soft(self, monkeypatch, tmp_path) -> None:
        def _refuse(_path: Any) -> None:
            raise OSError("no DACL")

        monkeypatch.setattr(_host, "require_sdk", lambda name: _refuse)
        assert _host.restrict_file_to_owner_soft(tmp_path / "f") is False

    def test_a_lockdown_narrows_the_file(self, tmp_path) -> None:
        path = tmp_path / "state.json"
        path.write_text("{}", encoding="utf-8")
        assert _host.restrict_file_to_owner_soft(path) is True

    def test_a_gateway_without_it_refuses_the_write(self, monkeypatch, tmp_path) -> None:
        _host_without_sdk(monkeypatch)
        with pytest.raises(_host.HostCapabilityMissing):
            _host.restrict_file_to_owner_soft(tmp_path / "f")
