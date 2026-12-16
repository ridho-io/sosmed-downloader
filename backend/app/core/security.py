import ipaddress
import socket
from urllib.parse import urlparse, urlunparse
import httpx

from app.core.exceptions import AppError

ALLOWED_SCHEMES = {"http", "https"}
BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "ip6-localhost",
    "ip6-loopback",
    "metadata.google.internal",
    "metadata",
}
MAX_URL_LENGTH = 2048
MAX_REDIRECT_HOPS = 5


def _is_forbidden_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return True

    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_url(raw_url: str) -> str:
    """Validate URL syntax, protocol, and resolve DNS to block SSRF targets."""
    if not raw_url or not isinstance(raw_url, str):
        raise AppError("Please provide a valid URL.", status_code=400, code="INVALID_URL")

    cleaned = raw_url.strip()
    if len(cleaned) > MAX_URL_LENGTH:
        raise AppError("URL exceeds maximum allowed length.", status_code=400, code="URL_TOO_LONG")

    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        raise AppError(
            "Only http:// and https:// URLs are supported.",
            status_code=400,
            code="UNSUPPORTED_PROTOCOL",
        )

    if parsed.username or parsed.password:
        raise AppError(
            "URLs containing embedded credentials are not allowed.",
            status_code=400,
            code="INVALID_URL_CREDENTIALS",
        )

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise AppError("URL must include a valid domain name.", status_code=400, code="INVALID_HOST")

    if (
        hostname in BLOCKED_HOSTNAMES
        or hostname.endswith(".local")
        or hostname.endswith(".internal")
        or hostname.endswith(".localhost")
    ):
        raise AppError(
            "Local or internal network addresses are not permitted.",
            status_code=403,
            code="SSRF_BLOCKED",
        )

    # Check literal IP first
    try:
        ipaddress.ip_address(hostname)
        if _is_forbidden_ip(hostname):
            raise AppError(
                "Private or loopback IP addresses are not permitted.",
                status_code=403,
                code="SSRF_BLOCKED",
            )
    except ValueError:
        pass

    # Resolve DNS and verify all resolved A/AAAA records are public
    try:
        addr_info = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        raise AppError(
            "Could not resolve the target domain. Check the URL and try again.",
            status_code=400,
            code="DNS_RESOLUTION_FAILED",
        )

    if not addr_info:
        raise AppError("Could not resolve host IP.", status_code=400, code="DNS_RESOLUTION_FAILED")

    for entry in addr_info:
        resolved_ip = entry[4][0]
        # Strip IPv6 zone index if present
        resolved_ip = resolved_ip.split("%")[0]
        if _is_forbidden_ip(resolved_ip):
            raise AppError(
                "Target resolves to a restricted network address.",
                status_code=403,
                code="SSRF_BLOCKED",
            )

    normalized = urlunparse(
        (
            parsed.scheme.lower(),
            parsed.netloc,
            parsed.path or "/",
            parsed.params,
            parsed.query,
            "",
        )
    )
    return normalized


async def verify_redirects_safe(url: str) -> str:
    """Follow redirects manually and validate every hop against SSRF rules."""
    current = validate_public_url(url)
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
    }

    try:
        async with httpx.AsyncClient(follow_redirects=False, timeout=6.0) as client:
            for _ in range(MAX_REDIRECT_HOPS):
                resp = await client.head(current, headers=headers)
                if resp.status_code in (301, 302, 303, 307, 308):
                    location = resp.headers.get("location")
                    if not location:
                        break
                    # Support relative redirects
                    next_url = str(httpx.URL(current).join(location))
                    current = validate_public_url(next_url)
                    continue
                break
    except AppError:
        raise
    except Exception:
        # Some social sites block HEAD requests; initial DNS check already passed.
        return current

    return current
