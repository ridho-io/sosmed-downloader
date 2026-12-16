import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routes import router as api_router
from app.api.ws import ws_router
from app.core.config import BACKEND_ROOT, settings
from app.core.exceptions import AppError, app_error_handler, http_exception_handler
from app.database import init_db
from app.workers.manager import download_manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    settings.downloads_path  # ensure directory exists
    download_manager.set_loop(asyncio.get_running_loop())
    download_manager.recover_stale_tasks()
    download_manager.start_periodic_cleanup()
    try:
        yield
    finally:
        await download_manager.stop()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(AppError, app_error_handler)
app.add_exception_handler(HTTPException, http_exception_handler)

app.include_router(api_router)
app.include_router(ws_router)

# Serve built frontend bundle when available (e.g., Docker / production)
FRONTEND_DIST = BACKEND_ROOT.parent / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
