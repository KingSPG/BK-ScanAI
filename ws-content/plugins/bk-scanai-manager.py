"""
BK ScanAI Manager — Native Workshop CMS Plugin (`ws-content/plugins/bk-scanai-manager.py`).
Connects Workshop CMS Admin (`/ws-admin/`) with the `public_html/bk-scanai` Document
Intelligence application, providing centralized branding, landing page copy, OCR/AI
pipeline settings, database & runtime links, and REST sync endpoints.
"""

from __future__ import annotations

import json
import urllib.request
from typing import Any

from ws_includes.auth import current_user_can
from ws_includes.db import get_option, update_option
from ws_includes.formatting import esc_attr, esc_html
from ws_includes.hooks import add_action, add_filter, add_menu_page, add_submenu_page

PLUGIN_META = {
    "name": "BK ScanAI Manager",
    "version": "1.0.0",
    "author": "BK ScanAI Core Team",
    "description": "Manages BK ScanAI Document Intelligence branding, OCR/AI pipeline thresholds, and public_html backend sync from Workshop Admin.",
}

DEFAULT_BK_SETTINGS: dict[str, Any] = {
    "siteName": "BK ScanAI",
    "tagline": "AI-Powered Document Intelligence System",
    "defaultLanguage": "EN",
    "defaultTheme": "light",
    "heroTitle": "AI-Powered Document Intelligence for Financial Teams",
    "heroSubtitle": "Automate PDF, Scan, Image, Excel & CSV extraction, math validation, and cross-verification with Gemini AI.",
    "supportEmail": "admin@bkscanai.local",
    "ocrConfidenceThreshold": 0.72,
    "mathTolerance": 0.05,
    "autoFlagDuplicates": True,
    "batchConcurrency": 2,
    "maxPagesPerChunk": 25,
    "semanticWeight": 0.55,
    "maxUploadMb": 50,
    "enableCrossVerification": True,
    "enableSemanticSearch": True,
}


def get_bk_settings() -> dict[str, Any]:
    raw = get_option("bk_scanai_settings", {})
    cfg = dict(DEFAULT_BK_SETTINGS)
    if isinstance(raw, dict):
        cfg.update(raw)
    cfg["siteName"] = str(get_option("blogname", cfg["siteName"]) or cfg["siteName"])
    cfg["tagline"] = str(get_option("blogdescription", cfg["tagline"]) or cfg["tagline"])
    cfg["supportEmail"] = str(get_option("admin_email", cfg["supportEmail"]) or cfg["supportEmail"])
    return cfg


def _get_backend_port() -> int:
    proj_cfg = get_option("ws_public_html_projects_config", {})
    if isinstance(proj_cfg, dict) and isinstance(proj_cfg.get("bk-scanai"), dict):
        p = int(proj_cfg["bk-scanai"].get("proxy_port", 3101) or 3101)
        if 3100 <= p <= 3999:
            return p
    return 3101


def _fetch_node_health() -> dict[str, Any] | None:
    port = _get_backend_port()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=2) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def _render_nav_tabs(active_slug: str) -> str:
    tabs = [
        ("bk-scanai-settings", "Overview & Branding"),
        ("bk-scanai-pipeline", "AI & OCR Pipeline"),
        ("bk-scanai-backend", "Backend & Storage"),
    ]
    links = []
    for slug, label in tabs:
        cls = "ws-tab is-active" if slug == active_slug else "ws-tab"
        links.append(f'<a href="/ws-admin/plugin-page?slug={slug}" class="{cls}">{esc_html(label)}</a>')
    return f'<div class="ws-tabs" style="margin-bottom:20px;flex-wrap:wrap;">{"".join(links)}<a href="/" class="ws-tab" style="margin-left:auto;color:#2563eb;font-weight:600;">Open Live BK ScanAI App ↗</a></div>'


