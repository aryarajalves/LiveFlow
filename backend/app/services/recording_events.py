"""Gerenciador de eventos WebSocket em tempo real para gravações do LiveFlow Meet."""
import asyncio
from typing import Any, Dict, Optional, Set

from fastapi import WebSocket

from app.core.logger import logger


class RecordingEventsManager:
    """Mantém conexões WebSocket por webinar (id e slug) e distribui eventos de gravação."""

    def __init__(self) -> None:
        self._connections: Dict[str, Set[WebSocket]] = {}
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    @staticmethod
    def _keys(webinar_id: Optional[int], slug: Optional[str]) -> Set[str]:
        keys: Set[str] = set()
        if webinar_id is not None:
            keys.add(f"id:{webinar_id}")
        if slug:
            keys.add(f"slug:{slug}")
        return keys

    async def connect(self, webinar_id: int, slug: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._loop = asyncio.get_running_loop()
        for key in self._keys(webinar_id, slug):
            self._connections.setdefault(key, set()).add(websocket)
        logger.info(f"[WS Gravações] Admin conectado à sala '{slug}' (webinar_id={webinar_id}).")

    def disconnect(self, webinar_id: int, slug: str, websocket: WebSocket) -> None:
        for key in self._keys(webinar_id, slug):
            conns = self._connections.get(key)
            if conns:
                conns.discard(websocket)
                if not conns:
                    self._connections.pop(key, None)

    async def broadcast(self, webinar_id: Optional[int], slug: Optional[str], payload: Dict[str, Any]) -> None:
        targets: Set[WebSocket] = set()
        for key in self._keys(webinar_id, slug):
            targets.update(self._connections.get(key, set()))
        if not targets:
            return

        dead: list[WebSocket] = []
        for ws in list(targets):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)

        for ws in dead:
            self.disconnect(webinar_id or 0, slug or "", ws)

    def broadcast_threadsafe(self, webinar_id: Optional[int], slug: Optional[str], payload: Dict[str, Any]) -> None:
        """Agenda broadcast a partir de rotas síncronas (threadpool FastAPI) sem bloquear a requisição."""
        try:
            running_loop = asyncio.get_running_loop()
            running_loop.create_task(self.broadcast(webinar_id, slug, payload))
            return
        except RuntimeError:
            pass

        if self._loop and self._loop.is_running():
            try:
                asyncio.run_coroutine_threadsafe(
                    self.broadcast(webinar_id, slug, payload),
                    self._loop,
                )
            except Exception as exc:
                logger.warning(f"[WS Gravações] Falha ao agendar broadcast threadsafe: {exc}")


recording_events = RecordingEventsManager()
