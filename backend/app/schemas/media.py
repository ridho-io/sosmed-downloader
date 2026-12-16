from datetime import datetime, timezone
from typing import Annotated, List, Literal, Optional
from pydantic import BaseModel, BeforeValidator, Field


def _ensure_utc(value: object) -> object:
    if isinstance(value, datetime) and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


UTCDatetime = Annotated[datetime, BeforeValidator(_ensure_utc)]
OptionalUTCDatetime = Annotated[Optional[datetime], BeforeValidator(_ensure_utc)]

PlatformType = Literal[
    "youtube",
    "tiktok",
    "instagram",
    "facebook",
    "x",
    "pinterest",
    "reddit",
    "other",
]
MediaType = Literal["video", "audio"]
DownloadStatus = Literal[
    "queued",
    "downloading",
    "processing",
    "completed",
    "failed",
    "cancelled",
]


class ExtractRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)


class MediaFormatSchema(BaseModel):
    format_id: str
    label: str
    quality: str
    height: Optional[int] = None
    ext: str
    media_type: MediaType
    filesize_approx: Optional[int] = None
    has_audio: bool = True
    fps: Optional[int] = None


class ExtractResponse(BaseModel):
    url: str
    canonical_url: str
    platform: PlatformType
    platform_label: str
    media_id: Optional[str] = None
    title: str
    uploader: Optional[str] = None
    duration_seconds: Optional[int] = None
    duration_formatted: Optional[str] = None
    thumbnail_url: Optional[str] = None
    is_live: bool = False
    formats: List[MediaFormatSchema]


class DownloadRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)
    format_id: str = Field(..., min_length=1, max_length=128)
    media_type: MediaType = "video"
    quality: str = Field(default="best", min_length=1, max_length=32)
    ext: str = Field(default="mp4", min_length=2, max_length=12)
    title: Optional[str] = Field(default=None, max_length=512)
    thumbnail_url: Optional[str] = Field(default=None, max_length=2048)
    platform: Optional[PlatformType] = None
    duration_seconds: Optional[int] = None


class DownloadTaskSchema(BaseModel):
    id: int
    task_id: str
    url: str
    platform: str
    platform_label: str
    title: str
    thumbnail_url: Optional[str] = None
    duration_seconds: Optional[int] = None
    media_type: str
    quality: str
    ext: str
    format_id: str
    status: str
    progress: float
    speed_bytes_per_sec: Optional[float] = None
    eta_seconds: Optional[int] = None
    downloaded_bytes: Optional[int] = None
    total_bytes: Optional[int] = None
    filesize_bytes: Optional[int] = None
    filename: Optional[str] = None
    file_available: bool
    error_message: Optional[str] = None
    created_at: UTCDatetime
    updated_at: UTCDatetime
    completed_at: OptionalUTCDatetime = None
    expires_at: OptionalUTCDatetime = None

    model_config = {"from_attributes": True}


class HistoryResponse(BaseModel):
    items: List[DownloadTaskSchema]
    total: int


class StorageStatsSchema(BaseModel):
    files_count: int
    total_bytes: int
    max_storage_bytes: int
    ttl_minutes: int


class HealthResponse(BaseModel):
    status: str
    version: str
    ffmpeg_available: bool
    yt_dlp_version: str
    active_downloads: int
    max_concurrent_downloads: int
    storage: StorageStatsSchema
