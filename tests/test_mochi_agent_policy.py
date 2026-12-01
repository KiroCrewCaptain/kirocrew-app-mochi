"""Tests for Mochi's MCP reach policy and the framework merge that applies it.

Every case here pins a behaviour whose failure mode is SILENT: a grant that
never reaches the agent config, or a deny that reads like a deny and behaves
like an allow.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from kiro_crew.apps.bridges import _apply_agent_mcp_policy
from mochi import agent_policy as ap
from mochi.agent_policy import (
    BG_AGENT,
    CHAT_AGENT,
    build_policy,
    write_policy,
)


class TestBuildPolicy:
    def test_audience_maps_chat_and_bg_to_real_agent_names(self):
        pol = build_policy(
            {
                "extraMcpServers": [
                    {"name": "a", "agents": ["chat"]},
                    {"name": "b", "agents": ["bg"]},
                    {"name": "c", "agents": ["chat", "bg"]},
                ]
            }
        )
        # servers now carry the built-in core/cron grants on top of the user's
        # entries, so assert membership of the user grants rather than equality.
        chat = pol["agents"][CHAT_AGENT]["servers"]
        bg = pol["agents"][BG_AGENT]["servers"]
        assert {"a", "c"} <= set(chat)
        assert {"b", "c"} <= set(bg)

    def test_string_entry_defaults_to_chat_only(self):
        """Legacy settings stored bare strings; they must not silently grant bg."""
        pol = build_policy({"extraMcpServers": ["legacy"]})
        assert "legacy" in pol["agents"][CHAT_AGENT]["servers"]
        assert "legacy" not in pol["agents"][BG_AGENT]["servers"]

    def test_every_agent_entry_neutralizes_every_ambient_server(self):
        """The deny needs no inventory: the gateway switches off every global
        server the entry does not grant (App Kit level 28)."""
        pol = build_policy({"extraMcpServers": []})
        for agent in (CHAT_AGENT, BG_AGENT):
            assert pol["agents"][agent]["neutralizeAmbient"] is True

    def test_ungranted_inventory_server_is_neutralized_with_its_real_tools(self):
        pol = build_policy({"extraMcpServers": []}, ambient={"ambient": ["t1", "t2"]})
        assert pol["agents"][CHAT_AGENT]["neutralize"] == {"ambient": ["t1", "t2"]}

    def test_unprobed_server_is_neutralized_not_left_ambient(self):
        """A server whose tools are not yet probed (empty list) must still be
        neutralized. The bridge writes server-level ``disabled: true``, so an
        empty tool list fully denies it — leaving it out (the old audit-only
        ``pending`` path) was a fail-open that kept Mochi's ambient access.
        """
        pol = build_policy({"extraMcpServers": []}, ambient={"unprobed": []})
        assert pol["agents"][CHAT_AGENT]["neutralize"] == {"unprobed": []}
        assert "pendingNeutralize" not in pol["agents"][CHAT_AGENT]

    def test_granted_server_is_never_also_neutralized(self):
        pol = build_policy(
            {"extraMcpServers": [{"name": "shared", "agents": ["chat"]}]},
            ambient={"shared": ["t1"]},
        )
        assert "shared" in pol["agents"][CHAT_AGENT]["servers"]
        assert "shared" not in pol["agents"][CHAT_AGENT]["neutralize"]
        # ...but the bg agent, which was NOT granted it, still gets it denied.
        assert "shared" in pol["agents"][BG_AGENT]["neutralize"]

    def test_own_server_is_never_neutralized(self):
        """The app's own MCP server is the pet's reason to exist."""
        pol = build_policy(
            {"extraMcpServers": []},
            ambient={"mochi:mochi": ["perform_pet_action"], "other": ["x"]},
        )
        for agent in (CHAT_AGENT, BG_AGENT):
            assert "mochi:mochi" not in pol["agents"][agent]["neutralize"]
            assert "other" in pol["agents"][agent]["neutralize"]

    def test_no_inventory_lists_no_server_and_still_denies(self):
        pol = build_policy({"extraMcpServers": []})
        assert pol["agents"][CHAT_AGENT]["neutralize"] == {}
        assert pol["agents"][CHAT_AGENT]["neutralizeAmbient"] is True

    def test_builtin_core_cron_grants_are_foreground_only(self):
        """core/cron are granted from code, not from the user's Settings, and ONLY
        to the foreground agent.

        The chat prompt tells the pet to spawn_run, learn_add, and cron_add — all
        in kirocrew-core / kirocrew-cron. Leaving those to the fail-closed
        neutralize pass stranded every such instruction. But mochi-bg reads
        untrusted content, and nested spawns are allowed platform-wide, so the
        denial lives on this agent: bg gets NEITHER, the neutralize pass disables
        both servers for it, and its managedToolPolicy.exclude list separately
        hides and refuses spawn_run, task_run and cron_add/update/remove/remove_all.
        """
        pol = build_policy(
            {"extraMcpServers": []},
            ambient={"kirocrew-core": ["spawn_run"], "kirocrew-cron": ["cron_add"]},
        )
        chat, bg = pol["agents"][CHAT_AGENT], pol["agents"][BG_AGENT]
        # foreground: both granted, neither neutralized
        assert "kirocrew-core" in chat["servers"]
        assert "kirocrew-cron" in chat["servers"]
        assert "kirocrew-core" not in chat["neutralize"]
        assert "kirocrew-cron" not in chat["neutralize"]
        # ...and granted mountOnly, so the bridge keeps them off allowedTools:
        # spawn_run/cron_add route through the approval gate, never auto-approve
        # on a ceiling-less host (otherwise the approval gate is bypassed).
        assert chat["servers"]["kirocrew-core"]["mountOnly"] is True
        assert chat["servers"]["kirocrew-cron"]["mountOnly"] is True
        # background: NEITHER granted, BOTH denied (bg reads untrusted content)
        assert "kirocrew-core" not in bg["servers"]
        assert "kirocrew-cron" not in bg["servers"]
        assert "kirocrew-core" in bg["neutralize"]
        assert "kirocrew-cron" in bg["neutralize"]

    def test_user_grant_still_wins_over_builtin_floor(self):
        """A user's own Settings entry for core keeps its autoApprove/disabledTools
        — the built-in floor uses setdefault and never overwrites intent.
        """
        pol = build_policy(
            {
                "extraMcpServers": [
                    {"name": "kirocrew-core", "agents": ["chat"], "autoApprove": ["spawn_run"]},
                ]
            },
            ambient={"kirocrew-core": ["spawn_run"]},
        )
        assert pol["agents"][CHAT_AGENT]["servers"]["kirocrew-core"]["autoApprove"] == ["spawn_run"]

    def test_write_policy_lands_where_the_framework_reads_it(self, tmp_path):
        from kiro_crew.apps import bridges

        write_policy(tmp_path, {"extraMcpServers": ["x"]})
        written = tmp_path / bridges.AGENT_MCP_POLICY_FILE
        assert written.is_file()
        assert "x" in json.loads(written.read_text())["agents"][CHAT_AGENT]["servers"]

    def test_write_policy_leaves_an_identical_file_alone(self, tmp_path, monkeypatch):
        writes: list[str] = []
        real = ap.atomic_write
        monkeypatch.setattr(ap, "atomic_write", lambda path, body: (writes.append(body), real(path, body)))
        write_policy(tmp_path, {"extraMcpServers": ["x"]})
        write_policy(tmp_path, {"extraMcpServers": ["x"]})
        write_policy(tmp_path, {"extraMcpServers": ["y"]})
        assert len(writes) == 2


class TestApplyAgentMcpPolicy:
    def _policy(self, **per_agent):
        return {"agents": {CHAT_AGENT: per_agent}}

    def test_grant_adds_server_and_tool_reference(self, monkeypatch):
        # A grant must produce a COMPLETE server spec: the policy carries only
        # POLICY, so the launch command comes from the ambient MCP config. A
        # command-less entry never launches, so the tool is simply absent and
        # the agent reports "not available" with nothing logged anywhere.
        from kiro_crew.apps import bridges

        monkeypatch.setattr(
            bridges, "_global_mcp_specs", lambda: {"srv": {"command": "srv-cmd", "args": []}}
        )
        out = _apply_agent_mcp_policy(
            {"name": CHAT_AGENT, "tools": ["fs_read"], "allowedTools": ["fs_read"]},
            CHAT_AGENT,
            self._policy(servers={"srv": {"autoApprove": ["a"], "disabledTools": []}}),
        )
        assert out["mcpServers"]["srv"]["autoApprove"] == ["a"]
        assert out["mcpServers"]["srv"]["command"] == "srv-cmd"
        assert "@srv" in out["tools"]
        # Only the tool the grant auto-approves is auto-approved; the rest ask.
        assert "@srv/a" in out["allowedTools"]
        assert "@srv" not in out["allowedTools"]

    def test_an_auto_approved_tool_survives_the_registration_strip(self, monkeypatch):
        # Registration's last pass strips an app map's server autoApprove, so the
        # user's "Auto-approved" choice must already be in allowedTools.
        from kiro_crew.apps import bridges
        from kiro_crew.apps.bridges_agents import _strip_ungoverned_auto_approve

        monkeypatch.setattr(
            bridges, "_global_mcp_specs", lambda: {"srv": {"command": "srv-cmd", "args": []}}
        )
        out = _apply_agent_mcp_policy(
            {"name": CHAT_AGENT, "tools": [], "allowedTools": []},
            CHAT_AGENT,
            self._policy(servers={"srv": {"autoApprove": ["a", "b*"], "disabledTools": []}}),
        )
        stripped = _strip_ungoverned_auto_approve(out["mcpServers"], honour_owner_written=False)

        assert not stripped["srv"].get("autoApprove")
        assert [r for r in out["allowedTools"] if r.startswith("@srv")] == ["@srv/a"]

    def test_grant_keeps_needs_approval_tools_asking(self, monkeypatch):
        # A tool the user left under "Needs approval" (absent from the grant's
        # autoApprove) must not be auto-approved by any allowedTools entry.
        from kiro_crew.apps import bridges

        monkeypatch.setattr(
            bridges, "_global_mcp_specs", lambda: {"srv": {"command": "srv-cmd", "args": []}}
        )
        out = _apply_agent_mcp_policy(
            {"name": CHAT_AGENT, "tools": ["fs_read"], "allowedTools": []},
            CHAT_AGENT,
            self._policy(servers={"srv": {"autoApprove": [], "disabledTools": []}}),
        )
        assert "@srv" in out["tools"]
        assert not [r for r in out["allowedTools"] if r == "@srv" or r.startswith("@srv/")]

    def test_mountonly_grant_mounts_but_is_not_auto_approved(self, monkeypatch):
        # A mountOnly grant (the built-in core/cron floor) must MOUNT the server
        # so the tool is visible, but stay OFF allowedTools so every call routes
        # through the approval gate instead of auto-approving — this is the fix
        # for the prompt-injection cron/spawn bypass. The marker must not leak
        # into the kiro-cli server spec.
        from kiro_crew.apps import bridges

        monkeypatch.setattr(
            bridges, "_global_mcp_specs", lambda: {"srv": {"command": "srv-cmd", "args": []}}
        )
        events: list[dict] = []
        monkeypatch.setattr(
            bridges,
            "sel",
            lambda: SimpleNamespace(log_api_access=lambda **kw: events.append(kw)),
        )
        out = _apply_agent_mcp_policy(
            {"name": CHAT_AGENT, "tools": ["fs_read"], "allowedTools": ["fs_read"]},
            CHAT_AGENT,
            self._policy(
                servers={"srv": {"autoApprove": [], "disabledTools": [], "mountOnly": True}}
            ),
        )
        assert out["mcpServers"]["srv"]["command"] == "srv-cmd"  # mounted
        assert "@srv" in out["tools"]  # visible, not stranded
        assert "@srv" not in out["allowedTools"]  # NOT auto-approved
        assert "mountOnly" not in out["mcpServers"]["srv"]  # marker stripped
        # the withhold is a permission DECISION and must leave an audit trail,
        # matching the ceiling-withhold path (not a silent drop).
        srv_withheld = [
            e
            for e in events
            if e.get("operation") == "mcp_auto_approve_withheld"
            and "mount-only grant" in e.get("resources", "")
        ]
        assert len(srv_withheld) == 1
        assert "@srv" in srv_withheld[0]["resources"]

    def test_grant_without_any_launch_spec_is_skipped(self, monkeypatch):
        from kiro_crew.apps import bridges

        monkeypatch.setattr(bridges, "_global_mcp_specs", lambda: {})
        out = _apply_agent_mcp_policy(
            {"name": CHAT_AGENT, "tools": ["fs_read"]},
            CHAT_AGENT,
            self._policy(servers={"ghost": {"autoApprove": [], "disabledTools": []}}),
        )
        assert "ghost" not in (out.get("mcpServers") or {})
        assert "@ghost" not in out["tools"]

    def test_neutralize_declares_the_server_and_removes_its_tool_reference(self, monkeypatch):
        # The entry must carry the FULL spec (copied from the global mcp.json):
        # kiro-cli's strict agent loader rejects the whole file over a
        # command-less mcpServers entry, unregistering the agent instead of
        # denying the server.
        from kiro_crew.apps import bridges

        monkeypatch.setattr(
            bridges, "_global_mcp_specs", lambda: {"amb": {"command": "amb-cmd", "args": []}}
        )
        out = _apply_agent_mcp_policy(
            {"name": CHAT_AGENT, "tools": ["fs_read", "@amb"]},
            CHAT_AGENT,
            self._policy(neutralize={"amb": ["t1", "t2"]}),
        )
        assert out["mcpServers"]["amb"]["disabledTools"] == ["t1", "t2"]
        assert out["mcpServers"]["amb"]["command"] == "amb-cmd"
        assert "@amb" not in out["tools"]

    def test_policy_for_another_agent_is_ignored(self):
        original = {"name": BG_AGENT, "tools": ["fs_read"]}
        out = _apply_agent_mcp_policy(dict(original), BG_AGENT, self._policy(servers={"srv": {}}))
        assert out.get("mcpServers", {}) == {} or "srv" not in out["mcpServers"]
        assert out["tools"] == ["fs_read"]

    def test_empty_policy_leaves_the_config_untouched(self):
        cfg = {"name": CHAT_AGENT, "tools": ["fs_read"], "mcpServers": {"k": {}}}
        assert _apply_agent_mcp_policy(dict(cfg), CHAT_AGENT, {}) == cfg


class TestQueuedPetActionIsExecutable:
    """A pet action queued by the MCP server must be executable by the poller.

    The MCP server runs as a SEPARATE process (``kirocrew app mcp mochi``) and can
    only hand work over through the queue file, so the file's contract is the only
    thing keeping the two halves in step. A payload written without
    ``execute_after`` / ``id`` / ``urgent`` fails SILENTLY on every one of those
    omissions: get_executable_tasks() treats a missing execute_after as not-due,
    so the action sits in the queue and the pet simply never moves.
    """

    def _queue(self, monkeypatch, tmp_path, args):
        from mochi import mcp_server as ms

        monkeypatch.setattr(ms, "_data_dir", lambda: tmp_path)
        ms._tool_perform_pet_action(args)
        from mochi import queue_file as qf

        return qf, ms, qf.read_queue(str(tmp_path / ms._QUEUE_FILE))

    def test_move_is_due_immediately(self, monkeypatch, tmp_path):
        qf, ms, queue = self._queue(
            monkeypatch, tmp_path, {"action": "move", "waypoints": [{"x": 1, "y": 2}]}
        )
        due = qf.get_executable_tasks(queue, ms._now_ms())
        assert len(due) == 1, "queued move is not due — the pet would never move"
        assert due[0]["type"] == "move"

    def test_task_carries_an_id_so_it_can_be_marked_done(self, monkeypatch, tmp_path):
        _, _, queue = self._queue(monkeypatch, tmp_path, {"action": "mood", "mood": "happy"})
        assert queue["tasks"][0].get("id"), "no id — the poller re-executes it every second"

    def test_task_is_urgent_so_the_stale_skip_cannot_drop_it(self, monkeypatch, tmp_path):
        _, _, queue = self._queue(monkeypatch, tmp_path, {"action": "move", "x": 5, "y": 6})
        assert queue["tasks"][0].get("urgent") is True

    def test_payload_survives_into_the_task(self, monkeypatch, tmp_path):
        _, _, queue = self._queue(
            monkeypatch, tmp_path, {"action": "move", "behavior": "hide_left", "interrupt": False}
        )
        task = queue["tasks"][0]
        assert task["behavior"] == "hide_left" and task["interrupt"] is False

    def test_query_does_not_queue_anything(self, monkeypatch, tmp_path):
        from mochi import mcp_server as ms

        monkeypatch.setattr(ms, "_data_dir", lambda: tmp_path)
        out = ms._tool_perform_pet_action({"action": "query"})
        assert "displays" in out
        assert not (tmp_path / ms._QUEUE_FILE).exists()


class TestTheInventoryOnlyEnrichesTheDeny:
    """The inventory supplies tool names; it is never what denies a server.

    Building the deny from the probe cache alone was a fail-open: an enumeration
    failure returned ``{}``, every ``neutralize`` map came back empty, and Mochi
    kept ambient reach to servers the user never granted it. ``neutralizeAmbient``
    makes the gateway switch off every global server whatever the inventory
    answered, so these drive the gateway's own merge over a failed read.
    """

    class _Inventory:
        def __init__(self, answer: Any = None, error: Exception | None = None) -> None:
            self._answer, self._error = answer, error

        async def servers(self) -> Any:
            if self._error is not None:
                raise self._error
            return self._answer

    def _ctx(self, inventory: Any) -> Any:
        return SimpleNamespace(sdk_level=28, mcp_inventory=inventory)

    def test_names_and_tool_names_are_read_from_the_seam(self):
        answer = SimpleNamespace(
            servers=(
                SimpleNamespace(name="probed", tools=("a", "b")),
                SimpleNamespace(name="fresh", tools=()),
                SimpleNamespace(name="", tools=("x",)),
            ),
            refused="",
        )
        tools = asyncio.run(ap.inventory_tools(self._ctx(self._Inventory(answer))))
        assert tools == {"probed": ["a", "b"], "fresh": []}

    @pytest.mark.parametrize(
        "inventory",
        [
            None,
            _Inventory(error=RuntimeError("probe cache unavailable")),
            _Inventory(SimpleNamespace(servers=(), refused="not_enabled")),
        ],
        ids=["no-grant", "raises", "refused"],
    )
    def test_an_unusable_inventory_lists_no_tools(self, inventory):
        assert asyncio.run(ap.inventory_tools(self._ctx(inventory))) == {}

    def test_a_failed_read_still_switches_off_every_global_server(self, monkeypatch):
        from kiro_crew.apps import bridges

        monkeypatch.setattr(
            bridges, "_global_mcp_specs", lambda: {"stripe": {"command": "x", "args": []}}
        )
        tools = asyncio.run(
            ap.inventory_tools(self._ctx(self._Inventory(error=RuntimeError("down"))))
        )
        policy = build_policy({"extraMcpServers": []}, ambient=tools)
        for agent in (CHAT_AGENT, BG_AGENT):
            out = _apply_agent_mcp_policy({"name": agent, "tools": ["@stripe"]}, agent, policy)
            assert out["mcpServers"]["stripe"]["disabled"] is True, (
                f"{agent} kept ambient reach to an ungranted server after a "
                "discovery failure — the fail-open this guards"
            )
            assert "@stripe" not in out["tools"]

    def test_a_granted_global_server_is_mounted_not_switched_off(self, monkeypatch):
        from kiro_crew.apps import bridges

        monkeypatch.setattr(
            bridges, "_global_mcp_specs", lambda: {"stripe": {"command": "x", "args": []}}
        )
        policy = build_policy({"extraMcpServers": ["stripe"]})
        out = _apply_agent_mcp_policy({"name": CHAT_AGENT, "tools": []}, CHAT_AGENT, policy)
        assert out["mcpServers"]["stripe"]["command"] == "x"
        assert not out["mcpServers"]["stripe"].get("disabled")
        assert "@stripe" in out["tools"]
        bg = _apply_agent_mcp_policy({"name": BG_AGENT, "tools": []}, BG_AGENT, policy)
        assert bg["mcpServers"]["stripe"]["disabled"] is True


class _Refresh:
    """``ctx.refresh_agents`` answering *answer*, or raising *error*."""

    def __init__(self, answer: Any = None, error: Exception | None = None) -> None:
        self.calls = 0
        self._answer = answer
        self._error = error

    async def __call__(self) -> Any:
        self.calls += 1
        if self._error is not None:
            raise self._error
        return self._answer


def _answer(refreshed: tuple[str, ...] = (), declared: int = 2, refused: str = "") -> Any:
    return SimpleNamespace(refreshed=refreshed, declared=declared, refused=refused)


_BOTH = ("mochi/mochi", "mochi/mochi-bg")


class TestPolicyMaterializationFailsClosed:
    """`apply_policy` must not report success when the deny policy did not reach
    the agent configs.

    kiro-cli loads every globally configured MCP server into an agent regardless
    of that agent's own config, so until the policy is materialized the agent HAS
    ambient reach. Reporting the failure as a mere `logger.warning` lets the
    caller start the pet anyway.
    """

    @staticmethod
    def _ctx(refresh: Any, level: int = 28) -> Any:
        return SimpleNamespace(sdk_level=level, mcp_inventory=None, refresh_agents=refresh)

    def _apply(self, ctx: Any, tmp_path: Path, settings: dict | None = None) -> Any:
        return asyncio.run(ap.apply_policy(ctx, tmp_path, settings or {"extraMcpServers": []}))

    def test_a_full_rewrite_applies(self, tmp_path):
        refresh = _Refresh(_answer(_BOTH))
        policy = self._apply(self._ctx(refresh), tmp_path)
        assert refresh.calls == 1
        assert CHAT_AGENT in policy["agents"]

    def test_a_raising_refresh_is_not_swallowed(self, tmp_path):
        with pytest.raises(ap.PolicyNotMaterialized):
            self._apply(self._ctx(_Refresh(error=OSError("disk gone"))), tmp_path)

    def test_a_partial_refresh_is_a_failure(self, tmp_path):
        """The agent that got skipped is the one left holding ambient reach."""
        with pytest.raises(ap.PolicyNotMaterialized, match="1 of 2"):
            self._apply(self._ctx(_Refresh(_answer(("mochi/mochi",)))), tmp_path)

    @pytest.mark.parametrize("refused", ["not_enabled", "timed_out"])
    def test_a_refused_refresh_is_a_failure(self, tmp_path, refused):
        with pytest.raises(ap.PolicyNotMaterialized, match=refused):
            self._apply(self._ctx(_Refresh(_answer(refused=refused))), tmp_path)

    def test_no_declared_agents_is_not_a_failure(self, tmp_path):
        """No declared agent means no Mochi agent config exists for kiro-cli to
        load, so nothing holds ambient reach."""
        policy = self._apply(self._ctx(_Refresh(_answer(declared=0))), tmp_path)
        assert CHAT_AGENT in policy["agents"]

    def test_a_host_without_the_rewrite_is_a_failure(self, tmp_path):
        with pytest.raises(ap.PolicyNotMaterialized, match="cannot rewrite"):
            self._apply(SimpleNamespace(sdk_level=28, mcp_inventory=None), tmp_path)

    def test_a_host_below_level_28_is_a_failure(self, tmp_path):
        """A gateway below level 28 ignores ``neutralizeAmbient``, the deny."""
        refresh = _Refresh(_answer(_BOTH))
        with pytest.raises(ap.PolicyNotMaterialized, match="level 28"):
            self._apply(self._ctx(refresh, level=27), tmp_path)
        assert refresh.calls == 0

    def test_the_policy_still_lands_on_disk_when_materialization_fails(self, tmp_path):
        """The gateway's next write of the agents reads the file: that is the recovery."""
        from kiro_crew.apps import bridges

        with pytest.raises(ap.PolicyNotMaterialized):
            self._apply(
                self._ctx(_Refresh(error=OSError("disk gone"))),
                tmp_path,
                {"extraMcpServers": ["x"]},
            )
        written = tmp_path / bridges.AGENT_MCP_POLICY_FILE
        assert written.is_file()
        assert "x" in json.loads(written.read_text())["agents"][CHAT_AGENT]["servers"]


