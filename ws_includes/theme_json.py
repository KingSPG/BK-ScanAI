"""Workshop Theme JSON Resolver (`ws_includes/theme_json.py`)."""
import json
from pathlib import Path
from typing import Any


class WS_Theme_JSON:
    def __init__(self, data: dict[str, Any] | str | Path | None = None) -> None:
        if isinstance(data, Path) and data.is_file():
            try:
                self.data = json.loads(data.read_text(encoding="utf-8"))
            except Exception:
                self.data = {}
        elif isinstance(data, dict):
            self.data = dict(data)
        else:
            self.data = {}

    def get_settings(self) -> dict[str, Any]:
        return dict(self.data.get("settings") or {})

    def get_styles(self) -> dict[str, Any]:
        return dict(self.data.get("styles") or {})


WP_Theme_JSON = WS_Theme_JSON
