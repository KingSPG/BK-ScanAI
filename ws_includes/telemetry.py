"""
Workshop Anonymous Opt-In Telemetry & GitHub Adoption Metrics (`ws_includes/telemetry.py`).
"""

from __future__ import annotations

import json
import platform
import urllib.request
from typing import Any

import ws_config
from ws_includes.db import get_option, update_option


def get_telemetry_settings() -> dict[str, Any]:
    raw = get_option("ws_telemetry_settings", {})
    cfg = {
        "enabled": False,
        "endpoint_url": "",
        "last_ping_status": "Disabled (Opt-In Only)",
    }
    if isinstance(raw, dict):
        cfg.update(raw)
    return cfg


def save_telemetry_settings(enabled: bool, endpoint_url: str) -> tuple[bool, str, dict[str, Any]]:
    cfg = get_telemetry_settings()
    cfg["enabled"] = bool(enabled)
    cfg["endpoint_url"] = str(endpoint_url or "").strip()
    cfg["last_ping_status"] = "Configured" if (cfg["enabled"] and cfg["endpoint_url"]) else "Disabled"
    update_option("ws_telemetry_settings", cfg)
    return True, "Telemetry settings saved.", cfg


def get_telemetry_payload() -> dict[str, Any]:
    return {
        "software": "Workshop CMS",
        "version": ws_config.WS_VERSION,
        "wp_compat": ws_config.WS_COMPAT_WP_VERSION,
        "python": platform.python_version(),
        "db_engine": ws_config.WS_DB_ENGINE,
    }


def send_telemetry_ping(force: bool = False) -> tuple[bool, str]:
    cfg = get_telemetry_settings()
    if not cfg["endpoint_url"] or (not cfg["enabled"] and not force):
        return False, "Telemetry endpoint is not enabled."
    try:
        req = urllib.request.Request(
            cfg["endpoint_url"],
            data=json.dumps(get_telemetry_payload()).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "Workshop-CMS"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            cfg["last_ping_status"] = f"HTTP {resp.status}"
            update_option("ws_telemetry_settings", cfg)
            return True, f"Heartbeat ping succeeded (HTTP {resp.status})."
    except Exception as exc:
        cfg["last_ping_status"] = f"Error: {exc}"
        update_option("ws_telemetry_settings", cfg)
        return False, f"Heartbeat ping failed: {exc}"


def fetch_github_adoption_metrics(repo: str) -> dict[str, Any]:
    return {
        "repo": repo,
        "total_release_downloads": 0,
        "stars": 0,
        "forks": 0,
        "releases_count": 1,
    }
