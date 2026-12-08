"""Workshop Post CRUD Helpers (`ws_includes/post.py`)."""
from typing import Any, Optional
import ws_config
from ws_includes.db import wsdb
from ws_includes.formatting import now_iso, slugify
from ws_includes.query import WS_Query, get_post_by_id


def get_post(post_id: int) -> Optional[dict[str, Any]]:
    return get_post_by_id(int(post_id)) if post_id else None


def get_posts(args: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    args = args or {}
    q = WS_Query(
        post_type=str(args.get("post_type", "post")),
        post_status=str(args.get("post_status", "publish")),
        posts_per_page=int(args.get("numberposts", args.get("posts_per_page", 5)) or 5),
        paged=int(args.get("paged", 1) or 1),
        search=str(args.get("s", "")),
    )
    return q.posts


def ws_insert_post(postarr: dict[str, Any]) -> int:
    p = ws_config.WS_TABLE_PREFIX
    title = str(postarr.get("post_title") or "Untitled").strip()
    content = str(postarr.get("post_content") or "")
    excerpt = str(postarr.get("post_excerpt") or "")
    status = str(postarr.get("post_status") or "draft")
    ptype = str(postarr.get("post_type") or "post")
    author = int(postarr.get("post_author") or 1)
    slug = slugify(str(postarr.get("post_name") or title))
    now = now_iso()
    pid = postarr.get("ID")
    if pid and str(pid).isdigit():
        wsdb.execute(
            f"UPDATE {p}posts SET post_title=?, post_content=?, post_excerpt=?, post_status=?, post_name=?, post_modified=?, post_modified_gmt=? WHERE ID=?",
            (title, content, excerpt, status, slug, now, now, int(pid)),
        )
        return int(pid)
    return wsdb.execute(
        f"""
        INSERT INTO {p}posts (
            post_author, post_date, post_date_gmt, post_content, post_title,
            post_excerpt, post_status, post_name, post_modified, post_modified_gmt, post_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (author, now, now, content, title, excerpt, status, slug, now, now, ptype),
    )


def ws_delete_post(post_id: int, force_delete: bool = False) -> bool:
    p = ws_config.WS_TABLE_PREFIX
    if force_delete:
        wsdb.execute(f"DELETE FROM {p}posts WHERE ID = ?", (int(post_id),))
    else:
        wsdb.execute(f"UPDATE {p}posts SET post_status = 'trash' WHERE ID = ?", (int(post_id),))
    return True
