import os
import re
import threading
from pathlib import Path
from typing import Any, Callable, Dict, Optional, Tuple
import yt_dlp
from yt_dlp.utils import DownloadError, ExtractorError

from app.core.config import settings
from app.core.exceptions import AppError
from app.services.extractor import map_ytdlp_error, resolve_ffmpeg_location
from app.utils.filename import sanitize_filename


class DownloadCancelledError(Exception):
    pass


ProgressCallback = Callable[[Dict[str, Any]], None]


def _build_ytdlp_format_options(
    format_id: str,
    media_type: str,
    ext: str,
    ffmpeg_ready: bool,
) -> Tuple[str, Optional[str], list]:
    """Translate clean Fetchly format IDs into safe yt-dlp format selectors & postprocessors."""
    postprocessors: list = []

    if media_type == "audio" or format_id.startswith("audio_"):
        if format_id == "audio_mp3_320" and ffmpeg_ready:
            postprocessors.append(
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "mp3",
                    "preferredquality": "320",
                }
            )
            return "bestaudio/best", None, postprocessors
        if format_id.startswith("audio_mp3") and ffmpeg_ready:
            postprocessors.append(
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "mp3",
                    "preferredquality": "192",
                }
            )
            return "bestaudio/best", None, postprocessors
        if ffmpeg_ready and ext == "m4a":
            postprocessors.append(
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "m4a",
                    "preferredquality": "192",
                }
            )
            return "bestaudio[ext=m4a]/bestaudio/best", None, postprocessors
        return "bestaudio[ext=m4a]/bestaudio/best", None, postprocessors

    # Video formats
    height_match = re.match(r"video_(\d+)_([a-z0-9]+)$", format_id)
    if height_match:
        max_h = int(height_match.group(1))
        target_ext = height_match.group(2)
        if ffmpeg_ready:
            if target_ext == "webm":
                selector = (
                    f"bestvideo[height<={max_h}][ext=webm]+bestaudio[ext=webm]"
                    f"/bestvideo[height<={max_h}]+bestaudio"
                    f"/best[height<={max_h}]"
                )
                return selector, "webm", postprocessors
            selector = (
                f"bestvideo[height<={max_h}][ext=mp4]+bestaudio[ext=m4a]"
                f"/bestvideo[height<={max_h}]+bestaudio"
                f"/best[height<={max_h}][ext=mp4]"
                f"/best[height<={max_h}]"
            )
            return selector, "mp4", postprocessors
        else:
            selector = (
                f"best[height<={max_h}][acodec!=none][vcodec!=none][ext=mp4]"
                f"/best[height<={max_h}][acodec!=none][vcodec!=none]"
                f"/best[height<={max_h}]"
            )
            return selector, None, postprocessors

    if ffmpeg_ready:
        return "bestvideo+bestaudio/best", ext if ext in ("mp4", "webm") else "mp4", postprocessors
    return "best[acodec!=none][vcodec!=none]/best", None, postprocessors


def cleanup_task_artifacts(downloads_dir: Path, task_id: str) -> None:
    """Remove any downloaded or partial files prefixed with task_id."""
    for item in downloads_dir.glob(f"{task_id}*"):
        try:
            if item.is_file():
                item.unlink(missing_ok=True)
        except OSError:
            pass


