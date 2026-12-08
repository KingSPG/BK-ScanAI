"""Workshop Core Widgets (`ws_includes/widgets/core_widgets.py`)."""
from typing import Any


class WS_Widget:
    id_base = "ws_widget"
    name = "Widget"

    def __init__(self, id_base: str = "", name: str = "") -> None:
        if id_base:
            self.id_base = id_base
        if name:
            self.name = name

    def widget(self, args: dict[str, Any], instance: dict[str, Any]) -> str:
        return ""


WP_Widget = WS_Widget


class WS_Widget_Search(WS_Widget):
    id_base = "search"
    name = "Search"


class WS_Widget_Recent_Posts(WS_Widget):
    id_base = "recent-posts"
    name = "Recent Posts"


class WS_Widget_Categories(WS_Widget):
    id_base = "categories"
    name = "Categories"


class WS_Widget_Custom_HTML(WS_Widget):
    id_base = "custom_html"
    name = "Custom HTML"
