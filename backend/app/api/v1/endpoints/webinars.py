"""
Rotas de API para Gestão e Transmissão de Webinars (Lives Simuladas / Evergreen).
"""
import asyncio
import math
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status, WebSocket, WebSocketDisconnect
from sqlalchemy import or_
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from app.core.database import get_db, open_db_session
from app.core.logger import logger
from app.models.user import User
from app.models.webinar import Webinar, WebinarChatMessage, WebinarOffer, WebinarAttendee
from app.api.v1.endpoints.users import get_current_user
from app.services.recording_events import recording_events
from app.schemas.webinar import (
    WebinarCreate,
    WebinarUpdate,
    WebinarOut,
    WebinarSyncResponse,
    ChatMessageCreate,
    ChatMessageOut,
    PresignedUploadRequest,
    AttendeeCreate,
    AttendeeOut,
    PaginatedAttendeesResponse,
    PublicAudienceChatCreate,
    ModeratorLiveReplyRequest,
    WebinarLandingInfo,
)
from app.services.webinar_service import (
    calculate_master_clock,
    calculate_landing_info,
    generate_b2_video_upload_url,
    delete_b2_video_object,
    is_b2_configured,
    get_grouped_attendees_paginated,
)
from app.services.livekit_service import is_livekit_configured, create_livekit_token
from app.services.webhook_service import dispatch_webhook_event, normalize_webhook_config
from app.services.session_access_service import check_attendee_reentry, check_webinar_schedule_access
from app.api.v1.endpoints.webinars_ai import router as webinars_ai_router
from app.api.v1.endpoints.webinars_chat import router as webinars_chat_router
from app.api.v1.endpoints.webinars_retention import router as webinars_retention_router
from app.api.v1.endpoints.webinars_uploads import router as webinars_uploads_router
from app.api.v1.endpoints.webinars_engagement import router as webinars_engagement_router
from app.services.meeting_signaling_service import meeting_signaling
from app.services.meet_chat_service import (
    save_meet_chat_message,
    toggle_meet_chat_reaction,
    get_meet_chat_history_by_slug,
    save_meet_chat_message,
    get_meet_chat_history_for_webinar,
    get_meet_chat_history_paginated,
    clear_meet_chat_history_for_webinar,
    serialize_meet_chat_message,
    get_live_moderator_replies,
)

router = APIRouter(prefix="/webinars", tags=["Webinars"])

# =========================================================================
# 1. ROTAS DO PAINEL DO PRODUTOR (AUTENTICADAS)
# =========================================================================

