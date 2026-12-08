"""Workshop Feed Parser Wrapper (`ws_includes/simplepie.py`)."""
from typing import Any


class SimplePie:
    def __init__(self) -> None:
        self.feed_url = ""
        self.items: list[dict[str, Any]] = []

    def set_feed_url(self, url: str) -> None:
        self.feed_url = url

    def init(self) -> bool:
        return True

    def get_items(self) -> list[dict[str, Any]]:
        return self.items