class TestStartupDefersTheRewrite:
    """``on_startup`` runs under the app's lifecycle lock, which the rewrite takes.

    So a changed policy is put in force by a rewrite that runs once the hook has
    returned, and no background agent starts on an agent config the policy has
    not reached.
    """

    @pytest.fixture(autouse=True)
    def _fresh(self):
        from mochi import hooks

        hooks.set_spawn_fn(None)
        hooks._runtime = None
        hooks._policy_refused = ""
        yield
        hooks._cancel_policy_refresh()
        hooks.set_spawn_fn(None)
        hooks._runtime = None
        hooks._policy_refused = ""

    class _Ctx:
        name = "mochi"
        events = None
        mcp_inventory = None

        def __init__(self, tmp_path: Path, refresh: Any, level: int = 28) -> None:
            self.data_dir = tmp_path
            self.sdk_level = level
            self.refresh_agents = refresh
            self.config: dict[str, Any] = {}
            self.degraded: list[str] = []
            self.health = SimpleNamespace(mark_degraded=self.degraded.append)
            self.skills_dir = tmp_path / "_skills"

    def test_a_start_rewrites_the_agents_after_the_hook_returns(self, tmp_path):
        from mochi import hooks

        refresh = _Refresh(_answer(_BOTH))

        async def _run() -> None:
            await hooks.on_startup(self._Ctx(tmp_path, refresh))
            assert hooks._policy_refresh is not None, "a start schedules a rewrite"
            await asyncio.wait_for(hooks._policy_refresh, 5)
            await hooks.on_shutdown(None)

        asyncio.run(_run())
        assert refresh.calls == 1
        assert hooks._policy_refused == ""
        assert (tmp_path / ap.POLICY_FILENAME).is_file()

    def test_an_unchanged_policy_is_rewritten_too(self, tmp_path):
        """The gateway's last write of the agents may predate the file or have failed
        (a hook retry writes none), so an unchanged file proves nothing."""
        from mochi import hooks

        write_policy(tmp_path, {"extraMcpServers": []}, {})
        refresh = _Refresh(_answer(_BOTH))

        async def _run() -> None:
            await hooks.on_startup(self._Ctx(tmp_path, refresh))
            await asyncio.wait_for(hooks._policy_refresh, 5)
            await hooks.on_shutdown(None)

        asyncio.run(_run())
        assert refresh.calls == 1

    class _Gated:
        """A rewrite that lands only once the test opens its gate."""

        def __init__(self) -> None:
            self.calls = 0
            self.gate: asyncio.Event | None = None

        async def __call__(self) -> Any:
            self.calls += 1
            assert self.gate is not None
            await self.gate.wait()
            return _answer(_BOTH)

    def test_a_spawn_waits_for_the_rewrite(self, tmp_path):
        from mochi import hooks

        rewrite = self._Gated()
        spawned: list[str] = []

        async def _spawn(prompt: str, agent: str) -> str:
            spawned.append(prompt)
            return "s1"

        async def _run() -> None:
            rewrite.gate = asyncio.Event()
            await hooks.on_startup(self._Ctx(tmp_path, rewrite))
            hooks.set_spawn_fn(_spawn)
            pending = asyncio.ensure_future(hooks._spawn_agent("probe-spawn"))
            for _ in range(5):
                await asyncio.sleep(0)
            assert not pending.done() and "probe-spawn" not in spawned, "spawned before the rewrite"
            rewrite.gate.set()
            await asyncio.wait_for(pending, 5)
            await hooks.on_shutdown(None)

        asyncio.run(_run())
        assert "probe-spawn" in spawned

    def test_a_rewrite_a_stop_cancelled_holds_background_work(self, tmp_path):
        from mochi import hooks

        rewrite = self._Gated()
        spawned: list[str] = []

        async def _spawn(prompt: str, agent: str) -> str:
            spawned.append(prompt)
            return "s1"

        async def _run() -> None:
            rewrite.gate = asyncio.Event()
            await hooks.on_startup(self._Ctx(tmp_path, rewrite))
            await hooks.on_shutdown(None)  # cancels the rewrite before it lands
            hooks.set_spawn_fn(_spawn)
            with pytest.raises(RuntimeError, match="not in force"):
                await hooks._spawn_agent("plan")

        asyncio.run(_run())
        assert spawned == []

    def test_a_failed_rewrite_holds_background_work(self, tmp_path, monkeypatch):
        from mochi import hooks

        logged: list[tuple[str, str]] = []
        monkeypatch.setattr(
            hooks.MochiRuntime, "_log_activity", lambda self, kind, text: logged.append((kind, text))
        )
        refresh = _Refresh(_answer(refused="timed_out"))
        ctx = self._Ctx(tmp_path, refresh)
        spawned: list[str] = []

        async def _spawn(prompt: str, agent: str) -> str:
            spawned.append(prompt)
            return "s1"

        async def _run() -> None:
            await hooks.on_startup(ctx)
            await asyncio.wait_for(hooks._policy_refresh, 5)
            hooks.set_spawn_fn(_spawn)
            with pytest.raises(RuntimeError, match="not in force"):
                await hooks._spawn_agent("plan")
            await hooks.on_shutdown(None)

        asyncio.run(_run())
        assert refresh.calls == 2, "a failed rewrite is tried once more"
        assert spawned == []
        assert ctx.degraded and "background work is held" in ctx.degraded[0]
        assert any(kind == "system" and "paused" in text for kind, text in logged), logged

    def test_a_settings_save_that_lands_releases_background_work(self, tmp_path):
        """And supersedes a start's rewrite still pending, whose later failure would
        otherwise hold work the save already released."""
        from mochi import hooks

        rewrite = self._Gated()

        async def _run() -> None:
            rewrite.gate = asyncio.Event()
            await hooks.on_startup(self._Ctx(tmp_path, rewrite))
            pending = hooks._policy_refresh
            hooks.note_policy_in_force()
            assert hooks._policy_refused == "" and hooks._policy_refresh is None
            assert pending is not None
            await asyncio.wait({pending}, timeout=5)
            assert pending.cancelled()
            await hooks.on_shutdown(None)

        asyncio.run(_run())

    def test_a_missing_enable_record_says_how_to_resume(self):
        from mochi import hooks

        assert "off and on" in hooks._held_notice("agent refresh refused: not_enabled")
        assert "restart" in hooks._held_notice("refreshed 1 of 2 agent config(s)")

    def test_a_host_below_level_28_starts_nothing(self, tmp_path):
        from mochi import hooks

        refresh = _Refresh(_answer(_BOTH))
        with pytest.raises(ap.PolicyNotMaterialized, match="level 28"):
            asyncio.run(hooks.on_startup(self._Ctx(tmp_path, refresh, level=27)))
        assert hooks._runtime is None
        assert refresh.calls == 0