def _page_settings(ctx: dict[str, Any]) -> dict[str, Any]:
    notice = ""
    error = ""
    cfg = get_bk_settings()

    if ctx.get("method") == "POST":
        if not current_user_can(ctx.get("user"), "manage_options"):
            return {"html": "<p>Administrator permission required.</p>", "error": "Forbidden"}
        form = ctx.get("form") or {}
        cfg["siteName"] = str(form.get("siteName", cfg["siteName"])).strip() or "BK ScanAI"
        cfg["tagline"] = str(form.get("tagline", cfg["tagline"])).strip()
        cfg["supportEmail"] = str(form.get("supportEmail", cfg["supportEmail"])).strip()
        cfg["defaultLanguage"] = "BN" if str(form.get("defaultLanguage", "EN")).upper() == "BN" else "EN"
        cfg["defaultTheme"] = "dark" if str(form.get("defaultTheme", "light")).lower() == "dark" else "light"
        cfg["heroTitle"] = str(form.get("heroTitle", cfg["heroTitle"])).strip()
        cfg["heroSubtitle"] = str(form.get("heroSubtitle", cfg["heroSubtitle"])).strip()

        update_option("blogname", cfg["siteName"])
        update_option("blogdescription", cfg["tagline"])
        update_option("admin_email", cfg["supportEmail"])
        update_option("bk_scanai_settings", cfg)
        notice = "BK ScanAI branding, language, and landing page settings saved in Workshop CMS."

    lang_en = "selected" if cfg["defaultLanguage"] == "EN" else ""
    lang_bn = "selected" if cfg["defaultLanguage"] == "BN" else ""
    th_light = "selected" if cfg["defaultTheme"] == "light" else ""
    th_dark = "selected" if cfg["defaultTheme"] == "dark" else ""

    html = f"""
    {_render_nav_tabs("bk-scanai-settings")}
    <form method="post" action="/ws-admin/plugin-page?slug=bk-scanai-settings" style="display:grid;gap:16px;max-width:780px;">
      <div class="ws-field">
        <label class="ws-label">Software Name (Synced with Workshop Site Title)</label>
        <input class="ws-input" type="text" name="siteName" value="{esc_attr(cfg['siteName'])}" required />
      </div>
      <div class="ws-field">
        <label class="ws-label">Tagline / Subtitle</label>
        <input class="ws-input" type="text" name="tagline" value="{esc_attr(cfg['tagline'])}" />
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;">
        <div class="ws-field">
          <label class="ws-label">Support / Admin Email</label>
          <input class="ws-input" type="email" name="supportEmail" value="{esc_attr(cfg['supportEmail'])}" />
        </div>
        <div class="ws-field">
          <label class="ws-label">Default UI Language</label>
          <select class="ws-select" name="defaultLanguage">
            <option value="EN" {lang_en}>English (EN)</option>
            <option value="BN" {lang_bn}>বাংলা (BN)</option>
          </select>
        </div>
        <div class="ws-field">
          <label class="ws-label">Default Appearance Theme</label>
          <select class="ws-select" name="defaultTheme">
            <option value="light" {th_light}>Light Mode</option>
            <option value="dark" {th_dark}>Dark Mode</option>
          </select>
        </div>
      </div>
      <div class="ws-field">
        <label class="ws-label">Landing Hero Headline</label>
        <input class="ws-input" type="text" name="heroTitle" value="{esc_attr(cfg['heroTitle'])}" />
      </div>
      <div class="ws-field">
        <label class="ws-label">Landing Hero Description</label>
        <textarea class="ws-textarea" name="heroSubtitle" rows="3">{esc_html(cfg['heroSubtitle'])}</textarea>
      </div>
      <div>
        <button type="submit" class="ws-btn ws-btn-primary">Save General Settings</button>
      </div>
    </form>
    """
    return {"html": html, "notice": notice, "error": error}


