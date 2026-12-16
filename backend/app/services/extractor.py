import asyncio
import os
import shutil
from typing import Any, Dict, List, Optional
import yt_dlp
from yt_dlp.utils import DownloadError, ExtractorError

from app.core.config import settings
from app.core.exceptions import AppError
from app.schemas.media import ExtractResponse, MediaFormatSchema
from app.utils.platforms import detect_platform, format_duration

VIDEO_QUALITY_TIERS = [
    (2160, "2160p", "2160p 4K"),
    (1440, "1440p", "1440p QHD"),
    (1080, "1080p", "1080p Full HD"),
    (720, "720p", "720p HD"),
    (480, "480p", "480p SD"),
    (360, "360p", "360p"),
    (240, "240p", "240p"),
]


def resolve_ffmpeg_location() -> Optional[str]:
    if settings.FFMPEG_LOCATION:
        if os.path.exists(settings.FFMPEG_LOCATION):
            return settings.FFMPEG_LOCATION
    found = shutil.which("ffmpeg")
    if found:
        return os.path.dirname(found)
    # Check common Windows per-user install location
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        candidate = os.path.join(local_app, "Programs", "ffmpeg", "bin", "ffmpeg.exe")
        if os.path.exists(candidate):
            return os.path.dirname(candidate)
    return None


def is_ffmpeg_available() -> bool:
    return resolve_ffmpeg_location() is not None


def map_ytdlp_error(exc: Exception) -> AppError:
    raw = str(exc)
    lower = raw.lower()

    if "private" in lower or "login" in lower or "sign in" in lower or "cookies" in lower or "authenticated" in lower:
        return AppError(
            "This media requires authentication or is private. Fetchly only supports publicly accessible media.",
            status_code=403,
            code="PRIVATE_OR_AUTH_REQUIRED",
        )
    if "drm" in lower or "widevine" in lower or "encrypted" in lower:
        return AppError(
            "This media is DRM-protected and cannot be downloaded.",
            status_code=403,
            code="DRM_PROTECTED",
        )
    if "not available" in lower or "unavailable" in lower or "404" in lower or "removed" in lower:
        return AppError(
            "This media is unavailable or has been removed.",
            status_code=404,
            code="MEDIA_UNAVAILABLE",
        )
    if "unsupported url" in lower:
        return AppError(
            "This URL is not supported by the media extractor.",
            status_code=422,
            code="UNSUPPORTED_URL",
        )
    if "geo" in lower or "country" in lower:
        return AppError(
            "This media is region-restricted and unavailable from this server.",
            status_code=403,
            code="GEO_RESTRICTED",
        )
    if "timed out" in lower or "timeout" in lower:
        return AppError(
            "Extraction timed out while contacting the source platform.",
            status_code=504,
            code="EXTRACTION_TIMEOUT",
        )

    return AppError(
        "Failed to extract media metadata from this URL. Verify the link is public and try again.",
        status_code=502,
        code="EXTRACTION_FAILED",
    )


def _estimate_size(fmt: Dict[str, Any], duration: Optional[int]) -> Optional[int]:
    size = fmt.get("filesize") or fmt.get("filesize_approx")
    if size and isinstance(size, (int, float)) and size > 0:
        return int(size)
    tbr = fmt.get("tbr")
    if tbr and duration and duration > 0:
        return int((float(tbr) * 1000 / 8) * duration)
    return None


