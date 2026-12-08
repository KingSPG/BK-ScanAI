"""PHP Compatibility Polyfills (`ws_includes/php_compat.py`)."""
from typing import Any


def str_contains(haystack: str, needle: str) -> bool:
    return str(needle) in str(haystack)


def str_starts_with(haystack: str, needle: str) -> bool:
    return str(haystack).startswith(str(needle))


def str_ends_with(haystack: str, needle: str) -> bool:
    return str(haystack).endswith(str(needle))


def array_is_list(arr: Any) -> bool:
    return isinstance(arr, (list, tuple))


def array_key_first(arr: dict[Any, Any] | list[Any]) -> Any:
    if isinstance(arr, dict):
        return next(iter(arr.keys()), None)
    return 0 if isinstance(arr, list) and arr else None


def array_key_last(arr: dict[Any, Any] | list[Any]) -> Any:
    if isinstance(arr, dict):
        return next(reversed(arr.keys()), None)
    return len(arr) - 1 if isinstance(arr, list) and arr else None
