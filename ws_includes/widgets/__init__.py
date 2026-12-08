"""Workshop Widgets Registry (`ws_includes/widgets/__init__.py`)."""
from typing import Any

_registered_widgets: dict[str, Any] = {}


def register_widget(widget_class: Any) -> None:
    name = getattr(widget_class, "id_base", None) or getattr(widget_class, "__name__", str(widget_class))
    _registered_widgets[name] = widget_class


def unregister_widget(widget_class: Any) -> None:
    name = getattr(widget_class, "id_base", None) or getattr(widget_class, "__name__", str(widget_class))
    _registered_widgets.pop(name, None)
