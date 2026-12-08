"""Workshop HTML Sanitization (`ws_includes/kses.py`)."""
import re


def wp_kses_post(data: str) -> str:
    txt = str(data or "")
    txt = re.sub(r"<script\b[^>]*>.*?</script>", "", txt, flags=re.IGNORECASE | re.DOTALL)
    txt = re.sub(r"\bon[a-z]+\s*=\s*(['\"]).*?\1", "", txt, flags=re.IGNORECASE | re.DOTALL)
    return txt
