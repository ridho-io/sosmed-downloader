from datetime import datetime, timezone
from pathlib import Path
from typing import Dict
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.download import DownloadRecord
from app.schemas.media import StorageStatsSchema
from app.utils.filename import resolve_safe_download_path


def get_storage_stats() -> StorageStatsSchema:
    downloads_dir = settings.downloads_path
    files = [
        p
        for p in downloads_dir.iterdir()
        if p.is_file() and not p.name.startswith(".")
    ]
    total_bytes = sum(p.stat().st_size for p in files)
    return StorageStatsSchema(
        files_count=len(files),
        total_bytes=total_bytes,
        max_storage_bytes=settings.MAX_STORAGE_BYTES,
        ttl_minutes=settings.FILE_TTL_MINUTES,
    )


def cleanup_expired_and_oversized_files(db: Session) -> Dict[str, int]:
    """Delete expired temp files and enforce MAX_STORAGE_BYTES cap."""
    downloads_dir = settings.downloads_path
    now = datetime.now(timezone.utc)
    removed_expired = 0
    removed_quota = 0

    # 1. Remove files whose DB record expired
    records = (
        db.query(DownloadRecord)
        .filter(DownloadRecord.file_available.is_(True))
        .all()
    )
    for rec in records:
        if not rec.stored_filename:
            rec.file_available = False
            continue
        try:
            file_path = resolve_safe_download_path(downloads_dir, rec.stored_filename)
        except ValueError:
            rec.file_available = False
            continue

        if not file_path.exists():
            rec.file_available = False
            continue

        expires = rec.expires_at
        if expires is not None:
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires <= now:
                file_path.unlink(missing_ok=True)
                rec.file_available = False
                removed_expired += 1

    db.commit()

    # 2. Enforce total storage cap (oldest files first)
    files = [
        p
        for p in downloads_dir.iterdir()
        if p.is_file() and not p.name.startswith(".") and not p.name.endswith(".part")
    ]
    total_size = sum(p.stat().st_size for p in files)
    if total_size > settings.MAX_STORAGE_BYTES:
        files_sorted = sorted(files, key=lambda p: p.stat().st_mtime)
        for f in files_sorted:
            if total_size <= settings.MAX_STORAGE_BYTES:
                break
            size = f.stat().st_size
            f.unlink(missing_ok=True)
            total_size -= size
            removed_quota += 1
            matching = (
                db.query(DownloadRecord)
                .filter(DownloadRecord.stored_filename == f.name)
                .first()
            )
            if matching:
                matching.file_available = False
        db.commit()

    return {"removed_expired": removed_expired, "removed_quota": removed_quota}
