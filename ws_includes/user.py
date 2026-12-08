"""Workshop User Lookup Helpers (`ws_includes/user.py`)."""
from typing import Any, Optional
import ws_config
from ws_includes.db import wsdb


def get_userdata(user_id: int) -> Optional[dict[str, Any]]:
    return get_user_by("id", user_id)


def get_user_by(field: str, value: Any) -> Optional[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    f = str(field or "").lower()
    if f == "id":
        return wsdb.get_row(f"SELECT * FROM {p}users WHERE ID = ? LIMIT 1", (int(value),))
    if f in ("login", "user_login"):
        return wsdb.get_row(f"SELECT * FROM {p}users WHERE LOWER(user_login) = LOWER(?) LIMIT 1", (str(value),))
    if f in ("email", "user_email"):
        return wsdb.get_row(f"SELECT * FROM {p}users WHERE LOWER(user_email) = LOWER(?) LIMIT 1", (str(value),))
    if f in ("slug", "user_nicename"):
        return wsdb.get_row(f"SELECT * FROM {p}users WHERE LOWER(user_nicename) = LOWER(?) LIMIT 1", (str(value),))
    return None


def get_users(args: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    args = args or {}
    role = str(args.get("role") or "").strip()
    if role:
        return wsdb.query(f"SELECT * FROM {p}users WHERE user_role = ? ORDER BY ID ASC", (role,))
    return wsdb.query(f"SELECT * FROM {p}users ORDER BY ID ASC")
