from pathlib import Path
from fastapi.testclient import TestClient
import pytest

from app.core.config import settings
from app.core.exceptions import AppError
from app.core.security import validate_public_url
from app.database import SessionLocal, init_db
from app.main import app
from app.models.download import DownloadRecord
from app.utils.filename import resolve_safe_download_path, sanitize_filename
from app.utils.platforms import detect_platform


@pytest.fixture(autouse=True)
def setup_test_db():
    init_db()
    yield


def test_health_endpoint():
    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "ok"
        assert "yt_dlp_version" in data
        assert "storage" in data


@pytest.mark.parametrize(
    "bad_url",
    [
        "http://localhost:8000/test",
        "http://127.0.0.1/secret",
        "http://169.254.169.254/latest/meta-data/",
        "http://192.168.1.10/video.mp4",
        "http://10.0.0.5/media",
        "file:///etc/passwd",
        "ftp://example.com/file.mp4",
        "https://user:pass@example.com/video",
        "http://internal.local/stream",
    ],
)
def test_ssrf_blocks_unsafe_urls(bad_url: str):
    with pytest.raises(AppError):
        validate_public_url(bad_url)


def test_extract_blocks_localhost_via_api():
    with TestClient(app) as client:
        res = client.post("/api/extract", json={"url": "http://127.0.0.1:8000/api/health"})
        assert res.status_code in (400, 403)
        body = res.json()
        assert "error" in body


def test_filename_sanitization_and_traversal():
    assert sanitize_filename("../../etc/passwd", "mp4") == "etc passwd.mp4"
    assert sanitize_filename("CON", "mp4") == "media_CON.mp4"
    assert sanitize_filename("Cool Video: Part 1 | 4K?", "mp4") == "Cool Video Part 1 4K.mp4"

    base = settings.downloads_path
    with pytest.raises(ValueError):
        resolve_safe_download_path(base, "../secret.txt")
    valid = resolve_safe_download_path(base, "sample123.mp4")
    assert valid.parent == base.resolve()


def test_platform_detection():
    assert detect_platform("https://www.youtube.com/watch?v=dQw4w9WgXcQ")[0] == "youtube"
    assert detect_platform("https://youtu.be/dQw4w9WgXcQ")[0] == "youtube"
    assert detect_platform("https://www.tiktok.com/@user/video/123")[0] == "tiktok"
    assert detect_platform("https://www.instagram.com/reel/abc/")[0] == "instagram"
    assert detect_platform("https://fb.watch/xyz/")[0] == "facebook"
    assert detect_platform("https://x.com/user/status/123")[0] == "x"
    assert detect_platform("https://www.pinterest.com/pin/123/")[0] == "pinterest"
    assert detect_platform("https://www.reddit.com/r/videos/comments/abc/title/")[0] == "reddit"


def test_history_crud_and_missing_task():
    with TestClient(app) as client:
        res_missing = client.get("/api/download/nonexistent123")
        assert res_missing.status_code == 404

        with SessionLocal() as db:
            rec = DownloadRecord(
                task_id="testtask0001",
                url="https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                platform="youtube",
                platform_label="YouTube",
                title="Test Video Record",
                media_type="video",
                quality="720p",
                ext="mp4",
                format_id="video_720_mp4",
                status="completed",
                progress=100.0,
                file_available=False,
            )
            db.add(rec)
            db.commit()
            db.refresh(rec)
            rec_id = rec.id

        res_list = client.get("/api/history?platform=youtube&search=Test")
        assert res_list.status_code == 200
        items = res_list.json()["items"]
        assert any(item["task_id"] == "testtask0001" for item in items)
        matched = next(item for item in items if item["task_id"] == "testtask0001")
        assert matched["created_at"].endswith("Z") or "+" in matched["created_at"]

        res_file = client.get("/api/download/testtask0001/file")
        assert res_file.status_code == 410

        res_del = client.delete(f"/api/history/{rec_id}")
        assert res_del.status_code == 204
