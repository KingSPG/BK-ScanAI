"""Workshop Mail Dispatch (`ws_includes/mail.py`)."""
from typing import Any


def send_ws_mail(to: str, subject: str, message: str, headers: Any = None) -> bool:
    return bool(to and subject)
