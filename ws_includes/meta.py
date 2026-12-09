"""Workshop Metadata API (`ws_includes/meta.py`)."""
from typing import Any
from ws_includes.db import get_post_meta, get_user_meta


def is_protected_meta(meta_key: str, meta_type: str = "") -> bool:
    return str(meta_key or "").startswith("_")


def get_metadata(meta_type: str, object_id: int, meta_key: str = "", single: bool = False) -> Any:
    if meta_type == "post":
        val = get_post_meta(int(object_id), meta_key, "")
        return val if single else ([val] if val != "" else [])
    if meta_type == "user":
        val = get_user_meta(int(object_id), meta_key, "")
        return val if single else ([val] if val != "" else [])
    return "" if single else []