def _page_pipeline(ctx: dict[str, Any]) -> dict[str, Any]:
    notice = ""
    error = ""
    cfg = get_bk_settings()

    if ctx.get("method") == "POST":
        if not current_user_can(ctx.get("user"), "manage_options"):
            return {"html": "<p>Administrator permission required.</p>", "error": "Forbidden"}
        form = ctx.get("form") or {}
        try:
            cfg["ocrConfidenceThreshold"] = max(0.3, min(0.99, float(form.get("ocrConfidenceThreshold", cfg["ocrConfidenceThreshold"]))))
            cfg["mathTolerance"] = max(0.0, min(10.0, float(form.get("mathTolerance", cfg["mathTolerance"]))))
            cfg["batchConcurrency"] = max(1, min(5, int(form.get("batchConcurrency", cfg["batchConcurrency"]))))
            cfg["maxPagesPerChunk"] = max(5, min(100, int(form.get("maxPagesPerChunk", cfg["maxPagesPerChunk"]))))
            cfg["semanticWeight"] = max(0.0, min(1.0, float(form.get("semanticWeight", cfg["semanticWeight"]))))
            cfg["maxUploadMb"] = max(5, min(200, int(form.get("maxUploadMb", cfg["maxUploadMb"]))))
            cfg["autoFlagDuplicates"] = bool(form.get("autoFlagDuplicates"))
            cfg["enableCrossVerification"] = bool(form.get("enableCrossVerification"))
            cfg["enableSemanticSearch"] = bool(form.get("enableSemanticSearch"))
        except ValueError as exc:
            error = f"Invalid numeric setting: {exc}"
        if not error:
            update_option("bk_scanai_settings", cfg)
            notice = "AI & OCR pipeline defaults saved in Workshop CMS."

    dup_chk = "checked" if cfg.get("autoFlagDuplicates", True) else ""
    cv_chk = "checked" if cfg.get("enableCrossVerification", True) else ""
    sem_chk = "checked" if cfg.get("enableSemanticSearch", True) else ""

    html = f"""
    {_render_nav_tabs("bk-scanai-pipeline")}
    <form method="post" action="/ws-admin/plugin-page?slug=bk-scanai-pipeline" style="display:grid;gap:16px;max-width:780px;">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;">
        <div class="ws-field">
          <label class="ws-label">OCR Confidence Threshold (0.30 – 0.99)</label>
          <input class="ws-input mono" type="number" step="0.01" min="0.30" max="0.99" name="ocrConfidenceThreshold" value="{esc_attr(str(cfg['ocrConfidenceThreshold']))}" />
        </div>
        <div class="ws-field">
          <label class="ws-label">Math Tolerance ($, 0.00 – 10.00)</label>
          <input class="ws-input mono" type="number" step="0.01" min="0" max="10" name="mathTolerance" value="{esc_attr(str(cfg['mathTolerance']))}" />
        </div>
        <div class="ws-field">
          <label class="ws-label">Batch Worker Concurrency (1 – 5)</label>
          <input class="ws-input mono" type="number" min="1" max="5" name="batchConcurrency" value="{esc_attr(str(cfg['batchConcurrency']))}" />
        </div>
        <div class="ws-field">
          <label class="ws-label">PDF Pages Per AI Chunk (5 – 100)</label>
          <input class="ws-input mono" type="number" min="5" max="100" name="maxPagesPerChunk" value="{esc_attr(str(cfg['maxPagesPerChunk']))}" />
        </div>
        <div class="ws-field">
          <label class="ws-label">Semantic Search Weight (0.00 – 1.00)</label>
          <input class="ws-input mono" type="number" step="0.05" min="0" max="1" name="semanticWeight" value="{esc_attr(str(cfg['semanticWeight']))}" />
        </div>
        <div class="ws-field">
          <label class="ws-label">Max Upload Limit (MB)</label>
          <input class="ws-input mono" type="number" min="5" max="200" name="maxUploadMb" value="{esc_attr(str(cfg['maxUploadMb']))}" />
        </div>
      </div>
      <div style="display:grid;gap:10px;padding:14px;background:#f8fafc;border:1px solid var(--ws-border);border-radius:8px;">
        <label style="display:flex;align-items:center;gap:8px;font-weight:500;">
          <input type="checkbox" name="autoFlagDuplicates" value="1" {dup_chk} />
          Auto-flag duplicate invoice numbers &amp; SHA-256 file hashes for manual review
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-weight:500;">
          <input type="checkbox" name="enableCrossVerification" value="1" {cv_chk} />
          Enable PDF-to-PDF and PDF-to-Excel/CSV Cross Verification engine
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-weight:500;">
          <input type="checkbox" name="enableSemanticSearch" value="1" {sem_chk} />
          Enable Gemini Vector + Keyword Hybrid Document Search
        </label>
      </div>
      <div>
        <button type="submit" class="ws-btn ws-btn-primary">Save &amp; Sync Pipeline Settings</button>
      </div>
    </form>
    """
    return {"html": html, "notice": notice, "error": error}


