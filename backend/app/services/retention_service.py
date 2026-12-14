"""
Serviço de Retenção & Funil de Webinars Gravados.
Calcula retenção por minutagem, pinos personalizados e lista paginada de leads (SQL real).
"""
from datetime import datetime, timedelta, timezone
import math
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.webinar import Webinar, WebinarAttendee

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


def _format_mm_ss(seconds: int) -> str:
    s = max(0, int(seconds or 0))
    return f"{s // 60:02d}:{s % 60:02d}"


def _resolve_period_start_utc(period: str) -> Optional[datetime]:
    """Calcula a data inicial de corte em Brasília (UTC-3) convertida para UTC naive."""
    normalized = (period or "all").lower()
    if normalized == "all":
        return None

    now_sp = datetime.now(SAO_PAULO_TZ)
    start_today_sp = now_sp.replace(hour=0, minute=0, second=0, microsecond=0)
    if normalized == "today":
        start_sp = start_today_sp
    elif normalized == "7d":
        start_sp = start_today_sp - timedelta(days=6)
    elif normalized == "30d":
        start_sp = start_today_sp - timedelta(days=29)
    else:
        return None

    return start_sp.astimezone(timezone.utc).replace(tzinfo=None)


def _normalize_pins(webinar: Webinar, total_duration: int, offer_trigger: Optional[int]) -> List[Dict[str, Any]]:
    raw_pins = webinar.retention_pins if isinstance(webinar.retention_pins, list) else []
    pins: List[Dict[str, Any]] = []
    for idx, p in enumerate(raw_pins):
        if not isinstance(p, dict):
            continue
        label = str(p.get("label") or f"Etapa {idx + 1}").strip()[:80]
        offset = max(0, int(p.get("offset_seconds") or 0))
        pins.append({"id": str(p.get("id") or f"pin-{idx + 1}"), "label": label, "offset_seconds": offset})

    pins.sort(key=lambda item: item["offset_seconds"])
    return pins


