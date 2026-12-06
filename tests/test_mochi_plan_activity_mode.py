"""The planning agent is told the activity mode the person chose in Settings.

The mochi-plan skill says the owner's activity mode "was injected into your
session context" and tells the planner to follow it. The mode (quiet, normal or
active) is stored in the settings, so the prompt the planner is spawned with has
to carry it.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from test_mochi_routes import _live_runtime

from mochi import hooks
from mochi.settings import MODES, save_settings

#: The whole instruction each mode gives the planner. Pinned on purpose: this text
#: is the behaviour contract, so the test must not read it back from hooks.py.
_WANTED = {
    "active": (
        "Owner likes an active pet. Move frequently, share observations, give tips and "
        "encouragement. Be chatty and playful."
    ),
    "normal": (
        "Balance activity and quiet. Move occasionally, notify for meaningful events only. "
        "Be helpful but not noisy."
    ),
    "quiet": (
        "Owner prefers minimal interruption. Move rarely, only notify for important events "
        "(meetings, battery). Stay calm and unobtrusive."
    ),
}


@pytest.fixture(autouse=True)
def _fresh_runtime():
    hooks._runtime = None
    yield
    hooks._runtime = None


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", sorted(_WANTED))
async def test_the_plan_prompt_carries_the_chosen_activity_mode(tmp_path: Path, mode: str) -> None:
    save_settings(tmp_path, {"mode": mode})
    async with _live_runtime(tmp_path) as runtime:
        prompt = runtime.plan_prompt()
        assert prompt.startswith(hooks.load_skill_line("mochi-plan"))
        assert prompt.endswith(f"\nActivity mode: {_WANTED[mode]}")


@pytest.mark.asyncio
async def test_with_no_saved_mode_the_plan_prompt_carries_the_quiet_default(
    tmp_path: Path,
) -> None:
    async with _live_runtime(tmp_path) as runtime:
        assert runtime.plan_prompt().endswith(f"\nActivity mode: {_WANTED['quiet']}")


@pytest.mark.asyncio
async def test_a_mode_changed_after_start_reaches_the_next_plan_prompt(tmp_path: Path) -> None:
    save_settings(tmp_path, {"mode": "quiet"})
    async with _live_runtime(tmp_path) as runtime:
        assert runtime.plan_prompt().endswith(f"\nActivity mode: {_WANTED['quiet']}")
        save_settings(tmp_path, {"mode": "active"})
        prompt = runtime.plan_prompt()
        assert prompt.endswith(f"\nActivity mode: {_WANTED['active']}")
        assert _WANTED["quiet"] not in prompt


def test_every_saved_mode_has_an_instruction() -> None:
    # A mode added to settings without a line here would make plan_prompt raise.
    assert set(hooks._MODE_INSTRUCTIONS) == set(MODES) == set(_WANTED)


def test_the_instructions_match_the_settings_page() -> None:
    # The page's planningInstructionForMode gives each mode the same line; normal
    # is its default branch.
    config_ts = Path(hooks.__file__).parent / "ui" / "src" / "shared" / "config.ts"
    source = " ".join(config_ts.read_text(encoding="utf-8").split())
    for mode in MODES:
        branch = "default:" if mode == "normal" else f"case '{mode}':"
        assert f"{branch} return '{hooks._MODE_INSTRUCTIONS[mode]}'" in source, mode
