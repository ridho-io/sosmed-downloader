from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import FileResponse
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session
import yt_dlp.version

from app.core.config import settings
from app.core.exceptions import AppError
from app.core.rate_limiter import SlidingWindowLimiter, get_client_ip
from app.core.security import verify_redirects_safe
from app.database import get_db
from app.models.download import DownloadRecord
from app.schemas.media import (
    DownloadRequest,
    DownloadTaskSchema,
    ExtractRequest,
    ExtractResponse,
    HealthResponse,
    HistoryResponse,
)
from app.services.cleanup import get_storage_stats
from app.services.downloader import cleanup_task_artifacts
from app.services.extractor import extract_media_info, is_ffmpeg_available
from app.utils.filename import resolve_safe_download_path, sanitize_filename
from app.workers.manager import download_manager

router = APIRouter(prefix="/api", tags=["fetchly"])

extract_limiter = SlidingWindowLimiter(settings.RATE_LIMIT_EXTRACT_PER_MIN, 60)
download_limiter = SlidingWindowLimiter(settings.RATE_LIMIT_DOWNLOAD_PER_MIN, 60)

MIME_BY_EXT = {
    "mp4": "video/mp4",
    "webm": "video/webm",
    "mov": "video/quicktime",
    "mp3": "audio/mpeg",
    "m4a": "audio/mp4",
}


def _sync_file_availability(db: Session, rec: DownloadRecord) -> None:
    if not rec.file_available:
        return
    if not rec.stored_filename:
        rec.file_available = False
        db.commit()
        return
    try:
        path = resolve_safe_download_path(settings.downloads_path, rec.stored_filename)
    except ValueError:
        rec.file_available = False
        db.commit()
        return

    now = datetime.now(timezone.utc)
    expired = False
    if rec.expires_at is not None:
        exp = rec.expires_at if rec.expires_at.tzinfo else rec.expires_at.replace(tzinfo=timezone.utc)
        expired = exp <= now

    if not path.exists() or expired:
        if path.exists():
            path.unlink(missing_ok=True)
        rec.file_available = False
        db.commit()


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        version=settings.APP_VERSION,
        ffmpeg_available=is_ffmpeg_available(),
        yt_dlp_version=getattr(yt_dlp.version, "__version__", "unknown"),
        active_downloads=download_manager.active_count,
        max_concurrent_downloads=settings.MAX_CONCURRENT_DOWNLOADS,
        storage=get_storage_stats(),
    )


@router.post("/extract", response_model=ExtractResponse)
async def extract_media(payload: ExtractRequest, request: Request) -> ExtractResponse:
    extract_limiter.check(get_client_ip(request))
    safe_url = await verify_redirects_safe(payload.url)
    return await extract_media_info(safe_url)


@router.post(
    "/download",
    response_model=DownloadTaskSchema,
    status_code=status.HTTP_202_ACCEPTED,
)
async def create_download(
    payload: DownloadRequest,
    request: Request,
) -> DownloadTaskSchema:
    download_limiter.check(get_client_ip(request))
    safe_url = await verify_redirects_safe(payload.url)
    validated_payload = payload.model_copy(update={"url": safe_url})
    return await download_manager.enqueue(validated_payload)


@router.get("/download/{task_id}", response_model=DownloadTaskSchema)
async def get_download_status(
    task_id: str,
    db: Session = Depends(get_db),
) -> DownloadTaskSchema:
    record = db.query(DownloadRecord).filter(DownloadRecord.task_id == task_id).first()
    if not record:
        raise AppError("Download task not found.", status_code=404, code="TASK_NOT_FOUND")
    _sync_file_availability(db, record)
    return DownloadTaskSchema.model_validate(record)


@router.delete("/download/{task_id}", response_model=DownloadTaskSchema)
async def cancel_download(task_id: str) -> DownloadTaskSchema:
    return await download_manager.cancel(task_id)


@router.post(
    "/download/{task_id}/retry",
    response_model=DownloadTaskSchema,
    status_code=status.HTTP_202_ACCEPTED,
)
async def retry_download(task_id: str, request: Request) -> DownloadTaskSchema:
    download_limiter.check(get_client_ip(request))
    return await download_manager.retry(task_id)


@router.get("/download/{task_id}/file")
async def stream_download_file(
    task_id: str,
    db: Session = Depends(get_db),
):
    record = db.query(DownloadRecord).filter(DownloadRecord.task_id == task_id).first()
    if not record:
        raise AppError("Download task not found.", status_code=404, code="TASK_NOT_FOUND")

    if record.status != "completed":
        raise AppError(
            "This download is not ready yet.",
            status_code=409,
            code="DOWNLOAD_NOT_READY",
        )

    _sync_file_availability(db, record)
    if not record.file_available or not record.stored_filename:
        raise AppError(
            "Temporary file has expired or was cleaned up. You can download it again.",
            status_code=410,
            code="FILE_EXPIRED",
        )

    try:
        file_path = resolve_safe_download_path(settings.downloads_path, record.stored_filename)
    except ValueError:
        raise AppError("Invalid file reference.", status_code=400, code="INVALID_FILE")

    if not file_path.exists():
        record.file_available = False
        db.commit()
        raise AppError(
            "Temporary file is no longer available.",
            status_code=410,
            code="FILE_EXPIRED",
        )

    download_name = sanitize_filename(
        record.filename or record.title or "fetchly_media",
        ext=record.ext or "mp4",
    )
    media_type = MIME_BY_EXT.get(
        (record.ext or "").lower(),
        "application/octet-stream",
    )
    return FileResponse(
        path=file_path,
        filename=download_name,
        media_type=media_type,
    )


@router.get("/history", response_model=HistoryResponse)
async def list_history(
    search: Optional[str] = Query(default=None, max_length=200),
    platform: Optional[str] = Query(default=None, max_length=32),
    status_filter: Optional[str] = Query(default=None, alias="status", max_length=24),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> HistoryResponse:
    query = db.query(DownloadRecord)

    if platform and platform != "all":
        query = query.filter(DownloadRecord.platform == platform)
    if status_filter:
        query = query.filter(DownloadRecord.status == status_filter)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                DownloadRecord.title.ilike(term),
                DownloadRecord.url.ilike(term),
                DownloadRecord.platform_label.ilike(term),
            )
        )

    total = query.count()
    items = (
        query.order_by(desc(DownloadRecord.created_at))
        .offset(offset)
        .limit(limit)
        .all()
    )
    for item in items:
        _sync_file_availability(db, item)

    return HistoryResponse(
        items=[DownloadTaskSchema.model_validate(item) for item in items],
        total=total,
    )


@router.delete("/history/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_history_item(
    item_id: str,
    db: Session = Depends(get_db),
) -> Response:
    record = None
    if item_id.isdigit():
        record = db.query(DownloadRecord).filter(DownloadRecord.id == int(item_id)).first()
    if record is None:
        record = db.query(DownloadRecord).filter(DownloadRecord.task_id == item_id).first()

    if not record:
        raise AppError("History record not found.", status_code=404, code="RECORD_NOT_FOUND")

    if record.status in ("queued", "downloading", "processing"):
        await download_manager.cancel(record.task_id)

    cleanup_task_artifacts(settings.downloads_path, record.task_id)
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/history", status_code=status.HTTP_204_NO_CONTENT)
async def clear_history(db: Session = Depends(get_db)) -> Response:
    records = db.query(DownloadRecord).all()
    for rec in records:
        if rec.status in ("queued", "downloading", "processing"):
            continue
        cleanup_task_artifacts(settings.downloads_path, rec.task_id)
        db.delete(rec)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
