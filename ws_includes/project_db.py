"""
Workshop Per-Project SQLite & Database Provisioner (`ws_includes/project_db.py`).
Manages per-project databases across Studio apps (`ws-content/apps/<slug>`) and `public_html/*`.
"""

from __future__ import annotations

import os
import re
import sqlite3
from pathlib import Path
from typing import Any, Optional

import ws_config


def _apps_root() -> Path:
    d = getattr(ws_config, "WS_APPS_DIR", ws_config.WS_CONTENT_DIR / "apps")
    d.mkdir(parents=True, exist_ok=True)
    return d


def _pub_root() -> Path:
    d = (ws_config.BASE_DIR / "public_html").resolve()
    d.mkdir(parents=True, exist_ok=True)
    return d


def _safe_ident(ident: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]", "", str(ident or "").strip())
    if not cleaned or not re.match(r"^[a-zA-Z_]", cleaned):
        raise ValueError(f"Invalid SQL identifier: {ident}")
    return cleaned


def list_all_project_targets() -> list[dict[str, str]]:
    targets: list[dict[str, str]] = []
    apps_dir = _apps_root()
    if apps_dir.is_dir():
        for entry in sorted(apps_dir.iterdir(), key=lambda x: x.name.lower()):
            if entry.is_dir() and not entry.name.startswith("."):
                targets.append({
                    "project_key": f"studio:{entry.name}",
                    "scope_label": "Studio App",
                    "name": entry.name,
                    "folder": str(entry),
                    "manage_url": f"/ws-admin/app-studio?edit_env={entry.name}",
                })
    pub_dir = _pub_root()
    if pub_dir.is_dir():
        for entry in sorted(pub_dir.iterdir(), key=lambda x: x.name.lower()):
            if entry.is_dir() and not entry.name.startswith("."):
                targets.append({
                    "project_key": f"pub:{entry.name}",
                    "scope_label": "public_html",
                    "name": entry.name,
                    "folder": str(entry),
                    "manage_url": f"/ws-admin/public-html-runtime?project={entry.name}",
                })
    return targets


def _find_target_by_key(project_key: str) -> Optional[dict[str, str]]:
    for t in list_all_project_targets():
        if t["project_key"] == project_key:
            return t
    return None


def list_project_databases(scope_filter: str = "all") -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for t in list_all_project_targets():
        pkey = t["project_key"]
        if scope_filter == "studio" and not pkey.startswith("studio:"):
            continue
        if scope_filter == "public_html" and not pkey.startswith("pub:"):
            continue
        folder = Path(t["folder"])
        env_text = ""
        env_file = folder / ".env"
        if env_file.is_file():
            env_text = env_file.read_text(encoding="utf-8", errors="ignore")

        for db_path in sorted(folder.glob("*.db")) + sorted((folder / "data").glob("*.db") if (folder / "data").is_dir() else []):
            rel = db_path.relative_to(folder).as_posix()
            db_id = f"{pkey}|{rel}"
            try:
                conn = sqlite3.connect(str(db_path))
                tbl_cnt = len(conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall())
                conn.close()
            except Exception:
                tbl_cnt = 0
            results.append({
                "db_id": db_id,
                "project_key": pkey,
                "scope_label": t["scope_label"],
                "project_name": t["name"],
                "folder_display": rel,
                "db_name": db_path.name,
                "engine": "sqlite",
                "browsable": True,
                "env_wired": db_path.name in env_text,
                "manage_url": t["manage_url"],
                "table_count": tbl_cnt,
                "size_bytes": db_path.stat().st_size if db_path.is_file() else 0,
            })

        if "DATABASE_URL=" in env_text:
            for line in env_text.splitlines():
                if line.strip().startswith("DATABASE_URL="):
                    val = line.split("=", 1)[1].strip().strip("\"'")
                    eng = "postgresql" if "postgres" in val else ("mysql" if "mysql" in val else "external")
                    results.append({
                        "db_id": f"{pkey}|@env",
                        "project_key": pkey,
                        "scope_label": t["scope_label"],
                        "project_name": t["name"],
                        "folder_display": ".env (DATABASE_URL)",
                        "db_name": val.split("/")[-1].split("?")[0] or "database",
                        "engine": eng,
                        "browsable": False,
                        "env_wired": True,
                        "manage_url": t["manage_url"],
                        "table_count": 0,
                        "size_bytes": 0,
                    })
                    break
    return results