def calculate_webinar_retention_metrics(
    db: Session,
    webinar: Webinar,
    period: str = "all",
    pin_offset: Optional[int] = None,
    offer_filter: str = "all",
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    """Agrega retenção, pinos e leads paginados usando queries SQL reais (sem .all() em memória)."""
    total_duration = max(60, int(webinar.duration_seconds or 2700))
    offer_trigger: Optional[int] = int(webinar.offers[0].trigger_seconds) if webinar.offers else None
    cutoff_utc = _resolve_period_start_utc(period)

    base_q = db.query(WebinarAttendee).filter(WebinarAttendee.webinar_id == webinar.id)
    if cutoff_utc is not None:
        base_q = base_q.filter(WebinarAttendee.created_at >= cutoff_utc)

    total_leads = base_q.with_entities(func.count(WebinarAttendee.id)).scalar() or 0
    whatsapp_clicked_count = (
        base_q.filter(WebinarAttendee.clicked_support_whatsapp == True)  # noqa: E712
        .with_entities(func.count(WebinarAttendee.id))
        .scalar()
        or 0
    )

    if offer_trigger is not None:
        offer_reached_count = (
            base_q.filter(WebinarAttendee.watch_time_seconds >= offer_trigger)
            .with_entities(func.count(WebinarAttendee.id))
            .scalar()
            or 0
        )
        offer_clicked_count = (
            base_q.filter(
                WebinarAttendee.watch_time_seconds >= offer_trigger,
                WebinarAttendee.clicked_offer == True,  # noqa: E712
            )
            .with_entities(func.count(WebinarAttendee.id))
            .scalar()
            or 0
        )
        offer_not_clicked_count = max(0, offer_reached_count - offer_clicked_count)
    else:
        offer_reached_count = 0
        offer_clicked_count = (
            base_q.filter(WebinarAttendee.clicked_offer == True)  # noqa: E712
            .with_entities(func.count(WebinarAttendee.id))
            .scalar()
            or 0
        )
        offer_not_clicked_count = max(0, total_leads - offer_clicked_count)

    # Curva de retenção em 16 pontos (0% a 100%)
    curve_points: List[Dict[str, Any]] = []
    steps = 15
    for i in range(steps + 1):
        sec = int(round((i / steps) * total_duration))
        cnt = (
            base_q.filter(WebinarAttendee.watch_time_seconds >= sec)
            .with_entities(func.count(WebinarAttendee.id))
            .scalar()
            or 0
        )
        pct = round((cnt / total_leads) * 100, 1) if total_leads > 0 else 0.0
        curve_points.append({"offset_seconds": sec, "label": _format_mm_ss(sec), "count": cnt, "pct": pct})

    # Métricas por pino
    pins = _normalize_pins(webinar, total_duration, offer_trigger)
    pins_metrics: List[Dict[str, Any]] = []
    for p in pins:
        sec = p["offset_seconds"]
        reached = (
            base_q.filter(WebinarAttendee.watch_time_seconds >= sec)
            .with_entities(func.count(WebinarAttendee.id))
            .scalar()
            or 0
        )
        not_clicked = (
            base_q.filter(
                WebinarAttendee.watch_time_seconds >= sec,
                WebinarAttendee.clicked_offer == False,  # noqa: E712
            )
            .with_entities(func.count(WebinarAttendee.id))
            .scalar()
            or 0
        )
        pct = round((reached / total_leads) * 100, 1) if total_leads > 0 else 0.0
        pins_metrics.append({
            **p,
            "formatted_offset": _format_mm_ss(sec),
            "reached_count": reached,
            "retention_pct": pct,
            "not_clicked_count": not_clicked,
        })

    # Listagem paginada de leads filtrada por pino e status de clique na oferta
    leads_q = base_q
    if pin_offset is not None:
        leads_q = leads_q.filter(WebinarAttendee.watch_time_seconds >= max(0, int(pin_offset)))
    if offer_filter == "not_clicked":
        leads_q = leads_q.filter(WebinarAttendee.clicked_offer == False)  # noqa: E712
    elif offer_filter == "clicked":
        leads_q = leads_q.filter(WebinarAttendee.clicked_offer == True)  # noqa: E712

    safe_limit = max(1, min(int(limit or 20), 100))
    safe_page = max(1, int(page or 1))
    leads_total = leads_q.with_entities(func.count(WebinarAttendee.id)).scalar() or 0
    total_pages = max(1, math.ceil(leads_total / safe_limit))
    if safe_page > total_pages:
        safe_page = total_pages
    offset_rows = (safe_page - 1) * safe_limit

    lead_rows = (
        leads_q.order_by(WebinarAttendee.watch_time_seconds.desc(), WebinarAttendee.id.desc())
        .offset(offset_rows)
        .limit(safe_limit)
        .all()
    )

    return {
        "period": period,
        "total_duration": total_duration,
        "offer_trigger_seconds": offer_trigger,
        "summary": {
            "total_leads": total_leads,
            "offer_reached_count": offer_reached_count,
            "offer_clicked_count": offer_clicked_count,
            "offer_not_clicked_count": offer_not_clicked_count,
            "whatsapp_clicked_count": whatsapp_clicked_count,
        },
        "curve_points": curve_points,
        "pins": pins_metrics,
        "leads": {
            "items": [
                {
                    "id": row.id,
                    "name": row.name,
                    "phone": row.phone,
                    "email": row.email or "",
                    "watch_time_seconds": int(row.watch_time_seconds or 0),
                    "clicked_offer": bool(row.clicked_offer),
                    "clicked_support_whatsapp": bool(getattr(row, "clicked_support_whatsapp", False)),
                    "created_at": row.created_at.isoformat() if row.created_at else None,
                }
                for row in lead_rows
            ],
            "total": leads_total,
            "page": safe_page,
            "limit": safe_limit,
            "total_pages": total_pages,
        },
    }
