"""
Workshop Links OPML Export (`ws_links_opml.py`).
Python equivalent of WordPress `wp-links-opml.php`.
"""

import xml.etree.ElementTree as ET

import ws_config
from ws_includes.db import get_option, wsdb


def handle_links_opml() -> tuple[int, str, str, dict[str, str]]:
    p = ws_config.WS_TABLE_PREFIX
    site_title = str(get_option("blogname", "Workshop"))
    opml = ET.Element("opml", {"version": "1.0"})
    head = ET.SubElement(opml, "head")
    ET.SubElement(head, "title").text = f"Links for {site_title}"
    body = ET.SubElement(opml, "body")
    try:
        links = wsdb.query(f"SELECT link_name, link_url, link_description FROM {p}links WHERE link_visible = 'Y'")
    except Exception:
        links = []
    for lk in links:
        ET.SubElement(
            body,
            "outline",
            {
                "type": "link",
                "text": str(lk.get("link_name") or ""),
                "url": str(lk.get("link_url") or ""),
                "description": str(lk.get("link_description") or ""),
            },
        )
    xml = '<?xml version="1.0" encoding="utf-8"?>\n' + ET.tostring(opml, encoding="unicode")
    return 200, "text/xml; charset=utf-8", xml, {}
