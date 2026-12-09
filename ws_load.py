"""
Workshop Environment Loader (`ws_load.py`).
Python equivalent of WordPress `wp-load.php` + `wp-settings.php`.
Initializes configuration, database schema, initial seed data, and active plugins.
"""

from __future__ import annotations

import os
import threading

import ws_config
from ws_includes.db import init_schema, is_site_installed

_BOOT_LOCK = threading.Lock()
_BOOTSTRAPPED = False


def load_workshop(force: bool = False) -> None:
    """Load Workshop CMS environment, database schema, seed data, and active plugins."""
    global _BOOTSTRAPPED
    if _BOOTSTRAPPED and not force:
        return

    with _BOOT_LOCK:
        if _BOOTSTRAPPED and not force:
            return

        ws_config.reload_db_config()
        ws_config.WS_CONTENT_DIR.mkdir(parents=True, exist_ok=True)
        ws_config.WS_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        ws_config.WS_THEMES_DIR.mkdir(parents=True, exist_ok=True)
        ws_config.WS_PLUGINS_DIR.mkdir(parents=True, exist_ok=True)
        ws_config.WS_APPS_DIR.mkdir(parents=True, exist_ok=True)

        init_schema()

        if not is_site_installed():
            from ws_includes.seed import seed_initial_data
            seed_initial_data()
        else:
            # Ensure obsolete plugins are not kept in active_plugins if removed from disk
            from ws_includes.db import get_option, update_option
            active = get_option("active_plugins", [])
            if isinstance(active, list):
                cleaned = [
                    p for p in active
                    if (ws_config.WS_PLUGINS_DIR / p).exists()
                ]
                if "bk-scanai-manager.py" not in cleaned and (ws_config.WS_PLUGINS_DIR / "bk-scanai-manager.py").exists():
                    cleaned.append("bk-scanai-manager.py")
                if cleaned != active:
                    update_option("active_plugins", cleaned)

        from ws_compat.plugin_engine import load_active_plugins
        load_active_plugins()

        if os.environ.get("WS_AUTO_START_APPS", "0") == "1":
            try:
                from ws_compat.framework_bridge import ensure_demo_android_app
                ensure_demo_android_app()
            except Exception:
                pass

        _BOOTSTRAPPED = True
