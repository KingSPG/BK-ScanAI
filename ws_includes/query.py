"""
Workshop Query & Post/Term Data Access Layer (`ws_includes/query.py`).
Python equivalent of WordPress `WP_Query` and core post/term helpers.
"""

from __future__ import annotations

import math
from typing import Any, Optional

import ws_config
from ws_includes.db import get_option, get_post_meta, wsdb
from ws_includes.formatting import make_excerpt, now_iso, slugify
from ws_includes.hooks import apply_filters, do_shortcode


def get_permalink(post: dict[str, Any] | int) -> str:
    if isinstance(post, int):
        row = get_post_by_id(post)
        if not row:
            return f"/?p={post}"
        post = row
    pid = post.get("ID") or 0
    slug = post.get("post_name") or f"post-{pid}"
    struct = str(get_option("permalink_structure", "/%postname%/") or "/%postname%/")
    if struct == "/?p=%post_id%":
        return f"/?p={pid}"
    if "%year%" in struct and post.get("post_date"):
        dt = str(post["post_date"])
        yr = dt[:4] or "2026"
        mo = dt[5:7] or "01"
        return f"/{yr}/{mo}/{slug}/"
    return f"/{slug}/"


def get_featured_image_url(post_id: int) -> str:
    thumb_id = get_post_meta(post_id, "_thumbnail_id", "")
    if thumb_id and str(thumb_id).isdigit():
        p = ws_config.WS_TABLE_PREFIX
        att = wsdb.get_row(f"SELECT guid FROM {p}posts WHERE ID = ? AND post_type = 'attachment'", (int(thumb_id),))
        if att and att.get("guid"):
            return str(att["guid"])
    return ""


