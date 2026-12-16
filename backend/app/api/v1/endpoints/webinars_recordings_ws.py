"""Endpoints WebSocket, status em tempo real e Multipart Upload S3 de gravações do LiveFlow Meet."""
from typing import List, Literal, Optional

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
from app.services.s3_multipart_service import (
    abort_b2_multipart_upload,
    complete_b2_multipart_upload,
    generate_b2_multipart_part_urls,
    initiate_b2_multipart_upload,
)
from app.services.webinar_service import is_b2_configured

router = APIRouter(prefix="/webinars", tags=["Webinars - Gravações em Tempo Real"])


class RecordingUploadStatusPayload(BaseModel):
    recording_id: str = Field(..., min_length=1, max_length=120)
    title: str = Field(default="Gravação da Reunião", max_length=200)
    status: Literal["uploading", "failed"] = "uploading"
    recorded_by: Optional[str] = Field(default="Host", max_length=120)
    progress_percent: Optional[int] = Field(default=None, ge=0, le=100)
    uploaded_bytes: Optional[int] = Field(default=None, ge=0)
    total_bytes: Optional[int] = Field(default=None, ge=0)
    current_part: Optional[int] = Field(default=None, ge=0)
    total_parts: Optional[int] = Field(default=None, ge=0)
    elapsed_seconds: Optional[int] = Field(default=None, ge=0)


class MultipartInitiateRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_type: str = Field(default="video/webm", max_length=100)


class MultipartPartUrlsRequest(BaseModel):
    s3_key: str = Field(..., min_length=1, max_length=400)
    upload_id: str = Field(..., min_length=1, max_length=300)
    part_numbers: List[int] = Field(..., min_length=1, max_length=200)


class MultipartCompletedPart(BaseModel):
    part_number: int = Field(..., ge=1, le=10000)
    etag: str = Field(..., min_length=1, max_length=200)


class MultipartCompleteRequest(BaseModel):
    s3_key: str = Field(..., min_length=1, max_length=400)
    upload_id: str = Field(..., min_length=1, max_length=300)
    parts: List[MultipartCompletedPart] = Field(..., min_length=1, max_length=10000)


class MultipartAbortRequest(BaseModel):
    s3_key: str = Field(..., min_length=1, max_length=400)
    upload_id: str = Field(..., min_length=1, max_length=300)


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
            "progress_percent": payload.progress_percent,
            "uploaded_bytes": payload.uploaded_bytes,
            "total_bytes": payload.total_bytes,
            "current_part": payload.current_part,
            "total_parts": payload.total_parts,
            "elapsed_seconds": payload.elapsed_seconds,
        },
    )
    return {"status": "notified", "event": event_type}


@router.post("/public/{slug}/recording-multipart/initiate")
def initiate_meeting_recording_multipart(
    slug: str,
    payload: MultipartInitiateRequest,
    db: Session = Depends(get_db),
):
    """Inicia um upload Multipart S3 no Backblaze B2 para gravações em partes."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    if not is_b2_configured():
        return {"b2_configured": False, "upload_id": None, "s3_key": None, "public_url": None}

    try:
        data = initiate_b2_multipart_upload(payload.filename, payload.content_type)
        return {"b2_configured": True, **data}
    except Exception as exc:
        logger.warning(f"[B2 Multipart] Falha ao iniciar multipart na sala '{slug}': {exc}")
        return {"b2_configured": False, "upload_id": None, "s3_key": None, "public_url": None}


@router.post("/public/{slug}/recording-multipart/part-urls")
def get_meeting_recording_multipart_part_urls(
    slug: str,
    payload: MultipartPartUrlsRequest,
    db: Session = Depends(get_db),
):
    """Gera URLs pré-assinadas upload_part para envio direto de cada parte da gravação ao B2."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    if any(p < 1 or p > 10000 for p in payload.part_numbers):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Número de parte inválido (1..10000).")

    try:
        urls = generate_b2_multipart_part_urls(payload.s3_key, payload.upload_id, payload.part_numbers)
        return {"parts": urls}
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.error(f"[B2 Multipart] Erro ao assinar partes na sala '{slug}': {exc}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Erro ao assinar partes da gravação.") from exc


@router.post("/public/{slug}/recording-multipart/complete")
def complete_meeting_recording_multipart(
    slug: str,
    payload: MultipartCompleteRequest,
    db: Session = Depends(get_db),
):
    """Conclui o upload Multipart S3 montando o arquivo final no Backblaze B2."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    try:
        parts_dicts = [{"part_number": p.part_number, "etag": p.etag} for p in payload.parts]
        result = complete_b2_multipart_upload(payload.s3_key, payload.upload_id, parts_dicts)
        return {"status": "completed", **result}
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.error(f"[B2 Multipart] Erro ao finalizar multipart na sala '{slug}': {exc}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Erro ao concluir upload multipart.") from exc


@router.post("/public/{slug}/recording-multipart/abort")
def abort_meeting_recording_multipart(
    slug: str,
    payload: MultipartAbortRequest,
    db: Session = Depends(get_db),
):
    """Aborta um upload Multipart S3 incompleto no Backblaze B2 para limpeza de partes órfãs."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    try:
        aborted = abort_b2_multipart_upload(payload.s3_key, payload.upload_id)
        return {"status": "aborted" if aborted else "ignored"}
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
