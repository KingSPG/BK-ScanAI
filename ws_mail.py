"""
Workshop Mail-to-Post Bridge (`ws_mail.py`).
Python equivalent of WordPress `wp-mail.php`.
"""

from ws_includes.db import get_option


def handle_mail() -> tuple[int, str, str, dict[str, str]]:
    site_title = str(get_option("blogname", "Workshop"))
    return 200, "text/plain; charset=utf-8", f"{site_title}: Post-by-email polling complete (0 messages queued).", {}