def execute_download_sync(
    task_id: str,
    url: str,
    format_id: str,
    media_type: str,
    ext: str,
    title_hint: Optional[str],
    cancel_event: threading.Event,
    on_progress: ProgressCallback,
) -> Tuple[str, str, int, str]:
    """
    Download media synchronously in worker thread.
    Returns (stored_filename, user_download_filename, filesize_bytes, final_ext).
    """
    downloads_dir = settings.downloads_path
    ffmpeg_loc = resolve_ffmpeg_location()
    ffmpeg_ready = ffmpeg_loc is not None

    selector, merge_format, postprocessors = _build_ytdlp_format_options(
        format_id=format_id,
        media_type=media_type,
        ext=ext,
        ffmpeg_ready=ffmpeg_ready,
    )

    output_template = str(downloads_dir / f"{task_id}.%(ext)s")

    def progress_hook(d: Dict[str, Any]) -> None:
        if cancel_event.is_set():
            raise DownloadCancelledError("Download cancelled by user.")

        status = d.get("status")
        if status == "downloading":
            downloaded = d.get("downloaded_bytes") or 0
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            if total > settings.MAX_FILESIZE_BYTES:
                raise AppError(
                    "Media file exceeds the maximum allowed size limit.",
                    status_code=413,
                    code="FILE_TOO_LARGE",
                )
            pct = (downloaded / total * 100.0) if total > 0 else 0.0
            on_progress(
                {
                    "status": "downloading",
                    "progress": round(min(99.0, pct), 1),
                    "speed_bytes_per_sec": d.get("speed"),
                    "eta_seconds": int(d["eta"]) if d.get("eta") is not None else None,
                    "downloaded_bytes": int(downloaded),
                    "total_bytes": int(total) if total else None,
                }
            )
        elif status == "finished":
            on_progress(
                {
                    "status": "processing",
                    "progress": 96.0,
                    "speed_bytes_per_sec": None,
                    "eta_seconds": None,
                }
            )

    def postprocessor_hook(d: Dict[str, Any]) -> None:
        if cancel_event.is_set():
            raise DownloadCancelledError("Download cancelled by user.")
        if d.get("status") == "started":
            on_progress(
                {
                    "status": "processing",
                    "progress": 97.0,
                    "speed_bytes_per_sec": None,
                    "eta_seconds": None,
                }
            )

    ydl_opts: Dict[str, Any] = {
        "format": selector,
        "outtmpl": output_template,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "no_color": True,
        "restrictfilenames": True,
        "enable_file_urls": False,
        "max_filesize": settings.MAX_FILESIZE_BYTES,
        "socket_timeout": 30,
        "retries": 2,
        "progress_hooks": [progress_hook],
        "postprocessor_hooks": [postprocessor_hook],
    }

    if merge_format:
        ydl_opts["merge_output_format"] = merge_format
    if postprocessors:
        ydl_opts["postprocessors"] = postprocessors
    if ffmpeg_loc:
        ydl_opts["ffmpeg_location"] = ffmpeg_loc

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
    except DownloadCancelledError:
        cleanup_task_artifacts(downloads_dir, task_id)
        raise
    except AppError:
        cleanup_task_artifacts(downloads_dir, task_id)
        raise
    except (DownloadError, ExtractorError) as exc:
        cleanup_task_artifacts(downloads_dir, task_id)
        if cancel_event.is_set():
            raise DownloadCancelledError("Download cancelled by user.") from exc
        raise map_ytdlp_error(exc) from exc
    except Exception as exc:
        cleanup_task_artifacts(downloads_dir, task_id)
        if cancel_event.is_set():
            raise DownloadCancelledError("Download cancelled by user.") from exc
        raise AppError(
            "Download failed unexpectedly while saving media.",
            status_code=500,
            code="DOWNLOAD_FAILED",
        ) from exc

    if cancel_event.is_set():
        cleanup_task_artifacts(downloads_dir, task_id)
        raise DownloadCancelledError("Download cancelled by user.")

    # Locate the resulting output file for this task_id
    candidates = [
        p
        for p in downloads_dir.glob(f"{task_id}.*")
        if p.is_file() and not p.name.endswith(".part") and not p.name.endswith(".ytdl")
    ]
    if not candidates:
        raise AppError(
            "Media finished downloading, but the output file could not be located.",
            status_code=500,
            code="OUTPUT_MISSING",
        )

    # Prefer the largest non-temp file if multiple intermediate files exist
    output_file = max(candidates, key=lambda p: p.stat().st_size)
    filesize = output_file.stat().st_size
    if filesize > settings.MAX_FILESIZE_BYTES:
        cleanup_task_artifacts(downloads_dir, task_id)
        raise AppError(
            "Final media file exceeds the maximum allowed size limit.",
            status_code=413,
            code="FILE_TOO_LARGE",
        )

    final_ext = output_file.suffix.lstrip(".").lower() or ext
    resolved_title = (
        (info.get("title") if isinstance(info, dict) else None)
        or title_hint
        or "fetchly_media"
    )
    user_filename = sanitize_filename(resolved_title, ext=final_ext)

    # Remove any leftover intermediate files other than output_file
    for other in downloads_dir.glob(f"{task_id}*"):
        if other.resolve() != output_file.resolve() and other.is_file():
            try:
                other.unlink(missing_ok=True)
            except OSError:
                pass

    return output_file.name, user_filename, int(filesize), final_ext
