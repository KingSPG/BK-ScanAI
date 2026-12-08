"""Workshop Post Template Loop Tags (`ws_includes/post_template.py`)."""
from typing import Any, Optional
from ws_includes.formatting import format_date
from ws_includes.query import get_post_by_id

_current_loop_post: Optional[dict[str, Any]] = None


def _resolve_post(post: Any = None) -> Optional[dict[str, Any]]:
    if isinstance(post, dict):
        return post
    if isinstance(post, int):
        return get_post_by_id(post)
    return _current_loop_post


def get_the_ID() -> int:
    p = _resolve_post()
    return int(p.get("ID") or 0) if p else 0


def get_the_title(post: Any = None) -> str:
    p = _resolve_post(post)
    return str(p.get("post_title") or "") if p else ""


def get_the_content(post: Any = None) -> str:
    p = _resolve_post(post)
    return str(p.get("content_rendered") or p.get("post_content") or "") if p else ""


def get_the_excerpt(post: Any = None) -> str:
    p = _resolve_post(post)
    return str(p.get("excerpt_rendered") or p.get("post_excerpt") or "") if p else ""


def get_the_date(fmt: str = "%B %d, %Y", post: Any = None) -> str:
    p = _resolve_post(post)
    return format_date(str(p.get("post_date") or ""), fmt) if p else ""