def _build_formats(info: Dict[str, Any], ffmpeg_ready: bool) -> List[MediaFormatSchema]:
    raw_formats: List[Dict[str, Any]] = info.get("formats") or []
    duration = info.get("duration")
    if isinstance(duration, float):
        duration = int(duration)

    video_streams = [
        f
        for f in raw_formats
        if f.get("vcodec") not in (None, "none")
        and (ffmpeg_ready or f.get("acodec") not in (None, "none"))
    ]
    # Fallback if platform didn't tag codecs cleanly
    if not video_streams:
        video_streams = [
            f for f in raw_formats if f.get("height") or f.get("ext") in ("mp4", "webm", "mov")
        ]

    audio_streams = [
        f
        for f in raw_formats
        if f.get("acodec") not in (None, "none") and f.get("vcodec") in (None, "none")
    ]
    best_audio_size = 0
    for a in audio_streams:
        est = _estimate_size(a, duration) or 0
        if est > best_audio_size:
            best_audio_size = est

    results: List[MediaFormatSchema] = []
    available_heights = sorted(
        {int(f["height"]) for f in video_streams if isinstance(f.get("height"), (int, float)) and f["height"] > 0},
        reverse=True,
    )

    if available_heights:
        max_h = max(available_heights)
        used_tiers = set()
        for tier_h, q_label, display_label in VIDEO_QUALITY_TIERS:
            if tier_h > max_h and tier_h > 360:
                continue
            matching = [
                f
                for f in video_streams
                if isinstance(f.get("height"), (int, float)) and int(f["height"]) <= tier_h
            ]
            if not matching:
                continue
            # Pick closest height <= tier_h
            best_match = max(
                matching,
                key=lambda x: (
                    int(x.get("height") or 0),
                    1 if x.get("ext") == "mp4" else 0,
                    float(x.get("tbr") or 0),
                ),
            )
            actual_h = int(best_match.get("height") or tier_h)
            if actual_h in used_tiers and tier_h != actual_h:
                continue
            used_tiers.add(actual_h)

            est_video = _estimate_size(best_match, duration)
            needs_audio = best_match.get("acodec") in (None, "none")
            est_total = (
                (est_video + best_audio_size)
                if (est_video and needs_audio and best_audio_size)
                else est_video
            )
            fps = best_match.get("fps")
            fps_int = int(fps) if isinstance(fps, (int, float)) and fps > 0 else None

            results.append(
                MediaFormatSchema(
                    format_id=f"video_{tier_h}_mp4",
                    label=display_label,
                    quality=q_label,
                    height=actual_h,
                    ext="mp4",
                    media_type="video",
                    filesize_approx=est_total,
                    has_audio=True,
                    fps=fps_int,
                )
            )
            if len(results) >= 6:
                break

        # Offer WEBM option for best available quality when webm stream exists
        webm_streams = [f for f in video_streams if f.get("ext") == "webm"]
        if webm_streams and ffmpeg_ready:
            top_webm = max(webm_streams, key=lambda x: int(x.get("height") or 0))
            top_h = int(top_webm.get("height") or max_h)
            results.append(
                MediaFormatSchema(
                    format_id=f"video_{top_h}_webm",
                    label=f"{top_h}p WEBM",
                    quality=f"{top_h}p",
                    height=top_h,
                    ext="webm",
                    media_type="video",
                    filesize_approx=_estimate_size(top_webm, duration),
                    has_audio=True,
                    fps=int(top_webm["fps"]) if isinstance(top_webm.get("fps"), (int, float)) else None,
                )
            )
    else:
        # Single / unknown-height direct video (e.g. some TikTok / Pinterest / X clips)
        direct_ext = info.get("ext") or "mp4"
        if direct_ext not in ("mp4", "webm", "mov"):
            direct_ext = "mp4"
        results.append(
            MediaFormatSchema(
                format_id=f"video_best_{direct_ext}",
                label="Best Available Video",
                quality="Best",
                height=None,
                ext=direct_ext,
                media_type="video",
                filesize_approx=_estimate_size(info, duration),
                has_audio=True,
                fps=None,
            )
        )

    # Audio extraction options
    if ffmpeg_ready:
        results.append(
            MediaFormatSchema(
                format_id="audio_mp3_192",
                label="MP3 Audio · 192 kbps",
                quality="192kbps",
                height=None,
                ext="mp3",
                media_type="audio",
                filesize_approx=int((192 * 1000 / 8) * duration) if duration else None,
                has_audio=True,
                fps=None,
            )
        )
        results.append(
            MediaFormatSchema(
                format_id="audio_mp3_320",
                label="MP3 Audio · 320 kbps",
                quality="320kbps",
                height=None,
                ext="mp3",
                media_type="audio",
                filesize_approx=int((320 * 1000 / 8) * duration) if duration else None,
                has_audio=True,
                fps=None,
            )
        )

    results.append(
        MediaFormatSchema(
            format_id="audio_m4a_best",
            label="M4A Audio · Original",
            quality="Best Audio",
            height=None,
            ext="m4a",
            media_type="audio",
            filesize_approx=best_audio_size or None,
            has_audio=True,
            fps=None,
        )
    )

    return results


