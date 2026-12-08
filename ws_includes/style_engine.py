"""Workshop Block Style Engine (`ws_includes/style_engine.py`)."""
from typing import Any


def ws_style_engine_get_styles(styles: dict[str, Any]) -> dict[str, Any]:
    css_parts: list[str] = []
    color = styles.get("color") if isinstance(styles.get("color"), dict) else {}
    if color.get("text"):
        css_parts.append(f"color:{color['text']}")
    if color.get("background"):
        css_parts.append(f"background-color:{color['background']}")
    typo = styles.get("typography") if isinstance(styles.get("typography"), dict) else {}
    if typo.get("fontSize"):
        css_parts.append(f"font-size:{typo['fontSize']}")
    return {"css": ";".join(css_parts), "declarations": css_parts}
