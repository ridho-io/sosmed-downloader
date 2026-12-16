from typing import Tuple
from urllib.parse import urlparse

PLATFORM_RULES = [
    ("youtube", "YouTube", ("youtube.com", "youtu.be", "music.youtube.com", "m.youtube.com")),
    ("tiktok", "TikTok", ("tiktok.com", "vm.tiktok.com", "vt.tiktok.com")),
    ("instagram", "Instagram", ("instagram.com", "instagr.am")),
    ("facebook", "Facebook", ("facebook.com", "fb.watch", "fb.com", "m.facebook.com")),
    ("x", "X", ("x.com", "twitter.com", "mobile.twitter.com", "t.co")),
    ("pinterest", "Pinterest", ("pinterest.com", "pin.it", "pinterest.co.uk")),
    ("reddit", "Reddit", ("reddit.com", "redd.it", "v.redd.it", "old.reddit.com")),
]


def detect_platform(url: str, extractor_key: str | None = None) -> Tuple[str, str]:
    """Identify supported platform ID and display label from URL or extractor key."""
    if extractor_key:
        ek = extractor_key.lower()
        for pid, label, _ in PLATFORM_RULES:
            if pid == "x" and ("twitter" in ek or ek == "x"):
                return pid, label
            if pid in ek:
                return pid, label

    try:
        host = (urlparse(url).hostname or "").lower().removeprefix("www.")
        for pid, label, domains in PLATFORM_RULES:
            if any(host == d or host.endswith(f".{d}") for d in domains):
                return pid, label
    except Exception:
        pass

    return "other", "Media Link"


def format_duration(seconds: int | float | None) -> str | None:
    if seconds is None:
        return None
    try:
        total = max(0, int(seconds))
    except (TypeError, ValueError):
        return None
    hrs, rem = divmod(total, 3600)
    mins, secs = divmod(rem, 60)
    if hrs > 0:
        return f"{hrs}:{mins:02d}:{secs:02d}"
    return f"{mins:02d}:{secs:02d}"
