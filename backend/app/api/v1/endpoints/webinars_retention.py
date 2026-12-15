"""
Rotas de API para Rastreamento de Retenção em Tempo Real e Métricas do Funil de Webinars.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.endpoints.users import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.models.webinar import Webinar, WebinarAttendee
from app.schemas.webinar import AttendeeProgressRequest
from app.services.retention_service import (
    _resolve_total_duration,
    calculate_webinar_retention_metrics,
    export_webinar_retention_leads,
)
from app.services.webhook_service import dispatch_webhook_event, send_test_webhook

router = APIRouter()


class WebhookTestRequest(BaseModel):
    url: str = Field(min_length=8, max_length=1000)
    secret: Optional[str] = Field(default="", max_length=255)
    event: str = Field(default="clicked_offer", max_length=60)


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

    # Disparo de webhooks comportamentais (sem duplicidade por lead)
    offer_trigger = int(webinar.offers[0].trigger_seconds) if webinar.offers else None
    total_duration = _resolve_total_duration(webinar)
    if offer_trigger is not None and attendee.watch_time_seconds >= offer_trigger:
        dispatch_webhook_event(db, webinar, attendee, "saw_offer")
    if payload.clicked_offer is True:
        dispatch_webhook_event(db, webinar, attendee, "clicked_offer")
    if payload.clicked_support_whatsapp is True:
        dispatch_webhook_event(db, webinar, attendee, "clicked_whatsapp")
    if total_duration > 0 and attendee.watch_time_seconds >= int(total_duration * 0.90):
        dispatch_webhook_event(db, webinar, attendee, "watched_end")

    return {
        "status": "ok",
        "watch_time_seconds": attendee.watch_time_seconds,
        "clicked_offer": bool(attendee.clicked_offer),
        "clicked_support_whatsapp": bool(attendee.clicked_support_whatsapp),
    }


@router.post("/{webinar_id}/webhooks/test")
def test_webinar_webhook(
    webinar_id: int,
    payload: WebhookTestRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Envia um JSON de teste para a URL do webhook configurada para validar a integração."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    try:
        result = send_test_webhook(
            webinar=webinar,
            url=payload.url,
            secret=payload.secret or "",
            event_name=payload.event,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if not result["ok"]:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=result["message"])
    return result


@router.get("/{webinar_id}/retention-metrics")
def get_webinar_retention_metrics(
    webinar_id: int,
    period: str = Query(default="all", pattern="^(today|7d|30d|all)$"),
    pin_offset: Optional[int] = Query(default=None, ge=0),
    offer_filter: str = Query(default="all", pattern="^(all|saw_offer|not_clicked|clicked|clicked_whatsapp)$"),
    sort_order: str = Query(default="desc", pattern="^(desc|asc)$"),
    duration_seconds: Optional[int] = Query(default=None, ge=1, le=86400),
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
        sort_order=sort_order,
        duration_seconds=duration_seconds,
        page=page,
        limit=limit,
    )


@router.get("/{webinar_id}/retention-metrics/export")
def export_webinar_retention_leads_endpoint(
    webinar_id: int,
    period: str = Query(default="all", pattern="^(today|7d|30d|all)$"),
    pin_offset: Optional[int] = Query(default=None, ge=0),
    offer_filter: str = Query(default="all", pattern="^(all|saw_offer|not_clicked|clicked|clicked_whatsapp)$"),
    sort_order: str = Query(default="desc", pattern="^(desc|asc)$"),
    format: str = Query(default="csv", pattern="^(csv|txt)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Exporta os leads filtrados da aba Retenção & Funil em .CSV ou .TXT."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    content, media_type = export_webinar_retention_leads(
        db=db,
        webinar=webinar,
        period=period,
        pin_offset=pin_offset,
        offer_filter=offer_filter,
        sort_order=sort_order,
        fmt=format,
    )
    filename = f"leads-retencao-{webinar.slug or webinar.id}-{offer_filter}.{format}"
    return Response(
        content=content.encode("utf-8"),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
