from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Fetchly"
    APP_VERSION: str = "1.0.0"
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    DATABASE_URL: str = f"sqlite:///{(BACKEND_ROOT / 'fetchly.db').as_posix()}"
    DOWNLOADS_DIR: str = str(BACKEND_ROOT / "downloads")
    FILE_TTL_MINUTES: int = 60
    MAX_STORAGE_BYTES: int = 2 * 1024 * 1024 * 1024  # 2 GB

    MAX_CONCURRENT_DOWNLOADS: int = 3
    MAX_DURATION_SECONDS: int = 3600
    MAX_FILESIZE_BYTES: int = 500 * 1024 * 1024  # 500 MB
    RATE_LIMIT_EXTRACT_PER_MIN: int = 25
    RATE_LIMIT_DOWNLOAD_PER_MIN: int = 15
    EXTRACT_TIMEOUT_SECONDS: int = 25

    FFMPEG_LOCATION: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def downloads_path(self) -> Path:
        path = Path(self.DOWNLOADS_DIR)
        if not path.is_absolute():
            path = (BACKEND_ROOT / path).resolve()
        path.mkdir(parents=True, exist_ok=True)
        return path


settings = Settings()
