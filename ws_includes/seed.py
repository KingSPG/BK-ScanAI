"""
Workshop Initial Data Seeder (`ws_includes/seed.py`).
Seeds default options, administrator user, starter categories, welcome post/page, and BK ScanAI plugin activation.
"""

from __future__ import annotations

import os

import ws_config
from ws_includes.auth import hash_password
from ws_includes.db import update_option, wsdb
from ws_includes.formatting import now_iso


def seed_initial_data() -> None:
    """Populate initial Workshop CMS tables on first boot."""
    p = ws_config.WS_TABLE_PREFIX
    now = now_iso()

    # 1. Administrator account (uses WS_INITIAL_ADMIN_PASSWORD if configured, else unclaimed for interactive setup)
    init_pw = os.environ.get("WS_INITIAL_ADMIN_PASSWORD", "").strip()
    admin_pw_hash = hash_password(init_pw) if init_pw else "__UNCLAIMED__"
    existing_admin = wsdb.get_row(f"SELECT ID FROM {p}users WHERE user_role = 'administrator' LIMIT 1")
    if not existing_admin:
        admin_id = wsdb.execute(
            f"""
            INSERT INTO {p}users (
                user_login, user_pass, user_nicename, user_email, user_url,
                user_registered, user_activation_key, user_status, display_name, user_role
            ) VALUES (?, ?, ?, ?, '', ?, '', 0, ?, 'administrator')
            """,
            ("admin", admin_pw_hash, "admin", "admin@bkscanai.com", now, "Administrator"),
        )
    else:
        admin_id = int(existing_admin["ID"])

    # 2. Core Site Options
    default_plugins = []
    if (ws_config.WS_PLUGINS_DIR / "bk-scanai-manager.py").exists():
        default_plugins.append("bk-scanai-manager.py")

    defaults = {
        "siteurl": f"http://localhost:{os.environ.get('PORT', '3000')}",
        "home": f"http://localhost:{os.environ.get('PORT', '3000')}",
        "blogname": ws_config.WS_DEFAULT_SITE_TITLE,
        "blogdescription": ws_config.WS_DEFAULT_TAGLINE,
        "admin_email": "support@bkscanai.com",
        "users_can_register": "0",
        "default_role": "subscriber",
        "posts_per_page": "6",
        "show_on_front": "posts",
        "page_on_front": "0",
        "permalink_structure": "/%postname%/",
        "stylesheet": ws_config.WS_DEFAULT_THEME,
        "template": ws_config.WS_DEFAULT_THEME,
        "active_plugins": default_plugins,
        "default_comment_status": "open",
        "comment_moderation": "0",
        "thumbnail_size_w": "300",
        "thumbnail_size_h": "300",
        "ws_db_version": ws_config.WS_VERSION,
        "ws_allow_remember_login": "1",
        "ws_public_html_settings": {
            "serving_mode": "hybrid",
            "mount_prefix": "/public_html",
            "default_project": "bk-scanai",
            "direct_root_access": True,
            "show_on_homepage": True,
            "domain_bindings": [],
        },
    }
    for k, v in defaults.items():
        row = wsdb.get_row(f"SELECT option_id FROM {p}options WHERE option_name = ?", (k,))
        if not row:
            update_option(k, v)

    # 3. Default Uncategorized term
    uncat = wsdb.get_row(f"SELECT term_id FROM {p}terms WHERE slug = 'uncategorized' LIMIT 1")
    if not uncat:
        tid = wsdb.execute(f"INSERT INTO {p}terms (name, slug, term_group) VALUES ('Uncategorized', 'uncategorized', 0)")
        tt_id = wsdb.execute(
            f"INSERT INTO {p}term_taxonomy (term_id, taxonomy, description, parent, count) VALUES (?, 'category', 'Default category', 0, 1)",
            (tid,),
        )
    else:
        tt = wsdb.get_row(f"SELECT term_taxonomy_id FROM {p}term_taxonomy WHERE term_id = ? AND taxonomy = 'category'", (uncat["term_id"],))
        tt_id = int(tt["term_taxonomy_id"]) if tt else 0

    # 4. Initial welcome post & page
    post_cnt = wsdb.get_var(f"SELECT COUNT(*) FROM {p}posts") or 0
    if int(post_cnt) == 0:
        welcome_pid = wsdb.execute(
            f"""
            INSERT INTO {p}posts (
                post_author, post_date, post_date_gmt, post_content, post_title,
                post_excerpt, post_status, comment_status, ping_status, post_name,
                post_modified, post_modified_gmt, post_type
            ) VALUES (?, ?, ?, ?, ?, ?, 'publish', 'open', 'open', 'welcome-to-bk-scanai', ?, ?, 'post')
            """,
            (
                admin_id,
                now,
                now,
                "<!-- wp:paragraph -->\n<p>Welcome to BK ScanAI Workshop CMS. Manage your platform configuration, AI pipelines, users, and plugins seamlessly.</p>\n<!-- /wp:paragraph -->",
                "Welcome to BK ScanAI",
                "Managed by BK ScanAI Workshop Administration.",
                now,
                now,
            ),
        )
        if tt_id:
            wsdb.execute(
                f"INSERT OR IGNORE INTO {p}term_relationships (object_id, term_taxonomy_id, term_order) VALUES (?, ?, 0)",
                (welcome_pid, tt_id),
            )
        wsdb.execute(
            f"""
            INSERT INTO {p}posts (
                post_author, post_date, post_date_gmt, post_content, post_title,
                post_excerpt, post_status, comment_status, ping_status, post_name,
                post_modified, post_modified_gmt, post_type
            ) VALUES (?, ?, ?, ?, ?, '', 'publish', 'closed', 'closed', 'sample-page', ?, ?, 'page')
            """,
            (
                admin_id,
                now,
                now,
                "<!-- wp:paragraph -->\n<p>This is an editable Workshop CMS page managed alongside your BK ScanAI application.</p>\n<!-- /wp:paragraph -->",
                "About Platform",
                now,
                now,
            ),
        )