@router.get("", response_model=List[WebinarOut])
def list_my_webinars(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lista todos os webinars pertencentes ao produtor logado (ou todos para superadmin)."""
    logger.info(f"Usuário {current_user.email} listando webinars.")
    query = db.query(Webinar)
    if current_user.role != "superadmin":
        query = query.filter(Webinar.user_id == current_user.id)
    return query.order_by(Webinar.created_at.desc()).all()


@router.post("", response_model=WebinarOut, status_code=status.HTTP_201_CREATED)
def create_webinar(
    payload: WebinarCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cria um novo webinar com seu roteiro de chat e oferta programada."""
    logger.info(f"Usuário {current_user.email} criando webinar: {payload.title}")

    # Validação de unicidade de slug
    existing_slug = db.query(Webinar).filter(Webinar.slug == payload.slug).first()
    if existing_slug:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"O slug '{payload.slug}' já está em uso por outro webinar. Escolha outro identificador.",
        )

    webinar = Webinar(
        user_id=current_user.id,
        title=payload.title,
        slug=payload.slug,
        transmission_type=payload.transmission_type or "recorded",
        meet_url=payload.meet_url,
        schedule_type=payload.schedule_type,
        video_url=payload.video_url,
        video_s3_key=payload.video_s3_key,
        logo_url=payload.logo_url,
        landing_page_config=payload.landing_page_config,
        retention_pins=payload.retention_pins,
        duration_seconds=payload.duration_seconds,
        base_viewers=payload.base_viewers,
        peak_viewers=payload.peak_viewers,
        peak_minute=payload.peak_minute,
        replay_enabled=bool(payload.replay_enabled),
        replay_expires_at=payload.replay_expires_at,
        engagement_config=payload.engagement_config,
        webhook_config=normalize_webhook_config(payload.webhook_config) if payload.webhook_config is not None else None,
        status=payload.status,
    )
    db.add(webinar)
    db.flush()

    # Adiciona mensagens do roteiro de chat
    if payload.chat_messages:
        for msg in payload.chat_messages:
            chat_obj = WebinarChatMessage(
                webinar_id=webinar.id,
                offset_seconds=msg.offset_seconds,
                author_name=msg.author_name,
                message_text=msg.message_text,
                is_moderator=msg.is_moderator,
            )
            db.add(chat_obj)

    # Adiciona oferta temporizada se fornecida
    if payload.offer:
        offer_obj = WebinarOffer(
            webinar_id=webinar.id,
            trigger_seconds=payload.offer.trigger_seconds,
            title=payload.offer.title,
            description=payload.offer.description,
            original_price=payload.offer.original_price,
            promo_price=payload.offer.promo_price,
            button_text=payload.offer.button_text,
            checkout_url=payload.offer.checkout_url,
            countdown_seconds=payload.offer.countdown_seconds,
            countdown_label=payload.offer.countdown_label or "Bônus especial expira em",
            hide_when_expired=bool(payload.offer.hide_when_expired),
            initial_spots=payload.offer.initial_spots,
            min_spots=payload.offer.min_spots,
            spots_schedule=payload.offer.spots_schedule,
            support_whatsapp_number=payload.offer.support_whatsapp_number,
            support_whatsapp_message=payload.offer.support_whatsapp_message,
        )
        db.add(offer_obj)

    db.commit()
    db.refresh(webinar)
    logger.info(f"Webinar '{webinar.title}' (ID {webinar.id}) criado com sucesso.")
    return webinar


