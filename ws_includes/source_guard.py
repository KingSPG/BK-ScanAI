"""
Workshop Source & Path Protection Guard (`ws_includes/source_guard.py`).
Blocks public exposure of sensitive configuration, database, and backend source files.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional

from ws_includes.formatting import esc_html

BLOCKED_SENSITIVE_FILENAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    ".bridge_secret",
    ".htaccess",
    ".htpasswd",
    "db-config.json",
    "workshop.db",
    "workshop.db-wal",
    "workshop.db-shm",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "composer.json",
    "composer.lock",
    "server.ts",
    "server.js",
    "vite.config.ts",
    "drizzle.config.ts",
}

_SENSITIVE_SUFFIXES = (".db", ".db-wal", ".db-shm", ".sqlite", ".sqlite3", ".sql", ".py", ".ts", ".log", ".bak", ".key", ".pem")


def is_admin_console_user(user: Optional[dict[str, Any]]) -> bool:
    if not user:
        return False
    return str(user.get("user_role") or "").lower() in ("administrator", "editor")


def is_protected_source_path(rel_path: str) -> bool:
    clean = str(rel_path or "").replace("\\", "/").strip().lstrip("/")
    if not clean:
        return False
    parts = [p for p in clean.split("/") if p]
    for part in parts:
        low = part.lower()
        if low.startswith(".") or low in BLOCKED_SENSITIVE_FILENAMES:
            return True
        if low in ("node_modules", "__pycache__", ".git", "src"):
            return True
    last_low = parts[-1].lower()
    if last_low.endswith(_SENSITIVE_SUFFIXES):
        return True
    return False


def render_locked_project_response(path: str, req_headers: dict[str, str] | None = None) -> tuple[int, str, str, dict[str, str]]:
    html_body = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>403 Forbidden</title></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:60px;text-align:center;">
  <div style="max-width:460px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:28px;">
    <h2 style="margin-top:0;color:#b91c1c;">Protected Resource</h2>
    <p style="color:#475569;font-size:14px;">Administrator session required to access <code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">{esc_html(path)}</code>.</p>
    <a href="/ws-login" style="display:inline-block;margin-top:10px;padding:8px 16px;background:#0f172a;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;font-size:13px;">Sign In to Workshop Admin</a>
  </div>
</body>
</html>"""
    return 403, "text/html; charset=utf-8", html_body, {"Cache-Control": "no-store"}
