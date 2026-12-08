"""Workshop HTTP Requests Wrapper (`ws_includes/requests.py`)."""
import urllib.request
from typing import Any


class Requests:
    @staticmethod
    def get(url: str, timeout: int = 10) -> dict[str, Any]:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            return {"status_code": resp.status, "body": resp.read().decode("utf-8", errors="ignore")}