@router.get("/{webinar_id}", response_model=WebinarOut)
def get_webinar_details(
    webinar_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retorna detalhes de um webinar garantindo proteção contra IDOR."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    return webinar


@router.put("/{webinar_id}", response_model=WebinarOut)
def update_webinar(
    webinar_id: int,
    payload: WebinarUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Atualiza configurações, roteiro de chat ou oferta do webinar."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    # Se alterar o slug, valida unicidade
    if payload.slug and payload.slug != webinar.slug:
        existing = db.query(Webinar).filter(Webinar.slug == payload.slug).first()
        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Slug já em uso.")
        webinar.slug = payload.slug

    for field in ["title", "transmission_type", "meet_url", "schedule_type", "video_url", "video_s3_key", "logo_url", "landing_page_config", "retention_pins", "duration_seconds", "base_viewers", "peak_viewers", "peak_minute", "replay_enabled", "replay_expires_at", "engagement_config", "status"]:
        val = getattr(payload, field, None)
        if val is not None:
            setattr(webinar, field, val)
    if payload.webhook_config is not None:
        webinar.webhook_config = normalize_webhook_config(payload.webhook_config)
        flag_modified(webinar, "webhook_config")
    if payload.retention_pins is not None:
        flag_modified(webinar, "retention_pins")

    # Atualiza mensagens se informadas
    if payload.chat_messages is not None:
        db.query(WebinarChatMessage).filter(WebinarChatMessage.webinar_id == webinar.id).delete()
        for msg in payload.chat_messages:
            db.add(WebinarChatMessage(
                webinar_id=webinar.id,
                offset_seconds=msg.offset_seconds,
                author_name=msg.author_name,
                message_text=msg.message_text,
                is_moderator=msg.is_moderator,
            ))

    # Atualiza oferta se informada
    if payload.offer is not None:
        db.query(WebinarOffer).filter(WebinarOffer.webinar_id == webinar.id).delete()
        db.add(WebinarOffer(
            webinar_id=webinar.id,
            trigger_seconds=payload.offer.trigger_seconds,
            title=payload.offer.title,
            description=payload.offer.description,
            original_price=payload.offer.original_price,
            promo_price=payload.offer.promo_price,
            button_text=payload.offer.button_text,
            checkout_url=payload.offer.checkout_url,
            countdown_seconds=payload.offer.countdown_seconds,
            countdown_label=payload.offer.countdown_label or "Bônus especial expira em",
            hide_when_expired=bool(payload.offer.hide_when_expired),
            initial_spots=payload.offer.initial_spots,
            min_spots=payload.offer.min_spots,
            spots_schedule=payload.offer.spots_schedule,
            support_whatsapp_number=payload.offer.support_whatsapp_number,
            support_whatsapp_message=payload.offer.support_whatsapp_message,
        ))

    db.commit()
    db.refresh(webinar)
    logger.info(f"Webinar ID {webinar.id} atualizado com sucesso.")
    return webinar


@router.delete("/{webinar_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_webinar(
    webinar_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Exclui permanentemente o webinar e seus relacionamentos."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    db.delete(webinar)
    db.commit()
    logger.info(f"Webinar ID {webinar_id} excluído com sucesso.")
    return None


router.include_router(webinars_ai_router)
router.include_router(webinars_chat_router)
router.include_router(webinars_retention_router)
router.include_router(webinars_uploads_router)
router.include_router(webinars_engagement_router)


@router.get("/{webinar_id}/attendees", response_model=PaginatedAttendeesResponse)
def list_webinar_attendees(
    webinar_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None, max_length=120),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lista os inscritos (leads) capturados pelo webinar com paginação real no banco e busca SQL."""
    if str(webinar_id).isdigit():
        webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
    else:
        webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()

    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    return get_grouped_attendees_paginated(
        db=db,
        webinar_id=webinar.id,
        page=page,
        limit=limit,
        search=search,
    )


@router.get("/{webinar_id}/recordings")
def list_webinar_recordings(
    webinar_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lista todas as gravações do Meet armazenadas no Backblaze B2 para este webinar."""
    if str(webinar_id).isdigit():
        webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
    else:
        webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()

    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    cfg = webinar.landing_page_config or {}
    return cfg.get("recordings", [])


@router.get("/{webinar_id}/meet-chat")
def list_meet_chat_history(
    webinar_id: str,
    channel: str = Query("general", pattern="^(general|admin)$"),
    page: Optional[int] = Query(None, ge=1),
    limit: int = Query(20, ge=1, le=100),
    date: Optional[str] = Query(None, max_length=10),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retorna o histórico persistido do Chat Geral e Chat Admins da reunião (com paginação opcional)."""
    if str(webinar_id).isdigit():
        webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
    else:
        webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()

    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    if page is not None:
        return get_meet_chat_history_paginated(
            db,
            webinar.id,
            channel=channel,
            page=page,
            limit=limit,
            date_filter=date,
        )
    return get_meet_chat_history_for_webinar(db, webinar.id)


@router.delete("/{webinar_id}/meet-chat")
def delete_meet_chat_history(
    webinar_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Limpa todo o histórico salvo do chat da reunião."""
    if str(webinar_id).isdigit():
        webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
    else:
        webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()

    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    deleted = clear_meet_chat_history_for_webinar(db, webinar.id)
    return {"status": "ok", "deleted": deleted}


@router.post("/public/{slug}/chat-messages", status_code=status.HTTP_201_CREATED)
def capture_public_audience_chat_message(
    slug: str,
    payload: PublicAudienceChatCreate,
    db: Session = Depends(get_db),
):
    """Persiste mensagens reais enviadas pelos espectadores durante transmissões gravadas/evergreen."""
    saved = save_meet_chat_message(
        db=db,
        slug=slug,
        payload={
            "type": "chat_message",
            "user_name": payload.author_name.strip(),
            "phone": "".join((payload.author_phone or "").split()),
            "text": payload.text.strip(),
            "video_offset_seconds": payload.video_offset_seconds,
        },
        default_phone="".join((payload.author_phone or "").split()),
    )
    if not saved:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    return {"status": "ok", "id": saved.message_uid}


@router.post("/{webinar_id}/moderator-reply")
def send_moderator_live_reply(
    webinar_id: int,
    payload: ModeratorLiveReplyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Permite ao moderador responder pelo painel aos comentários reais da live simulada."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    saved = save_meet_chat_message(
        db=db,
        slug=webinar.slug,
        payload={
            "type": "chat_message",
            "user_name": payload.author_name.strip(),
            "phone": "",
            "text": payload.text.strip(),
            "parent_id": payload.parent_uid,
            "video_offset_seconds": payload.video_offset_seconds,
            "is_moderator": True,
        },
    )
    if not saved:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Falha ao salvar resposta do moderador.")

    script_msg_data = None
    if payload.save_to_script:
        script_offset = payload.video_offset_seconds if payload.video_offset_seconds is not None else 15
        script_msg = WebinarChatMessage(
            webinar_id=webinar.id,
            offset_seconds=script_offset,
            author_name=payload.author_name.strip(),
            message_text=payload.text.strip(),
            is_moderator=True,
        )
        db.add(script_msg)
        db.commit()
        db.refresh(script_msg)
        script_msg_data = {
            "id": f"db-sc-{script_msg.id}",
            "offset": script_msg.offset_seconds,
            "author": script_msg.author_name,
            "text": script_msg.message_text,
            "isModerator": True,
        }

    return {
        "status": "ok",
        "message": serialize_meet_chat_message(saved),
        "saved_to_script": bool(payload.save_to_script),
        "script_message": script_msg_data,
    }


@router.get("/public/{slug}/moderator-replies")
def list_public_moderator_replies(
    slug: str,
    since_ms: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """Retorna respostas de moderadores enviadas após since_ms para exibição ao vivo na live gravada."""
    return {"items": get_live_moderator_replies(db, slug, since_ms)}


@router.post("/public/{slug}/recording-upload-url")
def get_meeting_recording_upload_url(
    slug: str,
    payload: PresignedUploadRequest,
    db: Session = Depends(get_db),
):
    """Gera URL pré-assinada do Backblaze B2 para upload automático da gravação do Meet."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    if not is_b2_configured():
        return {"b2_configured": False, "upload_url": None, "public_url": None, "s3_key": None}

    try:
        url_data = generate_b2_video_upload_url(payload.filename, payload.content_type)
        return {"b2_configured": True, **url_data}
    except Exception as e:
        logger.warning(f"Falha ao gerar URL B2 para gravação da sala {slug}: {e}")
        return {"b2_configured": False, "upload_url": None, "public_url": None, "s3_key": None}


@router.post("/public/{slug}/recordings", status_code=status.HTTP_201_CREATED)
def save_meeting_recording(
    slug: str,
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
):
    """Registra uma gravação finalizada do LiveFlow Meet nas configurações do webinar."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    cfg = dict(webinar.landing_page_config or {})
    recordings = list(cfg.get("recordings", []))
    new_rec = {
        "id": payload.get("id") or f"rec-{int(datetime.now(timezone.utc).timestamp())}",
        "title": payload.get("title") or f"Gravação - {webinar.title}",
        "video_url": payload.get("video_url") or "",
        "s3_key": payload.get("s3_key") or "",
        "duration_seconds": int(payload.get("duration_seconds") or 0),
        "file_size_bytes": int(payload.get("file_size_bytes") or 0),
        "recorded_by": payload.get("recorded_by") or "Host",
        "storage": "backblaze_b2" if payload.get("s3_key") else "local",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    recordings.insert(0, new_rec)
    cfg["recordings"] = recordings
    webinar.landing_page_config = cfg
    flag_modified(webinar, "landing_page_config")

    if new_rec["video_url"] and new_rec["s3_key"]:
        webinar.video_url = new_rec["video_url"]
        webinar.video_s3_key = new_rec["s3_key"]

    db.commit()
    db.refresh(webinar)
    logger.info(f"[LiveFlow Meet] Gravação registrada na sala '{slug}': {new_rec['id']} (s3_key={new_rec['s3_key']})")
    recording_events.broadcast_threadsafe(webinar.id, webinar.slug, {"type": "recording_saved", "recording": new_rec})
    return new_rec


@router.patch("/{webinar_id}/recordings/{recording_id}")
def rename_meeting_recording(
    webinar_id: str,
    recording_id: str,
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Renomeia o título de uma gravação armazenada nas configurações do webinar."""
    if str(webinar_id).isdigit():
        webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
    else:
        webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()

    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    new_title = str(payload.get("title") or "").strip()
    if not new_title:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Informe um nome válido para a gravação.")

    cfg = dict(webinar.landing_page_config or {})
    recordings = list(cfg.get("recordings", []))
    updated_rec = None
    for rec in recordings:
        if rec.get("id") == recording_id:
            rec["title"] = new_title[:120]
            updated_rec = rec
            break

    if not updated_rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gravação não encontrada.")

    cfg["recordings"] = recordings
    webinar.landing_page_config = cfg
    flag_modified(webinar, "landing_page_config")
    db.commit()
    logger.info(f"[LiveFlow Meet] Gravação '{recording_id}' renomeada para '{new_title}' (webinar_id={webinar.id}).")
    recording_events.broadcast_threadsafe(webinar.id, webinar.slug, {"type": "recording_renamed", "recording": updated_rec})
    return updated_rec


@router.delete("/{webinar_id}/recordings/{recording_id}")
def delete_meeting_recording(
    webinar_id: str,
    recording_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Exclui uma gravação da reunião tanto do banco de dados quanto do bucket Backblaze B2."""
    if str(webinar_id).isdigit():
        webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
    else:
        webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()

    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    cfg = dict(webinar.landing_page_config or {})
    recordings = list(cfg.get("recordings", []))
    target_rec = next((rec for rec in recordings if rec.get("id") == recording_id), None)
    if not target_rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gravação não encontrada.")

    s3_key = target_rec.get("s3_key") or ""
    b2_deleted = False
    if s3_key:
        try:
            b2_deleted = delete_b2_video_object(s3_key)
        except RuntimeError as e:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))

    remaining = [rec for rec in recordings if rec.get("id") != recording_id]
    cfg["recordings"] = remaining
    webinar.landing_page_config = cfg
    flag_modified(webinar, "landing_page_config")

    if s3_key and webinar.video_s3_key == s3_key:
        next_with_s3 = next((rec for rec in remaining if rec.get("s3_key")), None)
        webinar.video_s3_key = next_with_s3.get("s3_key") if next_with_s3 else None
        webinar.video_url = next_with_s3.get("video_url") if next_with_s3 else None

    db.commit()
    logger.info(
        f"[LiveFlow Meet] Gravação '{recording_id}' excluída (webinar_id={webinar.id}, s3_key={s3_key}, b2_deleted={b2_deleted})."
    )
    recording_events.broadcast_threadsafe(webinar.id, webinar.slug, {"type": "recording_deleted", "recording_id": recording_id})
    return {
        "status": "ok",
        "deleted_id": recording_id,
        "b2_deleted": b2_deleted,
        "s3_key": s3_key,
    }


# =========================================================================
# 2. ROTAS PÚBLICAS DA SALA DE LIVE E LANDING PAGE (LEADS & ESPECTADORES)
# =========================================================================

@router.get("/public/{slug}/landing", response_model=WebinarLandingInfo)
def get_public_landing_page_info(
    slug: str,
    db: Session = Depends(get_db),
):
    """Retorna dados públicos da transmissão para exibição na Landing Page de Inscrição."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if webinar.status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Esta transmissão não está disponível no momento.")

    return calculate_landing_info(webinar)


@router.post("/public/{slug}/register", response_model=AttendeeOut, status_code=status.HTTP_201_CREATED)
def register_webinar_attendee(
    slug: str,
    payload: AttendeeCreate,
    db: Session = Depends(get_db),
):
    """
    Inscreve um lead na transmissão ao vivo capturando Nome, WhatsApp, E-mail e UTMs.
    Garante persistência imediata para disparos e automações de conversão.
    """
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if webinar.status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="As inscrições para esta transmissão estão encerradas.")

    sched_ok, sched_msg = check_webinar_schedule_access(webinar)
    if not sched_ok:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=sched_msg)

    reentry_ok, reentry_msg = check_attendee_reentry(db, webinar, payload.email, payload.phone)
    if not reentry_ok:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=reentry_msg)

    attendee = WebinarAttendee(
        webinar_id=webinar.id,
        name=payload.name.strip(),
        phone="".join(payload.phone.split()),
        email=payload.email.strip().lower() if payload.email else None,
        session_type=webinar.schedule_type or "just_in_time",
        utm_source=payload.utm_source,
        utm_medium=payload.utm_medium,
        utm_campaign=payload.utm_campaign,
    )
    db.add(attendee)
    db.commit()
    db.refresh(attendee)
    dispatch_webhook_event(db, webinar, attendee, "lead_registered")
    attendee.meet_url = webinar.meet_url if (getattr(webinar, 'transmission_type', 'recorded') == 'google_meet' or webinar.meet_url) else None
    logger.info(f"Novo lead inscrito no webinar '{webinar.title}': {attendee.name} ({attendee.phone})")
    return attendee


@router.get("/public/{slug}/sync", response_model=WebinarSyncResponse)
def get_public_live_sync(
    slug: str,
    db: Session = Depends(get_db),
):
    """
    Motor do Relógio Mestre (Master Clock).
    Calcula a posição exata da live e retorna os dados de sincronia em tempo real.
    """
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if webinar.status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Esta transmissão não está disponível no momento.")

    sync_data = calculate_master_clock(webinar)
    return sync_data


@router.post("/public/{slug}/chat", response_model=ChatMessageOut, status_code=status.HTTP_201_CREATED)
def submit_public_chat_message(
    slug: str,
    payload: ChatMessageCreate,
    db: Session = Depends(get_db),
):
    """Permite ao participante da live enviar um comentário."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    chat_message = WebinarChatMessage(
        webinar_id=webinar.id,
        offset_seconds=payload.offset_seconds,
        author_name=payload.author_name,
        message_text=payload.message_text,
        is_moderator=False, # Mensagens públicas nunca são moderador por padrão
    )
    db.add(chat_message)
    db.commit()
    db.refresh(chat_message)
    return chat_message


@router.post("/public/{slug}/livekit-token")
def issue_livekit_room_token(
    slug: str,
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
):
    """Emite token JWT do LiveKit SFU quando configurado; caso contrário informa fallback P2P."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sala não encontrada.")

    peer_id = str(payload.get("peer_id") or "").strip()
    if not peer_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="peer_id é obrigatório.")

    user_name = str(payload.get("user_name") or "Participante").strip()[:120]
    if not is_livekit_configured():
        return {"enabled": False, "url": None, "token": None, "room": slug, "identity": peer_id}

    return create_livekit_token(room_name=slug, identity=peer_id, participant_name=user_name)


def _resolve_ws_peer_phone(app: Any, slug: str, lead_id: Optional[str], user_name: str) -> str:
    """Busca o telefone do inscrito usando sessão curta para não reter conexão do pool no WebSocket."""
    try:
        with open_db_session(app) as db:
            if lead_id and str(lead_id).isdigit():
                att = db.query(WebinarAttendee).filter(WebinarAttendee.id == int(lead_id)).first()
                if att and att.phone:
                    return att.phone
            if user_name:
                wb = db.query(Webinar).filter(Webinar.slug == slug).first()
                if wb:
                    att = (
                        db.query(WebinarAttendee)
                        .filter(WebinarAttendee.webinar_id == wb.id, WebinarAttendee.name == user_name)
                        .order_by(WebinarAttendee.id.desc())
                        .first()
                    )
                    if att and att.phone:
                        return att.phone
    except Exception as exc:
        logger.warning(f"[WebRTC WS] Erro ao resolver telefone do participante '{user_name}' na sala '{slug}': {exc}")
    return ""


def _load_ws_chat_history(app: Any, slug: str, include_admin: bool):
    """Carrega o histórico do chat do Meet usando sessão curta de banco."""
    with open_db_session(app) as db:
        return get_meet_chat_history_by_slug(db, slug, include_admin=include_admin)


def _save_ws_chat_message(app: Any, slug: str, payload: Dict[str, Any], default_phone: str):
    """Persiste uma mensagem do chat do Meet usando sessão curta de banco."""
    with open_db_session(app) as db:
        return save_meet_chat_message(db, slug, payload, default_phone=default_phone)


def _toggle_ws_chat_reaction(app: Any, slug: str, message_uid: Any, emoji: Any, actor: Any) -> bool:
    """Alterna uma reação em mensagem do chat do Meet usando sessão curta de banco."""
    with open_db_session(app) as db:
        return toggle_meet_chat_reaction(db, slug, message_uid, emoji, actor)


@router.websocket("/public/{slug}/ws")
async def live_meeting_signaling_ws(
    websocket: WebSocket,
    slug: str,
    peer_id: str = None,
    user_name: str = "Participante",
    lead_id: str = None,
    phone: str = "",
):
    """
    Endpoint WebSocket de sinalização WebRTC para reuniões ao vivo multi-participantes (LiveFlow Meet).
    Coordena troca de ofertas/respostas SDP, candidatos ICE e chat em tempo real.
    Utiliza sessões curtas via threadpool para não prender conexões do pool nem bloquear o event loop.
    """
    if not peer_id:
        await websocket.close(code=1008)
        return

    ws_app = websocket.app
    resolved_phone = (phone or "").strip()
    if not resolved_phone and ((lead_id and str(lead_id).isdigit()) or user_name):
        resolved_phone = await asyncio.to_thread(_resolve_ws_peer_phone, ws_app, slug, lead_id, user_name)

    from app.services.meeting_signaling_service import read_waiting_room_default
    waiting_enabled = meeting_signaling.init_waiting_room(slug, await asyncio.to_thread(read_waiting_room_default, ws_app, slug))
    if waiting_enabled and meeting_signaling.has_active_peers(slug):
        await meeting_signaling.enqueue_waiting_peer(slug, peer_id, user_name, websocket, phone=resolved_phone)
    else:
        existing_peers = await meeting_signaling.connect(slug, peer_id, user_name, websocket, phone=resolved_phone)
        is_first_user = len(existing_peers) == 0
        general_history, admin_history = await asyncio.to_thread(_load_ws_chat_history, ws_app, slug, is_first_user)
        await websocket.send_json({
            "type": "room_peers", "peers": existing_peers, "phone": resolved_phone,
            "is_super_admin": is_first_user, "is_admin": is_first_user, "can_share_screen": is_first_user,
            "waiting_room_enabled": waiting_enabled,
            "waiting_peers": meeting_signaling.get_waiting_peers_list(slug) if is_first_user else [],
            "room_started_at": meeting_signaling.get_room_started_at_ms(slug),
            "chat_history": general_history, "admin_chat_history": admin_history,
        })

    try:
        while True:
            data = await websocket.receive_json()
            if meeting_signaling.is_peer_waiting(slug, peer_id):
                continue
            if await meeting_signaling.handle_waiting_room_event(slug, peer_id, data, lambda: asyncio.to_thread(lambda: _load_ws_chat_history(ws_app, slug, False)[0])):
                continue
            if await meeting_signaling.handle_chat_mutation_event(slug, peer_id, data, ws_app):
                continue
            msg_type = data.get("type")
            if msg_type == "admin_role" and data.get("target_peer"):
                is_promoted = bool(data.get("is_admin"))
                meeting_signaling.set_peer_admin(slug, data["target_peer"], is_promoted)
                await meeting_signaling.broadcast(
                    slug,
                    {**data, "from_peer": peer_id},
                    exclude_peer_id=peer_id,
                )
                if is_promoted:
                    _, promoted_admin_history = await asyncio.to_thread(_load_ws_chat_history, ws_app, slug, True)
                    if promoted_admin_history:
                        await meeting_signaling.relay_to_peer(
                            slug,
                            data["target_peer"],
                            {"type": "admin_chat_history_sync", "messages": promoted_admin_history},
                        )
                continue
            if msg_type == "screen_share_permission" and data.get("target_peer"):
                if meeting_signaling.is_peer_moderator(slug, peer_id):
                    allowed = bool(data.get("allowed"))
                    meeting_signaling.set_peer_screen_share_permission(slug, data["target_peer"], allowed)
                    await meeting_signaling.broadcast(
                        slug,
                        {
                            "type": "screen_share_permission",
                            "target_peer": data["target_peer"],
                            "allowed": allowed,
                            "from_peer": peer_id,
                        },
                        exclude_peer_id=peer_id,
                    )
                continue
            if msg_type == "transfer_super_admin" and data.get("target_peer"):
                target_pid = data["target_peer"]
                new_name = meeting_signaling.transfer_super_admin(slug, peer_id, target_pid)
                await meeting_signaling.broadcast(
                    slug,
                    {
                        "type": "super_admin_transferred",
                        "new_super_admin_peer": target_pid,
                        "previous_super_admin_peer": peer_id,
                        "new_super_admin_name": new_name or data.get("target_name", "Participante"),
                        "reason": "manual",
                    },
                    exclude_peer_id=peer_id,
                )
                continue
            if msg_type == "end_meeting_for_all":
                closed = await meeting_signaling.close_room_by_host(slug, peer_id)
                if closed:
                    break
                continue
            if msg_type == "panic_redirect":
                if meeting_signaling.is_peer_moderator(slug, peer_id):
                    raw_target = str(data.get("target_url") or "").strip()
                    if raw_target.startswith("/live") or raw_target.startswith("https://") or raw_target.startswith("http://"):
                        await meeting_signaling.broadcast(
                            slug,
                            {
                                "type": "panic_redirect",
                                "target_url": raw_target[:500],
                                "reason": str(data.get("reason") or "Redirecionamento de emergência pelo apresentador.")[:240],
                                "triggered_by": user_name,
                            },
                        )
                continue
            if msg_type == "spotlight_peer":
                if meeting_signaling.is_peer_moderator(slug, peer_id):
                    raw_target = data.get("target_peer")
                    target_pid = str(raw_target).strip()[:80] if raw_target else None
                    target_name = str(data.get("target_name") or "").strip()[:120]
                    await meeting_signaling.broadcast(
                        slug,
                        {
                            "type": "spotlight_peer",
                            "target_peer": target_pid,
                            "target_name": target_name,
                            "triggered_by": user_name,
                        },
                    )
                continue
            if msg_type == "video_injection":
                if meeting_signaling.is_peer_moderator(slug, peer_id):
                    action = "stop" if data.get("action") == "stop" else "play"
                    raw_video = str(data.get("video_url") or "").strip()
                    if action == "stop" or raw_video.startswith("https://") or raw_video.startswith("http://"):
                        await meeting_signaling.broadcast(
                            slug,
                            {
                                "type": "video_injection",
                                "action": action,
                                "video_url": raw_video[:1000] if action == "play" else "",
                                "title": str(data.get("title") or "Vídeo em Transmissão")[:120],
                                "started_at_ms": int(time.time() * 1000),
                                "triggered_by": user_name,
                            },
                        )
                continue
            to_peer = data.get("to_peer")

            # Se for SDP Offer, Answer ou ICE Candidate direcionado a um peer
            if to_peer:
                await meeting_signaling.relay_to_peer(
                    slug,
                    to_peer,
                    {**data, "from_peer": peer_id},
                )
            else:
                if msg_type == "media_state":
                    meeting_signaling.update_peer_media_state(slug, peer_id, data)
                elif msg_type in ("chat_message", "admin_chat_message"):
                    await asyncio.to_thread(_save_ws_chat_message, ws_app, slug, data, resolved_phone)
                elif msg_type == "chat_reaction":
                    await asyncio.to_thread(
                        _toggle_ws_chat_reaction,
                        ws_app,
                        slug,
                        data.get("message_id"),
                        data.get("emoji"),
                        data.get("from_peer") or peer_id,
                    )
                # Broadcast para a sala (ex: chat em tempo real na reunião)
                await meeting_signaling.broadcast(
                    slug,
                    {**data, "from_peer": peer_id},
                    exclude_peer_id=peer_id,
                )
    except WebSocketDisconnect:
        await meeting_signaling.disconnect(slug, peer_id)
    except Exception as e:
        logger.warning(f"[WebRTC WS] Erro na conexão do peer {peer_id} na sala {slug}: {e}")
        await meeting_signaling.disconnect(slug, peer_id)

