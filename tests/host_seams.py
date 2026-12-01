"""The host seams a stand-in app context carries, as the gateway's ``AppContext`` does.

``hooks.on_startup`` needs App Kit level 28 (``ctx.sdk_level``), and it has the
gateway rewrite the app's agents once it returns when the MCP reach policy
changed (``ctx.refresh_agents``). A suite that drives the hooks with a minimal
stand-in context mixes this in, so the runtime starts as it does on a gateway
that rewrote both agents.
"""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace
from typing import Any


class HostSeams:
    """``sdk_level``, ``refresh_agents``, ``skills_dir`` and ``mcp_inventory``."""

    sdk_level = 28
    mcp_inventory: Any = None
    data_dir: Any

    async def refresh_agents(self) -> Any:
        self.refreshes = getattr(self, "refreshes", 0) + 1
        return SimpleNamespace(refreshed=("mochi/mochi", "mochi/mochi-bg"), declared=2, refused="")

    @property
    def skills_dir(self) -> Path:
        return Path(self.data_dir) / "_skills"
