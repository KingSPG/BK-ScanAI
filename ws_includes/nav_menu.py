"""Workshop Navigation Menu Helpers (`ws_includes/nav_menu.py`)."""
from typing import Any
from ws_includes.db import get_option
from ws_includes.formatting import esc_html, esc_url


def wp_get_nav_menu_items(menu: Any = None) -> list[dict[str, Any]]:
    saved = get_option("ws_nav_menus", {})
    if isinstance(saved, dict) and isinstance(saved.get("primary"), list):
        return saved["primary"]
    return [{"title": "Home", "url": "/"}]


def wp_nav_menu(args: dict[str, Any] | None = None) -> str:
    items = wp_get_nav_menu_items()
    links = "".join(f'<li><a href="{esc_url(i.get("url", "/"))}">{esc_html(i.get("title", "Link"))}</a></li>' for i in items)
    return f'<nav class="ws-nav-menu"><ul>{links}</ul></nav>'
