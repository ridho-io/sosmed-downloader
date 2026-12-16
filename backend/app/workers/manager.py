import asyncio
import threading
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Set
from fastapi import WebSocket

from app.core.config import settings
from app.core.exceptions import AppError
from app.database import SessionLocal
from app.models.download import DownloadRecord
from app.schemas.media import DownloadRequest, DownloadTaskSchema
from app.services.cleanup import cleanup_expired_and_oversized_files
from app.services.downloader import (
    DownloadCancelledError,
    cleanup_task_artifacts,
    execute_download_sync,
)
from app.utils.platforms import detect_platform


class DownloadManager:
    def __init__(self) -> None:
        self._semaphore = asyncio.Semaphore(settings.MAX_CONCURRENT_DOWNLOADS)
        self._cancel_events: Dict[str, threading.Event] = {}
        self._tasks: Dict[str, asyncio.Task[Any]] = {}
        self._sockets: Set[WebSocket] = set()
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._cleanup_task: Optional[asyncio.Task[Any]] = None

    def set_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def recover_stale_tasks(self) -> None:
        """Mark leftover active tasks from prior server shutdown as failed."""
        with SessionLocal() as db:
            stale = (
                db.query(DownloadRecord)
                .filter(DownloadRecord.status.in_(["queued", "downloading", "processing"]))
                .all()
            )
            for rec in stale:
                rec.status = "failed"
                rec.error_message = "Server restarted before download completed."
                rec.speed_bytes_per_sec = None
                rec.eta_seconds = None
            db.commit()
            cleanup_expired_and_oversized_files(db)

    def start_periodic_cleanup(self) -> None:
        if self._cleanup_task and not self._cleanup_task.done():
            return
        self._cleanup_task = asyncio.create_task(self._cleanup_loop())

    async def stop(self) -> None:
        if self._cleanup_task:
            self._cleanup_task.cancel()
        for ev in self._cancel_events.values():
            ev.set()
        for t in list(self._tasks.values()):
            t.cancel()

    async def _cleanup_loop(self) -> None:
        while True:
            try:
                await asyncio.sleep(120)
                with SessionLocal() as db:
                    cleanup_expired_and_oversized_files(db)
            except asyncio.CancelledError:
                break
            except Exception:
                pass

    @property
    def active_count(self) -> int:
        return sum(1 for t in self._tasks.values() if not t.done())

    async def register_socket(self, ws: WebSocket) -> None:
        await ws.accept()
        self._sockets.add(ws)

    def unregister_socket(self, ws: WebSocket) -> None:
        self._sockets.discard(ws)

    async def broadcast_task(self, task_schema: DownloadTaskSchema) -> None:
        if not self._sockets:
            return
        payload = {
            "type": "task_update",
            "task": task_schema.model_dump(mode="json"),
        }
        dead: list[WebSocket] = []
        for ws in list(self._sockets):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._sockets.discard(ws)

    def _emit_from_thread(self, task_schema: DownloadTaskSchema) -> None:
        if self._loop and not self._loop.is_closed():
            asyncio.run_coroutine_threadsafe(
                self.broadcast_task(task_schema),
                self._loop,
            )

    async def enqueue(self, payload: DownloadRequest) -> DownloadTaskSchema:
        task_id = uuid.uuid4().hex[:16]
        platform_id, platform_label = detect_platform(payload.url)
        if payload.platform:
            platform_id = payload.platform

        with SessionLocal() as db:
            record = DownloadRecord(
                task_id=task_id,
                url=payload.url,
                platform=platform_id,
                platform_label=platform_label,
                title=(payload.title or "Preparing download...").strip()[:300],
                thumbnail_url=payload.thumbnail_url,
                duration_seconds=payload.duration_seconds,
                media_type=payload.media_type,
                quality=payload.quality,
                ext=payload.ext,
                format_id=payload.format_id,
                status="queued",
                progress=0.0,
            )
            db.add(record)
            db.commit()
            db.refresh(record)
            schema = DownloadTaskSchema.model_validate(record)

        self._spawn_worker(task_id)
        await self.broadcast_task(schema)
        return schema

    async def retry(self, task_id: str) -> DownloadTaskSchema:
        with SessionLocal() as db:
            record = (
                db.query(DownloadRecord)
                .filter(DownloadRecord.task_id == task_id)
                .first()
            )
            if not record:
                raise AppError("Download task not found.", status_code=404, code="TASK_NOT_FOUND")
            if record.status in ("queued", "downloading", "processing"):
                return DownloadTaskSchema.model_validate(record)

            record.status = "queued"
            record.progress = 0.0
            record.speed_bytes_per_sec = None
            record.eta_seconds = None
            record.downloaded_bytes = None
            record.total_bytes = None
            record.error_message = None
            record.file_available = False
            record.completed_at = None
            db.commit()
            db.refresh(record)
            schema = DownloadTaskSchema.model_validate(record)

        self._spawn_worker(task_id)
        await self.broadcast_task(schema)
        return schema

    async def cancel(self, task_id: str) -> DownloadTaskSchema:
        ev = self._cancel_events.get(task_id)
        if ev:
            ev.set()

        with SessionLocal() as db:
            record = (
                db.query(DownloadRecord)
                .filter(DownloadRecord.task_id == task_id)
                .first()
            )
            if not record:
                raise AppError("Download task not found.", status_code=404, code="TASK_NOT_FOUND")

            if record.status in ("queued", "downloading", "processing"):
                record.status = "cancelled"
                record.speed_bytes_per_sec = None
                record.eta_seconds = None
                record.error_message = None
                db.commit()
                db.refresh(record)
            schema = DownloadTaskSchema.model_validate(record)

        cleanup_task_artifacts(settings.downloads_path, task_id)
        await self.broadcast_task(schema)
        return schema

    def _spawn_worker(self, task_id: str) -> None:
        cancel_event = threading.Event()
        self._cancel_events[task_id] = cancel_event
        task = asyncio.create_task(self._run_task(task_id, cancel_event))
        self._tasks[task_id] = task

    async def _run_task(self, task_id: str, cancel_event: threading.Event) -> None:
        last_emit_ts = 0.0
        try:
            async with self._semaphore:
                if cancel_event.is_set():
                    return

                with SessionLocal() as db:
                    rec = (
                        db.query(DownloadRecord)
                        .filter(DownloadRecord.task_id == task_id)
                        .first()
                    )
                    if not rec or rec.status == "cancelled":
                        return
                    rec.status = "downloading"
                    rec.progress = 1.0
                    db.commit()
                    db.refresh(rec)
                    url = rec.url
                    format_id = rec.format_id
                    media_type = rec.media_type
                    ext = rec.ext
                    title_hint = rec.title
                    initial_schema = DownloadTaskSchema.model_validate(rec)

                await self.broadcast_task(initial_schema)

                def handle_progress(patch: Dict[str, Any]) -> None:
                    nonlocal last_emit_ts
                    if cancel_event.is_set():
                        return
                    now_ts = asyncio.get_event_loop().time() if False else datetime.now(timezone.utc).timestamp()
                    # Throttle DB/WS writes to ~3 updates/sec unless status changes
                    if patch.get("status") == "downloading" and (now_ts - last_emit_ts) < 0.35:
                        return
                    last_emit_ts = now_ts

                    with SessionLocal() as db_inner:
                        r = (
                            db_inner.query(DownloadRecord)
                            .filter(DownloadRecord.task_id == task_id)
                            .first()
                        )
                        if not r or r.status == "cancelled":
                            return
                        for key, val in patch.items():
                            setattr(r, key, val)
                        db_inner.commit()
                        db_inner.refresh(r)
                        schema_inner = DownloadTaskSchema.model_validate(r)
                    self._emit_from_thread(schema_inner)

                stored_name, user_name, filesize, final_ext = await asyncio.to_thread(
                    execute_download_sync,
                    task_id,
                    url,
                    format_id,
                    media_type,
                    ext,
                    title_hint,
                    cancel_event,
                    handle_progress,
                )

                now = datetime.now(timezone.utc)
                expires = now + timedelta(minutes=settings.FILE_TTL_MINUTES)

                with SessionLocal() as db:
                    rec = (
                        db.query(DownloadRecord)
                        .filter(DownloadRecord.task_id == task_id)
                        .first()
                    )
                    if not rec:
                        return
                    rec.status = "completed"
                    rec.progress = 100.0
                    rec.speed_bytes_per_sec = None
                    rec.eta_seconds = None
                    rec.filesize_bytes = filesize
                    rec.total_bytes = filesize
                    rec.downloaded_bytes = filesize
                    rec.stored_filename = stored_name
                    rec.filename = user_name
                    rec.ext = final_ext
                    rec.file_available = True
                    rec.error_message = None
                    rec.completed_at = now
                    rec.expires_at = expires
                    db.commit()
                    db.refresh(rec)
                    done_schema = DownloadTaskSchema.model_validate(rec)

                await self.broadcast_task(done_schema)

        except DownloadCancelledError:
            with SessionLocal() as db:
                rec = (
                    db.query(DownloadRecord)
                    .filter(DownloadRecord.task_id == task_id)
                    .first()
                )
                if rec:
                    rec.status = "cancelled"
                    rec.speed_bytes_per_sec = None
                    rec.eta_seconds = None
                    db.commit()
                    db.refresh(rec)
                    await self.broadcast_task(DownloadTaskSchema.model_validate(rec))

        except AppError as exc:
            with SessionLocal() as db:
                rec = (
                    db.query(DownloadRecord)
                    .filter(DownloadRecord.task_id == task_id)
                    .first()
                )
                if rec and rec.status != "cancelled":
                    rec.status = "failed"
                    rec.speed_bytes_per_sec = None
                    rec.eta_seconds = None
                    rec.error_message = exc.message
                    db.commit()
                    db.refresh(rec)
                    await self.broadcast_task(DownloadTaskSchema.model_validate(rec))

        except Exception:
            with SessionLocal() as db:
                rec = (
                    db.query(DownloadRecord)
                    .filter(DownloadRecord.task_id == task_id)
                    .first()
                )
                if rec and rec.status != "cancelled":
                    rec.status = "failed"
                    rec.speed_bytes_per_sec = None
                    rec.eta_seconds = None
                    rec.error_message = "An unexpected error occurred during download."
                    db.commit()
                    db.refresh(rec)
                    await self.broadcast_task(DownloadTaskSchema.model_validate(rec))

        finally:
            self._cancel_events.pop(task_id, None)
            self._tasks.pop(task_id, None)


download_manager = DownloadManager()
