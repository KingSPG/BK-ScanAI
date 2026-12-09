"""
Workshop Frontend Entry (`ws_index.py`).
Python equivalent of WordPress root `index.php`.
"""

from typing import Any, Optional

from ws_blog_header import ws_main


def render_index(
    path: str,
    query: dict[str, str],
    current_user: Optional[dict[str, Any]] = None,
) -> tuple[int, str, str, dict[str, str]]:
    """Render a Workshop frontend request via ws_blog_header."""
    return ws_main(path, query, current_user=current_user, use_themes=True)
