# FETCHLY — Mobile-First Social Media Downloader

Fetchly is a lightweight, mobile-first full-stack web application for downloading publicly accessible media from supported social media platforms using **React + TypeScript + Vite + Vanilla CSS** on the frontend and **Python 3.12 + FastAPI + SQLAlchemy + SQLite + yt-dlp + FFmpeg** on the backend.

> **Responsible Use & Copyright Notice:** Fetchly is designed solely for publicly accessible media that you own or are authorized to download. It does not bypass authentication, paywalls, private-account restrictions, or DRM.

---

## Features

- **Mobile-First Design System**: Native-app-like smartphone UI with fixed bottom navigation bar (`Home`, `Downloads`, `History`, `Settings`), iOS safe-area support, `>= 44px` touch targets, bottom sheets for format/quality selection, and adaptive tablet top bar & desktop sidebar.
- **Light & Dark Mode**: CSS variable-driven theme system with persistent user preferences.
- **Real Media Extraction & Downloads**: Powered by `yt-dlp` and `FFmpeg` (video merging up to 4K/1080p MP4/WEBM and MP3/M4A audio extraction).
- **Live Progress Updates**: Real-time WebSocket progress streaming (`/ws/downloads`) with automatic polling fallback, cancel support, and one-tap retry.
- **History & Storage Management**: SQLite-backed download history with search, platform filtering, date grouping, individual/bulk deletion, and automatic TTL cleanup of temporary files.
- **Security Controls**: SSRF protection (blocks localhost, private/loopback/link-local IPs, unsafe protocols, and validates redirect hops), filename sanitization, path traversal checks, concurrency limits, duration/size caps, and sliding-window rate limiting.

---

## Supported Platforms

YouTube · TikTok · Instagram · Facebook · X · Pinterest · Reddit (for publicly accessible media supported by `yt-dlp`).

---

## Quick Start (Windows)

Double-click **`start.bat`** in the `fetchly/` directory, or run manually:

### 1. Backend

```powershell
cd fetchly\backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend

```powershell
cd fetchly\frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173` (or open on your phone on the same LAN using Vite's network URL).

---

## Docker Deployment

```bash
cd fetchly
docker compose up --build
```

The containerized app serves both the API and the built frontend on `http://localhost:8000`.

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server health, FFmpeg/yt-dlp status, storage usage |
| `POST` | `/api/extract` | Validate URL, detect platform, extract metadata & formats |
| `POST` | `/api/download` | Queue a background download task |
| `GET` | `/api/download/{task_id}` | Poll download task progress & status |
| `DELETE` | `/api/download/{task_id}` | Cancel an active/queued download |
| `POST` | `/api/download/{task_id}/retry` | Retry a failed, cancelled, or expired download |
| `GET` | `/api/download/{task_id}/file` | Stream completed file with sanitized attachment name |
| `GET` | `/api/history` | List/search/filter persistent download history |
| `DELETE` | `/api/history/{id}` | Delete a single history record and temp file |
| `DELETE` | `/api/history` | Clear non-active history records and temp files |
| `WS` | `/ws/downloads` | Real-time download progress broadcast |

---

## Known Limitations

- Platform availability depends on upstream `yt-dlp` extractors and public accessibility of the media URL.
- Private, age-gated, login-required, or DRM-protected streams are intentionally unsupported and rejected.
- Live streams and media exceeding configured `MAX_DURATION_SECONDS` (default 60 min) or `MAX_FILESIZE_BYTES` (default 500 MB) are blocked.
- Temporary files are cached on disk for `FILE_TTL_MINUTES` (default 60 min) before automatic cleanup.
