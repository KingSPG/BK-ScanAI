"""
Workshop XML-RPC Endpoint (`ws_xmlrpc.py`).
Python equivalent of WordPress `xmlrpc.php`.
"""

from ws_includes.class_ws_xmlrpc_server import WS_XMLRPC_Server


def handle_xmlrpc(method: str, query: dict[str, str]) -> tuple[int, str, str, dict[str, str]]:
    if method != "POST":
        return 405, "text/plain; charset=utf-8", "XML-RPC server accepts POST requests only.", {"Allow": "POST"}
    srv = WS_XMLRPC_Server()
    return 200, "text/xml; charset=utf-8", srv.serve_method("system.listMethods"), {}
