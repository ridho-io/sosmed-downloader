import re
import unicodedata
from pathlib import Path

WINDOWS_RESERVED_NAMES = {
    "CON",
    "PRN",
    "AUX",
    "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
}


def sanitize_filename(raw_name: str, ext: str = "mp4", max_length: int = 120) -> str:
    """Create a safe, cross-platform download filename with no path traversal."""
    normalized = unicodedata.normalize("NFKC", raw_name or "fetchly_media")
    # Remove path separators and illegal characters
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", normalized)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")

    if not cleaned:
        cleaned = "fetchly_media"

    stem = cleaned[:max_length].rstrip(" .")
    if stem.upper() in WINDOWS_RESERVED_NAMES:
        stem = f"media_{stem}"

    safe_ext = re.sub(r"[^a-zA-Z0-9]", "", ext.lower()) or "mp4"
    return f"{stem}.{safe_ext}"


def resolve_safe_download_path(downloads_dir: Path, stored_filename: str) -> Path:
    """Ensure resolved path strictly resides within downloads_dir."""
    base = downloads_dir.resolve()
    target = (base / stored_filename).resolve()
    if not target.is_relative_to(base) or target == base:
        raise ValueError("Unsafe file path detected.")
    return target
