from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DownloadRecord(Base):
    __tablename__ = "downloads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    task_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    platform: Mapped[str] = mapped_column(String(32), index=True, nullable=False, default="other")
    platform_label: Mapped[str] = mapped_column(String(64), nullable=False, default="Media Link")
    title: Mapped[str] = mapped_column(String(512), nullable=False, default="Untitled Media")
    thumbnail_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)

    media_type: Mapped[str] = mapped_column(String(16), nullable=False, default="video")
    quality: Mapped[str] = mapped_column(String(32), nullable=False, default="best")
    ext: Mapped[str] = mapped_column(String(16), nullable=False, default="mp4")
    format_id: Mapped[str] = mapped_column(String(128), nullable=False, default="best")

    status: Mapped[str] = mapped_column(String(24), index=True, nullable=False, default="queued")
    progress: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    speed_bytes_per_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    eta_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    downloaded_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    filesize_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)

    filename: Mapped[str | None] = mapped_column(String(512), nullable=True)
    stored_filename: Mapped[str | None] = mapped_column(String(512), nullable=True)
    file_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
