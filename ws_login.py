"""
Workshop Authentication Controller (`ws_login.py`).
Python equivalent of WordPress `wp-login.php`.
Handles sign-in, first-run admin setup, registration, password reset, logout, and verified admin SSO bridge.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from typing import Any, Optional
from urllib.parse import quote

import ws_config
from ws_admin.templates import render_login_page
from ws_includes.auth import (
    authenticate_user,
    create_session,
    destroy_session,
    hash_password,
    is_admin_password_claimed,
    is_remember_login_allowed,
    validate_strong_password,
)
from ws_includes.db import get_option, wsdb
from ws_includes.formatting import now_iso, slugify
from ws_includes.hooks import do_action


def _safe_redirect_target(raw: str | None) -> str:
    val = str(raw or "/ws-admin/").strip()
    if not val.startswith("/") or val.startswith("//"):
        return "/ws-admin/"
    return val


def _read_bridge_secret() -> str:
    env_sec = (
        os.environ.get("WORKSHOP_ADMIN_BRIDGE_SECRET", "").strip()
        or os.environ.get("WS_SECRET_KEY", "").strip()
    )
    if env_sec:
        return env_sec
    sf = ws_config.WS_CONTENT_DIR / ".bridge_secret"
    if sf.is_file():
        txt = sf.read_text(encoding="utf-8").strip()
        if len(txt) >= 16:
            return txt
    return ""


def _verify_sso_token(actor: str, ts_str: str, sig: str) -> bool:
    secret = _read_bridge_secret()
    if not secret or not actor or not ts_str or not sig:
        return False
    try:
        ts_ms = int(ts_str)
    except ValueError:
        return False
    if abs(int(time.time() * 1000) - ts_ms) > 120_000:
        return False
    expected = hmac.new(
        secret.encode("utf-8"),
        f"ws-sso:{actor}:{ts_ms}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, sig)


def handle_login(
    method: str,
    query: dict[str, str],
    form: dict[str, Any],
    session_id: Optional[str],
    cookie_flags: str,
    clear_cookie_flags: str,
    current_user: Optional[dict[str, Any]] = None,
    session_cookie_flags: Optional[str] = None,
) -> tuple[int, str, str, dict[str, str]]:
    site_title = str(get_option("blogname", ws_config.WS_DEFAULT_SITE_TITLE))
    allow_remember = is_remember_login_allowed()
    action = str(query.get("action") or form.get("action") or "login").strip().lower()
    redirect_to = _safe_redirect_target(query.get("redirect_to") or form.get("redirect_to"))
    p = ws_config.WS_TABLE_PREFIX

    # SSO Bridge from BK ScanAI Admin Session
    if action == "sso" and method == "GET":
        actor = str(query.get("actor") or "").strip()
        ts_str = str(query.get("ts") or "").strip()
        sig = str(query.get("sig") or "").strip()
        if _verify_sso_token(actor, ts_str, sig):
            admin_user = wsdb.get_row(
                f"SELECT * FROM {p}users WHERE LOWER(user_email) = LOWER(?) OR user_role = 'administrator' ORDER BY ID ASC LIMIT 1",
                (actor,),
            )
            if admin_user:
                sid = create_session(int(admin_user["ID"]), remember=False)
                cflags = session_cookie_flags or cookie_flags
                sep = "&" if "?" in redirect_to else "?"
                return (
                    302,
                    "text/html",
                    "",
                    {
                        "Set-Cookie": f"{ws_config.WS_AUTH_COOKIE}={sid}; {cflags}",
                        "Location": f"{redirect_to}{sep}ws_sid={quote(sid)}",
                    },
                )

    # Logout / Forget browser session
    if action in ("logout", "forget"):
        if session_id:
            destroy_session(session_id)
        do_action("ws_logout")
        flag = "unsaved=true" if action == "forget" else "loggedout=true"
        return (
            302,
            "text/html",
            "",
            {
                "Set-Cookie": f"{ws_config.WS_AUTH_COOKIE}=; {clear_cookie_flags}",
                "Location": f"/ws-login?{flag}",
            },
        )

    # First-run admin password claim
    if action == "claim_admin" or (not is_admin_password_claimed() and action == "login"):
        if is_admin_password_claimed():
            return 302, "text/html", "", {"Location": f"/ws-login?redirect_to={quote(redirect_to)}"}

        if method == "POST":
            pw = str(form.get("admin_pass") or "")
            pw2 = str(form.get("admin_pass_confirm") or "")
            if pw != pw2:
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title, error="Passwords do not match.", redirect_to=redirect_to, mode="claim_admin", allow_remember=allow_remember
                ), {}
            admin_row = wsdb.get_row(
                f"SELECT * FROM {p}users WHERE user_role = 'administrator' ORDER BY ID ASC LIMIT 1"
            )
            uname = str(admin_row["user_login"]) if admin_row else "admin"
            ok_pw, pw_msg = validate_strong_password(pw, uname)
            if not ok_pw:
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title, error=pw_msg, redirect_to=redirect_to, mode="claim_admin", allow_remember=allow_remember
                ), {}

            if admin_row:
                wsdb.execute(
                    f"UPDATE {p}users SET user_pass = ? WHERE ID = ?",
                    (hash_password(pw), admin_row["ID"]),
                )
                uid = int(admin_row["ID"])
            else:
                now = now_iso()
                uid = wsdb.execute(
                    f"INSERT INTO {p}users (user_login, user_pass, user_nicename, user_email, user_registered, display_name, user_role) VALUES (?, ?, ?, ?, ?, ?, 'administrator')",
                    ("admin", hash_password(pw), "admin", "admin@bkscanai.com", now, "Administrator"),
                )

            sid = create_session(uid, remember=False)
            cflags = session_cookie_flags or cookie_flags
            sep = "&" if "?" in redirect_to else "?"
            return (
                302,
                "text/html",
                "",
                {
                    "Set-Cookie": f"{ws_config.WS_AUTH_COOKIE}={sid}; {cflags}",
                    "Location": f"{redirect_to}{sep}ws_sid={quote(sid)}",
                },
            )

        return 200, "text/html; charset=utf-8", render_login_page(
            site_title, redirect_to=redirect_to, mode="claim_admin", allow_remember=allow_remember
        ), {}

    # Register
    if action == "register":
        if str(get_option("users_can_register", "0")) != "1":
            return 200, "text/html; charset=utf-8", render_login_page(
                site_title, error="User registration is currently disabled by site administrator.", mode="login", allow_remember=allow_remember
            ), {}
        if method == "POST":
            uname = str(form.get("user_login") or "").strip()
            email = str(form.get("user_email") or "").strip()
            pwd = str(form.get("user_pass") or "")
            if not uname or not email:
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title, error="Username and email are required.", mode="register", allow_remember=allow_remember
                ), {}
            ok_pw, pw_msg = validate_strong_password(pwd, uname)
            if not ok_pw:
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title, error=pw_msg, mode="register", allow_remember=allow_remember
                ), {}
            exists = wsdb.get_row(
                f"SELECT ID FROM {p}users WHERE LOWER(user_login) = LOWER(?) OR LOWER(user_email) = LOWER(?)",
                (uname, email),
            )
            if exists:
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title, error="Username or email is already registered.", mode="register", allow_remember=allow_remember
                ), {}
            now = now_iso()
            default_role = str(get_option("default_role", "subscriber") or "subscriber")
            if default_role not in ("subscriber", "contributor", "author"):
                default_role = "subscriber"
            wsdb.execute(
                f"INSERT INTO {p}users (user_login, user_pass, user_nicename, user_email, user_registered, display_name, user_role) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (uname, hash_password(pwd), slugify(uname), email, now, uname, default_role),
            )
            return 200, "text/html; charset=utf-8", render_login_page(
                site_title, message="Registration complete. Sign in below.", mode="login", allow_remember=allow_remember
            ), {}
        return 200, "text/html; charset=utf-8", render_login_page(
            site_title, mode="register", allow_remember=allow_remember
        ), {}

    # Lost password
    if action == "lostpassword":
        if method == "POST":
            ident = str(form.get("user_login") or "").strip()
            user = wsdb.get_row(
                f"SELECT ID FROM {p}users WHERE LOWER(user_login) = LOWER(?) OR LOWER(user_email) = LOWER(?) LIMIT 1",
                (ident, ident),
            )
            if user:
                rkey = secrets.token_urlsafe(24)
                wsdb.execute(f"UPDATE {p}users SET user_activation_key = ? WHERE ID = ?", (rkey, user["ID"]))
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title,
                    message="Reset link verified below. Enter your new strong password.",
                    mode="rp",
                    reset_key=rkey,
                    allow_remember=allow_remember,
                ), {}
            return 200, "text/html; charset=utf-8", render_login_page(
                site_title,
                message="If an account matches that identifier, password reset instructions have been prepared.",
                mode="lostpassword",
                allow_remember=allow_remember,
            ), {}
        return 200, "text/html; charset=utf-8", render_login_page(
            site_title, mode="lostpassword", allow_remember=allow_remember
        ), {}

    # Reset password confirmation
    if action == "rp":
        rkey = str(query.get("key") or form.get("key") or "").strip()
        if method == "POST":
            new_pw = str(form.get("new_pass") or "")
            user = wsdb.get_row(f"SELECT ID, user_login FROM {p}users WHERE user_activation_key = ? LIMIT 1", (rkey,))
            if not rkey or not user:
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title, error="Invalid or expired password reset key.", mode="lostpassword", allow_remember=allow_remember
                ), {}
            ok_pw, pw_msg = validate_strong_password(new_pw, str(user.get("user_login") or ""))
            if not ok_pw:
                return 200, "text/html; charset=utf-8", render_login_page(
                    site_title, error=pw_msg, mode="rp", reset_key=rkey, allow_remember=allow_remember
                ), {}
            wsdb.execute(
                f"UPDATE {p}users SET user_pass = ?, user_activation_key = '' WHERE ID = ?",
                (hash_password(new_pw), user["ID"]),
            )
            return 200, "text/html; charset=utf-8", render_login_page(
                site_title, message="Password updated. You can now sign in.", mode="login", allow_remember=allow_remember
            ), {}
        return 200, "text/html; charset=utf-8", render_login_page(
            site_title, mode="rp", reset_key=rkey, allow_remember=allow_remember
        ), {}

    # Standard login POST
    if method == "POST":
        log_in = str(form.get("log") or form.get("user_login") or "").strip()
        pwd_in = str(form.get("pwd") or form.get("user_pass") or "")
        remember = bool(form.get("rememberme")) and allow_remember
        user = authenticate_user(log_in, pwd_in)
        if not user:
            do_action("wp_login_failed", log_in)
            return 200, "text/html; charset=utf-8", render_login_page(
                site_title,
                error="Invalid username/email or password.",
                redirect_to=redirect_to,
                mode="login",
                allow_remember=allow_remember,
                active_user=current_user,
            ), {}

        sid = create_session(int(user["ID"]), remember=remember)
        do_action("wp_login", user["user_login"], user)
        chosen_flags = cookie_flags if remember else (session_cookie_flags or cookie_flags)
        sep = "&" if "?" in redirect_to else "?"
        return (
            302,
            "text/html",
            "",
            {
                "Set-Cookie": f"{ws_config.WS_AUTH_COOKIE}={sid}; {chosen_flags}",
                "Location": f"{redirect_to}{sep}ws_sid={quote(sid)}",
            },
        )

    msg = ""
    if query.get("loggedout") == "true":
        msg = "You are now logged out."
    elif query.get("unsaved") == "true":
        msg = "Saved credentials cleared and session closed."
    return 200, "text/html; charset=utf-8", render_login_page(
        site_title,
        message=msg,
        redirect_to=redirect_to,
        mode="login",
        allow_remember=allow_remember,
        active_user=current_user,
    ), {}
