"""Workshop Media Helpers (`ws_includes/media.py`)."""
from typing import Any
from ws_includes.formatting import esc_url
from ws_includes.query import get_featured_image_url


def get_the_post_thumbnail(post_id: int = 0, size: str = "post-thumbnail", attr: dict[str, Any] | None = None) -> str:
    url = get_featured_image_url(int(post_id)) if post_id else ""
    if not url:
        return ""
    return f'<img src="{esc_url(url)}" alt="" loading="lazy" />'
