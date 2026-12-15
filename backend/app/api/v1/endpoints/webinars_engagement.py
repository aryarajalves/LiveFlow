"""
Rotas públicas para Sala de Replay (com expiração) e Engajamento Interativo (Votação em Enquetes).
"""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.database import get_db
from app.core.logger import logger
from app.models.webinar import Webinar
from app.schemas.webinar import PollVoteRequest

router = APIRouter()


@router.get("/public/{slug}/replay")
def get_public_webinar_replay(
    slug: str,
    db: Session = Depends(get_db),
):
    """Retorna os dados da Sala de Replay, validando se está ativa e se ainda não expirou."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar or not getattr(webinar, "replay_enabled", False):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sala de replay não disponível para esta transmissão.",
        )

    now_utc = datetime.now(timezone.utc)
    expires_at = getattr(webinar, "replay_expires_at", None)
    is_expired = False
    remaining_seconds = None
    expires_at_iso = None

    if expires_at is not None:
        exp_utc = expires_at.replace(tzinfo=timezone.utc) if expires_at.tzinfo is None else expires_at.astimezone(timezone.utc)
        expires_at_iso = exp_utc.isoformat()
        diff = int((exp_utc - now_utc).total_seconds())
        if diff <= 0:
            is_expired = True
            remaining_seconds = 0
        else:
            remaining_seconds = diff

    offer_data = None
    if webinar.offers:
        off = webinar.offers[0]
        offer_data = {
            "trigger_seconds": off.trigger_seconds,
            "title": off.title,
            "description": off.description,
            "original_price": off.original_price,
            "promo_price": off.promo_price,
            "button_text": off.button_text,
            "checkout_url": off.checkout_url,
            "countdown_seconds": off.countdown_seconds,
            "countdown_label": off.countdown_label or "Bônus especial expira em",
            "hide_when_expired": bool(getattr(off, "hide_when_expired", False)),
            "initial_spots": off.initial_spots,
            "min_spots": getattr(off, "min_spots", 2),
            "spots_schedule": getattr(off, "spots_schedule", None),
            "support_whatsapp_number": off.support_whatsapp_number,
            "support_whatsapp_message": off.support_whatsapp_message,
        }

    return {
        "slug": webinar.slug,
        "title": webinar.title,
        "video_url": webinar.video_url,
        "logo_url": webinar.logo_url,
        "total_duration": webinar.duration_seconds,
        "is_expired": is_expired,
        "remaining_seconds": remaining_seconds,
        "expires_at_iso": expires_at_iso,
        "offer": offer_data,
        "engagement_config": getattr(webinar, "engagement_config", None),
    }


@router.post("/public/{slug}/polls/{poll_id}/vote")
def vote_public_webinar_poll(
    slug: str,
    poll_id: str,
    payload: PollVoteRequest,
    db: Session = Depends(get_db),
):
    """Registra um voto em uma enquete interativa do webinar e retorna os totais atualizados."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    cfg = dict(getattr(webinar, "engagement_config", None) or {})
    polls = list(cfg.get("polls") or [])
    target_poll = None

    for poll in polls:
        if isinstance(poll, dict) and str(poll.get("id")) == str(poll_id):
            target_poll = poll
            break

    if not target_poll:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquete não encontrada.")

    options = target_poll.get("options") or []
    matched = False
    for opt in options:
        if isinstance(opt, dict) and str(opt.get("id")) == str(payload.option_id):
            opt["votes"] = int(opt.get("votes") or 0) + 1
            matched = True
            break

    if not matched:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Opção de enquete inválida.")

    cfg["polls"] = polls
    webinar.engagement_config = cfg
    flag_modified(webinar, "engagement_config")
    db.commit()

    total_votes = sum(int(o.get("votes") or 0) for o in options if isinstance(o, dict))
    logger.info(f"[Enquete] Voto registrado em slug={slug}, poll={poll_id}, option={payload.option_id} (total={total_votes})")
    return {"status": "ok", "poll": target_poll, "total_votes": total_votes}
