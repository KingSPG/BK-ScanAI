"""Workshop Taxonomy Helpers (`ws_includes/taxonomy.py`)."""
from typing import Any, Optional
import ws_config
from ws_includes.db import wsdb
from ws_includes.query import get_post_terms, get_terms


def get_term(term_id: int, taxonomy: str = "") -> Optional[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    sql = f"SELECT t.*, tt.taxonomy, tt.description, tt.parent, tt.count FROM {p}terms t JOIN {p}term_taxonomy tt ON t.term_id = tt.term_id WHERE t.term_id = ?"
    params: list[Any] = [int(term_id)]
    if taxonomy:
        sql += " AND tt.taxonomy = ?"
        params.append(taxonomy)
    return wsdb.get_row(sql + " LIMIT 1", tuple(params))


def get_the_terms(post_id: int, taxonomy: str = "category") -> list[dict[str, Any]]:
    return get_post_terms(int(post_id), taxonomy)


__all__ = ["get_term", "get_terms", "get_the_terms"]
