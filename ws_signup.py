"""
Workshop Account Signup (`ws_signup.py`).
Python equivalent of WordPress `wp-signup.php`.
"""

from typing import Any

from ws_login import handle_login


def handle_signup(method: str, query: dict[str, str], form: dict[str, Any]) -> tuple[int, str, str, dict[str, str]]:
    q = dict(query)
    q["action"] = "register"
    return handle_login(method, q, form, None, "", "", current_user=None)
