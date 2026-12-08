"""Workshop Theme Mods API (`ws_includes/theme.py`)."""
from typing import Any
from ws_includes.db import get_option, update_option


def get_theme_mod(name: str, default: Any = None) -> Any:
    mods = get_option("ws_theme_mods", {})
    if isinstance(mods, dict) and name in mods:
        return mods[name]
    return default


def set_theme_mod(name: str, value: Any) -> None:
    mods = get_option("ws_theme_mods", {})
    if not isinstance(mods, dict):
        mods = {}
    mods[name] = value
    update_option("ws_theme_mods", mods)
