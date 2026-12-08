"""
Workshop Core REST API (`ws_includes/rest_api.py`).
Supports `/ws-json/ws/v2/*` and `/wp-json/wp/v2/*` endpoints.
"""

from __future__ import annotations

from typing import Any, Optional

import ws_config
from ws_includes.auth import current_user_can
from ws_includes.db import get_option, update_option, wsdb
from ws_includes.formatting import now_iso, slugify
from ws_includes.query import WS_Query, get_post_by_id, get_terms


def _serialize_post(post: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": post["ID"],
        "date": post["post_date"],
        "slug": post["post_name"],
        "status": post["post_status"],
        "type": post["post_type"],
        "link": post["permalink"],
        "title": {"rendered": post["post_title"]},
        "content": {"rendered": post.get("content_rendered", post.get("post_content", ""))},
        "excerpt": {"rendered": post.get("excerpt_rendered", post.get("post_excerpt", ""))},
        "author": post["post_author"],
    }


def handle_rest_request(
    method: str,
    path: str,
    query: dict[str, str],
    body: dict[str, Any],
    current_user: Optional[dict[str, Any]],
) -> tuple[int, Any]:
    norm = path.rstrip("/")
    if norm.startswith("/wp-json"):
        norm = "/ws-json" + norm[len("/wp-json"):]
    norm = norm.replace("/wp/v2", "/ws/v2")

    if norm == "/ws-json" or norm == "/ws-json/":
        return 200, {
            "name": str(get_option("blogname", "BK ScanAI")),
            "description": str(get_option("blogdescription", "")),
            "url": str(get_option("siteurl", "http://localhost:3000")),
            "namespaces": ["ws/v2", "wp/v2", "bk-scanai/v1", "app/v1"],
            "routes": {
                "/ws/v2/posts": {"methods": ["GET", "POST"]},
                "/ws/v2/pages": {"methods": ["GET", "POST"]},
                "/ws/v2/categories": {"methods": ["GET"]},
                "/ws/v2/tags": {"methods": ["GET"]},
                "/ws/v2/users": {"methods": ["GET"]},
                "/ws/v2/settings": {"methods": ["GET", "POST"]},
            },
        }

    p = ws_config.WS_TABLE_PREFIX

    if norm in ("/ws-json/ws/v2/posts", "/ws-json/ws/v2/pages"):
        ptype = "page" if norm.endswith("/pages") else "post"
        if method == "GET":
            per_page = int(query.get("per_page", "10") or 10)
            paged = int(query.get("page", "1") or 1)
            q = WS_Query(post_type=ptype, post_status="publish", posts_per_page=per_page, paged=paged, search=query.get("search", ""))
            return 200, [_serialize_post(po) for po in q.posts]
        if method == "POST":
            if not current_user_can(current_user, "publish_posts"):
                return 401, {"code": "rest_forbidden", "message": "Authentication required to create content."}
            title = str(body.get("title") or "Untitled").strip()
            content = str(body.get("content") or "")
            status = str(body.get("status") or "draft")
            now = now_iso()
            pid = wsdb.execute(
                f"""
                INSERT INTO {p}posts (
                    post_author, post_date, post_date_gmt, post_content, post_title,
                    post_excerpt, post_status, post_name, post_modified, post_modified_gmt, post_type
                ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?)
                """,
                (current_user["ID"], now, now, content, title, status, slugify(title), now, now, ptype),
            )
            created = get_post_by_id(pid)
            return 201, _serialize_post(created) if created else {"id": pid}

    if norm.startswith("/ws-json/ws/v2/posts/") or norm.startswith("/ws-json/ws/v2/pages/"):
        tail = norm.rsplit("/", 1)[-1]
        if tail.isdigit():
            post = get_post_by_id(int(tail))
            if not post:
                return 404, {"code": "rest_post_invalid_id", "message": "Invalid post ID."}
            if method == "GET":
                return 200, _serialize_post(post)

    if norm == "/ws-json/ws/v2/categories":
        return 200, get_terms("category")

    if norm == "/ws-json/ws/v2/tags":
        return 200, get_terms("post_tag")

    if norm == "/ws-json/ws/v2/users":
        if not current_user_can(current_user, "list_users") and not current_user_can(current_user, "manage_options"):
            rows = wsdb.query(f"SELECT ID, user_nicename, display_name FROM {p}users")
        else:
            rows = wsdb.query(f"SELECT ID, user_login, user_nicename, user_email, display_name, user_role FROM {p}users")
        return 200, rows

    if norm == "/ws-json/ws/v2/settings":
        if not current_user_can(current_user, "manage_options"):
            return 401, {"code": "rest_forbidden", "message": "Administrator privileges required."}
        if method == "POST":
            for k in ("blogname", "blogdescription", "posts_per_page", "permalink_structure"):
                if k in body:
                    update_option(k, body[k])
        return 200, {
            "title": get_option("blogname", "BK ScanAI"),
            "description": get_option("blogdescription", ""),
            "posts_per_page": int(get_option("posts_per_page", "6") or 6),
        }

    return 404, {"code": "rest_no_route", "message": f"No route found matching {path}."}
