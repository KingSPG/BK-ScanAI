"""
Workshop Core Version & Update Checker (`ws_includes/update.py`).
"""

from __future__ import annotations

import json
import time
import urllib.request
from typing import Any

import ws_config
from ws_includes.db import get_option, update_option


def get_current_core_version() -> str:
    return ws_config.WS_VERSION


def get_update_settings() -> dict[str, Any]:
    raw = get_option("ws_update_settings", {})
    cfg = {
        "github_repo": "biswakosh/BK-ScanAI",
        "auto_check": False,
        "channel": "stable",
    }
    if isinstance(raw, dict):
        cfg.update(raw)
    return cfg


def save_update_settings(github_repo: str, auto_check: bool, channel: str = "stable") -> tuple[bool, str, dict[str, Any]]:
    repo = str(github_repo or "").strip().strip("/")
    if not repo or "/" not in repo:
        return False, "Repository must be in owner/repo format.", get_update_settings()
    cfg = {
        "github_repo": repo,
        "auto_check": bool(auto_check),
        "channel": "prerelease" if channel == "prerelease" else "stable",
    }
    update_option("ws_update_settings", cfg)
    return True, f"Update source saved ({repo}).", cfg


def get_cached_update_status() -> dict[str, Any]:
    cached = get_option("ws_update_cache", {})
    if isinstance(cached, dict) and cached.get("current_version"):
        return cached
    return {
        "current_version": ws_config.WS_VERSION,
        "latest_version": ws_config.WS_VERSION,
        "has_update": False,
        "repo": get_update_settings()["github_repo"],
        "checked_at": 0,
        "checked_label": "Not checked yet",
    }


def ws_version_check(force: bool = False) -> dict[str, Any]:
    settings = get_update_settings()
    cached = get_cached_update_status()
    now_ts = int(time.time())
    if not force and cached.get("checked_at") and (now_ts - int(cached["checked_at"])) < 21600:
        return cached

    result = {
        "current_version": ws_config.WS_VERSION,
        "latest_version": ws_config.WS_VERSION,
        "has_update": False,
        "repo": settings["github_repo"],
        "release_name": f"v{ws_config.WS_VERSION}",
        "release_notes": "",
        "published_at": "",
        "html_url": f"https://github.com/{settings['github_repo']}/releases",
        "zipball_url": "",
        "checked_at": now_ts,
        "checked_label": "Just now",
        "error": "",
    }
    if force:
        try:
            url = f"https://api.github.com/repos/{settings['github_repo']}/releases/latest"
            req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json", "User-Agent": "Workshop-CMS"})
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            tag = str(data.get("tag_name") or ws_config.WS_VERSION).lstrip("vV")
            result["latest_version"] = tag
            result["release_name"] = str(data.get("name") or f"v{tag}")
            result["release_notes"] = str(data.get("body") or "")
            result["published_at"] = str(data.get("published_at") or "")
            result["html_url"] = str(data.get("html_url") or result["html_url"])
            result["zipball_url"] = str(data.get("zipball_url") or "")
            result["has_update"] = tag != ws_config.WS_VERSION
        except Exception as exc:
            result["error"] = str(exc)

    update_option("ws_update_cache", result)
    return result
