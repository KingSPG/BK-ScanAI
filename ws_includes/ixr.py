"""Workshop IXR XML-RPC Compatibility (`ws_includes/ixr.py`)."""
from typing import Any


class IXR_Server:
    def __init__(self, callbacks: dict[str, Any] | None = None) -> None:
        self.callbacks = callbacks or {}

    def serve(self, data: str = "") -> str:
        return '<?xml version="1.0"?><methodResponse><params><param><value><string>Workshop XML-RPC Ready</string></value></param></params></methodResponse>'