def _extract_sync(url: str) -> ExtractResponse:
    ffmpeg_loc = resolve_ffmpeg_location()
    ffmpeg_ready = ffmpeg_loc is not None

    ydl_opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "noplaylist": True,
        "socket_timeout": settings.EXTRACT_TIMEOUT_SECONDS,
        "extract_flat": False,
        "restrictfilenames": True,
        "no_color": True,
        "enable_file_urls": False,
    }
    if ffmpeg_loc:
        ydl_opts["ffmpeg_location"] = ffmpeg_loc

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
    except (DownloadError, ExtractorError) as exc:
        raise map_ytdlp_error(exc) from exc
    except Exception as exc:
        raise map_ytdlp_error(exc) from exc

    if not info:
        raise AppError("No media information found at that URL.", status_code=404, code="MEDIA_NOT_FOUND")

    # Handle single-entry playlist wrappers safely
    if "entries" in info and isinstance(info["entries"], list):
        entries = [e for e in info["entries"] if e]
        if not entries:
            raise AppError("No playable media found at that URL.", status_code=404, code="MEDIA_NOT_FOUND")
        info = entries[0]

    if info.get("is_live"):
        raise AppError(
            "Live streams cannot be downloaded while broadcasting.",
            status_code=422,
            code="LIVE_STREAM_UNSUPPORTED",
        )

    duration = info.get("duration")
    duration_int = int(duration) if isinstance(duration, (int, float)) else None
    if duration_int and duration_int > settings.MAX_DURATION_SECONDS:
        max_mins = settings.MAX_DURATION_SECONDS // 60
        raise AppError(
            f"Media exceeds the maximum allowed duration of {max_mins} minutes.",
            status_code=422,
            code="DURATION_LIMIT_EXCEEDED",
        )

    canonical = info.get("webpage_url") or url
    platform_id, platform_label = detect_platform(canonical, info.get("extractor_key"))
    formats = _build_formats(info, ffmpeg_ready)

    thumbnail = info.get("thumbnail")
    if not thumbnail and isinstance(info.get("thumbnails"), list) and info["thumbnails"]:
        thumbnail = info["thumbnails"][-1].get("url")

    return ExtractResponse(
        url=url,
        canonical_url=canonical,
        platform=platform_id,  # type: ignore[arg-type]
        platform_label=platform_label,
        media_id=str(info.get("id")) if info.get("id") else None,
        title=(info.get("title") or "Untitled Media").strip()[:300],
        uploader=info.get("uploader") or info.get("channel") or info.get("uploader_id"),
        duration_seconds=duration_int,
        duration_formatted=format_duration(duration_int),
        thumbnail_url=thumbnail,
        is_live=bool(info.get("is_live")),
        formats=formats,
    )


async def extract_media_info(url: str) -> ExtractResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(_extract_sync, url),
            timeout=settings.EXTRACT_TIMEOUT_SECONDS + 10,
        )
    except asyncio.TimeoutError:
        raise AppError(
            "Media extraction timed out. Please try again.",
            status_code=504,
            code="EXTRACTION_TIMEOUT",
        )
