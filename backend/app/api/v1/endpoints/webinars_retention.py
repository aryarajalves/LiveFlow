"""
Rotas de API para Rastreamento de Retenção em Tempo Real e Métricas do Funil de Webinars.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.v1.endpoints.users import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.models.webinar import Webinar, WebinarAttendee
from app.schemas.webinar import AttendeeProgressRequest
from app.services.retention_service import calculate_webinar_retention_metrics

router = APIRouter()


@router.post("/public/{slug}/attendee-progress")
def track_public_attendee_progress(
    slug: str,
    payload: AttendeeProgressRequest,
    db: Session = Depends(get_db),
):
    """Registra o maior segundo assistido e cliques em oferta/WhatsApp pelo participante."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")

    attendee = (
        db.query(WebinarAttendee)
        .filter(
            WebinarAttendee.id == payload.lead_id,
            WebinarAttendee.webinar_id == webinar.id,
        )
        .first()
    )
    if not attendee:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inscrito não encontrado.")

    attendee.watch_time_seconds = max(int(attendee.watch_time_seconds or 0), int(payload.watch_time_seconds))
    if payload.clicked_offer is True:
        attendee.clicked_offer = True
    if payload.clicked_support_whatsapp is True:
        attendee.clicked_support_whatsapp = True

    db.commit()
    return {
        "status": "ok",
        "watch_time_seconds": attendee.watch_time_seconds,
        "clicked_offer": bool(attendee.clicked_offer),
        "clicked_support_whatsapp": bool(attendee.clicked_support_whatsapp),
    }


@router.get("/{webinar_id}/retention-metrics")
def get_webinar_retention_metrics(
    webinar_id: int,
    period: str = Query(default="all", pattern="^(today|7d|30d|all)$"),
    pin_offset: Optional[int] = Query(default=None, ge=0),
    offer_filter: str = Query(default="all", pattern="^(all|not_clicked|clicked)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retorna curva de retenção, pinos/etapas e leads paginados (com filtro de quem não clicou na oferta)."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    return calculate_webinar_retention_metrics(
        db=db,
        webinar=webinar,
        period=period,
        pin_offset=pin_offset,
        offer_filter=offer_filter,
        page=page,
        limit=limit,
    )
