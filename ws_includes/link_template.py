"""Workshop Link Template Helpers (`ws_includes/link_template.py`)."""
from ws_includes.db import get_option
from ws_includes.query import get_terms


def site_url(path: str = "", scheme: str = "") -> str:
    base = str(get_option("siteurl", "http://localhost:3000")).rstrip("/")
    rel = "/" + path.lstrip("/") if path else ""
    return f"{base}{rel}"


def get_category_link(category: int | dict) -> str:
    if isinstance(category, dict) and category.get("slug"):
        return f"/category/{category['slug']}/"
    for term in get_terms("category"):
        if int(term["term_id"]) == int(category):
            return f"/category/{term['slug']}/"
    return "/"
