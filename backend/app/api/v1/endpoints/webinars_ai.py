"""
Rotas de API para Transcrição de Vídeo e Geração de Roteiro de Chat com IA.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.api.v1.endpoints.users import get_current_user
from app.core.database import get_db
from app.core.logger import logger
from app.models.user import User
from app.models.webinar import Webinar
from app.schemas.webinar import (
    GenerateChatScriptRequest,
    GenerateReactionBurstsRequest,
    GenerateRetentionPinsRequest,
    TranscribeVideoRequest,
)
from app.services.ai_chat_script_service import (
    acquire_ai_generation_lock,
    generate_chat_script_from_transcript,
    generate_reaction_bursts_from_transcript,
    generate_retention_pins_from_transcript,
    transcribe_video_from_url,
)

router = APIRouter()


@router.post("/ai/transcribe")
def ai_transcribe_webinar_video(
    payload: TranscribeVideoRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Transcreve o vídeo do webinar via OpenAI Whisper e guarda a transcrição no banco se webinar_id informado."""
    webinar = None
    if payload.webinar_id:
        webinar = db.query(Webinar).filter(Webinar.id == payload.webinar_id).first()
        if not webinar:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
        if current_user.role != "superadmin" and webinar.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    try:
        with acquire_ai_generation_lock(current_user.id):
            segments = transcribe_video_from_url(payload.video_url)
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"[IA Transcrição] Erro inesperado para user={current_user.email}: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Erro ao transcrever vídeo com IA.")

    if webinar:
        webinar.video_transcript = segments
        flag_modified(webinar, "video_transcript")
        db.commit()

    return {"status": "ok", "segments": segments, "total_segments": len(segments)}


@router.post("/ai/generate-chat-script")
def ai_generate_chat_script(
    payload: GenerateChatScriptRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Gera roteiro de chat com IA usando a transcrição guardada no webinar ou enviada no payload."""
    transcript = [s.model_dump() for s in payload.transcript] if payload.transcript else None
    if not transcript and payload.webinar_id:
        webinar = db.query(Webinar).filter(Webinar.id == payload.webinar_id).first()
        if not webinar:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
        if current_user.role != "superadmin" and webinar.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")
        transcript = webinar.video_transcript or []

    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nenhuma transcrição encontrada. Transcreva o vídeo primeiro na aba Dados Gerais.",
        )

    try:
        with acquire_ai_generation_lock(current_user.id):
            messages = generate_chat_script_from_transcript(
                transcript=transcript,
                message_count=payload.message_count,
                female_percentage=payload.female_percentage,
                audience_countries=[c.model_dump() for c in payload.audience_countries] if payload.audience_countries else None,
                include_replies=payload.include_replies,
                presenter_name=payload.presenter_name or "",
                admin_names=payload.admin_names or "",
                reference_names=payload.reference_names or "",
                extra_instructions=payload.extra_instructions or "",
            )
        return {"status": "ok", "messages": messages, "total": len(messages)}
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"[IA Roteiro] Erro inesperado para user={current_user.email}: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Erro ao gerar roteiro com IA.")


@router.post("/ai/generate-retention-pins")
def ai_generate_retention_pins(
    payload: GenerateRetentionPinsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Gera pinos/etapas de retenção com IA usando a transcrição guardada no webinar ou enviada no payload."""
    transcript = [s.model_dump() for s in payload.transcript] if payload.transcript else None
    if not transcript and payload.webinar_id:
        webinar = db.query(Webinar).filter(Webinar.id == payload.webinar_id).first()
        if not webinar:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
        if current_user.role != "superadmin" and webinar.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")
        transcript = webinar.video_transcript or []

    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nenhuma transcrição encontrada. Transcreva o vídeo primeiro na aba Dados Gerais.",
        )

    try:
        with acquire_ai_generation_lock(current_user.id):
            pins = generate_retention_pins_from_transcript(
                transcript=transcript,
                max_pins=payload.max_pins,
            )
        return {"status": "ok", "pins": pins, "total": len(pins)}
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"[IA Pinos] Erro inesperado para user={current_user.email}: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Erro ao gerar etapas com IA.")


@router.post("/ai/generate-reaction-bursts")
def ai_generate_reaction_bursts(
    payload: GenerateReactionBurstsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Sugere momentos para chuva de palmas/reações com IA usando a transcrição do vídeo."""
    transcript = [s.model_dump() for s in payload.transcript] if payload.transcript else None
    if not transcript and payload.webinar_id:
        webinar = db.query(Webinar).filter(Webinar.id == payload.webinar_id).first()
        if not webinar:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
        if current_user.role != "superadmin" and webinar.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")
        transcript = webinar.video_transcript or []

    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nenhuma transcrição encontrada. Transcreva o vídeo primeiro na aba Dados Gerais.",
        )

    try:
        with acquire_ai_generation_lock(current_user.id):
            bursts = generate_reaction_bursts_from_transcript(
                transcript=transcript,
                max_bursts=payload.max_bursts,
            )
        return {"status": "ok", "bursts": bursts, "total": len(bursts)}
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"[IA Chuva] Erro inesperado para user={current_user.email}: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Erro ao gerar chuvas de reações com IA.")