def get_terms(taxonomy: str = "category") -> list[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    try:
        return wsdb.query(
            f"""
            SELECT t.term_id, t.name, t.slug, t.term_group,
                   tt.term_taxonomy_id, tt.taxonomy, tt.description, tt.parent, tt.count
            FROM {p}terms t
            JOIN {p}term_taxonomy tt ON t.term_id = tt.term_id
            WHERE tt.taxonomy = ?
            ORDER BY t.name ASC
            """,
            (taxonomy,),
        )
    except Exception:
        return []


def create_or_get_term(
    name: str,
    taxonomy: str = "category",
    slug: str = "",
    description: str = "",
    parent: int = 0,
) -> dict[str, Any]:
    p = ws_config.WS_TABLE_PREFIX
    clean_name = str(name or "").strip() or "Uncategorized"
    clean_slug = slugify(slug or clean_name)

    existing = wsdb.get_row(
        f"""
        SELECT t.term_id, t.name, t.slug, tt.term_taxonomy_id, tt.taxonomy, tt.description, tt.parent, tt.count
        FROM {p}terms t
        JOIN {p}term_taxonomy tt ON t.term_id = tt.term_id
        WHERE (LOWER(t.slug) = LOWER(?) OR LOWER(t.name) = LOWER(?)) AND tt.taxonomy = ?
        LIMIT 1
        """,
        (clean_slug, clean_name, taxonomy),
    )
    if existing:
        return existing

    term_row = wsdb.get_row(f"SELECT term_id FROM {p}terms WHERE LOWER(slug) = LOWER(?) LIMIT 1", (clean_slug,))
    if term_row:
        term_id = int(term_row["term_id"])
    else:
        term_id = wsdb.execute(
            f"INSERT INTO {p}terms (name, slug, term_group) VALUES (?, ?, 0)",
            (clean_name, clean_slug),
        )
    tt_id = wsdb.execute(
        f"INSERT INTO {p}term_taxonomy (term_id, taxonomy, description, parent, count) VALUES (?, ?, ?, ?, 0)",
        (term_id, taxonomy, description, parent),
    )
    return {
        "term_id": term_id,
        "term_taxonomy_id": tt_id,
        "name": clean_name,
        "slug": clean_slug,
        "taxonomy": taxonomy,
        "description": description,
        "parent": parent,
        "count": 0,
    }


def get_post_terms(post_id: int, taxonomy: str = "category") -> list[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    try:
        return wsdb.query(
            f"""
            SELECT t.term_id, t.name, t.slug, tt.term_taxonomy_id, tt.taxonomy
            FROM {p}term_relationships tr
            JOIN {p}term_taxonomy tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
            JOIN {p}terms t ON tt.term_id = t.term_id
            WHERE tr.object_id = ? AND tt.taxonomy = ?
            ORDER BY t.name ASC
            """,
            (post_id, taxonomy),
        )
    except Exception:
        return []


def set_post_terms(post_id: int, term_ids: list[int], taxonomy: str = "category") -> None:
    p = ws_config.WS_TABLE_PREFIX
    existing_tts = wsdb.query(
        f"SELECT term_taxonomy_id FROM {p}term_taxonomy WHERE taxonomy = ?",
        (taxonomy,),
    )
    tt_set = [int(r["term_taxonomy_id"]) for r in existing_tts]
    if tt_set:
        placeholders = ",".join("?" for _ in tt_set)
        wsdb.execute(
            f"DELETE FROM {p}term_relationships WHERE object_id = ? AND term_taxonomy_id IN ({placeholders})",
            (post_id, *tt_set),
        )
    for tid in term_ids:
        tt_row = wsdb.get_row(
            f"SELECT term_taxonomy_id FROM {p}term_taxonomy WHERE term_id = ? AND taxonomy = ? LIMIT 1",
            (int(tid), taxonomy),
        )
        if tt_row:
            wsdb.execute(
                f"INSERT OR IGNORE INTO {p}term_relationships (object_id, term_taxonomy_id, term_order) VALUES (?, ?, 0)",
                (post_id, int(tt_row["term_taxonomy_id"])),
            )
    recount_terms(taxonomy)


def recount_terms(taxonomy: str = "category") -> None:
    p = ws_config.WS_TABLE_PREFIX
    rows = wsdb.query(f"SELECT term_taxonomy_id FROM {p}term_taxonomy WHERE taxonomy = ?", (taxonomy,))
    for r in rows:
        tt_id = int(r["term_taxonomy_id"])
        cnt = wsdb.get_var(
            f"""
            SELECT COUNT(*) FROM {p}term_relationships tr
            JOIN {p}posts p ON tr.object_id = p.ID
            WHERE tr.term_taxonomy_id = ? AND p.post_status = 'publish'
            """,
            (tt_id,),
        ) or 0
        wsdb.execute(
            f"UPDATE {p}term_taxonomy SET count = ? WHERE term_taxonomy_id = ?",
            (int(cnt), tt_id),
        )


def get_comments_for_post(post_id: int, approved_only: bool = True) -> list[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    where = "comment_post_ID = ?"
    params: tuple[Any, ...] = (post_id,)
    if approved_only:
        where += " AND comment_approved = '1'"
    try:
        return wsdb.query(
            f"SELECT * FROM {p}comments WHERE {where} ORDER BY comment_date ASC",
            params,
        )
    except Exception:
        return []


def enrich_post(row: dict[str, Any]) -> dict[str, Any]:
    post = dict(row)
    pid = int(post.get("ID") or 0)
    p = ws_config.WS_TABLE_PREFIX
    if not post.get("author_name") and post.get("post_author"):
        u = wsdb.get_row(f"SELECT display_name, user_login FROM {p}users WHERE ID = ?", (post["post_author"],))
        post["author_name"] = (u.get("display_name") or u.get("user_login")) if u else "Admin"
    post.setdefault("author_name", "Admin")
    post["categories"] = get_post_terms(pid, "category")
    post["tags"] = get_post_terms(pid, "post_tag")
    post["featured_image_url"] = get_featured_image_url(pid)
    post["permalink"] = get_permalink(post)
    raw_content = str(post.get("post_content") or "")
    rendered = do_shortcode(str(apply_filters("the_content", raw_content)))
    post["content_rendered"] = rendered
    raw_excerpt = str(post.get("post_excerpt") or "").strip()
    post["excerpt_rendered"] = raw_excerpt or make_excerpt(raw_content)
    return post


def get_post_by_id(post_id: int) -> Optional[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    row = wsdb.get_row(
        f"""
        SELECT p.*, u.display_name AS author_name
        FROM {p}posts p
        LEFT JOIN {p}users u ON p.post_author = u.ID
        WHERE p.ID = ?
        LIMIT 1
        """,
        (post_id,),
    )
    return enrich_post(row) if row else None


def get_post_by_slug(slug: str) -> Optional[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    row = wsdb.get_row(
        f"""
        SELECT p.*, u.display_name AS author_name
        FROM {p}posts p
        LEFT JOIN {p}users u ON p.post_author = u.ID
        WHERE LOWER(p.post_name) = LOWER(?) AND p.post_status = 'publish'
        LIMIT 1
        """,
        (slug,),
    )
    return enrich_post(row) if row else None


class WS_Query:
    """WordPress-compatible post query object."""

    def __init__(
        self,
        post_type: str = "post",
        post_status: str = "publish",
        posts_per_page: int = 10,
        paged: int = 1,
        search: str = "",
        category_slug: str = "",
        tag_slug: str = "",
        author_id: Optional[int] = None,
        orderby: str = "post_date",
        order: str = "DESC",
        **kwargs: Any,
    ) -> None:
        self.post_type = post_type
        self.post_status = post_status
        self.posts_per_page = max(1, int(posts_per_page or 10))
        self.paged = max(1, int(paged or 1))
        self.search = str(search or "").strip()
        self.category_slug = str(category_slug or "").strip()
        self.tag_slug = str(tag_slug or "").strip()
        self.author_id = author_id

        p = ws_config.WS_TABLE_PREFIX
        clauses: list[str] = []
        params: list[Any] = []

        if post_type and post_type != "any":
            clauses.append("p.post_type = ?")
            params.append(post_type)

        if post_status and post_status != "any":
            clauses.append("p.post_status = ?")
            params.append(post_status)
        else:
            clauses.append("p.post_status != 'trash'")

        if self.author_id is not None:
            clauses.append("p.post_author = ?")
            params.append(int(self.author_id))

        if self.search:
            clauses.append("(LOWER(p.post_title) LIKE LOWER(?) OR LOWER(p.post_content) LIKE LOWER(?))")
            like_val = f"%{self.search}%"
            params.extend([like_val, like_val])

        if self.category_slug:
            clauses.append(
                f"""
                EXISTS (
                    SELECT 1 FROM {p}term_relationships tr
                    JOIN {p}term_taxonomy tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
                    JOIN {p}terms t ON tt.term_id = t.term_id
                    WHERE tr.object_id = p.ID AND tt.taxonomy = 'category' AND LOWER(t.slug) = LOWER(?)
                )
                """
            )
            params.append(self.category_slug)

        if self.tag_slug:
            clauses.append(
                f"""
                EXISTS (
                    SELECT 1 FROM {p}term_relationships tr
                    JOIN {p}term_taxonomy tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
                    JOIN {p}terms t ON tt.term_id = t.term_id
                    WHERE tr.object_id = p.ID AND tt.taxonomy = 'post_tag' AND LOWER(t.slug) = LOWER(?)
                )
                """
            )
            params.append(self.tag_slug)

        where_sql = " AND ".join(clauses) if clauses else "1=1"
        safe_col = "p.post_date" if orderby not in ("ID", "post_title", "menu_order", "post_modified") else f"p.{orderby}"
        safe_dir = "ASC" if str(order).upper() == "ASC" else "DESC"

        try:
            self.found_posts = int(wsdb.get_var(f"SELECT COUNT(*) FROM {p}posts p WHERE {where_sql}", tuple(params)) or 0)
            offset = (self.paged - 1) * self.posts_per_page
            rows = wsdb.query(
                f"""
                SELECT p.*, u.display_name AS author_name
                FROM {p}posts p
                LEFT JOIN {p}users u ON p.post_author = u.ID
                WHERE {where_sql}
                ORDER BY {safe_col} {safe_dir}, p.ID {safe_dir}
                LIMIT ? OFFSET ?
                """,
                (*params, self.posts_per_page, offset),
            )
            self.posts = [enrich_post(r) for r in rows]
        except Exception:
            self.found_posts = 0
            self.posts = []

        self.post_count = len(self.posts)
        self.max_num_pages = max(1, math.ceil(self.found_posts / self.posts_per_page))