def resolve_project_db_id(db_id: str) -> tuple[Optional[dict[str, str]], Optional[Path], str]:
    if "|" not in str(db_id or ""):
        return None, None, ""
    pkey, rel = str(db_id).split("|", 1)
    tgt = _find_target_by_key(pkey)
    if not tgt or rel == "@env":
        return tgt, None, rel
    folder = Path(tgt["folder"]).resolve()
    target = (folder / rel).resolve()
    if not str(target).startswith(str(folder) + os.sep):
        return tgt, None, rel
    return tgt, target, rel


def create_project_database(
    project_key: str,
    db_engine: str = "sqlite",
    db_filename: str = "app.db",
    initial_table: str = "app_items",
    store_hidden: bool = False,
    ext_host: str = "127.0.0.1",
    ext_port: str = "",
    ext_db_name: str = "",
    ext_user: str = "",
    ext_password: str = "",
    test_remote: bool = False,
) -> tuple[bool, str, str]:
    tgt = _find_target_by_key(project_key)
    if not tgt:
        return False, f"Project '{project_key}' not found.", ""
    folder = Path(tgt["folder"])

    if db_engine != "sqlite":
        env_file = folder / ".env"
        port = ext_port or ("5432" if db_engine == "postgresql" else "3306")
        scheme = "postgresql" if db_engine == "postgresql" else "mysql"
        dsn = f"{scheme}://{ext_user}:{ext_password}@{ext_host}:{port}/{ext_db_name}"
        existing = env_file.read_text(encoding="utf-8", errors="ignore") if env_file.is_file() else ""
        lines = [ln for ln in existing.splitlines() if not ln.startswith("DATABASE_URL=")]
        lines.append(f"DATABASE_URL={dsn}")
        env_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return True, f"Configured {db_engine.upper()} DATABASE_URL inside {tgt['name']}/.env.", f"{project_key}|@env"

    clean_name = re.sub(r"[^a-zA-Z0-9._-]", "", db_filename or "app.db")
    if not clean_name.endswith(".db"):
        clean_name += ".db"
    db_path = (folder / ("data" if store_hidden else "") / clean_name).resolve()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    tbl = _safe_ident(initial_table or "app_items")
    conn = sqlite3.connect(str(db_path))
    conn.execute(
        f"CREATE TABLE IF NOT EXISTS {tbl} (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, value TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)"
    )
    conn.commit()
    conn.close()
    rel = db_path.relative_to(folder).as_posix()
    return True, f"Created SQLite database '{rel}' with table '{tbl}'.", f"{project_key}|{rel}"


def ensure_project_has_database(
    project_key: str,
    db_filename: str = "app.db",
    initial_table: str = "app_items",
) -> tuple[bool, str, str]:
    existing = [d for d in list_project_databases() if d["project_key"] == project_key]
    if existing:
        return True, f"Database already configured ({existing[0]['db_name']}).", existing[0]["db_id"]
    return create_project_database(project_key, db_engine="sqlite", db_filename=db_filename, initial_table=initial_table)


def delete_project_database(db_id: str) -> tuple[bool, str]:
    _, db_path, rel = resolve_project_db_id(db_id)
    if not db_path or not db_path.is_file():
        return False, "Project SQLite database file not found."
    db_path.unlink()
    return True, f"Deleted project database '{rel}'."


def list_project_tables(db_path: Path) -> list[dict[str, Any]]:
    conn = sqlite3.connect(str(db_path))
    rows = conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()
    out: list[dict[str, Any]] = []
    for (name,) in rows:
        try:
            cnt = conn.execute(f"SELECT COUNT(*) FROM {_safe_ident(name)}").fetchone()[0]
        except Exception:
            cnt = 0
        out.append({"name": name, "rows": cnt})
    conn.close()
    return out


