from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.workers.manager import download_manager

ws_router = APIRouter()


@ws_router.websocket("/ws/downloads")
async def downloads_ws(websocket: WebSocket) -> None:
    await download_manager.register_socket(websocket)
    try:
        while True:
            # Keep connection alive; handle ping/text frames cleanly
            await websocket.receive_text()
    except WebSocketDisconnect:
        download_manager.unregister_socket(websocket)
    except Exception:
        download_manager.unregister_socket(websocket)
