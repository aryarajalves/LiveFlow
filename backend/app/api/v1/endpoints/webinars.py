"""
Rotas de API para Gestão e Transmissão de Webinars (Lives Simuladas / Evergreen).
"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.logger import logger
from app.models.user import User
from app.models.webinar import Webinar, WebinarChatMessage, WebinarOffer, WebinarAttendee
from app.api.v1.endpoints.users import get_current_user
from app.schemas.webinar import (
    WebinarCreate,
    WebinarUpdate,
    WebinarOut,
    WebinarSyncResponse,
    ChatMessageCreate,
    ChatMessageOut,
    PresignedUploadRequest,
    PresignedUploadResponse,
    AttendeeCreate,
    AttendeeOut,
    WebinarLandingInfo,
)
from app.services.webinar_service import (
    calculate_master_clock,
    calculate_landing_info,
    generate_b2_video_upload_url,
)
from app.services.meeting_signaling_service import meeting_signaling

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
        duration_seconds=payload.duration_seconds,
        base_viewers=payload.base_viewers,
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
            initial_spots=payload.offer.initial_spots,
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

    for field in ["title", "transmission_type", "meet_url", "schedule_type", "video_url", "video_s3_key", "logo_url", "landing_page_config", "duration_seconds", "base_viewers", "status"]:
        val = getattr(payload, field, None)
        if val is not None:
            setattr(webinar, field, val)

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
            initial_spots=payload.offer.initial_spots,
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


@router.post("/upload-url", response_model=PresignedUploadResponse)
def get_video_upload_url(
    payload: PresignedUploadRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Gera URL pré-assinada do Backblaze B2 para upload direto de vídeo pelo navegador.
    Garante que nenhum byte trafegue ou seja salvo no disco rígido do servidor.
    """
    logger.info(f"Produtor {current_user.email} solicitou URL de upload para: {payload.filename}")
    try:
        url_data = generate_b2_video_upload_url(payload.filename, payload.content_type)
        return url_data
    except ValueError as e:
        logger.warning(f"Backblaze B2 não configurado: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )
    except Exception as e:
        logger.error(f"Erro ao gerar URL do Backblaze B2: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Não foi possível gerar a URL de upload para o Backblaze B2.",
        )


@router.get("/{webinar_id}/attendees", response_model=List[AttendeeOut])
def list_webinar_attendees(
    webinar_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lista todos os inscritos (leads) capturados pelo webinar (com proteção IDOR)."""
    if str(webinar_id).isdigit():
        webinar = db.query(Webinar).filter(Webinar.id == int(webinar_id)).first()
    else:
        webinar = db.query(Webinar).filter(Webinar.slug == webinar_id).first()

    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    return db.query(WebinarAttendee).filter(WebinarAttendee.webinar_id == webinar.id).order_by(WebinarAttendee.created_at.desc()).all()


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

    attendee = WebinarAttendee(
        webinar_id=webinar.id,
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        email=payload.email.strip().lower() if payload.email else None,
        session_type=webinar.schedule_type or "just_in_time",
        utm_source=payload.utm_source,
        utm_medium=payload.utm_medium,
        utm_campaign=payload.utm_campaign,
    )
    db.add(attendee)
    db.commit()
    db.refresh(attendee)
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


@router.websocket("/public/{slug}/ws")
async def live_meeting_signaling_ws(
    websocket: WebSocket,
    slug: str,
    peer_id: str = None,
    user_name: str = "Participante",
):
    """
    Endpoint WebSocket de sinalização WebRTC para reuniões ao vivo multi-participantes (LiveFlow Meet).
    Coordena troca de ofertas/respostas SDP, candidatos ICE e chat em tempo real.
    """
    if not peer_id:
        await websocket.close(code=1008)
        return

    existing_peers = await meeting_signaling.connect(slug, peer_id, user_name, websocket)

    # Envia lista de participantes já conectados
    await websocket.send_json({
        "type": "room_peers",
        "peers": existing_peers,
    })

    try:
        while True:
            data = await websocket.receive_json()
            to_peer = data.get("to_peer")

            # Se for SDP Offer, Answer ou ICE Candidate direcionado a um peer
            if to_peer:
                await meeting_signaling.relay_to_peer(
                    slug,
                    to_peer,
                    {**data, "from_peer": peer_id},
                )
            else:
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