def browse_project_table(db_path: Path, table: str, page: int = 1, limit: int = 40, search: str = "") -> dict[str, Any]:
    tbl = _safe_ident(table)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    pragma = conn.execute(f"PRAGMA table_info({tbl})").fetchall()
    cols = [{"name": r["name"], "type": r["type"] or "TEXT", "pk": bool(r["pk"])} for r in pragma]
    pk_col = next((c["name"] for c in cols if c["pk"]), "")
    where_sql = ""
    params: list[Any] = []
    if search and cols:
        like_clauses = [f"CAST({c['name']} AS TEXT) LIKE ?" for c in cols]
        where_sql = " WHERE " + " OR ".join(like_clauses)
        params.extend([f"%{search}%"] * len(cols))
    total = int(conn.execute(f"SELECT COUNT(*) FROM {tbl}{where_sql}", tuple(params)).fetchone()[0])
    offset = max(0, (page - 1) * limit)
    rows = [
        dict(r)
        for r in conn.execute(f"SELECT * FROM {tbl}{where_sql} LIMIT ? OFFSET ?", (*params, limit, offset)).fetchall()
    ]
    conn.close()
    return {"columns": cols, "pk_col": pk_col, "rows": rows, "total": total}


def create_project_table(db_path: Path, table_name: str, cols_spec: list[dict[str, str]]) -> str:
    tbl = _safe_ident(table_name)
    col_defs = ["id INTEGER PRIMARY KEY AUTOINCREMENT"]
    for c in cols_spec:
        cname = _safe_ident(c["name"])
        if cname.lower() == "id":
            continue
        ctype = str(c.get("type") or "TEXT").upper()
        if ctype not in ("TEXT", "INTEGER", "REAL", "BLOB"):
            ctype = "TEXT"
        col_defs.append(f"{cname} {ctype}")
    conn = sqlite3.connect(str(db_path))
    conn.execute(f"CREATE TABLE IF NOT EXISTS {tbl} ({', '.join(col_defs)})")
    conn.commit()
    conn.close()
    return tbl


def drop_project_table(db_path: Path, table_name: str) -> None:
    tbl = _safe_ident(table_name)
    conn = sqlite3.connect(str(db_path))
    conn.execute(f"DROP TABLE IF EXISTS {tbl}")
    conn.commit()
    conn.close()


def insert_project_row(db_path: Path, table_name: str, values: dict[str, str]) -> int:
    tbl = _safe_ident(table_name)
    clean_cols: list[str] = []
    clean_vals: list[Any] = []
    for k, v in values.items():
        ck = _safe_ident(k)
        if ck.lower() == "id" and not str(v).strip():
            continue
        clean_cols.append(ck)
        clean_vals.append(v)
    conn = sqlite3.connect(str(db_path))
    if not clean_cols:
        cur = conn.execute(f"INSERT INTO {tbl} DEFAULT VALUES")
    else:
        ph = ", ".join("?" for _ in clean_cols)
        cur = conn.execute(f"INSERT INTO {tbl} ({', '.join(clean_cols)}) VALUES ({ph})", tuple(clean_vals))
    rid = int(cur.lastrowid or 0)
    conn.commit()
    conn.close()
    return rid


def delete_project_row(db_path: Path, table_name: str, pk_col: str, pk_val: str) -> int:
    tbl = _safe_ident(table_name)
    pk = _safe_ident(pk_col)
    conn = sqlite3.connect(str(db_path))
    cur = conn.execute(f"DELETE FROM {tbl} WHERE {pk} = ?", (pk_val,))
    cnt = int(cur.rowcount or 0)
    conn.commit()
    conn.close()
    return cnt


def execute_project_sql(db_path: Path, sql_script: str) -> list[dict[str, Any]]:
    from ws_includes.db_manager import _split_sql_statements

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    results: list[dict[str, Any]] = []
    for stmt in _split_sql_statements(sql_script):
        cur = conn.execute(stmt)
        if cur.description:
            cols = [d[0] for d in cur.description]
            rows = [dict(r) for r in cur.fetchall()]
            results.append({"is_select": True, "columns": cols, "rows": rows, "affected": len(rows)})
        else:
            conn.commit()
            results.append({"is_select": False, "columns": [], "rows": [], "affected": int(cur.rowcount or 0)})
    conn.close()
    return results


def export_project_sql(db_path: Path) -> str:
    conn = sqlite3.connect(str(db_path))
    dump = "\n".join(conn.iterdump())
    conn.close()
    return dump
