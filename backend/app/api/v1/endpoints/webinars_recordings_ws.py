"""Endpoints WebSocket e status em tempo real de upload de gravações do LiveFlow Meet."""
from typing import Literal, Optional

import jwt
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal, get_db
from app.core.logger import logger
from app.models.user import User
from app.models.webinar import Webinar
from app.services.recording_events import recording_events

router = APIRouter(prefix="/webinars", tags=["Webinars - Gravações em Tempo Real"])


class RecordingUploadStatusPayload(BaseModel):
    recording_id: str = Field(..., min_length=1, max_length=120)
    title: str = Field(default="Gravação da Reunião", max_length=200)
    status: Literal["uploading", "failed"] = "uploading"
    recorded_by: Optional[str] = Field(default="Host", max_length=120)


def _authorize_ws_user_and_webinar(webinar_id: str, token: str) -> Optional[tuple[int, str]]:
    """Valida JWT e permissão de acesso ao webinar em sessão curta de banco (sem reter pool)."""
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id_raw = payload.get("sub")
        if not user_id_raw or not str(user_id_raw).isdigit():
            return None
        user_id = int(user_id_raw)
    except jwt.InvalidTokenError:
        return None

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
        if not user:
            return None
        if str(webinar_id).isdigit():
            webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
        else:
            webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()
        if not webinar:
            return None
        if user.role != "superadmin" and webinar.user_id != user.id:
            return None
        return (webinar.id, webinar.slug)
    finally:
        db.close()


def get_current_user_ws(
    webinar_id: str,
    token: str = Query(default=""),
) -> Optional[tuple[int, str]]:
    """Dependência de autenticação JWT e proteção IDOR para o WebSocket de gravações."""
    return _authorize_ws_user_and_webinar(webinar_id, token)


@router.websocket("/{webinar_id}/recordings/ws")
async def recordings_realtime_ws(
    websocket: WebSocket,
    authorized: Optional[tuple[int, str]] = Depends(get_current_user_ws),
):
    """WebSocket autenticado para acompanhar envio e chegada de gravações em tempo real."""
    if not authorized:
        await websocket.close(code=1008)
        return

    resolved_id, resolved_slug = authorized
    await recording_events.connect(resolved_id, resolved_slug, websocket)
    try:
        await websocket.send_json({"type": "connected", "webinar_id": resolved_id, "slug": resolved_slug})
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.warning(f"[WS Gravações] Conexão encerrada na sala '{resolved_slug}': {exc}")
    finally:
        recording_events.disconnect(resolved_id, resolved_slug, websocket)


@router.post("/public/{slug}/recordings/upload-status", status_code=status.HTTP_202_ACCEPTED)
async def notify_recording_upload_status(
    slug: str,
    payload: RecordingUploadStatusPayload,
    db: Session = Depends(get_db),
):
    """Notifica administradores conectados na aba Gravações que um upload está em andamento."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    event_type = "recording_uploading" if payload.status == "uploading" else "recording_upload_failed"
    await recording_events.broadcast(
        webinar.id,
        webinar.slug,
        {
            "type": event_type,
            "recording_id": payload.recording_id,
            "title": payload.title,
            "recorded_by": payload.recorded_by or "Host",
        },
    )
    return {"status": "notified", "event": event_type}
