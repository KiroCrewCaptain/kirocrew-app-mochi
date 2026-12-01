"""Mochi's MCP reach policy — what its agents may and may not call.

kiro-cli loads every server in the GLOBAL ``~/.kiro/settings/mcp.json`` into an
agent regardless of that agent's own config; there is no "off" switch. The only
way to keep a server out of an agent's reach is to re-declare it in the agent's
own ``mcpServers`` switched off. The original standalone Mochi did exactly this
with hand-maintained tool lists per server.

This module writes ``agent_mcp_policy.json`` in the app's data dir, which the
gateway applies every time it writes the app's agents (enable, boot, update, and
``ctx.refresh_agents``):

* ``mochi.extraMcpServers`` (what the user turned on in Settings -> MCP) becomes
  the GRANT list, with per-server ``autoApprove`` / ``disabledTools`` and
  per-agent scoping (``chat`` -> the foreground agent, ``bg`` -> the background
  one).
* every agent entry carries ``neutralizeAmbient: true`` (App Kit level 28): the
  gateway switches off EVERY server of the global MCP config the entry does not
  grant, read when it writes the agent, so a server the user adds later is
  denied at the next write without this app enumerating anything.
* every other server of the operator's inventory (``ctx.mcp_inventory``, server
  and tool names only) is also listed under ``neutralize`` with its known tool
  names, so a denied server has each tool disabled too, the original's defense
  in depth for a kiro-cli that predates the server-level switch.

**Fail-closed on unknown servers and tools.** The deny side never depends on the
inventory: ``neutralizeAmbient`` covers every global server whether or not it
was ever probed, and the gateway refuses to write an agent at all when it cannot
read the global config under that key (it keeps the spec it wrote last). An
inventory that cannot be read only drops the per-tool lists. A gateway below
level 28 ignores the key, so :func:`apply_policy` refuses there.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from . import _host
from .soul_loader import rendered_bg_prompt_path, rendered_prompt_path
from ._host import sdk

atomic_write = sdk("atomic_write")

logger = logging.getLogger(__name__)

#: Filename the framework reads from the app's data dir. Must match
#: ``kiro_crew.apps.bridges.AGENT_MCP_POLICY_FILE``.
POLICY_FILENAME = "agent_mcp_policy.json"

#: The two agents this app ships. ``chat`` / ``bg`` are the audience labels the
#: user-facing settings use; these are the real agent names they map to.
CHAT_AGENT = "mochi"
BG_AGENT = "mochi-bg"
_AUDIENCE_TO_AGENT = {"chat": CHAT_AGENT, "bg": BG_AGENT}

#: Never neutralize the app's own server: it is the pet's whole reason to exist,
#: and it is declared by the manifest rather than by the user.
_OWN_SERVER_PREFIX = "mochi"

#: Built-in grants that do NOT depend on the user's Settings -> MCP choices.
#: The foreground pet's own prompt tells it to ``spawn_run`` for heavy work,
#: ``learn_add`` on a correction, and ``cron_add`` for recurring jobs — all of
#: which live in ``kirocrew-core`` / ``kirocrew-cron``. Leaving those to the
#: fail-closed neutralize pass stranded every spawn/learn/cron instruction the
#: chat prompt makes, so the foreground agent is granted both here.
#:
#: ONLY the foreground agent. ``mochi-bg`` runs unattended and ``web_fetch``es
#: watch targets, so it reads untrusted content. The platform lets a subagent
#: spawn its own subagents (``subagent.py`` module docstring), and no gateway
#: check refuses a subagent-originated spawn, so the denial lives on this agent.
#: Two layers hold it. Left ungranted, core and cron fall to the neutralize pass
#: below, which disables each at the server level for bg. And the
#: ``managedToolPolicy.exclude`` list in ``mochi-bg.json`` makes the managed
#: server hide and refuse ``spawn_run``, ``task_run``, ``cron_add``,
#: ``cron_update``, ``cron_remove`` and ``cron_remove_all`` whatever the grants;
#: that list is what makes its prompt's "you cannot spawn other agents" true. Granting core would still expose core's other tools (such
#: as ``learn_add``) to that untrusted-content path. So bg gets neither core nor
#: cron.
#: A user grant for the same server in Settings still wins (see the merge in
#: :func:`build_policy`), so this only sets the floor, never overrides intent.
_BUILTIN_GRANTS: dict[str, list[str]] = {
    CHAT_AGENT: ["kirocrew-core", "kirocrew-cron"],
}


def policy_path(data_dir: Path) -> Path:
    return data_dir / POLICY_FILENAME


def _normalise_entries(raw: Any) -> list[dict[str, Any]]:
    """Accept both wire shapes for ``extraMcpServers``.

    Older settings stored plain strings ("just enable this server"); the current
    UI stores objects with per-server policy. Both must keep working — a user's
    stored settings are not migrated on read.
    """
    out: list[dict[str, Any]] = []
    if not isinstance(raw, list):
        return out
    for item in raw:
        if isinstance(item, str) and item:
            out.append({"name": item})
        elif isinstance(item, dict) and isinstance(item.get("name"), str):
            out.append(item)
    return out


async def inventory_tools(ctx: Any) -> dict[str, list[str]]:
    """Server name -> known tool names, from the operator's MCP inventory.

    ``ctx.mcp_inventory`` (App Kit level 25, ``permissions.mcpInventory``): the
    server names and the tool names the gateway's probe cache holds, never a
    server's command or environment. Best effort, and that is not a fail-open:
    the deny side is ``neutralizeAmbient``, which the gateway applies to every
    global server whatever this read answers, so an inventory that is refused or
    unreadable only drops the per-tool lists.
    """
    inventory = _host.mcp_inventory(ctx)
    if inventory is None:
        return {}
    try:
        answer = await inventory.servers()
    except Exception as exc:  # noqa: BLE001 - the per-tool lists are an enrichment
        logger.warning("Mochi policy: MCP inventory unavailable: %s", type(exc).__name__)
        return {}
    if getattr(answer, "refused", ""):
        logger.warning("Mochi policy: MCP inventory refused: %s", answer.refused)
        return {}
    tools: dict[str, list[str]] = {}
    for server in getattr(answer, "servers", ()) or ():
        name = getattr(server, "name", None)
        if isinstance(name, str) and name:
            tools[name] = [t for t in getattr(server, "tools", ()) or () if isinstance(t, str)]
    return tools


def build_policy(
    settings: dict[str, Any],
    data_dir: Path | None = None,
    ambient: Mapping[str, list[str]] | None = None,
) -> dict[str, Any]:
    """Compute the policy document from Mochi's settings and the MCP inventory.

    *ambient* is :func:`inventory_tools`' answer, server name -> known tool names;
    ``None`` lists no server under ``neutralize``, and every agent entry still
    carries ``neutralizeAmbient``, which is the deny.

    When *data_dir* is given, each agent also gets its system prompt pinned to the
    rendered prompt file in that directory. The prompt is GENERATED (it carries the
    user's pet name and the persona of the chosen appearance), so the path can only
    be stated at runtime — the packaged agent template cannot name it.
    """
    entries = _normalise_entries(settings.get("extraMcpServers"))
    ambient = dict(ambient or {})

    granted: dict[str, dict[str, dict[str, Any]]] = {CHAT_AGENT: {}, BG_AGENT: {}}
    for entry in entries:
        name = entry["name"]
        audiences = entry.get("agents") or ["chat"]
        spec = {
            "autoApprove": list(entry.get("autoApprove") or []),
            "disabledTools": list(entry.get("disabledTools") or []),
        }
        for audience in audiences:
            agent = _AUDIENCE_TO_AGENT.get(str(audience))
            if agent is not None:
                granted[agent][name] = dict(spec)

    # Built-in grants (core/cron) come AFTER the user's entries so a user grant
    # for the same server keeps its own autoApprove/disabledTools — setdefault
    # never overwrites an explicit choice, it only fills the floor.
    #
    # `mountOnly` marks these built-in grants so the bridge mounts the server
    # (the tool becomes visible rather than stranded) but does NOT add it to
    # `allowedTools`. allowedTools is kiro-cli's auto-approve list, the one path
    # that never reaches hooks.on_tool_call — writing spawn_run/cron_add there
    # would let prompt-injected content (the pet web_fetches watch targets)
    # silently spawn agents or install recurring commands on a host with no
    # governance ceiling. Left off allowedTools, every call routes through the
    # approval gate, where the user's tool-trust settings decide auto-approve vs
    # prompt — so trust is a user choice, not a hardcoded default. A user's own
    # Settings grant for the same server (no mountOnly) still auto-approves as
    # before, since setdefault below does not overwrite it.
    for agent, builtin_names in _BUILTIN_GRANTS.items():
        for name in builtin_names:
            granted[agent].setdefault(
                name, {"autoApprove": [], "disabledTools": [], "mountOnly": True}
            )

    agents: dict[str, dict[str, Any]] = {}
    for agent, servers in granted.items():
        neutralize: dict[str, list[str]] = {}
        for name, tools in ambient.items():
            if name in servers:
                continue
            if name == _OWN_SERVER_PREFIX or name.startswith(_OWN_SERVER_PREFIX + ":"):
                continue
            # Every ungranted inventory server, including one whose tools have
            # not been probed yet (empty list): the bridge writes ``disabled:
            # true`` at the SERVER level, so an empty tool list still fully
            # denies it, and a listed tool is disabled as well.
            neutralize[name] = list(tools)
        agents[agent] = {
            "servers": servers,
            "neutralize": neutralize,
            # The deny that needs no inventory: the gateway switches off every
            # server of the global MCP config this entry does not grant, read
            # each time it writes the agent (App Kit level 28).
            "neutralizeAmbient": True,
        }

    if data_dir is not None:
        # Per-agent, NOT one shared document. The background agent is a spawned
        # subagent with a different tool set and a different output contract;
        # pointing it at the chat prompt told it to spawn subagents, save
        # lessons, and reply in plain text — none of which it can do.
        prompts = {
            CHAT_AGENT: rendered_prompt_path(data_dir),
            BG_AGENT: rendered_bg_prompt_path(data_dir),
        }
        for agent in agents:
            path = prompts.get(agent)
            if path is not None:
                agents[agent]["prompt"] = f"file://{path}"

    return {"version": 1, "agents": agents}


def write_policy(
    data_dir: Path,
    settings: dict[str, Any],
    ambient: Mapping[str, list[str]] | None = None,
) -> tuple[dict[str, Any], bool]:
    """Persist the policy where the gateway's agent writer reads it.

    Returns the policy and whether the file changed: an unchanged file is the one
    the gateway's last write of the agents already applied. Blocking file I/O.
    """
    policy = build_policy(settings, data_dir, ambient)
    body = json.dumps(policy, indent=2) + "\n"
    path = policy_path(data_dir)
    try:
        changed = path.read_text(encoding="utf-8") != body
    except (OSError, UnicodeDecodeError):
        changed = True
    if changed:
        atomic_write(path, body)
    return policy, changed


async def write_policy_async(
    ctx: Any, data_dir: Path, settings: dict[str, Any]
) -> tuple[dict[str, Any], bool]:
    """:func:`write_policy` with the inventory's tool lists, the write off the loop."""
    ambient = await inventory_tools(ctx)
    return await asyncio.to_thread(write_policy, data_dir, settings, ambient)


class PolicyNotMaterialized(RuntimeError):
    """The deny policy was written but did NOT reach the agent configs.

    A distinct type because the caller must treat it as fail-closed rather than as
    a warning: kiro-cli loads every server in the global MCP config into an agent
    regardless of that agent's own config, so until the policy is materialized the
    agent HAS ambient reach to every ungranted server. On a first enable there is
    no earlier materialization to fall back on, so starting anyway is exactly the
    access this whole module exists to remove.
    """


async def refresh_agents(ctx: Any) -> None:
    """Have the gateway rewrite this app's agents now, or raise.

    ``ctx.refresh_agents`` (App Kit level 22): the gateway rewrites only the agents
    this app's manifest declares, while the owner's enable stands, under the app's
    lifecycle lock. Raises :class:`PolicyNotMaterialized` when the host has no such
    seam or is below the level that applies ``neutralizeAmbient``, when the
    rewrite is refused (``not_enabled``, ``timed_out``) or raises, and when it
    rewrote fewer agents than the manifest declares: the agent that got skipped is
    the one left holding ambient reach. Not raised when the manifest declares no
    agent: then no Mochi agent config exists for kiro-cli to load.

    The answer from the app's own enable or disable hook is ``timed_out``: the
    lock is not re-entrant, so a hook defers this until it has returned.
    """
    if _host.sdk_level(ctx) < _host.HOST_SDK_LEVEL:
        raise PolicyNotMaterialized(
            f"this Kiro Crew is below App Kit level {_host.HOST_SDK_LEVEL}, which applies "
            "neutralizeAmbient, so the deny policy cannot be put in force"
        )
    refresh = getattr(ctx, "refresh_agents", None)
    if not callable(refresh):
        raise PolicyNotMaterialized("this Kiro Crew cannot rewrite the app's agents")
    try:
        result = await refresh()
    except Exception as exc:
        raise PolicyNotMaterialized(f"agent refresh raised: {exc}") from exc
    refused = getattr(result, "refused", "")
    if refused:
        raise PolicyNotMaterialized(f"agent refresh refused: {refused}")
    declared = getattr(result, "declared", 0)
    refreshed = tuple(getattr(result, "refreshed", ()) or ())
    if not declared:
        logger.warning("Mochi policy: no registered agent configs to apply it to")
        return
    if len(refreshed) < declared:
        # A PARTIAL refresh is the dangerous one: the agent that got skipped is
        # the one left holding ambient reach.
        raise PolicyNotMaterialized(
            f"refreshed {len(refreshed)} of {declared} agent config(s)"
        )
    logger.info("Mochi MCP policy applied to %d agent config(s)", len(refreshed))


async def apply_policy(ctx: Any, data_dir: Path, settings: dict[str, Any]) -> dict[str, Any]:
    """Write the policy AND have the gateway re-materialize the app's agents.

    The policy is written to disk first, unconditionally: it is what the gateway's
    next write of the agents picks up, so persisting it is useful even when this
    materialization fails. Raises :class:`PolicyNotMaterialized` as
    :func:`refresh_agents` does. Not for the app's own enable hook, which defers
    the refresh (``hooks.on_startup``).
    """
    policy, _changed = await write_policy_async(ctx, data_dir, settings)
    await refresh_agents(ctx)
    return policy
