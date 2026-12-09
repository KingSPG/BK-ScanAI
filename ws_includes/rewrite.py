"""Workshop URL Rewrite Engine (`ws_includes/rewrite.py`)."""
from ws_includes.db import get_option, update_option


class WS_Rewrite:
    def __init__(self) -> None:
        self.permalink_structure = str(get_option("permalink_structure", "/%postname%/") or "/%postname%/")

    def flush_rules(self) -> None:
        update_option("permalink_structure", self.permalink_structure)