def _page_backend(ctx: dict[str, Any]) -> dict[str, Any]:
    health = _fetch_node_health()
    port = _get_backend_port()
    status_badge = (
        f'<span style="color:#15803d;font-weight:700;">● Running on 127.0.0.1:{port} (Proxied at /)</span>'
        if isinstance(health, dict) and health.get("ok")
        else '<span style="color:#b45309;font-weight:700;">○ Starting or Offline</span>'
    )

    html = f"""
    {_render_nav_tabs("bk-scanai-backend")}
    <div style="display:grid;gap:16px;max-width:860px;">
      <div style="padding:16px;border:1px solid var(--ws-border);border-radius:8px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <div style="font-weight:700;font-size:15px;">public_html/bk-scanai Backend Service</div>
            <div class="ws-muted" style="font-size:13px;">Primary Database: <code class="mono">Cloud SQL PostgreSQL (Drizzle ORM)</code> · Auth: <code class="mono">Firebase Google Auth</code></div>
          </div>
          <div>{status_badge}</div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
          <a href="/ws-admin/public-html?dir=bk-scanai" class="ws-btn ws-btn-dark">Open in Public html File Manager</a>
          <a href="/ws-admin/public-html?tab=runtime&project=bk-scanai" class="ws-btn">Manage Runtime &amp; .env</a>
          <a href="/ws-admin/public-html?tab=settings" class="ws-btn">Root Domain Settings</a>
          <a href="/ws-admin/security" class="ws-btn">Security &amp; WAF Shield</a>
        </div>
      </div>
    </div>
    """
    return {"html": html}


def _dispatch_rest(
    current: Any,
    method: str,
    path: str,
    query: dict[str, Any],
    body: dict[str, Any] | None,
    user: dict[str, Any] | None,
    headers: dict[str, Any] | None,
) -> tuple[int, dict[str, Any]]:
    norm = path.split("bk-scanai/v1", 1)[-1].strip("/")
    if norm == "settings":
        if method == "GET":
            return 200, {"settings": get_bk_settings()}
        if method in ("POST", "PUT"):
            if not current_user_can(user, "manage_options"):
                return 401, {"error": "Administrator authentication required"}
            cfg = get_bk_settings()
            data = body or {}
            for k in cfg:
                if k in data:
                    cfg[k] = data[k]
            update_option("bk_scanai_settings", cfg)
            return 200, {"settings": cfg}
    if norm == "status":
        return 200, {
            "cms": "Workshop CMS",
            "project": "public_html/bk-scanai",
            "database": "PostgreSQL (Cloud SQL)",
            "port": _get_backend_port(),
            "health": _fetch_node_health(),
        }
    return 404, {"error": f"Unknown endpoint: {path}"}


def _register_admin_menus() -> None:
    add_menu_page(
        page_title="BK ScanAI Management",
        menu_title="BK ScanAI",
        capability="manage_options",
        menu_slug="bk-scanai-settings",
        callback=_page_settings,
        icon="sparkles",
        position=3,
    )
    add_submenu_page(
        parent_slug="bk-scanai-settings",
        page_title="Branding & General",
        menu_title="General & Branding",
        capability="manage_options",
        menu_slug="bk-scanai-settings",
        callback=_page_settings,
    )
    add_submenu_page(
        parent_slug="bk-scanai-settings",
        page_title="BK ScanAI — AI & OCR Pipeline Settings",
        menu_title="AI & OCR Pipeline",
        capability="manage_options",
        menu_slug="bk-scanai-pipeline",
        callback=_page_pipeline,
    )
    add_submenu_page(
        parent_slug="bk-scanai-settings",
        page_title="BK ScanAI — Backend & Storage Status",
        menu_title="Backend & Storage",
        capability="manage_options",
        menu_slug="bk-scanai-backend",
        callback=_page_backend,
    )


def register() -> None:
    add_action("admin_menu", _register_admin_menus)
    add_filter("bk_scanai_rest_dispatch", _dispatch_rest)
