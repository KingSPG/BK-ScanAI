"""
Workshop Trackback Endpoint (`ws_trackback.py`).
Python equivalent of WordPress `wp-trackback.php`.
"""

from typing import Any


def handle_trackback(method: str, query: dict[str, str], form: dict[str, Any]) -> tuple[int, str, str, dict[str, str]]:
    xml = '<?xml version="1.0" encoding="utf-8"?>\n<response>\n  <error>1</error>\n  <message>Trackbacks are disabled on this site.</message>\n</response>'
    return 200, "text/xml; charset=utf-8", xml, {}
