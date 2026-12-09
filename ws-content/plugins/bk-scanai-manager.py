"""
BK ScanAI Manager — Native Workshop CMS Plugin (`ws-content/plugins/bk-scanai-manager.py`).
Complete 22-section Workshop Administration backend with every control panel
directly registered on the Workshop Administration left sidebar.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

import ws_config
from ws_includes.auth import current_user_can
from ws_includes.db import get_option, update_option
from ws_includes.hooks import add_action, add_filter, add_menu_page, add_submenu_page

PLUGIN_META = {
    "name": "BK ScanAI Administration Console",
    "version": "3.0.0",
    "author": "BK ScanAI Core Team",
    "description": "Centralized 22-section Workshop Administration backend controlling BK ScanAI users, dashboard features & UI preview, homepage & SEO, document parsing, OCR, spreadsheets, AI providers/vault/prompts, validation rules, cross-verification, REST API keys, processing queue, Cloud SQL & search, billing plans, RBAC, audit trails, and health telemetry.",
}

DEFAULT_BK_SETTINGS: dict[str, Any] = {
    "siteName": "BK ScanAI",
    "tagline": "Extract. Validate. Compare. Search.",
    "defaultLanguage": "EN",
    "defaultTheme": "light",
    "heroTitle": "AI-Powered Document Intelligence for Financial Teams",
    "heroSubtitle": "Automate PDF, Scan, Image, Excel & CSV extraction, math validation, and cross-verification with Gemini AI.",
    "supportEmail": "support@bkscanai.com",
    "ocrConfidenceThreshold": 0.78,
    "mathTolerance": 0.02,
    "autoFlagDuplicates": True,
    "batchConcurrency": 2,
    "maxPagesPerChunk": 25,
    "semanticWeight": 0.45,
    "maxUploadMb": 50,
    "enableCrossVerification": True,
    "enableSemanticSearch": True,
}

# Every section corresponds directly to a submenu registered on the Workshop Left Sidebar.
SECTIONS: list[tuple[str, str, str, str]] = [
    ("overview", "1. Overview", "Platform", "bk-scanai-settings"),
    ("users", "2. User Management", "Platform", "bk-scanai-users"),
    ("features", "3. Dashboard Features", "Experience & UI", "bk-scanai-features"),
    ("dashboard-ui", "4. Dashboard UI & Preview", "Experience & UI", "bk-scanai-dashboard-ui"),
    ("homepage", "5. Homepage & SEO", "Experience & UI", "bk-scanai-homepage"),
    ("doc-processing", "6. Doc Processing Rules", "Document Pipeline", "bk-scanai-doc-processing"),
    ("ocr", "7. OCR Management", "Document Pipeline", "bk-scanai-ocr"),
    ("spreadsheet", "8. Spreadsheet Rules", "Document Pipeline", "bk-scanai-spreadsheet"),
    ("ai-providers", "9. AI Providers & Routing", "AI Engine", "bk-scanai-ai-providers"),
    ("api-keys", "10. AI API Key Vault", "AI Engine", "bk-scanai-api-keys"),
    ("extraction-prompts", "11. Extraction & Prompts", "AI Engine", "bk-scanai-extraction-prompts"),
    ("validation", "12. Validation Rules", "Verification", "bk-scanai-validation"),
    ("cross-verify", "13. Cross-Verification", "Verification", "bk-scanai-cross-verify"),
    ("api-admin", "14. REST API & Keys", "Infrastructure", "bk-scanai-api-admin"),
    ("queue", "15. Processing Queue", "Infrastructure", "bk-scanai-queue"),
    ("db-search", "16. Database & Search", "Infrastructure", "bk-scanai-db-search"),
    ("billing", "17. Plans & Billing", "Commerce & Alerts", "bk-scanai-billing"),
    ("credits", "18. Credits & Notifications", "Commerce & Alerts", "bk-scanai-credits"),
    ("roles", "19. Roles & Permissions", "Governance", "bk-scanai-roles"),
    ("audit-logs", "20. Activity & Audit Logs", "Governance", "bk-scanai-audit"),
    ("analytics-health", "21. Analytics & Health", "Governance", "bk-scanai-analytics-health"),
    ("system", "22. System & Config", "Governance", "bk-scanai-system"),
    ("data-entry-admin", "23. Data Entry Operator", "Document Pipeline", "bk-scanai-data-entry"),
]

SLUG_TO_SECTION: dict[str, str] = {slug: sec for sec, _lbl, _grp, slug in SECTIONS}
SLUG_TO_SECTION["bk-scanai-pipeline"] = "ai-providers"
SLUG_TO_SECTION["bk-scanai-backend"] = "system"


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
    env_port = os.environ.get("BK_SCANAI_PORT", "").strip()
    if env_port.isdigit():
        return int(env_port)
    proj_cfg = get_option("ws_public_html_projects_config", {})
    if isinstance(proj_cfg, dict) and isinstance(proj_cfg.get("bk-scanai"), dict):
        raw_p = proj_cfg["bk-scanai"].get("proxy_port")
        if str(raw_p or "").isdigit():
            p = int(raw_p)
            if 3000 <= p <= 3999 and p != 3101:
                return p
    return 3000


def _get_bridge_secret() -> str:
    env_sec = (
        os.environ.get("WORKSHOP_ADMIN_BRIDGE_SECRET", "").strip()
        or os.environ.get("WS_SECRET_KEY", "").strip()
    )
    if env_sec:
        return env_sec
    secret_file = ws_config.WS_CONTENT_DIR / ".bridge_secret"
    try:
        if secret_file.is_file():
            val = secret_file.read_text(encoding="utf-8").strip()
            if len(val) >= 16:
                return val
    except Exception:
        pass
    generated = secrets.token_hex(32)
    try:
        secret_file.parent.mkdir(parents=True, exist_ok=True)
        secret_file.write_text(generated, encoding="utf-8")
        os.chmod(secret_file, 0o600)
    except Exception:
        pass
    return generated


def _call_node_admin(
    method: str,
    api_path: str,
    body: dict[str, Any] | None = None,
    user: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    port = _get_backend_port()
    url = f"http://127.0.0.1:{port}{api_path}"
    actor = str((user or {}).get("user_email") or (user or {}).get("user_login") or "workshop-admin")
    ts_ms = str(int(time.time() * 1000))
    secret = _get_bridge_secret()
    sig = hmac.new(secret.encode("utf-8"), f"{actor}:{ts_ms}".encode("utf-8"), hashlib.sha256).hexdigest()

    headers = {
        "Content-Type": "application/json",
        "X-Workshop-Admin-Signature": sig,
        "X-Workshop-Admin-Ts": ts_ms,
        "X-Workshop-Admin-User": actor,
    }
    data_bytes = json.dumps(body).encode("utf-8") if body is not None and method not in ("GET", "HEAD") else None
    req = urllib.request.Request(url, data=data_bytes, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="ignore")
        try:
            parsed = json.loads(raw) if raw else {"error": str(exc)}
        except Exception:
            parsed = {"error": raw or str(exc)}
        return exc.code, parsed
    except Exception as exc:
        return 503, {"error": f"Backend service unavailable on port {port}: {exc}"}


def _fetch_node_health() -> dict[str, Any] | None:
    port = _get_backend_port()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=2) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


CONSOLE_HTML_TEMPLATE = """
<style>
  .bk-adm-shell { display:block; width:100%; }
  .bk-adm-main { width:100%; display:grid; gap:16px; }
  .bk-card { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:18px; }
  .bk-card h2 { margin:0 0 4px; font-size:16.5px; font-weight:800; color:#0f172a; }
  .bk-card h3 { margin:12px 0 8px; font-size:13.5px; font-weight:800; color:#1e293b; }
  .bk-card p.sub { margin:0 0 14px; font-size:12.5px; color:#64748b; }
  .bk-kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(168px,1fr)); gap:12px; }
  .bk-kpi { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:13px; }
  .bk-kpi-lbl { font-size:10.5px; font-weight:700; color:#64748b; text-transform:uppercase; letter-spacing:0.04em; }
  .bk-kpi-val { font-size:21px; font-weight:800; color:#0f172a; margin-top:4px; font-variant-numeric:tabular-nums; }
  .bk-grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(250px,1fr)); gap:12px; }
  .bk-grid-3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(185px,1fr)); gap:11px; }
  .bk-field { display:grid; gap:5px; }
  .bk-field label { font-size:11.5px; font-weight:700; color:#334155; }
  .bk-input, .bk-select, .bk-textarea { width:100%; border:1px solid #cbd5e1; border-radius:8px; padding:7px 10px; font-size:12.5px; color:#0f172a; background:#fff; box-sizing:border-box; }
  .bk-input:focus, .bk-select:focus, .bk-textarea:focus { outline:2px solid #93c5fd; border-color:#2563eb; }
  .bk-table-wrap { overflow-x:auto; border:1px solid #e2e8f0; border-radius:10px; }
  .bk-table { width:100%; border-collapse:collapse; font-size:12px; }
  .bk-table th { background:#f8fafc; text-align:left; padding:9px 10px; font-weight:700; color:#475569; border-bottom:1px solid #e2e8f0; white-space:nowrap; }
  .bk-table td { padding:9px 10px; border-bottom:1px solid #f1f5f9; color:#0f172a; vertical-align:middle; }
  .bk-badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; }
  .bk-b-blue { background:#dbeafe; color:#1d4ed8; }
  .bk-b-green { background:#dcfce7; color:#15803d; }
  .bk-b-amber { background:#fef3c7; color:#b45309; }
  .bk-b-red { background:#fee2e2; color:#b91c1c; }
  .bk-b-slate { background:#f1f5f9; color:#475569; }
  .bk-btn { display:inline-flex; align-items:center; gap:6px; border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:8px; padding:7px 12px; font-size:12px; font-weight:700; cursor:pointer; text-decoration:none; }
  .bk-btn:hover { background:#f8fafc; }
  .bk-btn-primary { background:#2563eb; border-color:#2563eb; color:#fff; }
  .bk-btn-primary:hover { background:#1d4ed8; }
  .bk-btn-danger { background:#fef2f2; border-color:#fecaca; color:#b91c1c; }
  .bk-btn-sm { padding:4px 8px; font-size:11px; }
  .bk-switch-row { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 11px; border:1px solid #e2e8f0; border-radius:8px; background:#f8fafc; font-size:12px; font-weight:600; color:#1e293b; }
  .bk-toast { padding:10px 14px; border-radius:8px; font-size:13px; font-weight:600; display:none; margin-bottom:12px; }
  .bk-toast.ok { display:block; background:#dcfce7; color:#166534; border:1px solid #86efac; }
  .bk-toast.err { display:block; background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; }
  .bk-preview-box { border:1px solid #cbd5e1; border-radius:12px; overflow:hidden; background:#f8fafc; }
  .bk-bar-row { display:flex; align-items:flex-end; gap:6px; height:96px; padding:10px 4px 0; }
  .bk-bar-col { flex:1; display:flex; flex-direction:column; align-items:center; gap:4px; min-width:22px; }
  .bk-bar-fill { width:100%; border-radius:4px 4px 0 0; background:#2563eb; min-height:4px; }
</style>

<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;padding:14px 18px;border-radius:12px;background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;border:1px solid rgba(148,163,184,0.2);">
  <div style="display:flex;align-items:center;gap:12px;">
    <img src="/ws-admin/images/workshop-logo.svg" alt="BK ScanAI" style="width:32px;height:32px;object-fit:contain;" />
    <div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span style="font-size:15.5px;font-weight:800;letter-spacing:-0.01em;">BK ScanAI Control Center</span>
        <span id="bk-active-sec-pill" style="display:inline-block;padding:2px 9px;border-radius:6px;font-size:11px;font-weight:700;background:rgba(37,99,235,0.85);color:#fff;">__ACTIVE_SECTION_LABEL__</span>
      </div>
      <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">Platform &amp; BK Data Entry Control Plane · Backend Status: __BACKEND_STATUS__</div>
    </div>
  </div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
    <a href="/ws-admin/plugin-page?slug=bk-scanai-data-entry&section=data-entry-admin" class="bk-btn bk-btn-sm" style="background:rgba(255,255,255,0.12);border-color:rgba(255,255,255,0.24);color:#fff;">BK Data Entry</a>
    <a href="/ws-admin/public-html?dir=bk-scanai" class="bk-btn bk-btn-sm" style="background:rgba(255,255,255,0.12);border-color:rgba(255,255,255,0.24);color:#fff;">Project Files</a>
    <a href="/" class="bk-btn bk-btn-primary bk-btn-sm">Open BK ScanAI App ↗</a>
  </div>
</div>

<div id="bk-toast" class="bk-toast"></div>

<div class="bk-adm-shell">
  <div id="bk-stage" class="bk-adm-main">
    <div class="bk-card"><p>Loading Workshop Administration Console...</p></div>
  </div>
</div>

<script>
(function() {
  const SECTIONS = __SECTIONS_JSON__;
  const ALL_TASKS = [
    'ocr','extraction','invoice_extraction','financial_analysis','document_classification',
    'table_extraction','line_item_extraction','document_comparison','cross_verification',
    'pdf_pdf_verification','pdf_excel_verification','inconsistency_detection',
    'embeddings','search_rerank','nl_queries'
  ];
  const ALL_ROLES = [
    'super_admin','admin','ai_service_manager','doc_processing_manager',
    'user_support_manager','billing_manager','auditor','analyst','user'
  ];
  const ALL_FMTS = ['PDF','JPG','PNG','TIFF','XLSX','XLS','CSV'];

  const state = {
    section: __ACTIVE_SECTION__,
    overviewDays: 30,
    overview: null,
    config: null,
    users: [],
    selectedUserDetails: null,
    providers: [],
    prompts: [],
    promptTestResult: null,
    apiKeys: [],
    lastCreatedApiSecret: null,
    apiTraffic: null,
    queue: null,
    crossHistory: [],
    dbHealth: null,
    usage: null,
    billing: null,
    notifications: [],
    auditLogs: [],
    reports: null,
    sysHealth: null,
    userSearch: '',
    userRoleFilter: 'all',
    auditCategory: 'all',
    auditSearch: '',
    dataEntrySettings: null,
    dataEntryAnalytics: null,
  };

  const $stage = document.getElementById('bk-stage');
  const $toast = document.getElementById('bk-toast');
  const $activeSecPill = document.getElementById('bk-active-sec-pill');

  function showToast(msg, isErr) {
    $toast.textContent = msg;
    $toast.className = 'bk-toast ' + (isErr ? 'err' : 'ok');
    clearTimeout(window.__bkToastTimer);
    window.__bkToastTimer = setTimeout(() => { $toast.className = 'bk-toast'; }, 6000);
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function api(method, subPath, body) {
    const opts = { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } };
    if (body !== undefined && method !== 'GET') opts.body = JSON.stringify(body);
    const res = await fetch('/ws-json/bk-scanai/v1/admin/' + subPath, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || ('Request failed (' + res.status + ')'));
    return data;
  }

  function renderNav() {
    if ($activeSecPill) {
      const match = SECTIONS.find(x => x[0] === state.section);
      if (match) {
        $activeSecPill.textContent = `${match[1]} · ${match[2]}`;
      } else {
        $activeSecPill.textContent = state.section;
      }
    }
  }

  async function loadAllNeeded(sec) {
    const needsConfig = [
      'features','dashboard-ui','homepage','doc-processing','ocr','spreadsheet',
      'ai-providers','extraction-prompts','validation','cross-verify','api-admin',
      'queue','db-search','billing','credits','roles','system','users'
    ];
    if (!state.config || needsConfig.includes(sec)) {
      state.config = (await api('GET', 'config')).config;
    }
    if (sec === 'overview') state.overview = (await api('GET', 'overview?days=' + state.overviewDays)).overview;
    if (sec === 'users' || sec === 'credits') state.users = (await api('GET', 'users')).users;
    if (['ai-providers','api-keys','extraction-prompts','features','db-search'].includes(sec)) {
      state.providers = (await api('GET', 'ai-providers')).providers;
    }
    if (sec === 'extraction-prompts') state.prompts = (await api('GET', 'prompts')).prompts;
    if (sec === 'cross-verify') state.crossHistory = (await api('GET', 'cross-verifications')).history;
    if (sec === 'api-admin') {
      const [kRes, tRes] = await Promise.all([api('GET', 'api-keys'), api('GET', 'api-traffic')]);
      state.apiKeys = kRes.apiKeys || [];
      state.apiTraffic = tRes;
    }
    if (sec === 'queue') state.queue = (await api('GET', 'queue')).queue;
    if (sec === 'db-search') state.dbHealth = (await api('GET', 'database/health')).health;
    if (sec === 'credits') {
      const [uRes, nRes] = await Promise.all([api('GET', 'ai-usage'), api('GET', 'notifications')]);
      state.usage = uRes;
      state.notifications = nRes.notifications || [];
    }
    if (sec === 'billing') state.billing = await api('GET', 'billing');
    if (sec === 'audit-logs') {
      const qs = 'audit-logs?category=' + encodeURIComponent(state.auditCategory) + '&search=' + encodeURIComponent(state.auditSearch);
      state.auditLogs = (await api('GET', qs)).logs;
    }
    if (sec === 'analytics-health') {
      const [rRes, hRes] = await Promise.all([api('GET', 'reports'), api('GET', 'system/health')]);
      state.reports = rRes;
      state.sysHealth = hRes;
    }
    if (sec === 'data-entry-admin') {
      const [deSet, deAn] = await Promise.all([
        api('GET', 'data-entry/settings'),
        api('GET', 'data-entry/analytics').catch(() => ({ analytics: null })),
      ]);
      state.dataEntrySettings = deSet.settings || {};
      state.dataEntryAnalytics = deAn.analytics || null;
    }
  }

  async function switchSection(sec) {
    state.section = sec;
    renderNav();
    const match = SECTIONS.find(x => x[0] === sec);
    const url = new URL(window.location.href);
    if (match) url.searchParams.set('slug', match[3]);
    url.searchParams.set('section', sec);
    window.history.replaceState({}, '', url.toString());
    $stage.innerHTML = '<div class="bk-card"><p>Loading live data from PostgreSQL...</p></div>';
    try {
      await loadAllNeeded(sec);
      renderSection();
    } catch (err) {
      $stage.innerHTML = `<div class="bk-card"><h2 style="color:#b91c1c;">Error Loading Section</h2><p>${esc(err.message)}</p></div>`;
    }
  }

  async function saveConfigPatch(patch, successMsg) {
    try {
      const res = await api('PUT', 'config', patch);
      state.config = res.config;
      showToast(successMsg || 'Configuration saved & synced to PostgreSQL.', false);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // 1. OVERVIEW
  function renderOverview() {
    const o = state.overview || { users:{}, documents:{}, billing:{}, ai:{}, apiTraffic:{} };
    const series = Array.isArray(o.documents.dailySeries) ? o.documents.dailySeries : [];
    const maxDay = Math.max(1, ...series.map(d => d.total || 0));
    return `
      <div class="bk-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h2>1. Platform Overview &amp; Live Operations</h2>
            <p class="sub" style="margin-bottom:0;">Real-time metrics across accounts, document extraction throughput, OCR accuracy, AI costs, REST traffic, and billing.</p>
          </div>
          <select id="bk-ov-days" class="bk-select" style="width:170px;">
            <option value="7" ${state.overviewDays===7?'selected':''}>Last 7 Days</option>
            <option value="30" ${state.overviewDays===30?'selected':''}>Last 30 Days</option>
            <option value="90" ${state.overviewDays===90?'selected':''}>Last 90 Days</option>
            <option value="0" ${state.overviewDays===0?'selected':''}>All Time</option>
          </select>
        </div>
        <div class="bk-kpi-grid">
          <div class="bk-kpi"><div class="bk-kpi-lbl">Total Accounts</div><div class="bk-kpi-val">${o.users.total||0}</div><div style="font-size:11px;color:#64748b;margin-top:4px;">${o.users.active||0} active · ${o.users.suspended||0} suspended</div></div>
          <div class="bk-kpi"><div class="bk-kpi-lbl">Documents (${state.overviewDays===0?'All':state.overviewDays+'d'})</div><div class="bk-kpi-val">${o.documents.total||0}</div><div style="font-size:11px;color:#64748b;margin-top:4px;">${(o.documents.totalPages||0).toLocaleString()} pages · ${((o.documents.totalStorageBytes||0)/(1024*1024)).toFixed(1)} MB</div></div>
          <div class="bk-kpi"><div class="bk-kpi-lbl">Pipeline Success Rate</div><div class="bk-kpi-val">${o.documents.successRate||100}%</div><div style="font-size:11px;color:#64748b;margin-top:4px;">OCR Avg: ${o.documents.avgOcrConfidencePct||96}% · ${o.documents.avgProcessingTimeMs||0}ms</div></div>
          <div class="bk-kpi"><div class="bk-kpi-lbl">AI Providers Active</div><div class="bk-kpi-val">${o.ai.activeProviders||0}/${o.ai.totalProviders||0}</div><div style="font-size:11px;color:#64748b;margin-top:4px;">${o.ai.totalCalls||0} calls · $${(o.ai.totalCostUsd||0).toFixed(4)}</div></div>
          <div class="bk-kpi"><div class="bk-kpi-lbl">REST API Traffic</div><div class="bk-kpi-val">${o.apiTraffic?.totalRequests||0}</div><div style="font-size:11px;color:#64748b;margin-top:4px;">${o.apiTraffic?.errorRatePct||0}% err · ${o.apiTraffic?.avgLatencyMs||0}ms</div></div>
          <div class="bk-kpi"><div class="bk-kpi-lbl">Total Revenue</div><div class="bk-kpi-val">$${(o.billing.totalRevenueUsd||0).toFixed(2)}</div><div style="font-size:11px;color:#64748b;margin-top:4px;">${o.billing.transactionCount||0} paid orders</div></div>
        </div>
      </div>

      <div class="bk-grid-2">
        <div class="bk-card">
          <h2>14-Day Document Volume</h2>
          <p class="sub">Completed vs failed document throughput per day.</p>
          ${series.length ? `
            <div class="bk-bar-row">
              ${series.map(d => {
                const h = Math.max(6, Math.round(((d.total||0)/maxDay)*78));
                return `<div class="bk-bar-col" title="${esc(d.date)}: ${d.total} docs (${d.failed} failed)">
                  <div style="font-size:10px;color:#475569;font-weight:700;">${d.total}</div>
                  <div class="bk-bar-fill" style="height:${h}px;${d.failed>0?'background:linear-gradient(180deg,#ef4444 25%,#2563eb 25%);':''}"></div>
                  <div style="font-size:9.5px;color:#64748b;">${esc(d.date.slice(5))}</div>
                </div>`;
              }).join('')}
            </div>` : '<p style="color:#64748b;font-size:12.5px;">No documents uploaded in selected window yet.</p>'}
        </div>
        <div class="bk-card">
          <h2>Status &amp; Plan Distribution</h2>
          <div class="bk-kpi-grid">
            <div class="bk-kpi"><div class="bk-kpi-lbl">Verified Clean</div><div class="bk-kpi-val" style="color:#15803d;">${o.documents.completed||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Needs Review</div><div class="bk-kpi-val" style="color:#b45309;">${o.documents.needsReview||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Failed</div><div class="bk-kpi-val" style="color:#b91c1c;">${o.documents.failed||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Starter / Pro / Ent</div><div class="bk-kpi-val" style="font-size:16px;">${o.users.byPlan?.starter||0} / ${o.users.byPlan?.professional||0} / ${o.users.byPlan?.enterprise||0}</div></div>
          </div>
        </div>
      </div>`;
  }

  // 2. USERS
  function renderUsers() {
    const q = state.userSearch.trim().toLowerCase();
    const plans = (state.config?.subscriptionPlans || []).map(p => p.id);
    const planOpts = plans.length ? plans : ['starter','professional','enterprise'];
    const list = state.users.filter(u => {
      if (state.userRoleFilter !== 'all' && u.role !== state.userRoleFilter) return false;
      return !q || u.email.toLowerCase().includes(q) || (u.displayName||'').toLowerCase().includes(q);
    });
    const det = state.selectedUserDetails;
    return `
      <div class="bk-card">
        <h2>2. User Management &amp; Activity Inspector</h2>
        <p class="sub">Invite/create users, edit RBAC roles, change subscription tiers &amp; credits, reset passwords, suspend/restore accounts, and inspect user activity.</p>
        <form id="bk-create-user-form" class="bk-grid-3" style="margin-bottom:14px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
          <div class="bk-field"><label>Email</label><input class="bk-input" name="email" type="email" placeholder="analyst@company.com" required /></div>
          <div class="bk-field"><label>Display Name</label><input class="bk-input" name="displayName" placeholder="Full Name" /></div>
          <div class="bk-field"><label>Role</label><select class="bk-select" name="role">${ALL_ROLES.map(r => `<option value="${r}" ${r==='user'?'selected':''}>${r}</option>`).join('')}</select></div>
          <div class="bk-field"><label>Plan</label><select class="bk-select" name="plan">${planOpts.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}</select></div>
          <div class="bk-field"><label>Initial Credits</label><input class="bk-input" name="creditsBalance" type="number" value="500" /></div>
          <div class="bk-field" style="align-self:end;"><button type="submit" class="bk-btn bk-btn-primary" style="width:100%;justify-content:center;">+ Create / Invite User</button></div>
        </form>

        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <input id="bk-user-search" class="bk-input" style="max-width:290px;" placeholder="Search email or display name..." value="${esc(state.userSearch)}" />
          <select id="bk-user-role-flt" class="bk-select" style="max-width:190px;">
            <option value="all">All Roles</option>
            ${ALL_ROLES.map(r => `<option value="${r}" ${state.userRoleFilter===r?'selected':''}>${r}</option>`).join('')}
          </select>
        </div>

        <div class="bk-table-wrap">
          <table class="bk-table">
            <thead><tr><th>User</th><th>Role</th><th>Plan</th><th>Credits</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map(u => `
                <tr>
                  <td>
                    <div style="font-weight:700;">${esc(u.displayName || u.email.split('@')[0])}</div>
                    <div style="font-size:11px;color:#64748b;">${esc(u.email)}</div>
                  </td>
                  <td>
                    <select class="bk-select bk-u-role" data-uid="${esc(u.uid)}" style="min-width:135px;">
                      ${ALL_ROLES.map(r => `<option value="${r}" ${u.role===r?'selected':''}>${r}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    <select class="bk-select bk-u-plan" data-uid="${esc(u.uid)}" style="min-width:115px;">
                      ${planOpts.map(p => `<option value="${esc(p)}" ${u.plan===p?'selected':''}>${esc(p)}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    <input class="bk-input bk-u-credits" data-uid="${esc(u.uid)}" type="number" value="${u.creditsBalance}" style="width:88px;" />
                    <div style="font-size:10.5px;color:#64748b;">Used: ${u.creditsUsed}</div>
                  </td>
                  <td><span class="bk-badge ${u.status==='active'?'bk-b-green':'bk-b-red'}">${esc(u.status)}</span></td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="bk-btn bk-btn-primary bk-btn-sm bk-u-save" data-uid="${esc(u.uid)}">Save</button>
                    <button type="button" class="bk-btn bk-btn-sm bk-u-inspect" data-uid="${esc(u.uid)}">Activity</button>
                    <button type="button" class="bk-btn bk-btn-sm bk-u-resetpw" data-uid="${esc(u.uid)}">Reset PW</button>
                    <button type="button" class="bk-btn bk-btn-sm bk-u-toggle" data-uid="${esc(u.uid)}" data-next="${u.status==='active'?'suspended':'active'}">${u.status==='active'?'Suspend':'Activate'}</button>
                    ${u.role !== 'super_admin' ? `<button type="button" class="bk-btn bk-btn-danger bk-btn-sm bk-u-del" data-uid="${esc(u.uid)}">Del</button>` : ''}
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
      ${det ? `
        <div class="bk-card" style="border-color:#93c5fd;background:#eff6ff;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h2>User Activity Inspector — ${esc(det.profile.email)}</h2>
            <button type="button" id="bk-close-u-det" class="bk-btn bk-btn-sm">Close</button>
          </div>
          <p class="sub">Recent documents (${det.documents.length}), AI calls (${det.aiUsage.length}), billing transactions (${det.billingTransactions.length}).</p>
          <div class="bk-grid-2">
            <div class="bk-table-wrap" style="background:#fff;">
              <table class="bk-table">
                <thead><tr><th>Recent Documents</th><th>Type</th><th>Status</th></tr></thead>
                <tbody>${(det.documents||[]).slice(0,8).map(d => `<tr><td>${esc(d.filename)}</td><td>${esc(d.fileType)}</td><td><span class="bk-badge bk-b-slate">${esc(d.status)}</span></td></tr>`).join('') || '<tr><td colspan="3">No documents</td></tr>'}</tbody>
              </table>
            </div>
            <div class="bk-table-wrap" style="background:#fff;">
              <table class="bk-table">
                <thead><tr><th>AI Model</th><th>Tokens</th><th>Cost</th></tr></thead>
                <tbody>${(det.aiUsage||[]).slice(0,8).map(a => `<tr><td>${esc(a.model)}</td><td>${a.inputTokens+a.outputTokens}</td><td>$${Number(a.estimatedCostUsd).toFixed(4)}</td></tr>`).join('') || '<tr><td colspan="3">No AI telemetry</td></tr>'}</tbody>
              </table>
            </div>
          </div>
        </div>` : ''}`;
  }

  // 3. DASHBOARD FEATURES MATRIX
  function renderFeatures() {
    const d = state.config.dashboard;
    const modEntries = Object.entries(d.modules || {}).sort((a,b) => (a[1].order||99) - (b[1].order||99));
    const plans = (state.config.subscriptionPlans || []).map(p => p.id);
    const planOpts = plans.length ? plans : ['starter','professional','enterprise'];
    const provModels = Array.from(new Set(state.providers.flatMap(p => [p.defaultModel, ...(p.models||[])]).filter(Boolean)));
    const userAssignableRoles = ['super_admin','admin','analyst','user'];
    return `
      <form id="bk-feat-form" class="bk-card">
        <h2>3. User Dashboard Feature &amp; Access Management</h2>
        <p class="sub">Enable/disable User Dashboard features, toggle module maintenance locks, customize sidebar titles &amp; order, enforce role permissions, and bind per-feature AI models.</p>
        <div style="margin-bottom:12px;">
          <label class="bk-switch-row" style="max-width:440px;">
            <span>Global Platform Maintenance Mode (Lock User Processing)</span>
            <input type="checkbox" name="globalMaintenance" ${state.config.system.maintenanceMode?'checked':''} />
          </label>
        </div>
        <div class="bk-table-wrap">
          <table class="bk-table">
            <thead><tr><th>Module</th><th>Enabled</th><th>Maint.</th><th>Sidebar Label</th><th>Order</th><th>Min Plan</th><th>Allowed Roles</th><th>AI Model Override</th><th>Help Tooltip</th></tr></thead>
            <tbody>
              ${modEntries.map(([k, m]) => `
                <tr>
                  <td><code>${esc(k)}</code></td>
                  <td><input type="checkbox" name="m_en_${esc(k)}" ${m.enabled?'checked':''} /></td>
                  <td><input type="checkbox" name="m_mt_${esc(k)}" ${m.maintenanceMode?'checked':''} /></td>
                  <td><input class="bk-input" name="m_lbl_${esc(k)}" value="${esc(m.label)}" style="min-width:130px;" /></td>
                  <td><input class="bk-input" type="number" name="m_ord_${esc(k)}" value="${m.order||1}" style="width:62px;" /></td>
                  <td>
                    <select class="bk-select" name="m_plan_${esc(k)}" style="min-width:105px;">
                      ${planOpts.map(p => `<option value="${esc(p)}" ${(m.minPlan||'starter')===p?'selected':''}>${esc(p)}</option>`).join('')}
                    </select>
                  </td>
                  <td style="min-width:170px;">
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                      ${userAssignableRoles.map(r => `<label style="font-size:10.5px;display:inline-flex;align-items:center;gap:3px;"><input type="checkbox" name="m_role_${esc(k)}_${r}" ${(!m.allowedRoles || m.allowedRoles.includes(r))?'checked':''} />${r}</label>`).join('')}
                    </div>
                  </td>
                  <td>
                    <select class="bk-select" name="m_model_${esc(k)}" style="min-width:140px;">
                      <option value="">Default Task Route</option>
                      ${provModels.map(pm => `<option value="${esc(pm)}" ${m.aiModelOverride===pm?'selected':''}>${esc(pm)}</option>`).join('')}
                    </select>
                  </td>
                  <td><input class="bk-input" name="m_help_${esc(k)}" value="${esc(m.helpText||'')}" placeholder="Optional guide" style="min-width:130px;" /></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Feature Access Matrix</button></div>
      </form>`;
  }

  // 4. DASHBOARD UI & LIVE PREVIEW
  function renderDashboardUi() {
    const d = state.config.dashboard;
    const widgetEntries = Object.entries(d.widgets || {});
    const topbarEntries = Object.entries(d.topbar || {});
    const enabledMods = Object.entries(d.modules || {})
      .filter(([,m]) => m.enabled)
      .sort((a,b) => (a[1].order||99) - (b[1].order||99));
    const darkBg = d.defaultTheme === 'dark';
    return `
      <form id="bk-dashui-form" class="bk-adm-main">
        <div class="bk-card">
          <h2>4. Dashboard UI Layout, Branding &amp; Live Preview</h2>
          <p class="sub">Control User Dashboard branding copy, default theme &amp; language, welcome guide, widgets, and topbar utilities with instant visual preview.</p>
          <div class="bk-grid-2">
            <div class="bk-field"><label>Welcome Badge</label><input class="bk-input" name="welcomeBadge" value="${esc(d.welcomeBadge)}" /></div>
            <div class="bk-field"><label>Welcome Title</label><input class="bk-input" name="welcomeTitle" value="${esc(d.welcomeTitle)}" /></div>
            <div class="bk-field"><label>Welcome Subtitle</label><input class="bk-input" name="welcomeSubtitle" value="${esc(d.welcomeSubtitle)}" /></div>
            <div class="bk-field"><label>Sidebar Promo Title</label><input class="bk-input" name="promoTitle" value="${esc(d.promoTitle)}" /></div>
            <div class="bk-field"><label>Sidebar Promo Button</label><input class="bk-input" name="promoButtonText" value="${esc(d.promoButtonText)}" /></div>
            <div class="bk-field"><label>Recent Docs Limit</label><input class="bk-input" type="number" name="recentDocsLimit" value="${d.recentDocsLimit||6}" /></div>
            <div class="bk-field"><label>Default Start Tab</label>
              <select class="bk-select" name="defaultTab">
                ${['dashboard','upload','documents','validation','cross_verify','search','analytics','subscription','settings'].map(t => `<option value="${t}" ${d.defaultTab===t?'selected':''}>${t}</option>`).join('')}
              </select>
            </div>
            <div class="bk-field"><label>Default Language / Theme</label>
              <div style="display:flex;gap:8px;">
                <select class="bk-select" name="defaultLanguage"><option value="en" ${d.defaultLanguage==='en'?'selected':''}>English</option><option value="bn" ${d.defaultLanguage==='bn'?'selected':''}>বাংলা</option></select>
                <select class="bk-select" name="defaultTheme"><option value="light" ${d.defaultTheme==='light'?'selected':''}>Light</option><option value="dark" ${d.defaultTheme==='dark'?'selected':''}>Dark</option></select>
              </div>
            </div>
          </div>
          <div class="bk-field" style="margin-top:10px;"><label>Workspace Onboarding Help Text</label><input class="bk-input" name="helpGuideText" value="${esc(d.helpGuideText||'')}" /></div>
        </div>

        <div class="bk-card">
          <h2>Widget &amp; Topbar Visibility</h2>
          <div class="bk-grid-3">
            ${widgetEntries.map(([k, v]) => `<label class="bk-switch-row"><span>${esc(k)}</span><input type="checkbox" name="w_${esc(k)}" ${v?'checked':''} /></label>`).join('')}
            ${topbarEntries.map(([k, v]) => `<label class="bk-switch-row"><span>Topbar: ${esc(k)}</span><input type="checkbox" name="tb_${esc(k)}" ${v?'checked':''} /></label>`).join('')}
          </div>
          <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Dashboard UI Configuration</button></div>
        </div>

        <div class="bk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div><h2>Interactive User Dashboard Preview</h2><p class="sub" style="margin-bottom:0;">Live representation of how standard users currently see the workspace.</p></div>
            <a href="/?tab=dashboard" class="bk-btn bk-btn-sm">Launch Live User App ↗</a>
          </div>
          <div class="bk-preview-box" style="background:${darkBg?'#0f172a':'#f8fafc'};color:${darkBg?'#f8fafc':'#0f172a'};display:grid;grid-template-columns:190px 1fr;min-height:240px;">
            <div style="background:${darkBg?'#020617':'#ffffff'};border-right:1px solid ${darkBg?'#1e293b':'#e2e8f0'};padding:12px;">
              <div style="font-weight:800;font-size:13px;margin-bottom:10px;color:#2563eb;">${esc(state.config.homepage.siteName)}</div>
              ${enabledMods.map(([k,m]) => `<div style="padding:5px 8px;margin-bottom:3px;border-radius:6px;font-size:11.5px;font-weight:600;background:${k===d.defaultTab?'#2563eb':'transparent'};color:${k===d.defaultTab?'#fff':(darkBg?'#cbd5e1':'#475569')};">${esc(m.label)} ${m.maintenanceMode?'(Maint)':''}</div>`).join('')}
            </div>
            <div style="padding:14px;">
              ${state.config.notificationTemplates.globalBannerEnabled ? `<div style="background:#fef3c7;color:#92400e;padding:6px 10px;border-radius:6px;font-size:11px;font-weight:700;margin-bottom:8px;">${esc(state.config.notificationTemplates.globalBannerText||'Announcement active')}</div>` : ''}
              ${d.widgets.showHeroBanner ? `<div style="padding:12px;border-radius:10px;background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;margin-bottom:10px;"><div style="font-size:10px;opacity:.85;">${esc(d.welcomeBadge)}</div><div style="font-size:15px;font-weight:800;">${esc(d.welcomeTitle)}</div><div style="font-size:11.5px;opacity:.9;">${esc(d.welcomeSubtitle)}</div></div>` : ''}
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${d.widgets.showKpiCards ? '<span class="bk-badge bk-b-blue">KPI Cards ON</span>' : ''}
                ${d.widgets.showProcessingAnalyticsChart ? '<span class="bk-badge bk-b-green">Analytics Chart ON</span>' : ''}
                ${d.widgets.showRecentDocumentsTable ? '<span class="bk-badge bk-b-slate">Recent Docs (' + (d.recentDocsLimit||6) + ')</span>' : ''}
                ${d.widgets.showCreditUsageWidget ? '<span class="bk-badge bk-b-amber">Credits Widget ON</span>' : ''}
              </div>
            </div>
          </div>
        </div>
      </form>`;
  }

  // 5. HOMEPAGE & SEO
  function renderHomepage() {
    const h = state.config.homepage;
    const navEntries = Object.entries(h.navLinks || {});
    const secEntries = Object.entries(h.sections || {});
    const faqs = Array.isArray(h.faqs) ? h.faqs : [];
    return `
      <form id="bk-hp-form" class="bk-adm-main">
        <div class="bk-card">
          <h2>5. Website, Homepage &amp; SEO Manager</h2>
          <p class="sub">Manage landing page copy, branding, navigation links, sections, FAQ accordion items, and search-engine meta tags.</p>
          <div class="bk-grid-2">
            <div class="bk-field"><label>Brand / Site Name</label><input class="bk-input" name="siteName" value="${esc(h.siteName)}" /></div>
            <div class="bk-field"><label>Tagline</label><input class="bk-input" name="tagline" value="${esc(h.tagline)}" /></div>
            <div class="bk-field"><label>Hero Badge</label><input class="bk-input" name="badgeText" value="${esc(h.badgeText)}" /></div>
            <div class="bk-field"><label>Public Support Email</label><input class="bk-input" name="supportEmail" value="${esc(h.supportEmail||'support@bkscanai.com')}" /></div>
            <div class="bk-field"><label>Hero Headline</label><input class="bk-input" name="heroHeadline" value="${esc(h.heroHeadline)}" /></div>
            <div class="bk-field"><label>Hero Accent Word</label><input class="bk-input" name="heroAccentWord" value="${esc(h.heroAccentWord)}" /></div>
            <div class="bk-field"><label>Hero Subheadline</label><input class="bk-input" name="heroSubheadline" value="${esc(h.heroSubheadline)}" /></div>
            <div class="bk-field"><label>Hero Accent Subheadline</label><input class="bk-input" name="heroAccentSubheadline" value="${esc(h.heroAccentSubheadline)}" /></div>
            <div class="bk-field"><label>Primary CTA Text</label><input class="bk-input" name="primaryCtaText" value="${esc(h.primaryCtaText)}" /></div>
            <div class="bk-field"><label>Secondary CTA Text</label><input class="bk-input" name="secondaryCtaText" value="${esc(h.secondaryCtaText)}" /></div>
          </div>
          <div class="bk-field" style="margin-top:10px;"><label>Hero Description</label><textarea class="bk-textarea" name="heroDescription" rows="2">${esc(h.heroDescription)}</textarea></div>
          <div class="bk-grid-2" style="margin-top:10px;">
            <div class="bk-field"><label>SEO Page Title (&lt;title&gt;)</label><input class="bk-input" name="seoTitle" value="${esc(h.seoTitle||'')}" /></div>
            <div class="bk-field"><label>Footer Copyright Line</label><input class="bk-input" name="footerCopyright" value="${esc(h.footerCopyright||'')}" /></div>
          </div>
          <div class="bk-field" style="margin-top:10px;"><label>SEO Meta Description</label><textarea class="bk-textarea" name="metaDescription" rows="2">${esc(h.metaDescription||'')}</textarea></div>
        </div>

        <div class="bk-card">
          <h2>Navigation Links &amp; Homepage Sections</h2>
          <div class="bk-grid-3">
            ${navEntries.map(([k, v]) => `<label class="bk-switch-row"><span>Nav: ${esc(k)}</span><input type="checkbox" name="nav_${esc(k)}" ${v?'checked':''} /></label>`).join('')}
            ${secEntries.map(([k, v]) => `<label class="bk-switch-row"><span>Sec: ${esc(k)}</span><input type="checkbox" name="sec_${esc(k)}" ${v?'checked':''} /></label>`).join('')}
          </div>
        </div>

        <div class="bk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div><h2>Homepage FAQ Items</h2><p class="sub" style="margin-bottom:0;">Edit or add FAQ pairs displayed publicly.</p></div>
            <button type="button" id="bk-add-faq" class="bk-btn bk-btn-sm">+ Add FAQ</button>
          </div>
          <div id="bk-faq-list" style="display:grid;gap:8px;">
            ${faqs.map((f, idx) => `
              <div class="bk-faq-item" style="padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;display:grid;gap:6px;">
                <input class="bk-input bk-faq-q" data-idx="${idx}" value="${esc(f.question)}" placeholder="Question" />
                <textarea class="bk-textarea bk-faq-a" data-idx="${idx}" rows="2" placeholder="Answer">${esc(f.answer)}</textarea>
              </div>`).join('')}
          </div>
          <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Homepage &amp; SEO Config</button></div>
        </div>
      </form>`;
  }

  // 6. DOC PROCESSING RULES
  function renderDocProcessing() {
    const p = state.config.documentProcessing;
    const ul = state.config.dashboard.uploadLimits;
    return `
      <form id="bk-docproc-form" class="bk-card">
        <h2>6. Document Processing &amp; Ingestion Rules</h2>
        <p class="sub">Enforce file size/count caps, allowed formats, 1,000+ page PDF chunking, corrupted/password PDF policies, timeout/retry limits, and credit billing.</p>
        <div class="bk-grid-3">
          <div class="bk-field"><label>Max File Size (MB)</label><input class="bk-input" type="number" name="maxFileSizeMb" value="${p.maxFileSizeMb}" /></div>
          <div class="bk-field"><label>Max Files Per Upload Batch</label><input class="bk-input" type="number" name="maxFilesPerUpload" value="${p.maxFilesPerUpload||25}" /></div>
          <div class="bk-field"><label>Max PDF Pages Allowed</label><input class="bk-input" type="number" name="maxPdfPages" value="${p.maxPdfPages||1200}" /></div>
          <div class="bk-field"><label>Pages Per AI Chunk</label><input class="bk-input" type="number" name="maxPagesPerChunk" value="${p.maxPagesPerChunk}" /></div>
          <div class="bk-field"><label>Split / Merge Mode</label>
            <select class="bk-select" name="splitMergeMode">
              <option value="auto_chunk" ${p.splitMergeMode==='auto_chunk'?'selected':''}>Auto Chunk (Recommended)</option>
              <option value="split_by_page_count" ${p.splitMergeMode==='split_by_page_count'?'selected':''}>Split By Page Count</option>
              <option value="single_pass" ${p.splitMergeMode==='single_pass'?'selected':''}>Single Pass</option>
            </select>
          </div>
          <div class="bk-field"><label>Password-Protected PDF Policy</label>
            <select class="bk-select" name="passwordProtectedPdfPolicy">
              <option value="reject" ${p.passwordProtectedPdfPolicy==='reject'?'selected':''}>Reject With Clear Error</option>
              <option value="skip_encrypted" ${p.passwordProtectedPdfPolicy==='skip_encrypted'?'selected':''}>Flag For Manual Review</option>
            </select>
          </div>
          <div class="bk-field"><label>Worker Concurrency</label><input class="bk-input" type="number" name="batchConcurrency" value="${p.batchConcurrency}" /></div>
          <div class="bk-field"><label>Job Timeout (ms)</label><input class="bk-input" type="number" name="processingTimeoutMs" value="${p.processingTimeoutMs||120000}" /></div>
          <div class="bk-field"><label>Max Auto Retries</label><input class="bk-input" type="number" name="maxRetries" value="${p.maxRetries||2}" /></div>
          <div class="bk-field"><label>OCR Confidence Gate (0.3–0.99)</label><input class="bk-input" type="number" step="0.01" name="ocrConfidenceThreshold" value="${p.ocrConfidenceThreshold}" /></div>
          <div class="bk-field"><label>Math Tolerance ($)</label><input class="bk-input" type="number" step="0.01" name="mathTolerance" value="${p.mathTolerance}" /></div>
          <div class="bk-field"><label>Credits Per Document</label><input class="bk-input" type="number" name="creditsPerDocument" value="${ul.creditsPerDocument||1}" /></div>
        </div>
        <div style="margin:12px 0;padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
          <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Allowed Upload Formats</div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;">
            ${ALL_FMTS.map(f => `<label style="font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" name="dpfmt_${f}" ${(p.allowedFormats||ALL_FMTS).includes(f)?'checked':''} /> ${f}</label>`).join('')}
          </div>
        </div>
        <div class="bk-grid-2">
          <label class="bk-switch-row"><span>Corrupted File Detection</span><input type="checkbox" name="corruptedFileDetection" ${p.corruptedFileDetection?'checked':''} /></label>
          <label class="bk-switch-row"><span>Auto-Flag Duplicate Invoices &amp; Hashes</span><input type="checkbox" name="autoFlagDuplicates" ${p.autoFlagDuplicates?'checked':''} /></label>
          <label class="bk-switch-row"><span>Auto-Approve Clean Validation Runs</span><input type="checkbox" name="autoApproveCleanDocs" ${p.autoApproveCleanDocs?'checked':''} /></label>
          <label class="bk-switch-row"><span>Enforce User Credit Quotas</span><input type="checkbox" name="enforceCredits" ${ul.enforceCredits?'checked':''} /></label>
        </div>
        <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Document Processing Policy</button></div>
      </form>`;
  }

  // 7. OCR MANAGEMENT
  function renderOcr() {
    const o = state.config.ocr || {};
    const pp = o.preprocessing || {};
    const langs = ['en','bn','es','fr','de','ar','zh','ja'];
    return `
      <form id="bk-ocr-form" class="bk-card">
        <h2>7. OCR Engine &amp; Image Preprocessing Management</h2>
        <p class="sub">Configure primary/fallback OCR engines, supported OCR languages, confidence gates, DPI target, and low-quality scan remediation rules.</p>
        <div class="bk-grid-3">
          <div class="bk-field"><label>Primary OCR Engine</label>
            <select class="bk-select" name="defaultEngine">
              ${['gemini_vision','tesseract','paddleocr','google_docai','aws_textract'].map(e => `<option value="${e}" ${o.defaultEngine===e?'selected':''}>${e}</option>`).join('')}
            </select>
          </div>
          <div class="bk-field"><label>Fallback OCR Engine</label>
            <select class="bk-select" name="fallbackEngine">
              ${['gemini_vision','tesseract','paddleocr','none'].map(e => `<option value="${e}" ${o.fallbackEngine===e?'selected':''}>${e}</option>`).join('')}
            </select>
          </div>
          <div class="bk-field"><label>Confidence Threshold (0–1)</label><input class="bk-input" type="number" step="0.01" name="confidenceThreshold" value="${o.confidenceThreshold||0.78}" /></div>
          <div class="bk-field"><label>Target Preprocessing DPI</label><input class="bk-input" type="number" name="dpi" value="${pp.dpi||300}" /></div>
          <div class="bk-field"><label>Low Quality Handling Mode</label>
            <select class="bk-select" name="lowQualityMode">
              <option value="flag_review" ${pp.lowQualityMode==='flag_review'?'selected':''}>Flag for Manual Review</option>
              <option value="enhance_and_retry" ${pp.lowQualityMode==='enhance_and_retry'?'selected':''}>Enhance &amp; Retry OCR</option>
              <option value="strict_reject" ${pp.lowQualityMode==='strict_reject'?'selected':''}>Strict Reject Below Threshold</option>
            </select>
          </div>
        </div>
        <div style="margin:12px 0;padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
          <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Active OCR Languages</div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;">
            ${langs.map(l => `<label style="font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" name="ocrlang_${l}" ${(o.languages||[]).includes(l)?'checked':''} /> ${l.toUpperCase()}</label>`).join('')}
          </div>
        </div>
        <div class="bk-grid-3">
          <label class="bk-switch-row"><span>Contrast Boost</span><input type="checkbox" name="contrastBoost" ${pp.contrastBoost?'checked':''} /></label>
          <label class="bk-switch-row"><span>Auto Deskew Rotation</span><input type="checkbox" name="deskewRotation" ${pp.deskewRotation?'checked':''} /></label>
          <label class="bk-switch-row"><span>Noise Reduction</span><input type="checkbox" name="noiseReduction" ${pp.noiseReduction?'checked':''} /></label>
        </div>
        <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save OCR Policy</button></div>
      </form>`;
  }

  // 8. SPREADSHEET RULES
  function renderSpreadsheet() {
    const sp = state.config.spreadsheet || {};
    const cm = sp.columnMapping || {};
    return `
      <form id="bk-ss-form" class="bk-card">
        <h2>8. Excel &amp; CSV Processing Rules</h2>
        <p class="sub">Configure multi-sheet selection, header offset, formula handling, blank row handling, row caps, and column header alias mapping.</p>
        <div class="bk-grid-3">
          <label class="bk-switch-row"><span>Multi-Sheet Workbook Support</span><input type="checkbox" name="multiSheetEnabled" ${sp.multiSheetEnabled?'checked':''} /></label>
          <label class="bk-switch-row"><span>Auto-Detect Numeric/Date Types</span><input type="checkbox" name="autoDetectTypes" ${sp.autoDetectTypes?'checked':''} /></label>
          <div class="bk-field"><label>Sheet Selection Strategy</label>
            <select class="bk-select" name="sheetSelection">
              <option value="all" ${sp.sheetSelection==='all'?'selected':''}>All Worksheets</option>
              <option value="first" ${sp.sheetSelection==='first'?'selected':''}>First Sheet Only</option>
              <option value="named" ${sp.sheetSelection==='named'?'selected':''}>Named Sheets Only</option>
            </select>
          </div>
          <div class="bk-field"><label>Target Sheet Names (comma-separated)</label><input class="bk-input" name="targetSheetNames" value="${esc((sp.targetSheetNames||[]).join(', '))}" placeholder="Invoices, Ledger" /></div>
          <div class="bk-field"><label>Header Row Index (1-based)</label><input class="bk-input" type="number" name="headerRowIndex" value="${sp.headerRowIndex||1}" /></div>
          <div class="bk-field"><label>Max Rows Limit</label><input class="bk-input" type="number" name="maxRowsLimit" value="${sp.maxRowsLimit||10000}" /></div>
          <div class="bk-field"><label>Formula Mode</label>
            <select class="bk-select" name="formulaMode"><option value="evaluated" ${sp.formulaMode==='evaluated'?'selected':''}>Evaluated Values</option><option value="raw" ${sp.formulaMode==='raw'?'selected':''}>Raw Formulas</option></select>
          </div>
          <div class="bk-field"><label>Empty Row Policy</label>
            <select class="bk-select" name="emptyRowPolicy"><option value="skip" ${sp.emptyRowPolicy==='skip'?'selected':''}>Skip Blank Rows</option><option value="flag" ${sp.emptyRowPolicy==='flag'?'selected':''}>Flag Warning</option></select>
          </div>
          <div class="bk-field"><label>Default Currency / Date Format</label>
            <div style="display:flex;gap:8px;">
              <input class="bk-input" name="currencyDefault" value="${esc(sp.currencyDefault||'USD')}" />
              <input class="bk-input" name="dateFormat" value="${esc(sp.dateFormat||'YYYY-MM-DD')}" />
            </div>
          </div>
        </div>
        <h3>Header Alias Column Mapping (comma-separated)</h3>
        <div class="bk-grid-2">
          ${Object.entries(cm).map(([k, v]) => `<div class="bk-field"><label>Field: <code>${esc(k)}</code></label><input class="bk-input" name="cm_${esc(k)}" value="${esc(v)}" /></div>`).join('')}
        </div>
        <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Spreadsheet Rules</button></div>
      </form>`;
  }

  // 9. AI PROVIDERS & 15-TASK ROUTING
  function renderAiProviders() {
    const ai = state.config.aiServices;
    return `
      <div class="bk-adm-main">
        <div class="bk-card">
          <h2>9. AI API Provider Registry &amp; Health</h2>
          <p class="sub">Register Google Gemini, OpenAI, Anthropic Claude, or self-hosted/custom endpoints with automatic failover priority and connection testing.</p>
          <form id="bk-add-prov-form" class="bk-grid-3" style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:14px;">
            <div class="bk-field"><label>Provider Name</label><input class="bk-input" name="name" placeholder="OpenAI Backup" required /></div>
            <div class="bk-field"><label>Provider Type</label>
              <select class="bk-select" name="providerType"><option value="gemini">Google Gemini</option><option value="openai">OpenAI</option><option value="anthropic">Anthropic Claude</option><option value="self_hosted">Self-Hosted LLM</option><option value="custom">Custom OpenAI-Compatible</option></select>
            </div>
            <div class="bk-field"><label>Default Model</label><input class="bk-input" name="defaultModel" placeholder="gemini-4-hydrogen / gpt-4o-mini" required /></div>
            <div class="bk-field"><label>Base URL (Optional)</label><input class="bk-input" name="baseUrl" placeholder="https://api.openai.com/v1" /></div>
            <div class="bk-field"><label>Auth Header</label>
              <select class="bk-select" name="authType"><option value="google-genai">Google GenAI</option><option value="bearer">Bearer Token</option><option value="x-api-key">x-api-key (Claude)</option><option value="custom-header">Custom Header</option></select>
            </div>
            <div class="bk-field"><label>Priority (1 = highest)</label><input class="bk-input" type="number" name="priority" value="2" /></div>
            <div class="bk-field"><label>API Key (Encrypted at Rest)</label><input class="bk-input" type="password" name="apiKey" placeholder="sk-..." autocomplete="new-password" /></div>
            <label class="bk-switch-row" style="align-self:end;"><span>Primary</span><input type="checkbox" name="isPrimary" /></label>
            <div class="bk-field" style="align-self:end;"><button type="submit" class="bk-btn bk-btn-primary" style="width:100%;justify-content:center;">+ Register Provider</button></div>
          </form>

          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Provider</th><th>Type &amp; Model</th><th>Priority / Role</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${state.providers.map(p => `
                  <tr>
                    <td><div style="font-weight:700;">${esc(p.name)}</div><div style="font-size:11px;color:#64748b;">${esc(p.baseUrl || 'Managed SDK')} · Key: <code>${esc(p.keyHint || (p.useEnvFallback ? 'Env' : 'None'))}</code></div></td>
                    <td><span class="bk-badge bk-b-blue">${esc(p.providerType)}</span> <code style="font-size:11px;">${esc(p.defaultModel)}</code></td>
                    <td>Priority #${p.priority}<div style="font-size:10.5px;color:#64748b;">${p.isPrimary ? 'Primary' : (p.isFallback ? 'Fallback' : 'Manual')} · ${p.enabled ? 'Enabled' : 'Disabled'}</div></td>
                    <td><span class="bk-badge ${String(p.lastStatus||'').startsWith('Connected')?'bk-b-green':(String(p.lastStatus||'').startsWith('Error')?'bk-b-red':'bk-b-slate')}">${esc(p.lastStatus || 'Untested')}</span></td>
                    <td style="white-space:nowrap;">
                      <button type="button" class="bk-btn bk-btn-sm bk-p-test" data-id="${esc(p.id)}">Test</button>
                      <button type="button" class="bk-btn bk-btn-sm bk-p-toggle" data-id="${esc(p.id)}" data-en="${!p.enabled}">${p.enabled?'Disable':'Enable'}</button>
                      <button type="button" class="bk-btn bk-btn-sm bk-p-primary" data-id="${esc(p.id)}">Primary</button>
                      <button type="button" class="bk-btn bk-btn-danger bk-btn-sm bk-p-del" data-id="${esc(p.id)}">Del</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <form id="bk-aisvc-form" class="bk-card">
          <h2>AI Task Routing Matrix (15 Tasks) &amp; Failover Policy</h2>
          <p class="sub">Route OCR, financial extraction, verification, embeddings, and natural-language queries to specific providers.</p>
          <div class="bk-grid-3" style="margin-bottom:12px;">
            <label class="bk-switch-row"><span>Automatic Failover</span><input type="checkbox" name="autoFailover" ${ai.autoFailover?'checked':''} /></label>
            <div class="bk-field"><label>Max Retries</label><input class="bk-input" type="number" name="maxRetries" value="${ai.maxRetries}" /></div>
            <div class="bk-field"><label>Temperature</label><input class="bk-input" type="number" step="0.05" name="defaultTemperature" value="${ai.defaultTemperature}" /></div>
            <div class="bk-field"><label>Max Output Tokens</label><input class="bk-input" type="number" name="defaultMaxTokens" value="${ai.defaultMaxTokens}" /></div>
            <div class="bk-field"><label>Budget Alert (USD/mo)</label><input class="bk-input" type="number" name="monthlyBudgetAlertUsd" value="${ai.monthlyBudgetAlertUsd}" /></div>
          </div>
          <div class="bk-grid-3">
            ${ALL_TASKS.map(t => `
              <div class="bk-field"><label><code>${esc(t)}</code></label>
                <select class="bk-select" name="route_${t}">
                  <option value="">Auto (Primary / Priority)</option>
                  ${state.providers.map(p => `<option value="${esc(p.id)}" ${ai.taskRouting?.[t]===p.id?'selected':''}>${esc(p.name)} (${esc(p.defaultModel)})</option>`).join('')}
                </select>
              </div>`).join('')}
          </div>
          <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save AI Task Routing &amp; Failover</button></div>
        </form>
      </div>`;
  }

  // 10. AI API KEY VAULT
  function renderApiKeys() {
    return `
      <div class="bk-card">
        <h2>10. AI Provider Secret Vault (AES-256-GCM)</h2>
        <p class="sub">Rotate or assign provider credentials securely. Keys are encrypted server-side; raw secrets are never sent back to browsers.</p>
        <div class="bk-table-wrap">
          <table class="bk-table">
            <thead><tr><th>Provider</th><th>Stored Secret Hint</th><th>Env Fallback</th><th>Rotate / Set Key</th></tr></thead>
            <tbody>
              ${state.providers.map(p => `
                <tr>
                  <td><strong>${esc(p.name)}</strong><div style="font-size:11px;color:#64748b;">${esc(p.providerType)} · ${esc(p.defaultModel)}</div></td>
                  <td><code class="bk-badge ${p.hasApiKey ? 'bk-b-green' : 'bk-b-slate'}">${esc(p.keyHint || 'None stored')}</code></td>
                  <td>${p.useEnvFallback ? '<span class="bk-badge bk-b-blue">Enabled</span>' : 'No'}</td>
                  <td>
                    <div style="display:flex;gap:8px;align-items:center;">
                      <input type="password" class="bk-input bk-key-input" data-id="${esc(p.id)}" placeholder="Paste new API key..." style="max-width:250px;" autocomplete="new-password" />
                      <button type="button" class="bk-btn bk-btn-primary bk-btn-sm bk-key-save" data-id="${esc(p.id)}">Encrypt &amp; Save</button>
                      <button type="button" class="bk-btn bk-btn-danger bk-btn-sm bk-key-clear" data-id="${esc(p.id)}">Clear</button>
                    </div>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  // 11. EXTRACTION SCHEMA & PROMPT TEMPLATES
  function renderExtractionPrompts() {
    const ex = state.config.extractionConfig || {};
    const fields = ['invoiceNumber','invoiceDate','supplierName','customerName','subtotal','tax','total','currency','lineItems'];
    const pt = state.promptTestResult;
    return `
      <div class="bk-adm-main">
        <form id="bk-extcfg-form" class="bk-card">
          <h2>11A. Extraction Schema &amp; Anti-Hallucination Rules</h2>
          <p class="sub">Control extracted JSON fields, required keys, currency normalization, and strict anti-hallucination instructions.</p>
          <div class="bk-grid-3">
            <div class="bk-field"><label>Default Currency</label><input class="bk-input" name="currencyDefault" value="${esc(ex.currencyDefault||'USD')}" /></div>
            <div class="bk-field"><label>Allowed Currencies (comma-separated)</label><input class="bk-input" name="allowedCurrencies" value="${esc((ex.allowedCurrencies||[]).join(', '))}" /></div>
            <div class="bk-field"><label>Date Output Format</label><input class="bk-input" name="dateFormat" value="${esc(ex.dateFormat||'YYYY-MM-DD')}" /></div>
            <div class="bk-field"><label>Confidence Gate</label><input class="bk-input" type="number" step="0.01" name="confidenceThreshold" value="${ex.confidenceThreshold||0.78}" /></div>
            <label class="bk-switch-row" style="align-self:end;"><span>Strict Anti-Hallucination Mode</span><input type="checkbox" name="antiHallucinationStrict" ${ex.antiHallucinationStrict?'checked':''} /></label>
          </div>
          <div style="margin:10px 0;padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
            <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Enabled Extraction Fields</div>
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
              ${fields.map(f => `<label style="font-size:12px;font-weight:600;"><input type="checkbox" name="ef_${f}" ${ex.enabledFields?.[f]!==false?'checked':''} /> ${f}</label>`).join('')}
            </div>
          </div>
          <div class="bk-grid-2">
            <div class="bk-field"><label>Custom Schema Notes</label><textarea class="bk-textarea" name="customSchemaNotes" rows="2">${esc(ex.customSchemaNotes||'')}</textarea></div>
            <div class="bk-field"><label>Additional Admin Instructions</label><textarea class="bk-textarea" name="customInstructions" rows="2">${esc(ex.customInstructions||'')}</textarea></div>
          </div>
          <div style="margin-top:12px;"><button type="submit" class="bk-btn bk-btn-primary">Save Extraction Config</button></div>
        </form>

        <div class="bk-card">
          <h2>11B. Versioned AI Prompt Templates &amp; Live Sandbox Tester</h2>
          <p class="sub">Manage stored prompt templates by task/document type and test them live against sample text.</p>
          <form id="bk-prompt-form" style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:14px;display:grid;gap:10px;">
            <div class="bk-grid-3">
              <div class="bk-field"><label>Template Name</label><input class="bk-input" name="name" placeholder="EU VAT Invoice Extractor v2" required /></div>
              <div class="bk-field"><label>Task Type</label><select class="bk-select" name="taskType">${ALL_TASKS.map(t => `<option value="${t}" ${t==='invoice_extraction'?'selected':''}>${t}</option>`).join('')}</select></div>
              <div class="bk-field"><label>Document Type</label><input class="bk-input" name="documentType" value="invoice" /></div>
              <div class="bk-field"><label>Bind Provider (Optional)</label><select class="bk-select" name="providerId"><option value="">Auto</option>${state.providers.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
              <div class="bk-field"><label>Override Model (Optional)</label><input class="bk-input" name="model" placeholder="gemini-4-hydrogen" /></div>
              <label class="bk-switch-row" style="align-self:end;"><span>Active</span><input type="checkbox" name="isActive" checked /></label>
            </div>
            <div class="bk-field"><label>System Prompt</label><textarea class="bk-textarea" name="systemPrompt" rows="2" required>Extract ONLY directly observable financial values. Return null for uncertain fields.</textarea></div>
            <div class="bk-field"><label>User Prompt Template (supports {{filename}})</label><input class="bk-input" name="userTemplate" value="Extract invoice metadata and line items from {{filename}}." /></div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="submit" class="bk-btn bk-btn-primary">+ Save Prompt Template</button>
              <button type="button" id="bk-test-prompt-btn" class="bk-btn">Test System Prompt on Sample</button>
            </div>
          </form>
          ${pt ? `<div style="padding:10px;border:1px solid #93c5fd;background:#eff6ff;border-radius:8px;margin-bottom:12px;font-size:12px;">
            <strong>Test Output (${esc(pt.providerUsed)} / ${esc(pt.modelUsed)} · ${pt.latencyMs}ms):</strong>
            <pre style="white-space:pre-wrap;margin:6px 0 0;background:#fff;padding:8px;border-radius:6px;border:1px solid #dbeafe;">${esc(pt.ok ? JSON.stringify(pt.outputJson, null, 2) : pt.error)}</pre>
          </div>` : ''}
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Name</th><th>Task / Doc</th><th>Ver</th><th>Active</th><th>Actions</th></tr></thead>
              <tbody>
                ${state.prompts.map(p => `
                  <tr>
                    <td><strong>${esc(p.name)}</strong><div style="font-size:11px;color:#64748b;">${esc(p.systemPrompt.slice(0,95))}...</div></td>
                    <td><code>${esc(p.taskType)}</code> · ${esc(p.documentType)}</td>
                    <td>v${p.version}</td>
                    <td><span class="bk-badge ${p.isActive?'bk-b-green':'bk-b-slate'}">${p.isActive?'Active':'Draft'}</span></td>
                    <td>
                      <button type="button" class="bk-btn bk-btn-sm bk-prm-toggle" data-id="${esc(p.id)}" data-active="${!p.isActive}">${p.isActive?'Disable':'Activate'}</button>
                      <button type="button" class="bk-btn bk-btn-danger bk-btn-sm bk-prm-del" data-id="${esc(p.id)}">Del</button>
                    </td>
                  </tr>`).join('') || '<tr><td colspan="5">No templates saved yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 12. VALIDATION RULES
  function renderValidation() {
    const v = state.config.validationConfig || {};
    const toggles = [
      ['requireInvoiceNumber','Require Invoice Number'],
      ['requireInvoiceDate','Require Invoice Date'],
      ['requireSupplier','Require Supplier Name'],
      ['requireCustomer','Require Customer Name'],
      ['requireCurrency','Require Currency'],
      ['blockNegativeAmounts','Block Negative Subtotal / Tax / Total'],
      ['checkLineItemMath','Check Line-Item Qty × UnitPrice = Total'],
      ['checkSubtotalSum','Check Line-Items Sum = Subtotal'],
      ['checkTotalMath','Check Subtotal + Tax = Total'],
      ['detectDuplicates','Detect Duplicate Invoices & File Hashes'],
      ['ocrConfidenceCheck','Check OCR Confidence Threshold'],
    ];
    const rules = Array.isArray(v.customRules) ? v.customRules : [];
    return `
      <div class="bk-adm-main">
        <form id="bk-val-form" class="bk-card">
          <h2>12. Financial Validation Rules &amp; Custom Rule Builder</h2>
          <p class="sub">Toggle built-in accounting invariants and define custom threshold, regex, or mandatory review rules.</p>
          <div class="bk-grid-2">
            ${toggles.map(([k, lbl]) => `<label class="bk-switch-row"><span>${esc(lbl)}</span><input type="checkbox" name="vr_${k}" ${v[k]?'checked':''} /></label>`).join('')}
          </div>
          <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Validation Policy</button></div>
        </form>

        <div class="bk-card">
          <h3>Custom Financial Rules (${rules.length})</h3>
          <form id="bk-add-vrule-form" class="bk-grid-3" style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:12px;">
            <div class="bk-field"><label>Rule Name</label><input class="bk-input" name="name" placeholder="High Value Approval Gate" required /></div>
            <div class="bk-field"><label>Field</label><select class="bk-select" name="field">${['invoiceNumber','invoiceDate','supplierName','customerName','subtotal','tax','total','currency'].map(f => `<option value="${f}">${f}</option>`).join('')}</select></div>
            <div class="bk-field"><label>Operator</label><select class="bk-select" name="operator">${['required','gt','gte','lt','lte','equals','regex'].map(op => `<option value="${op}">${op}</option>`).join('')}</select></div>
            <div class="bk-field"><label>Threshold / Pattern</label><input class="bk-input" name="value" placeholder="50000" /></div>
            <div class="bk-field"><label>Severity</label><select class="bk-select" name="severity"><option value="warning">warning</option><option value="error">error</option></select></div>
            <div class="bk-field"><label>Error / Alert Message</label><input class="bk-input" name="message" placeholder="Exceeds automatic approval limit" required /></div>
            <label class="bk-switch-row"><span>Force Manual Review</span><input type="checkbox" name="requireManualReview" checked /></label>
            <div class="bk-field" style="align-self:end;"><button type="submit" class="bk-btn bk-btn-primary">+ Add Custom Rule</button></div>
          </form>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Rule</th><th>Condition</th><th>Severity</th><th>Review</th><th>Action</th></tr></thead>
              <tbody>
                ${rules.map(r => `
                  <tr>
                    <td><strong>${esc(r.name)}</strong><div style="font-size:11px;color:#64748b;">${esc(r.message)}</div></td>
                    <td><code>${esc(r.field)} ${esc(r.operator)} ${esc(r.value)}</code></td>
                    <td><span class="bk-badge ${r.severity==='error'?'bk-b-red':'bk-b-amber'}">${esc(r.severity)}</span></td>
                    <td>${r.requireManualReview?'Yes':'No'}</td>
                    <td><button type="button" class="bk-btn bk-btn-danger bk-btn-sm bk-vr-del" data-id="${esc(r.id)}">Remove</button></td>
                  </tr>`).join('') || '<tr><td colspan="5">No custom rules configured.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 13. CROSS-VERIFICATION
  function renderCrossVerify() {
    const cv = state.config.crossVerificationConfig || {};
    const mf = cv.matchFields || {};
    return `
      <div class="bk-adm-main">
        <form id="bk-cv-form" class="bk-card">
          <h2>13. Cross-Verification Engine &amp; Audit History</h2>
          <p class="sub">Control PDF-to-PDF and PDF-to-Excel comparison engines, tolerance thresholds, matched columns, and inspect tenant reconciliations.</p>
          <div class="bk-grid-3" style="margin-bottom:12px;">
            <label class="bk-switch-row"><span>Enable PDF-to-PDF Verification</span><input type="checkbox" name="pdfToPdfEnabled" ${cv.pdfToPdfEnabled?'checked':''} /></label>
            <label class="bk-switch-row"><span>Enable PDF-to-Excel Verification</span><input type="checkbox" name="pdfToExcelEnabled" ${cv.pdfToExcelEnabled?'checked':''} /></label>
            <label class="bk-switch-row"><span>Detect Missing Records</span><input type="checkbox" name="detectMissingRecords" ${cv.detectMissingRecords?'checked':''} /></label>
            <label class="bk-switch-row"><span>Detect Duplicate Records</span><input type="checkbox" name="detectDuplicateRecords" ${cv.detectDuplicateRecords?'checked':''} /></label>
            <div class="bk-field"><label>Comparison Tolerance ($)</label><input class="bk-input" type="number" step="0.01" name="tolerance" value="${cv.tolerance||0.02}" /></div>
            <div class="bk-field"><label>Discrepancy Severity</label><select class="bk-select" name="discrepancySeverity"><option value="error" ${cv.discrepancySeverity==='error'?'selected':''}>Error (Discrepancy)</option><option value="warning" ${cv.discrepancySeverity==='warning'?'selected':''}>Warning (Partial Match)</option></select></div>
          </div>
          <h3>Fields Compared Automatically</h3>
          <div class="bk-grid-3" style="margin-bottom:14px;">
            ${Object.entries(mf).map(([k, val]) => `<label class="bk-switch-row"><span>${esc(k)}</span><input type="checkbox" name="mf_${esc(k)}" ${val?'checked':''} /></label>`).join('')}
          </div>
          <button type="submit" class="bk-btn bk-btn-primary">Save Cross-Verification Policy</button>
        </form>

        <div class="bk-card">
          <h2>Recent Cross-Verification Executions (${state.crossHistory.length})</h2>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Mode</th><th>Source A</th><th>Source B</th><th>Score</th><th>Status</th><th>Summary</th></tr></thead>
              <tbody>
                ${state.crossHistory.slice(0,25).map(h => `
                  <tr>
                    <td><span class="bk-badge bk-b-blue">${esc(h.mode)}</span></td>
                    <td>${esc(h.docAName)}</td>
                    <td>${esc(h.docBName)}</td>
                    <td><strong>${h.matchScore}%</strong></td>
                    <td><span class="bk-badge ${h.overallStatus==='verified'?'bk-b-green':(h.overallStatus==='discrepancy'?'bk-b-red':'bk-b-amber')}">${esc(h.overallStatus)}</span></td>
                    <td style="font-size:11.5px;color:#475569;">${esc(h.summary)}</td>
                  </tr>`).join('') || '<tr><td colspan="6">No cross-verification runs logged yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 14. REST API GATEWAY & EXTERNAL API KEYS
  function renderApiAdmin() {
    const ac = state.config.apiAdminConfig || {};
    const eps = ac.endpoints || {};
    const tf = state.apiTraffic || { summary:{}, logs:[] };
    const sm = tf.summary || {};
    return `
      <div class="bk-adm-main">
        <form id="bk-apigw-form" class="bk-card">
          <h2>14A. REST API Gateway, Rate Limiting &amp; Endpoint Controls</h2>
          <p class="sub">Enable or shut down individual public REST endpoints globally and adjust rate-limit ceilings.</p>
          <div class="bk-grid-3" style="margin-bottom:12px;">
            <div class="bk-field"><label>Default Rate Limit (Req / Min)</label><input class="bk-input" type="number" name="rateLimitPerMin" value="${ac.rateLimitPerMin||120}" /></div>
            <div class="bk-field"><label>Max Request Payload (MB)</label><input class="bk-input" type="number" name="maxRequestMb" value="${ac.maxRequestMb||50}" /></div>
            <label class="bk-switch-row" style="align-self:end;"><span>Require API Key or JWT</span><input type="checkbox" name="requireApiKeyOrJwt" ${ac.requireApiKeyOrJwt?'checked':''} /></label>
          </div>
          <div class="bk-grid-3" style="margin-bottom:14px;">
            ${Object.entries(eps).map(([k,v]) => `<label class="bk-switch-row"><span>Endpoint: /${esc(k)}</span><input type="checkbox" name="ep_${esc(k)}" ${v?'checked':''} /></label>`).join('')}
          </div>
          <button type="submit" class="bk-btn bk-btn-primary">Save API Gateway Policy</button>
        </form>

        <div class="bk-card">
          <h2>14B. External API Key Issuance (Hashed SHA-256)</h2>
          <p class="sub">Issue scoped API keys (` + "`bk_live_...`" + `) for ERP, Zapier, or external service authentication via ` + "`X-API-Key`" + ` header.</p>
          ${state.lastCreatedApiSecret ? `
            <div style="padding:12px;border:1px solid #16a34a;background:#dcfce7;border-radius:8px;margin-bottom:12px;">
              <div style="font-weight:800;color:#14532d;font-size:12.5px;">Copy New API Key Now — Displayed Once Only:</div>
              <code style="display:block;margin-top:6px;padding:8px;background:#fff;border-radius:6px;font-size:13px;word-break:break-all;">${esc(state.lastCreatedApiSecret)}</code>
            </div>` : ''}
          <form id="bk-create-apikey-form" class="bk-grid-3" style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:12px;">
            <div class="bk-field"><label>Client / App Name</label><input class="bk-input" name="name" placeholder="SAP ERP Connector" required /></div>
            <div class="bk-field"><label>Rate Limit (req/min)</label><input class="bk-input" type="number" name="rateLimitPerMin" value="180" /></div>
            <div class="bk-field" style="align-self:end;"><button type="submit" class="bk-btn bk-btn-primary" style="width:100%;justify-content:center;">+ Issue API Key</button></div>
          </form>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Name</th><th>Prefix</th><th>Rate Limit</th><th>Status</th><th>Last Used</th><th>Action</th></tr></thead>
              <tbody>
                ${state.apiKeys.map(k => `
                  <tr>
                    <td><strong>${esc(k.name)}</strong></td>
                    <td><code>${esc(k.keyPrefix)}</code></td>
                    <td>${k.rateLimitPerMin}/min</td>
                    <td><span class="bk-badge ${k.enabled?'bk-b-green':'bk-b-red'}">${k.enabled?'Active':'Revoked'}</span></td>
                    <td>${esc(k.lastUsedAt ? String(k.lastUsedAt).slice(0,16) : 'Never')}</td>
                    <td>${k.enabled ? `<button type="button" class="bk-btn bk-btn-danger bk-btn-sm bk-ak-rev" data-id="${esc(k.id)}">Revoke</button>` : 'Revoked'}</td>
                  </tr>`).join('') || '<tr><td colspan="6">No external API keys issued yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="bk-card">
          <h2>14C. REST API Traffic &amp; Error Telemetry</h2>
          <div class="bk-kpi-grid" style="margin-bottom:12px;">
            <div class="bk-kpi"><div class="bk-kpi-lbl">Logged Requests</div><div class="bk-kpi-val">${sm.totalRequests||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Error Rate</div><div class="bk-kpi-val">${sm.errorRatePct||0}%</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Avg Latency</div><div class="bk-kpi-val">${sm.avgLatencyMs||0}ms</div></div>
          </div>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Time</th><th>Method</th><th>Endpoint</th><th>Status</th><th>Latency</th></tr></thead>
              <tbody>
                ${(tf.logs||[]).slice(0,20).map(l => `
                  <tr>
                    <td>${esc(String(l.createdAt).slice(11,19))}</td>
                    <td><code>${esc(l.method)}</code></td>
                    <td><code>${esc(l.endpoint)}</code></td>
                    <td><span class="bk-badge ${l.statusCode<400?'bk-b-green':'bk-b-red'}">${l.statusCode}</span></td>
                    <td>${l.latencyMs}ms</td>
                  </tr>`).join('') || '<tr><td colspan="5">No API traffic logged yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 15. PROCESSING QUEUE
  function renderQueue() {
    const q = state.queue || { counts:{}, jobs:[] };
    const qc = state.config.queueConfig || {};
    return `
      <div class="bk-adm-main">
        <form id="bk-qcfg-form" class="bk-card">
          <h2>15A. Background Worker &amp; Queue Configuration</h2>
          <p class="sub">Tune concurrency limits, backoff retries, job timeouts, and monitor live document pipeline execution.</p>
          <div class="bk-grid-3">
            <div class="bk-field"><label>Worker Concurrency (1–8)</label><input class="bk-input" type="number" name="workerConcurrency" value="${qc.workerConcurrency||2}" /></div>
            <div class="bk-field"><label>Max Retries</label><input class="bk-input" type="number" name="maxRetries" value="${qc.maxRetries||2}" /></div>
            <div class="bk-field"><label>Retry Backoff (ms)</label><input class="bk-input" type="number" name="retryBackoffMs" value="${qc.retryBackoffMs||1500}" /></div>
            <div class="bk-field"><label>Job Timeout (ms)</label><input class="bk-input" type="number" name="jobTimeoutMs" value="${qc.jobTimeoutMs||120000}" /></div>
            <div class="bk-field"><label>Default Job Priority (1–10)</label><input class="bk-input" type="number" name="defaultPriority" value="${qc.defaultPriority||5}" /></div>
            <label class="bk-switch-row" style="align-self:end;"><span>Scheduled Batch Processing</span><input type="checkbox" name="scheduledBatchEnabled" ${qc.scheduledBatchEnabled?'checked':''} /></label>
          </div>
          <div style="margin-top:12px;"><button type="submit" class="bk-btn bk-btn-primary">Save Queue Policy</button></div>
        </form>

        <div class="bk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div><h2>15B. Live Processing Queue Monitor</h2><p class="sub" style="margin-bottom:0;">Active Workers: ${q.activeWorkers||0}/${q.workerConcurrency||2} · In-Memory Pending: ${q.pendingInMemory||0}</p></div>
            <button type="button" id="bk-retry-all-failed" class="bk-btn bk-btn-primary bk-btn-sm">Retry All Failed / Cancelled</button>
          </div>
          <div class="bk-kpi-grid" style="margin-bottom:12px;">
            <div class="bk-kpi"><div class="bk-kpi-lbl">Queued</div><div class="bk-kpi-val">${q.counts.queued||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">In Progress</div><div class="bk-kpi-val">${q.counts.processing||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Completed</div><div class="bk-kpi-val" style="color:#15803d;">${q.counts.completed||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Failed / Cancelled</div><div class="bk-kpi-val" style="color:#b91c1c;">${(q.counts.failed||0)+(q.counts.cancelled||0)}</div></div>
          </div>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Document</th><th>Stage</th><th>Progress</th><th>Status</th><th>Controls</th></tr></thead>
              <tbody>
                ${(q.jobs||[]).slice(0,30).map(j => `
                  <tr>
                    <td><strong>${esc(j.filename)}</strong><div style="font-size:10.5px;color:#64748b;">${esc(j.fileType)} · ${esc(j.id)}</div></td>
                    <td>${esc(j.currentStage)}</td>
                    <td>${j.progressPercent}%</td>
                    <td><span class="bk-badge ${j.status==='completed'?'bk-b-green':(j.status==='failed'||j.status==='cancelled'?'bk-b-red':'bk-b-blue')}">${esc(j.status)}</span></td>
                    <td style="white-space:nowrap;">
                      <button type="button" class="bk-btn bk-btn-sm bk-q-retry" data-id="${esc(j.id)}">Retry</button>
                      ${['queued','parsing','extracting','validating'].includes(j.status) ? `<button type="button" class="bk-btn bk-btn-danger bk-btn-sm bk-q-cancel" data-id="${esc(j.id)}">Cancel</button>` : ''}
                    </td>
                  </tr>`).join('') || '<tr><td colspan="5">Queue is empty.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 16. DATABASE & SEARCH ENGINE
  function renderDbSearch() {
    const dbh = state.dbHealth || { exactCounts:{}, tables:[] };
    const sc = state.config.searchConfig || {};
    const flt = sc.filters || {};
    return `
      <div class="bk-adm-main">
        <div class="bk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <h2>16A. Cloud SQL PostgreSQL Health &amp; Backup Export</h2>
              <p class="sub" style="margin-bottom:0;">Database: <code>${esc(dbh.databaseName)}</code> (${esc(dbh.postgresVersion)}) · Ping: ${dbh.latencyMs||0}ms · Size: ${((dbh.databaseSizeBytes||0)/(1024*1024)).toFixed(2)} MB</p>
            </div>
            <button type="button" id="bk-db-backup-btn" class="bk-btn bk-btn-primary">Download Full JSON Backup</button>
          </div>
          <div class="bk-kpi-grid" style="margin-bottom:12px;">
            <div class="bk-kpi"><div class="bk-kpi-lbl">Users</div><div class="bk-kpi-val">${dbh.exactCounts.users||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Documents</div><div class="bk-kpi-val">${dbh.exactCounts.documents||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Prompts / Keys</div><div class="bk-kpi-val">${dbh.exactCounts.aiPrompts||0} / ${dbh.exactCounts.apiKeys||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Audit Records</div><div class="bk-kpi-val">${dbh.exactCounts.auditLogs||0}</div></div>
          </div>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>PostgreSQL Table</th><th>Approx Live Tuples</th><th>Relation Storage</th></tr></thead>
              <tbody>${(dbh.tables||[]).map(t => `<tr><td><code>${esc(t.tableName)}</code></td><td>${t.approxRows.toLocaleString()}</td><td>${(t.totalBytes/1024).toFixed(1)} KB</td></tr>`).join('')}</tbody>
            </table>
          </div>
        </div>

        <form id="bk-searchcfg-form" class="bk-card">
          <h2>16B. Search Engine &amp; Vector Indexing Policy</h2>
          <p class="sub">Control keyword, full-text, semantic vector similarity weights, max returned results, and visible user search filters.</p>
          <div class="bk-grid-3" style="margin-bottom:12px;">
            <label class="bk-switch-row"><span>Keyword Search</span><input type="checkbox" name="keywordEnabled" ${sc.keywordEnabled?'checked':''} /></label>
            <label class="bk-switch-row"><span>Full-Text Transcript Search</span><input type="checkbox" name="fullTextEnabled" ${sc.fullTextEnabled?'checked':''} /></label>
            <label class="bk-switch-row"><span>Semantic Vector Search</span><input type="checkbox" name="semanticEnabled" ${sc.semanticEnabled?'checked':''} /></label>
            <div class="bk-field"><label>Default Search Mode</label>
              <select class="bk-select" name="defaultMode">
                <option value="hybrid" ${sc.defaultMode==='hybrid'?'selected':''}>Hybrid</option>
                <option value="semantic" ${sc.defaultMode==='semantic'?'selected':''}>Semantic</option>
                <option value="keyword" ${sc.defaultMode==='keyword'?'selected':''}>Keyword</option>
              </select>
            </div>
            <div class="bk-field"><label>Semantic Weight (0–1)</label><input class="bk-input" type="number" step="0.05" name="semanticWeight" value="${sc.semanticWeight||0.45}" /></div>
            <div class="bk-field"><label>Max Search Results Limit</label><input class="bk-input" type="number" name="resultLimit" value="${sc.resultLimit||50}" /></div>
            <div class="bk-field"><label>Embedding Model</label><input class="bk-input" name="embeddingProvider" value="${esc(sc.embeddingProvider||'gemini-embedding-2')}" /></div>
            <div class="bk-field"><label>Vector Strategy</label>
              <select class="bk-select" name="vectorStrategy">
                <option value="provider_cosine" ${sc.vectorStrategy==='provider_cosine'?'selected':''}>Provider Embedding Cosine</option>
                <option value="trigram_hybrid" ${sc.vectorStrategy==='trigram_hybrid'?'selected':''}>Fast Local Trigram Only</option>
              </select>
            </div>
          </div>
          <h3>Visible User Dashboard Search Filters</h3>
          <div class="bk-grid-3" style="margin-bottom:14px;">
            ${Object.entries(flt).map(([k,v]) => `<label class="bk-switch-row"><span>Filter: ${esc(k)}</span><input type="checkbox" name="sf_${esc(k)}" ${v?'checked':''} /></label>`).join('')}
          </div>
          <button type="submit" class="bk-btn bk-btn-primary">Save Search &amp; Indexing Policy</button>
        </form>
      </div>`;
  }

  // 17. PLANS & BILLING
  function renderBilling() {
    const plans = Array.isArray(state.config.subscriptionPlans) ? state.config.subscriptionPlans : [];
    const b = state.billing || { transactions: [] };
    return `
      <div class="bk-adm-main">
        <form id="bk-plans-form" class="bk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div><h2>17A. Dynamic Subscription Plans &amp; Quotas</h2><p class="sub" style="margin-bottom:0;">Configure monthly/annual pricing, document caps, credits, max upload sizes, and token quotas synced to Billing.</p></div>
            <button type="button" id="bk-add-plan-btn" class="bk-btn bk-btn-sm">+ Add Plan Tier</button>
          </div>
          <div style="display:grid;gap:12px;">
            ${plans.map((pl, idx) => `
              <div class="bk-plan-item" data-idx="${idx}" style="padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;">
                <div class="bk-grid-3">
                  <div class="bk-field"><label>Plan ID</label><input class="bk-input bk-pl-id" value="${esc(pl.id)}" /></div>
                  <div class="bk-field"><label>Display Name</label><input class="bk-input bk-pl-name" value="${esc(pl.name)}" /></div>
                  <div class="bk-field"><label>Highlight Tag</label><input class="bk-input bk-pl-hl" value="${esc(pl.highlight||'')}" /></div>
                  <div class="bk-field"><label>Monthly ($)</label><input class="bk-input bk-pl-mo" type="number" value="${pl.monthlyPriceUsd}" /></div>
                  <div class="bk-field"><label>Annual ($/mo)</label><input class="bk-input bk-pl-yr" type="number" value="${pl.annualPriceUsd}" /></div>
                  <div class="bk-field"><label>Monthly Credits</label><input class="bk-input bk-pl-cr" type="number" value="${pl.monthlyCredits}" /></div>
                  <div class="bk-field"><label>Monthly Doc Limit</label><input class="bk-input bk-pl-docs" type="number" value="${pl.monthlyDocLimit}" /></div>
                  <div class="bk-field"><label>Max File Size (MB)</label><input class="bk-input bk-pl-mb" type="number" value="${pl.maxFileSizeMb||50}" /></div>
                  <label class="bk-switch-row" style="align-self:end;"><span>Active Publicly</span><input type="checkbox" class="bk-pl-act" ${pl.active?'checked':''} /></label>
                </div>
              </div>`).join('')}
          </div>
          <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Subscription Plans</button></div>
        </form>

        <div class="bk-card">
          <h2>17B. Billing Transactions Ledger</h2>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>Date</th><th>User UID</th><th>Plan</th><th>Cycle</th><th>Amount</th><th>Credits</th><th>Description</th></tr></thead>
              <tbody>
                ${(b.transactions||[]).map(t => `
                  <tr>
                    <td>${esc(String(t.createdAt).slice(0,16))}</td>
                    <td><code>${esc(t.userUid.slice(0,14))}</code></td>
                    <td><span class="bk-badge bk-b-blue">${esc(t.planId)}</span></td>
                    <td>${esc(t.billingCycle)}</td>
                    <td><strong>$${Number(t.amountUsd).toFixed(2)}</strong></td>
                    <td>+${t.creditsGranted}</td>
                    <td>${esc(t.description)}</td>
                  </tr>`).join('') || '<tr><td colspan="7">No transactions recorded yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 18. CREDITS & NOTIFICATIONS
  function renderCredits() {
    const u = state.usage || { summary:{}, logs:[] };
    const s = u.summary || {};
    const nt = state.config.notificationTemplates;
    return `
      <div class="bk-adm-main">
        <div class="bk-card">
          <h2>18A. Usage Telemetry &amp; Manual Credit Adjustments</h2>
          <div class="bk-kpi-grid" style="margin-bottom:12px;">
            <div class="bk-kpi"><div class="bk-kpi-lbl">AI Calls</div><div class="bk-kpi-val">${s.totalCalls||0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Total Tokens</div><div class="bk-kpi-val">${((s.totalInputTokens||0)+(s.totalOutputTokens||0)).toLocaleString()}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Estimated Spend</div><div class="bk-kpi-val">$${(s.totalCostUsd||0).toFixed(4)}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Failovers</div><div class="bk-kpi-val">${s.fallbackCount||0}</div></div>
          </div>
          <form id="bk-credit-adj-form" class="bk-grid-3" style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
            <div class="bk-field"><label>Target User</label>
              <select class="bk-select" name="userUid" required>
                ${state.users.map(usr => `<option value="${esc(usr.uid)}">${esc(usr.email)} (${usr.creditsBalance} cr)</option>`).join('')}
              </select>
            </div>
            <div class="bk-field"><label>Credit Delta (+/-)</label><input class="bk-input" type="number" name="creditsDelta" value="250" required /></div>
            <div class="bk-field"><label>Audit Note</label><input class="bk-input" name="description" value="Admin promotional credit top-up" /></div>
            <div class="bk-field" style="align-self:end;"><button type="submit" class="bk-btn bk-btn-primary">Apply Credits</button></div>
          </form>
        </div>

        <form id="bk-ntf-cfg-form" class="bk-card">
          <h2>18B. Global Workspace Banner &amp; Alert Triggers</h2>
          <div class="bk-grid-2">
            <label class="bk-switch-row"><span>Show Global Announcement Banner</span><input type="checkbox" name="globalBannerEnabled" ${nt.globalBannerEnabled?'checked':''} /></label>
            <label class="bk-switch-row"><span>Auto-Notify on Processing Failure</span><input type="checkbox" name="failedDocAlertEnabled" ${nt.failedDocAlertEnabled?'checked':''} /></label>
            <div class="bk-field"><label>Global Banner Message</label><input class="bk-input" name="globalBannerText" value="${esc(nt.globalBannerText||'')}" /></div>
            <div class="bk-field"><label>Low Credit Warning (%)</label><input class="bk-input" type="number" name="lowCreditThresholdPct" value="${nt.lowCreditThresholdPct}" /></div>
          </div>
          <div style="margin-top:12px;"><button type="submit" class="bk-btn bk-btn-primary">Save Notification Settings</button></div>
        </form>

        <form id="bk-ntf-send-form" class="bk-card">
          <h2>18C. Broadcast / User Notification Composer</h2>
          <div class="bk-grid-3">
            <div class="bk-field"><label>Title</label><input class="bk-input" name="title" placeholder="Scheduled Upgrade Notice" required /></div>
            <div class="bk-field"><label>Type</label><select class="bk-select" name="type"><option value="info">Info</option><option value="success">Success</option><option value="warning">Warning</option><option value="alert">Alert</option></select></div>
            <div class="bk-field"><label>Target UID (Blank = All)</label><input class="bk-input" name="targetUid" placeholder="Blank = Global broadcast" /></div>
          </div>
          <div class="bk-field" style="margin-top:10px;"><label>Message</label><textarea class="bk-textarea" name="message" rows="2" required></textarea></div>
          <div style="margin-top:12px;"><button type="submit" class="bk-btn bk-btn-primary">Send Notification</button></div>
        </form>
      </div>`;
  }

  // 19. ROLES & PERMISSIONS
  function renderRoles() {
    const roles = state.config.roles || {};
    return `
      <form id="bk-roles-form" class="bk-card">
        <h2>19. RBAC Roles &amp; Permissions Matrix</h2>
        <p class="sub">Configure role display names, descriptions, and comma-separated authorization scopes enforced across Admin &amp; User APIs.</p>
        <div style="display:grid;gap:10px;">
          ${Object.entries(roles).map(([rk, rv]) => `
            <div style="padding:11px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;">
              <div style="font-weight:800;margin-bottom:6px;">Role Key: <code>${esc(rk)}</code></div>
              <div class="bk-grid-2">
                <div class="bk-field"><label>Label</label><input class="bk-input" name="r_lbl_${esc(rk)}" value="${esc(rv.label)}" /></div>
                <div class="bk-field"><label>Permissions (comma-separated)</label><input class="bk-input" name="r_perm_${esc(rk)}" value="${esc((rv.permissions||[]).join(', '))}" /></div>
              </div>
              <div class="bk-field" style="margin-top:6px;"><label>Description</label><input class="bk-input" name="r_desc_${esc(rk)}" value="${esc(rv.description)}" /></div>
            </div>`).join('')}
        </div>
        <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save Roles &amp; Permissions</button></div>
      </form>`;
  }

  // 20. AUDIT LOGS
  function renderAuditLogs() {
    const cats = ['all','config','user_mgmt','ai_provider','billing','api_admin','queue','admin','auth','document'];
    return `
      <div class="bk-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h2>20. Activity Logs &amp; Security Audit Trails</h2>
            <p class="sub" style="margin-bottom:0;">Immutable audit record of config edits, RBAC changes, provider rotations, API key issuances, and queue actions.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="bk-audit-search" class="bk-input" style="width:200px;" placeholder="Filter actor or action..." value="${esc(state.auditSearch)}" />
            <select id="bk-audit-cat" class="bk-select" style="width:155px;">
              ${cats.map(c => `<option value="${c}" ${state.auditCategory===c?'selected':''}>${c}</option>`).join('')}
            </select>
            <button type="button" id="bk-audit-csv" class="bk-btn bk-btn-sm">Export CSV</button>
          </div>
        </div>
        <div class="bk-table-wrap">
          <table class="bk-table">
            <thead><tr><th>Timestamp</th><th>Actor</th><th>Category</th><th>Action</th><th>Target</th></tr></thead>
            <tbody>
              ${state.auditLogs.map(a => `
                <tr>
                  <td style="white-space:nowrap;">${esc(String(a.createdAt).slice(0,19).replace('T',' '))}</td>
                  <td>${esc(a.actorEmail || 'system')} <span class="bk-badge bk-b-slate">${esc(a.actorRole || '')}</span></td>
                  <td><span class="bk-badge bk-b-blue">${esc(a.category)}</span></td>
                  <td>${esc(a.action)}</td>
                  <td><code>${esc(a.targetId || '-')}</code></td>
                </tr>`).join('') || '<tr><td colspan="5">No audit entries logged yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  // 21. ANALYTICS & SYSTEM HEALTH
  function renderAnalyticsHealth() {
    const h = state.sysHealth || { services: [] };
    const r = state.reports || { topCreditUsers: [], usageLogs: [] };
    return `
      <div class="bk-adm-main">
        <div class="bk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <h2>21A. Live Infrastructure &amp; Pipeline Health Probes</h2>
              <p class="sub" style="margin-bottom:0;">Process Uptime: ${h.uptimeSec||0}s · RSS Memory: ${h.memoryMb||0} MB</p>
            </div>
            <button type="button" id="bk-reprobe-health" class="bk-btn bk-btn-sm">Refresh Health Probes</button>
          </div>
          <div class="bk-grid-3">
            ${(h.services||[]).map(sv => `
              <div class="bk-kpi">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div class="bk-kpi-lbl">${esc(sv.name)}</div>
                  <span class="bk-badge ${sv.status==='healthy'?'bk-b-green':(sv.status==='warning'?'bk-b-amber':'bk-b-red')}">${esc(sv.status)}</span>
                </div>
                <div style="font-size:12px;font-weight:600;color:#334155;margin-top:6px;">${esc(sv.detail)}</div>
              </div>`).join('')}
          </div>
        </div>

        <div class="bk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div><h2>21B. Usage Analytics &amp; Exportable Reports</h2><p class="sub" style="margin-bottom:0;">Top workspace credit consumers and cost telemetry.</p></div>
            <div style="display:flex;gap:8px;">
              <button type="button" id="bk-dl-json" class="bk-btn bk-btn-sm">Export JSON</button>
              <button type="button" id="bk-dl-csv" class="bk-btn bk-btn-primary bk-btn-sm">Export CSV</button>
            </div>
          </div>
          <div class="bk-table-wrap">
            <table class="bk-table">
              <thead><tr><th>User Email</th><th>Role</th><th>Plan</th><th>Credits Used</th><th>Remaining</th></tr></thead>
              <tbody>${(r.topCreditUsers||[]).map(u => `<tr><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${esc(u.plan)}</td><td>${u.creditsUsed}</td><td>${u.creditsBalance}</td></tr>`).join('') || '<tr><td colspan="5">No data.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // 22. SYSTEM CONFIGURATION
  function renderSystem() {
    const sy = state.config.system;
    return `
      <form id="bk-sys-form" class="bk-card">
        <h2>22. Global System Policy &amp; Webhooks</h2>
        <p class="sub">Platform maintenance switch, signup policies, default starter credits, audit retention, and outbound webhook notifications.</p>
        <div class="bk-grid-2">
          <label class="bk-switch-row"><span>Maintenance Mode (Pause User Processing)</span><input type="checkbox" name="maintenanceMode" ${sy.maintenanceMode?'checked':''} /></label>
          <label class="bk-switch-row"><span>Allow New User Registrations</span><input type="checkbox" name="registrationEnabled" ${sy.registrationEnabled?'checked':''} /></label>
          <label class="bk-switch-row"><span>Require Email Verification</span><input type="checkbox" name="requireEmailVerification" ${sy.requireEmailVerification?'checked':''} /></label>
          <div class="bk-field"><label>Audit Log Retention (Days)</label><input class="bk-input" type="number" name="auditRetentionDays" value="${sy.auditRetentionDays}" /></div>
          <div class="bk-field"><label>Default Starter Monthly Credits</label><input class="bk-input" type="number" name="defaultMonthlyCredits" value="${sy.defaultMonthlyCredits}" /></div>
          <div class="bk-field"><label>Platform Support Email</label><input class="bk-input" type="email" name="supportEmail" value="${esc(sy.supportEmail)}" /></div>
          <div class="bk-field"><label>Outbound Webhook URL</label><input class="bk-input" name="webhookUrl" value="${esc(sy.webhookUrl||'')}" placeholder="https://hooks.company.com/bkscanai" /></div>
        </div>
        <div style="margin-top:14px;"><button type="submit" class="bk-btn bk-btn-primary">Save System Policy</button></div>
      </form>`;
  }

  function bindSectionEvents() {
    const s = state.section;

    if (s === 'overview') {
      const sel = document.getElementById('bk-ov-days');
      if (sel) sel.onchange = () => { state.overviewDays = Number(sel.value); switchSection('overview'); };
    }

    if (s === 'users') {
      const srch = document.getElementById('bk-user-search');
      if (srch) srch.oninput = () => { state.userSearch = srch.value; renderSection(); };
      const rflt = document.getElementById('bk-user-role-flt');
      if (rflt) rflt.onchange = () => { state.userRoleFilter = rflt.value; renderSection(); };
      const cf = document.getElementById('bk-create-user-form');
      if (cf) cf.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(cf);
        try {
          await api('POST', 'users', {
            email: fd.get('email'), displayName: fd.get('displayName'),
            role: fd.get('role'), plan: fd.get('plan'), creditsBalance: Number(fd.get('creditsBalance')||500),
          });
          showToast('User created.', false); switchSection('users');
        } catch (err) { showToast(err.message, true); }
      };
      $stage.querySelectorAll('.bk-u-save').forEach(b => b.onclick = async () => {
        const uid = b.getAttribute('data-uid');
        const role = $stage.querySelector(`.bk-u-role[data-uid="${uid}"]`).value;
        const plan = $stage.querySelector(`.bk-u-plan[data-uid="${uid}"]`).value;
        const creditsBalance = Number($stage.querySelector(`.bk-u-credits[data-uid="${uid}"]`).value);
        try { await api('PATCH', 'users/' + encodeURIComponent(uid), { role, plan, creditsBalance }); showToast('User updated.', false); switchSection('users'); }
        catch (err) { showToast(err.message, true); }
      });
      $stage.querySelectorAll('.bk-u-inspect').forEach(b => b.onclick = async () => {
        try {
          const r = await api('GET', 'users/' + encodeURIComponent(b.getAttribute('data-uid')) + '/details');
          state.selectedUserDetails = r.details;
          renderSection();
        } catch (err) { showToast(err.message, true); }
      });
      const clsDet = document.getElementById('bk-close-u-det');
      if (clsDet) clsDet.onclick = () => { state.selectedUserDetails = null; renderSection(); };
      $stage.querySelectorAll('.bk-u-resetpw').forEach(b => b.onclick = async () => {
        try {
          const r = await api('POST', 'users/' + encodeURIComponent(b.getAttribute('data-uid')) + '/reset-password', {});
          showToast(r.firebaseLinkGenerated ? 'Password reset link generated & notice logged.' : 'Security reset notification logged for user.', false);
        } catch (err) { showToast(err.message, true); }
      });
      $stage.querySelectorAll('.bk-u-toggle').forEach(b => b.onclick = async () => {
        await api('PATCH', 'users/' + encodeURIComponent(b.getAttribute('data-uid')), { status: b.getAttribute('data-next') });
        showToast('User status updated.', false); switchSection('users');
      });
      $stage.querySelectorAll('.bk-u-del').forEach(b => b.onclick = async () => {
        await api('DELETE', 'users/' + encodeURIComponent(b.getAttribute('data-uid')));
        showToast('User deleted.', false); switchSection('users');
      });
    }

    if (s === 'features') {
      const f = document.getElementById('bk-feat-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const cur = state.config.dashboard;
        const modules = {};
        for (const k of Object.keys(cur.modules)) {
          const roles = ['super_admin','admin','analyst','user'].filter(r => fd.get(`m_role_${k}_${r}`) === 'on');
          modules[k] = {
            ...cur.modules[k],
            enabled: fd.get('m_en_' + k) === 'on',
            maintenanceMode: fd.get('m_mt_' + k) === 'on',
            label: String(fd.get('m_lbl_' + k) || cur.modules[k].label),
            order: Number(fd.get('m_ord_' + k) || cur.modules[k].order || 1),
            minPlan: String(fd.get('m_plan_' + k) || 'starter'),
            allowedRoles: roles.length ? roles : ['super_admin','admin','analyst','user'],
            aiModelOverride: String(fd.get('m_model_' + k) || '') || null,
            helpText: String(fd.get('m_help_' + k) || '') || undefined,
          };
        }
        await saveConfigPatch({
          system: { ...state.config.system, maintenanceMode: fd.get('globalMaintenance') === 'on' },
          dashboard: { ...cur, modules }
        }, 'Feature matrix & role gates saved.');
      };
    }

    if (s === 'dashboard-ui') {
      const f = document.getElementById('bk-dashui-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const cur = state.config.dashboard;
        const widgets = {};
        for (const k of Object.keys(cur.widgets)) widgets[k] = fd.get('w_' + k) === 'on';
        const topbar = {};
        for (const k of Object.keys(cur.topbar)) topbar[k] = fd.get('tb_' + k) === 'on';
        await saveConfigPatch({
          dashboard: {
            ...cur,
            welcomeBadge: String(fd.get('welcomeBadge')||''),
            welcomeTitle: String(fd.get('welcomeTitle')||''),
            welcomeSubtitle: String(fd.get('welcomeSubtitle')||''),
            promoTitle: String(fd.get('promoTitle')||''),
            promoButtonText: String(fd.get('promoButtonText')||''),
            helpGuideText: String(fd.get('helpGuideText')||''),
            recentDocsLimit: Number(fd.get('recentDocsLimit')||6),
            defaultTab: String(fd.get('defaultTab')||'dashboard'),
            defaultLanguage: String(fd.get('defaultLanguage')||'en'),
            defaultTheme: String(fd.get('defaultTheme')||'light'),
            widgets, topbar,
          }
        }, 'Dashboard UI & widgets updated.');
        renderSection();
      };
    }

    if (s === 'homepage') {
      const addFaq = document.getElementById('bk-add-faq');
      if (addFaq) addFaq.onclick = () => {
        state.config.homepage.faqs = [...(state.config.homepage.faqs||[]), { question: 'New Question', answer: 'Answer here...' }];
        renderSection();
      };
      const f = document.getElementById('bk-hp-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const cur = state.config.homepage;
        const navLinks = {};
        for (const k of Object.keys(cur.navLinks)) navLinks[k] = fd.get('nav_' + k) === 'on';
        const sections = {};
        for (const k of Object.keys(cur.sections)) sections[k] = fd.get('sec_' + k) === 'on';
        const faqs = Array.from(f.querySelectorAll('.bk-faq-item')).map(el => ({
          question: el.querySelector('.bk-faq-q').value.trim(),
          answer: el.querySelector('.bk-faq-a').value.trim(),
        })).filter(x => x.question && x.answer);
        await saveConfigPatch({
          homepage: {
            ...cur,
            siteName: String(fd.get('siteName')||'BK ScanAI'),
            tagline: String(fd.get('tagline')||''),
            badgeText: String(fd.get('badgeText')||''),
            supportEmail: String(fd.get('supportEmail')||''),
            heroHeadline: String(fd.get('heroHeadline')||''),
            heroAccentWord: String(fd.get('heroAccentWord')||''),
            heroSubheadline: String(fd.get('heroSubheadline')||''),
            heroAccentSubheadline: String(fd.get('heroAccentSubheadline')||''),
            primaryCtaText: String(fd.get('primaryCtaText')||''),
            secondaryCtaText: String(fd.get('secondaryCtaText')||''),
            heroDescription: String(fd.get('heroDescription')||''),
            footerCopyright: String(fd.get('footerCopyright')||''),
            seoTitle: String(fd.get('seoTitle')||''),
            metaDescription: String(fd.get('metaDescription')||''),
            navLinks, sections, faqs,
          }
        }, 'Homepage & SEO saved.');
      };
    }

    if (s === 'doc-processing') {
      const f = document.getElementById('bk-docproc-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const allowedFormats = ALL_FMTS.filter(fmt => fd.get('dpfmt_' + fmt) === 'on');
        const fmts = allowedFormats.length ? allowedFormats : ['PDF'];
        const maxFileSizeMb = Number(fd.get('maxFileSizeMb')||50);
        const maxFilesPerUpload = Number(fd.get('maxFilesPerUpload')||25);
        await saveConfigPatch({
          documentProcessing: {
            ...state.config.documentProcessing,
            maxFileSizeMb, maxFilesPerUpload,
            maxPdfPages: Number(fd.get('maxPdfPages')||1200),
            maxPagesPerChunk: Number(fd.get('maxPagesPerChunk')||25),
            splitMergeMode: String(fd.get('splitMergeMode')||'auto_chunk'),
            passwordProtectedPdfPolicy: String(fd.get('passwordProtectedPdfPolicy')||'reject'),
            batchConcurrency: Number(fd.get('batchConcurrency')||2),
            processingTimeoutMs: Number(fd.get('processingTimeoutMs')||120000),
            maxRetries: Number(fd.get('maxRetries')||2),
            ocrConfidenceThreshold: Number(fd.get('ocrConfidenceThreshold')||0.78),
            mathTolerance: Number(fd.get('mathTolerance')||0.02),
            allowedFormats: fmts,
            corruptedFileDetection: fd.get('corruptedFileDetection') === 'on',
            autoFlagDuplicates: fd.get('autoFlagDuplicates') === 'on',
            autoApproveCleanDocs: fd.get('autoApproveCleanDocs') === 'on',
          },
          dashboard: {
            ...state.config.dashboard,
            uploadLimits: {
              ...state.config.dashboard.uploadLimits,
              maxFileSizeMb, maxFilesPerUpload, allowedFormats: fmts,
              enforceCredits: fd.get('enforceCredits') === 'on',
              creditsPerDocument: Number(fd.get('creditsPerDocument')||1),
            }
          }
        }, 'Document processing rules saved.');
      };
    }

    if (s === 'ocr') {
      const f = document.getElementById('bk-ocr-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const languages = ['en','bn','es','fr','de','ar','zh','ja'].filter(l => fd.get('ocrlang_' + l) === 'on');
        await saveConfigPatch({
          ocr: {
            defaultEngine: String(fd.get('defaultEngine')||'gemini_vision'),
            fallbackEngine: String(fd.get('fallbackEngine')||'tesseract'),
            languages: languages.length ? languages : ['en'],
            confidenceThreshold: Number(fd.get('confidenceThreshold')||0.78),
            preprocessing: {
              dpi: Number(fd.get('dpi')||300),
              contrastBoost: fd.get('contrastBoost') === 'on',
              deskewRotation: fd.get('deskewRotation') === 'on',
              noiseReduction: fd.get('noiseReduction') === 'on',
              lowQualityMode: String(fd.get('lowQualityMode')||'flag_review'),
            }
          }
        }, 'OCR configuration saved.');
      };
    }

    if (s === 'spreadsheet') {
      const f = document.getElementById('bk-ss-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const curCm = state.config.spreadsheet.columnMapping || {};
        const columnMapping = {};
        for (const k of Object.keys(curCm)) columnMapping[k] = String(fd.get('cm_' + k) || curCm[k]);
        await saveConfigPatch({
          spreadsheet: {
            multiSheetEnabled: fd.get('multiSheetEnabled') === 'on',
            autoDetectTypes: fd.get('autoDetectTypes') === 'on',
            sheetSelection: String(fd.get('sheetSelection')||'all'),
            targetSheetNames: String(fd.get('targetSheetNames')||'').split(',').map(x => x.trim()).filter(Boolean),
            headerRowIndex: Number(fd.get('headerRowIndex')||1),
            maxRowsLimit: Number(fd.get('maxRowsLimit')||10000),
            formulaMode: String(fd.get('formulaMode')||'evaluated'),
            emptyRowPolicy: String(fd.get('emptyRowPolicy')||'skip'),
            currencyDefault: String(fd.get('currencyDefault')||'USD'),
            dateFormat: String(fd.get('dateFormat')||'YYYY-MM-DD'),
            columnMapping,
          }
        }, 'Spreadsheet & CSV rules saved.');
      };
    }

    if (s === 'ai-providers') {
      const f1 = document.getElementById('bk-add-prov-form');
      if (f1) f1.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f1);
        try {
          await api('POST', 'ai-providers', {
            name: fd.get('name'), providerType: fd.get('providerType'), defaultModel: fd.get('defaultModel'),
            baseUrl: fd.get('baseUrl'), authType: fd.get('authType'), priority: Number(fd.get('priority')||2),
            apiKey: fd.get('apiKey') || undefined, isPrimary: fd.get('isPrimary') === 'on', isFallback: true, enabled: true,
          });
          showToast('AI Provider registered.', false); switchSection('ai-providers');
        } catch (err) { showToast(err.message, true); }
      };
      $stage.querySelectorAll('.bk-p-test').forEach(b => b.onclick = async () => {
        const r = await api('POST', 'ai-providers/' + encodeURIComponent(b.getAttribute('data-id')) + '/test', {});
        showToast('Provider test: ' + r.test.statusText, !r.test.ok); switchSection('ai-providers');
      });
      $stage.querySelectorAll('.bk-p-toggle').forEach(b => b.onclick = async () => {
        const id = b.getAttribute('data-id'); const prov = state.providers.find(x => x.id === id);
        await api('PUT', 'ai-providers/' + encodeURIComponent(id), { ...prov, enabled: b.getAttribute('data-en') === 'true' });
        switchSection('ai-providers');
      });
      $stage.querySelectorAll('.bk-p-primary').forEach(b => b.onclick = async () => {
        const id = b.getAttribute('data-id'); const prov = state.providers.find(x => x.id === id);
        await api('PUT', 'ai-providers/' + encodeURIComponent(id), { ...prov, isPrimary: true, priority: 1 });
        showToast('Primary provider updated.', false); switchSection('ai-providers');
      });
      $stage.querySelectorAll('.bk-p-del').forEach(b => b.onclick = async () => {
        await api('DELETE', 'ai-providers/' + encodeURIComponent(b.getAttribute('data-id')));
        showToast('Provider deleted.', false); switchSection('ai-providers');
      });
      const f2 = document.getElementById('bk-aisvc-form');
      if (f2) f2.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f2);
        const taskRouting = {};
        for (const t of ALL_TASKS) taskRouting[t] = String(fd.get('route_' + t) || '') || null;
        await saveConfigPatch({
          aiServices: {
            autoFailover: fd.get('autoFailover') === 'on',
            maxRetries: Number(fd.get('maxRetries')||2),
            defaultTemperature: Number(fd.get('defaultTemperature')||0.1),
            defaultMaxTokens: Number(fd.get('defaultMaxTokens')||4096),
            monthlyBudgetAlertUsd: Number(fd.get('monthlyBudgetAlertUsd')||250),
            taskRouting,
          }
        }, 'AI 15-task routing & failover saved.');
      };
    }

    if (s === 'api-keys') {
      $stage.querySelectorAll('.bk-key-save').forEach(b => b.onclick = async () => {
        const id = b.getAttribute('data-id'); const prov = state.providers.find(x => x.id === id);
        const keyVal = $stage.querySelector(`.bk-key-input[data-id="${id}"]`).value.trim();
        if (!keyVal) return showToast('Enter an API key first.', true);
        await api('PUT', 'ai-providers/' + encodeURIComponent(id), { ...prov, apiKey: keyVal });
        showToast('Encrypted & saved with AES-256-GCM.', false); switchSection('api-keys');
      });
      $stage.querySelectorAll('.bk-key-clear').forEach(b => b.onclick = async () => {
        const id = b.getAttribute('data-id'); const prov = state.providers.find(x => x.id === id);
        await api('PUT', 'ai-providers/' + encodeURIComponent(id), { ...prov, clearApiKey: true });
        showToast('Stored key cleared.', false); switchSection('api-keys');
      });
    }

    if (s === 'extraction-prompts') {
      const f1 = document.getElementById('bk-extcfg-form');
      if (f1) f1.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f1);
        const enabledFields = {};
        for (const k of ['invoiceNumber','invoiceDate','supplierName','customerName','subtotal','tax','total','currency','lineItems']) {
          enabledFields[k] = fd.get('ef_' + k) === 'on';
        }
        await saveConfigPatch({
          extractionConfig: {
            ...state.config.extractionConfig,
            enabledFields,
            currencyDefault: String(fd.get('currencyDefault')||'USD'),
            allowedCurrencies: String(fd.get('allowedCurrencies')||'USD').split(',').map(x => x.trim().toUpperCase()).filter(Boolean),
            dateFormat: String(fd.get('dateFormat')||'YYYY-MM-DD'),
            confidenceThreshold: Number(fd.get('confidenceThreshold')||0.78),
            antiHallucinationStrict: fd.get('antiHallucinationStrict') === 'on',
            customSchemaNotes: String(fd.get('customSchemaNotes')||''),
            customInstructions: String(fd.get('customInstructions')||''),
          }
        }, 'Extraction schema policy saved.');
      };
      const f2 = document.getElementById('bk-prompt-form');
      if (f2) f2.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f2);
        try {
          await api('POST', 'prompts', {
            name: fd.get('name'), taskType: fd.get('taskType'), documentType: fd.get('documentType'),
            providerId: fd.get('providerId') || null, model: fd.get('model') || null,
            isActive: fd.get('isActive') === 'on',
            systemPrompt: fd.get('systemPrompt'), userTemplate: fd.get('userTemplate'),
          });
          showToast('Prompt template saved.', false); switchSection('extraction-prompts');
        } catch (err) { showToast(err.message, true); }
      };
      const testBtn = document.getElementById('bk-test-prompt-btn');
      if (testBtn && f2) testBtn.onclick = async () => {
        const fd = new FormData(f2);
        try {
          const r = await api('POST', 'prompts/test', {
            systemPrompt: fd.get('systemPrompt'), userTemplate: fd.get('userTemplate'),
            providerId: fd.get('providerId') || null, model: fd.get('model') || null,
          });
          state.promptTestResult = r.test;
          renderSection();
        } catch (err) { showToast(err.message, true); }
      };
      $stage.querySelectorAll('.bk-prm-toggle').forEach(b => b.onclick = async () => {
        const id = b.getAttribute('data-id'); const prm = state.prompts.find(x => x.id === id);
        await api('PUT', 'prompts/' + encodeURIComponent(id), { ...prm, isActive: b.getAttribute('data-active') === 'true' });
        switchSection('extraction-prompts');
      });
      $stage.querySelectorAll('.bk-prm-del').forEach(b => b.onclick = async () => {
        await api('DELETE', 'prompts/' + encodeURIComponent(b.getAttribute('data-id')));
        showToast('Prompt deleted.', false); switchSection('extraction-prompts');
      });
    }

    if (s === 'validation') {
      const f1 = document.getElementById('bk-val-form');
      if (f1) f1.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f1);
        const cur = state.config.validationConfig;
        await saveConfigPatch({
          validationConfig: {
            ...cur,
            requireInvoiceNumber: fd.get('vr_requireInvoiceNumber') === 'on',
            requireInvoiceDate: fd.get('vr_requireInvoiceDate') === 'on',
            requireSupplier: fd.get('vr_requireSupplier') === 'on',
            requireCustomer: fd.get('vr_requireCustomer') === 'on',
            requireCurrency: fd.get('vr_requireCurrency') === 'on',
            blockNegativeAmounts: fd.get('vr_blockNegativeAmounts') === 'on',
            checkLineItemMath: fd.get('vr_checkLineItemMath') === 'on',
            checkSubtotalSum: fd.get('vr_checkSubtotalSum') === 'on',
            checkTotalMath: fd.get('vr_checkTotalMath') === 'on',
            detectDuplicates: fd.get('vr_detectDuplicates') === 'on',
            ocrConfidenceCheck: fd.get('vr_ocrConfidenceCheck') === 'on',
          }
        }, 'Validation rules updated.');
      };
      const f2 = document.getElementById('bk-add-vrule-form');
      if (f2) f2.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f2);
        const rule = {
          id: 'rule_' + Math.random().toString(36).slice(2,8),
          name: String(fd.get('name')||'Custom Rule'),
          description: '',
          field: String(fd.get('field')||'total'),
          operator: String(fd.get('operator')||'gt'),
          value: String(fd.get('value')||''),
          severity: String(fd.get('severity')||'warning'),
          message: String(fd.get('message')||'Custom rule failed'),
          enabled: true,
          requireManualReview: fd.get('requireManualReview') === 'on',
        };
        const nextRules = [...(state.config.validationConfig.customRules||[]), rule];
        await saveConfigPatch({ validationConfig: { ...state.config.validationConfig, customRules: nextRules } }, 'Custom rule added.');
        renderSection();
      };
      $stage.querySelectorAll('.bk-vr-del').forEach(b => b.onclick = async () => {
        const rid = b.getAttribute('data-id');
        const nextRules = (state.config.validationConfig.customRules||[]).filter(r => r.id !== rid);
        await saveConfigPatch({ validationConfig: { ...state.config.validationConfig, customRules: nextRules } }, 'Custom rule removed.');
        renderSection();
      });
    }

    if (s === 'cross-verify') {
      const f = document.getElementById('bk-cv-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const cur = state.config.crossVerificationConfig;
        const matchFields = {};
        for (const k of Object.keys(cur.matchFields)) matchFields[k] = fd.get('mf_' + k) === 'on';
        await saveConfigPatch({
          crossVerificationConfig: {
            pdfToPdfEnabled: fd.get('pdfToPdfEnabled') === 'on',
            pdfToExcelEnabled: fd.get('pdfToExcelEnabled') === 'on',
            detectMissingRecords: fd.get('detectMissingRecords') === 'on',
            detectDuplicateRecords: fd.get('detectDuplicateRecords') === 'on',
            tolerance: Number(fd.get('tolerance')||0.02),
            discrepancySeverity: String(fd.get('discrepancySeverity')||'error'),
            matchFields,
          }
        }, 'Cross-verification policy saved.');
      };
    }

    if (s === 'api-admin') {
      const f1 = document.getElementById('bk-apigw-form');
      if (f1) f1.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f1);
        const cur = state.config.apiAdminConfig;
        const endpoints = {};
        for (const k of Object.keys(cur.endpoints)) endpoints[k] = fd.get('ep_' + k) === 'on';
        await saveConfigPatch({
          apiAdminConfig: {
            rateLimitPerMin: Number(fd.get('rateLimitPerMin')||120),
            maxRequestMb: Number(fd.get('maxRequestMb')||50),
            requireApiKeyOrJwt: fd.get('requireApiKeyOrJwt') === 'on',
            endpoints,
          }
        }, 'API gateway controls saved.');
      };
      const f2 = document.getElementById('bk-create-apikey-form');
      if (f2) f2.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f2);
        try {
          const r = await api('POST', 'api-keys', { name: fd.get('name'), rateLimitPerMin: Number(fd.get('rateLimitPerMin')||120) });
          state.lastCreatedApiSecret = r.rawSecret;
          showToast('External API key issued.', false); switchSection('api-admin');
        } catch (err) { showToast(err.message, true); }
      };
      $stage.querySelectorAll('.bk-ak-rev').forEach(b => b.onclick = async () => {
        await api('DELETE', 'api-keys/' + encodeURIComponent(b.getAttribute('data-id')));
        showToast('API key revoked.', false); switchSection('api-admin');
      });
    }

    if (s === 'queue') {
      const f = document.getElementById('bk-qcfg-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        await saveConfigPatch({
          queueConfig: {
            workerConcurrency: Number(fd.get('workerConcurrency')||2),
            maxRetries: Number(fd.get('maxRetries')||2),
            retryBackoffMs: Number(fd.get('retryBackoffMs')||1500),
            jobTimeoutMs: Number(fd.get('jobTimeoutMs')||120000),
            defaultPriority: Number(fd.get('defaultPriority')||5),
            scheduledBatchEnabled: fd.get('scheduledBatchEnabled') === 'on',
          }
        }, 'Queue worker configuration saved.');
      };
      const rAll = document.getElementById('bk-retry-all-failed');
      if (rAll) rAll.onclick = async () => {
        const res = await api('POST', 'queue/retry-failed', {});
        showToast(`Re-queued ${res.retried} jobs (${res.skipped} skipped).`, false); switchSection('queue');
      };
      $stage.querySelectorAll('.bk-q-retry').forEach(b => b.onclick = async () => {
        try { await api('POST', 'queue/' + encodeURIComponent(b.getAttribute('data-id')) + '/retry', {}); showToast('Job re-queued.', false); switchSection('queue'); }
        catch (err) { showToast(err.message, true); }
      });
      $stage.querySelectorAll('.bk-q-cancel').forEach(b => b.onclick = async () => {
        try { await api('POST', 'queue/' + encodeURIComponent(b.getAttribute('data-id')) + '/cancel', {}); showToast('Job cancelled.', false); switchSection('queue'); }
        catch (err) { showToast(err.message, true); }
      });
    }

    if (s === 'db-search') {
      const bkBtn = document.getElementById('bk-db-backup-btn');
      if (bkBtn) bkBtn.onclick = async () => {
        try {
          const dump = await api('GET', 'database/export');
          const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
          a.download = 'bk-scanai-backup-' + new Date().toISOString().slice(0,10) + '.json'; a.click();
        } catch (err) { showToast(err.message, true); }
      };
      const f = document.getElementById('bk-searchcfg-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const cur = state.config.searchConfig;
        const filters = {};
        for (const k of Object.keys(cur.filters)) filters[k] = fd.get('sf_' + k) === 'on';
        const sw = Math.max(0, Math.min(1, Number(fd.get('semanticWeight')||0.45)));
        await saveConfigPatch({
          searchConfig: {
            keywordEnabled: fd.get('keywordEnabled') === 'on',
            fullTextEnabled: fd.get('fullTextEnabled') === 'on',
            semanticEnabled: fd.get('semanticEnabled') === 'on',
            defaultMode: String(fd.get('defaultMode')||'hybrid'),
            semanticWeight: sw,
            keywordWeight: Number((1 - sw).toFixed(2)),
            resultLimit: Number(fd.get('resultLimit')||50),
            embeddingProvider: String(fd.get('embeddingProvider')||'gemini-embedding-2'),
            vectorStrategy: String(fd.get('vectorStrategy')||'provider_cosine'),
            filters,
          }
        }, 'Search & indexing configuration saved.');
      };
    }

    if (s === 'billing') {
      const addPl = document.getElementById('bk-add-plan-btn');
      if (addPl) addPl.onclick = () => {
        state.config.subscriptionPlans.push({
          id: 'custom_' + Math.random().toString(36).slice(2,6),
          name: 'Growth Plan', monthlyPriceUsd: 49, annualPriceUsd: 39,
          monthlyDocLimit: 25000, monthlyCredits: 25000, maxFileSizeMb: 100,
          aiTokensLimit: 25000000, allowedModules: ['dashboard','upload','documents','validation','cross_verify','search','analytics','subscription','settings'], active: true, highlight: 'Custom',
        });
        renderSection();
      };
      const f = document.getElementById('bk-plans-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const subscriptionPlans = Array.from(f.querySelectorAll('.bk-plan-item')).map((el, idx) => {
          const orig = state.config.subscriptionPlans[idx] || {};
          return {
            ...orig,
            id: el.querySelector('.bk-pl-id').value.trim(),
            name: el.querySelector('.bk-pl-name').value.trim(),
            highlight: el.querySelector('.bk-pl-hl').value.trim(),
            monthlyPriceUsd: Number(el.querySelector('.bk-pl-mo').value||0),
            annualPriceUsd: Number(el.querySelector('.bk-pl-yr').value||0),
            monthlyCredits: Number(el.querySelector('.bk-pl-cr').value||500),
            monthlyDocLimit: Number(el.querySelector('.bk-pl-docs').value||500),
            maxFileSizeMb: Number(el.querySelector('.bk-pl-mb').value||50),
            active: el.querySelector('.bk-pl-act').checked,
          };
        }).filter(p => p.id && p.name);
        const st = subscriptionPlans.find(p => p.id === 'starter');
        const pr = subscriptionPlans.find(p => p.id === 'professional');
        const en = subscriptionPlans.find(p => p.id === 'enterprise');
        await saveConfigPatch({
          subscriptionPlans,
          pricing: {
            ...state.config.pricing,
            ...(st ? { starterMonthly: st.monthlyPriceUsd, starterDocs: st.monthlyDocLimit, starterCredits: st.monthlyCredits } : {}),
            ...(pr ? { proMonthly: pr.monthlyPriceUsd, proAnnual: pr.annualPriceUsd, proDocs: pr.monthlyDocLimit, proCredits: pr.monthlyCredits } : {}),
            ...(en ? { enterpriseMonthly: en.monthlyPriceUsd, enterpriseAnnual: en.annualPriceUsd, enterpriseDocs: en.monthlyDocLimit, enterpriseCredits: en.monthlyCredits } : {}),
          }
        }, 'Subscription plans & pricing saved.');
      };
    }

    if (s === 'credits') {
      const f1 = document.getElementById('bk-credit-adj-form');
      if (f1) f1.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f1);
        await api('POST', 'billing/adjust', { userUid: fd.get('userUid'), creditsDelta: Number(fd.get('creditsDelta')), description: fd.get('description') });
        showToast('Credits updated.', false); switchSection('credits');
      };
      const f2 = document.getElementById('bk-ntf-cfg-form');
      if (f2) f2.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f2);
        await saveConfigPatch({
          notificationTemplates: {
            ...state.config.notificationTemplates,
            globalBannerEnabled: fd.get('globalBannerEnabled') === 'on',
            failedDocAlertEnabled: fd.get('failedDocAlertEnabled') === 'on',
            globalBannerText: String(fd.get('globalBannerText')||''),
            lowCreditThresholdPct: Number(fd.get('lowCreditThresholdPct')||15),
          }
        }, 'Notification templates saved.');
      };
      const f3 = document.getElementById('bk-ntf-send-form');
      if (f3) f3.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f3);
        await api('POST', 'notifications', {
          title: fd.get('title'), type: fd.get('type'),
          targetUid: String(fd.get('targetUid')||'').trim() || null, message: fd.get('message'),
        });
        showToast('Notification sent.', false); f3.reset();
      };
    }

    if (s === 'roles') {
      const f = document.getElementById('bk-roles-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const roles = {};
        for (const rk of Object.keys(state.config.roles)) {
          roles[rk] = {
            label: String(fd.get('r_lbl_' + rk) || rk),
            description: String(fd.get('r_desc_' + rk) || ''),
            permissions: String(fd.get('r_perm_' + rk) || '').split(',').map(x => x.trim()).filter(Boolean),
          };
        }
        await saveConfigPatch({ roles }, 'RBAC roles matrix saved.');
      };
    }

    if (s === 'audit-logs') {
      const sel = document.getElementById('bk-audit-cat');
      if (sel) sel.onchange = () => { state.auditCategory = sel.value; switchSection('audit-logs'); };
      const srch = document.getElementById('bk-audit-search');
      if (srch) srch.onchange = () => { state.auditSearch = srch.value; switchSection('audit-logs'); };
      const csvBtn = document.getElementById('bk-audit-csv');
      if (csvBtn) csvBtn.onclick = () => {
        const rows = [['Timestamp','Actor','Role','Category','Action','Target']];
        for (const a of state.auditLogs) rows.push([a.createdAt, a.actorEmail||'', a.actorRole||'', a.category, a.action, a.targetId||'']);
        const csv = rows.map(r => r.map(x => '"' + String(x).replace(/"/g,'""') + '"').join(',')).join('\\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'bkscanai-audit-logs.csv'; a.click();
      };
    }

    if (s === 'analytics-health') {
      const rp = document.getElementById('bk-reprobe-health');
      if (rp) rp.onclick = () => switchSection('analytics-health');
      const dlJson = document.getElementById('bk-dl-json');
      const dlCsv = document.getElementById('bk-dl-csv');
      if (dlJson) dlJson.onclick = () => {
        const blob = new Blob([JSON.stringify(state.reports, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'bkscanai-report.json'; a.click();
      };
      if (dlCsv) dlCsv.onclick = () => {
        const rows = [['Email','Role','Plan','CreditsUsed','CreditsBalance']];
        for (const u of (state.reports?.topCreditUsers||[])) rows.push([u.email, u.role, u.plan, u.creditsUsed, u.creditsBalance]);
        const csv = rows.map(r => r.map(x => '"' + String(x).replace(/"/g,'""') + '"').join(',')).join('\\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'bkscanai-usage-report.csv'; a.click();
      };
    }

    if (s === 'system') {
      const f = document.getElementById('bk-sys-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        await saveConfigPatch({
          system: {
            maintenanceMode: fd.get('maintenanceMode') === 'on',
            registrationEnabled: fd.get('registrationEnabled') === 'on',
            requireEmailVerification: fd.get('requireEmailVerification') === 'on',
            auditRetentionDays: Number(fd.get('auditRetentionDays')||90),
            defaultMonthlyCredits: Number(fd.get('defaultMonthlyCredits')||500),
            supportEmail: String(fd.get('supportEmail')||''),
            webhookUrl: String(fd.get('webhookUrl')||''),
          }
        }, 'System policy saved.');
      };
    }

    if (s === 'data-entry-admin') {
      const f = document.getElementById('bk-de-admin-form');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        try {
          const cur = state.dataEntrySettings || {};
          const res = await api('PUT', 'data-entry/settings', {
            enabled: fd.get('enabled') === 'on',
            serviceName: String(fd.get('serviceName') || 'BK Data Entry'),
            primaryEngine: String(fd.get('primaryEngine') || cur.primaryEngine || 'gemini-2.5-flash-vision'),
            defaultLanguage: String(fd.get('defaultLanguage') || cur.defaultLanguage || 'auto'),
            defaultQualityMode: String(fd.get('defaultQualityMode') || cur.defaultQualityMode || 'balanced'),
            confidenceThresholds: {
              high: Number(fd.get('confHigh') || 0.90),
              medium: Number(fd.get('confMed') || 0.70),
              reviewRequired: Number(fd.get('confReview') || 0.65),
            },
            enabledExportFormats: {
              txt: fd.get('fmt_txt') === 'on',
              json: fd.get('fmt_json') === 'on',
              docx: fd.get('fmt_docx') === 'on',
              xlsx: fd.get('fmt_xlsx') === 'on',
              pdf: fd.get('fmt_pdf') === 'on',
              zip: fd.get('fmt_zip') === 'on',
            },
          });
          state.dataEntrySettings = res.settings || state.dataEntrySettings;
          showToast('BK Data Entry configuration saved & synchronized.', false);
          renderSection();
        } catch (err) {
          showToast(err.message, true);
        }
      };
    }
  }

  function renderDataEntryAdmin() {
    const cfg = state.dataEntrySettings || {};
    const an = state.dataEntryAnalytics || {};
    const thr = cfg.confidenceThresholds || { high: 0.90, medium: 0.70, reviewRequired: 0.65 };
    const fmts = cfg.enabledExportFormats || { txt: true, json: true, docx: true, xlsx: true, pdf: true, zip: true };
    const eng = cfg.primaryEngine || 'gemini-2.5-flash-vision';
    const lang = cfg.defaultLanguage || 'auto';
    const qmode = cfg.defaultQualityMode || 'balanced';
    return `
      <div class="bk-adm-main">
        <div class="bk-card">
          <h2>23. BK Data Entry Management Console</h2>
          <p class="sub">Centralized administration for intelligent document transcription, OCR engines, image enhancement pipelines, and multi-format exports.</p>
          <div class="bk-kpi-grid" style="margin-bottom:16px;">
            <div class="bk-kpi"><div class="bk-kpi-lbl">Total Jobs</div><div class="bk-kpi-val">${an.totalJobs ?? 0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Processed Docs</div><div class="bk-kpi-val">${an.totalDocuments ?? 0}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Avg Confidence</div><div class="bk-kpi-val">${an.avgConfidence ? Math.round(an.avgConfidence * 100) + '%' : '—'}</div></div>
            <div class="bk-kpi"><div class="bk-kpi-lbl">Needs Review</div><div class="bk-kpi-val">${an.reviewPendingCount ?? 0}</div></div>
          </div>
          <form id="bk-de-admin-form">
            <div class="bk-switch-row" style="margin-bottom:12px;">
              <span>Enable BK Data Entry Service</span>
              <input type="checkbox" name="enabled" ${cfg.enabled !== false ? 'checked' : ''} style="width:18px;height:18px;" />
            </div>
            <div class="bk-grid-2">
              <div class="bk-field">
                <label>Service Display Name</label>
                <input type="text" name="serviceName" class="bk-input" value="${esc(cfg.serviceName || 'BK Data Entry')}" />
              </div>
              <div class="bk-field">
                <label>Default OCR Engine</label>
                <select name="primaryEngine" class="bk-select">
                  <option value="gemini-2.5-flash-vision" ${eng==='gemini-2.5-flash-vision'?'selected':''}>Gemini 2.5 Flash Vision Multimodal</option>
                  <option value="paddleocr-local" ${eng==='paddleocr-local'?'selected':''}>PaddleOCR Local Engine</option>
                  <option value="tesseract-ocr" ${eng==='tesseract-ocr'?'selected':''}>Tesseract OCR Engine</option>
                </select>
              </div>
              <div class="bk-field">
                <label>Default Language Detection</label>
                <select name="defaultLanguage" class="bk-select">
                  <option value="auto" ${lang==='auto'?'selected':''}>Auto-Detect Multilingual</option>
                  <option value="bn" ${lang==='bn'?'selected':''}>Bengali (বাংলা)</option>
                  <option value="en" ${lang==='en'?'selected':''}>English</option>
                  <option value="ar" ${lang==='ar'?'selected':''}>Arabic (العربية)</option>
                  <option value="hi" ${lang==='hi'?'selected':''}>Hindi (हिन्दी)</option>
                </select>
              </div>
              <div class="bk-field">
                <label>Default Quality Mode</label>
                <select name="defaultQualityMode" class="bk-select">
                  <option value="fast" ${qmode==='fast'?'selected':''}>Fast Draft</option>
                  <option value="balanced" ${qmode==='balanced'?'selected':''}>Balanced Production</option>
                  <option value="ultra" ${qmode==='ultra'?'selected':''}>Ultra Archival Recovery</option>
                </select>
              </div>
            </div>
            <div class="bk-grid-3" style="margin-top:12px;">
              <div class="bk-field">
                <label>Confidence Threshold (High)</label>
                <input type="number" step="0.01" min="0" max="1" name="confHigh" class="bk-input" value="${Number(thr.high ?? 0.90)}" />
              </div>
              <div class="bk-field">
                <label>Confidence Threshold (Medium)</label>
                <input type="number" step="0.01" min="0" max="1" name="confMed" class="bk-input" value="${Number(thr.medium ?? 0.70)}" />
              </div>
              <div class="bk-field">
                <label>Review Required Threshold</label>
                <input type="number" step="0.01" min="0" max="1" name="confReview" class="bk-input" value="${Number(thr.reviewRequired ?? 0.65)}" />
              </div>
            </div>
            <h3>Enabled Export Formats</h3>
            <div class="bk-grid-3">
              <label class="bk-switch-row"><span>TXT Clean Export</span><input type="checkbox" name="fmt_txt" ${fmts.txt !== false ? 'checked' : ''} /></label>
              <label class="bk-switch-row"><span>JSON Structure</span><input type="checkbox" name="fmt_json" ${fmts.json !== false ? 'checked' : ''} /></label>
              <label class="bk-switch-row"><span>Editable MS Word (.docx)</span><input type="checkbox" name="fmt_docx" ${fmts.docx !== false ? 'checked' : ''} /></label>
              <label class="bk-switch-row"><span>Excel Tables (.xlsx)</span><input type="checkbox" name="fmt_xlsx" ${fmts.xlsx !== false ? 'checked' : ''} /></label>
              <label class="bk-switch-row"><span>Searchable PDF</span><input type="checkbox" name="fmt_pdf" ${fmts.pdf !== false ? 'checked' : ''} /></label>
              <label class="bk-switch-row"><span>ZIP Bundle</span><input type="checkbox" name="fmt_zip" ${fmts.zip !== false ? 'checked' : ''} /></label>
            </div>
            <div style="margin-top:16px;">
              <button type="submit" class="bk-btn bk-btn-primary">Save Data Entry Settings</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  function renderSection() {
    const map = {
      'overview': renderOverview,
      'users': renderUsers,
      'features': renderFeatures,
      'dashboard-ui': renderDashboardUi,
      'homepage': renderHomepage,
      'doc-processing': renderDocProcessing,
      'ocr': renderOcr,
      'spreadsheet': renderSpreadsheet,
      'ai-providers': renderAiProviders,
      'api-keys': renderApiKeys,
      'extraction-prompts': renderExtractionPrompts,
      'validation': renderValidation,
      'cross-verify': renderCrossVerify,
      'api-admin': renderApiAdmin,
      'queue': renderQueue,
      'db-search': renderDbSearch,
      'billing': renderBilling,
      'credits': renderCredits,
      'roles': renderRoles,
      'audit-logs': renderAuditLogs,
      'analytics-health': renderAnalyticsHealth,
      'system': renderSystem,
      'data-entry-admin': renderDataEntryAdmin,
    };
    const fn = map[state.section] || renderOverview;
    $stage.innerHTML = fn();
    bindSectionEvents();
  }

  switchSection(state.section);
})();
</script>
"""


def _render_admin_console(active_section: str) -> dict[str, Any]:
    health = _fetch_node_health()
    backend_ok = bool(isinstance(health, dict) and health.get("ok"))
    match = next((s for s in SECTIONS if s[0] == active_section), None)
    sec_label = f"{match[1]} · {match[2]}" if match else active_section.title()
    html = (
        CONSOLE_HTML_TEMPLATE
        .replace("__BACKEND_STATUS__", "Online" if backend_ok else "Starting")
        .replace("__SECTIONS_JSON__", json.dumps(SECTIONS))
        .replace("__ACTIVE_SECTION__", json.dumps(active_section))
        .replace("__ACTIVE_SECTION_LABEL__", sec_label)
    )
    return {"html": html}


def _page_settings(ctx: dict[str, Any]) -> dict[str, Any]:
    if not current_user_can(ctx.get("user"), "manage_options"):
        return {"html": "<p>Administrator permission required.</p>", "error": "Forbidden"}
    query = ctx.get("query") or {}
    slug = str(ctx.get("slug") or "bk-scanai-settings")
    default_sec = SLUG_TO_SECTION.get(slug, "overview")
    active_section = str(query.get("section") or default_sec).strip() or "overview"
    return _render_admin_console(active_section)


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
                return 403, {"error": "Administrator authentication required"}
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

    # All admin proxy endpoints strictly require manage_options
    if norm == "admin" or norm.startswith("admin/"):
        if not current_user_can(user, "manage_options"):
            return 403, {"error": "Forbidden: Administrator privileges required."}
        sub = norm[len("admin"):].lstrip("/")
        qs = ""
        if query:
            clean_q = {k: v for k, v in query.items() if k not in ("rest_route",)}
            if clean_q:
                qs = "?" + urllib.parse.urlencode(clean_q)
        target_api = f"/api/admin/{sub}{qs}" if sub else "/api/admin/overview"
        return _call_node_admin(method, target_api, body=body, user=user)

    return 404, {"error": f"Unknown endpoint: {path}"}


def _register_admin_menus() -> None:
    add_menu_page(
        page_title="BK ScanAI Administration Console",
        menu_title="BK ScanAI",
        capability="manage_options",
        menu_slug="bk-scanai-settings",
        callback=_page_settings,
        icon="sparkles",
        position=2,
    )
    for _sec_id, label, _group, submenu_slug in SECTIONS:
        add_submenu_page(
            parent_slug="bk-scanai-settings",
            page_title=f"BK ScanAI — {label}",
            menu_title=label,
            capability="manage_options",
            menu_slug=submenu_slug,
            callback=_page_settings,
        )


def register() -> None:
    add_action("admin_menu", _register_admin_menus)
    add_filter("bk_scanai_rest_dispatch", _dispatch_rest)
