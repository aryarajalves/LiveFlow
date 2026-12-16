"""
Serviço de Retenção & Funil de Webinars Gravados.
Calcula retenção por minutagem, pinos personalizados e lista paginada de leads (SQL real).
"""
import csv
from datetime import datetime, timedelta, timezone
import io
import math
import re
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from sqlalchemy import String, case, func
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


def _resolve_total_duration(webinar: Webinar, override_duration: Optional[int] = None) -> int:
    """Prioriza a duração real do vídeo (override detectado ou transcrição) em vez do padrão genérico de 45 min."""
    if override_duration is not None and int(override_duration) > 0:
        return max(10, int(override_duration))

    transcript = getattr(webinar, "video_transcript", None)
    transcript_sec = 0
    if isinstance(transcript, list) and transcript:
        try:
            transcript_sec = int(round(max(float(s.get("end") or s.get("start") or 0) for s in transcript if isinstance(s, dict))))
        except (ValueError, TypeError):
            transcript_sec = 0

    stored = int(webinar.duration_seconds or 0)
    if transcript_sec > 0 and (stored <= 0 or stored == 2700):
        return max(10, transcript_sec)
    if stored > 0:
        return max(10, stored)
    return max(10, transcript_sec or 2700)


def calculate_webinar_retention_metrics(
    db: Session,
    webinar: Webinar,
    period: str = "all",
    pin_offset: Optional[int] = None,
    offer_filter: str = "all",
    sort_order: str = "desc",
    duration_seconds: Optional[int] = None,
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    """Agrega retenção, pinos e leads paginados usando queries SQL reais (sem .all() em memória)."""
    total_duration = _resolve_total_duration(webinar, duration_seconds)
    offer_trigger: Optional[int] = int(webinar.offers[0].trigger_seconds) if webinar.offers else None
    cutoff_utc = _resolve_period_start_utc(period)

    base_q = db.query(WebinarAttendee).filter(WebinarAttendee.webinar_id == webinar.id)
    if cutoff_utc is not None:
        base_q = base_q.filter(WebinarAttendee.created_at >= cutoff_utc)

    identity_expr = func.coalesce(
        func.nullif(func.lower(func.trim(WebinarAttendee.email)), ""),
        func.nullif(func.trim(WebinarAttendee.phone), ""),
        func.cast(WebinarAttendee.id, String),
    )

    grouped_subq = (
        base_q.with_entities(
            identity_expr.label("person_key"),
            func.max(WebinarAttendee.id).label("latest_id"),
            func.max(func.coalesce(WebinarAttendee.watch_time_seconds, 0)).label("max_watch_time"),
            func.max(case((WebinarAttendee.clicked_offer == True, 1), else_=0)).label("clicked_offer_flag"),  # noqa: E712
            func.max(case((WebinarAttendee.clicked_support_whatsapp == True, 1), else_=0)).label("clicked_whatsapp_flag"),  # noqa: E712
            func.count(WebinarAttendee.id).label("access_count"),
            func.max(WebinarAttendee.created_at).label("last_access"),
        )
        .group_by(identity_expr)
        .subquery()
    )

    total_leads = db.query(func.count(grouped_subq.c.latest_id)).scalar() or 0
    whatsapp_clicked_count = (
        db.query(func.count(grouped_subq.c.latest_id))
        .filter(grouped_subq.c.clicked_whatsapp_flag == 1)
        .scalar()
        or 0
    )

    if offer_trigger is not None:
        offer_reached_count = (
            db.query(func.count(grouped_subq.c.latest_id))
            .filter(grouped_subq.c.max_watch_time >= offer_trigger)
            .scalar()
            or 0
        )
        offer_clicked_count = (
            db.query(func.count(grouped_subq.c.latest_id))
            .filter(
                grouped_subq.c.max_watch_time >= offer_trigger,
                grouped_subq.c.clicked_offer_flag == 1,
            )
            .scalar()
            or 0
        )
        offer_not_clicked_count = max(0, offer_reached_count - offer_clicked_count)
    else:
        offer_reached_count = 0
        offer_clicked_count = (
            db.query(func.count(grouped_subq.c.latest_id))
            .filter(grouped_subq.c.clicked_offer_flag == 1)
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
            db.query(func.count(grouped_subq.c.latest_id))
            .filter(grouped_subq.c.max_watch_time >= sec)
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
            db.query(func.count(grouped_subq.c.latest_id))
            .filter(grouped_subq.c.max_watch_time >= sec)
            .scalar()
            or 0
        )
        not_clicked = (
            db.query(func.count(grouped_subq.c.latest_id))
            .filter(
                grouped_subq.c.max_watch_time >= sec,
                grouped_subq.c.clicked_offer_flag == 0,
            )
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

    # Listagem paginada de leads únicos filtrada por pino e status de clique na oferta
    leads_q = db.query(
        WebinarAttendee,
        grouped_subq.c.max_watch_time,
        grouped_subq.c.clicked_offer_flag,
        grouped_subq.c.clicked_whatsapp_flag,
        grouped_subq.c.access_count,
        grouped_subq.c.last_access,
    ).join(grouped_subq, WebinarAttendee.id == grouped_subq.c.latest_id)

    if pin_offset is not None:
        leads_q = leads_q.filter(grouped_subq.c.max_watch_time >= max(0, int(pin_offset)))
    if offer_filter == "saw_offer":
        if offer_trigger is not None:
            leads_q = leads_q.filter(grouped_subq.c.max_watch_time >= offer_trigger)
        else:
            leads_q = leads_q.filter(grouped_subq.c.latest_id == -1)
    elif offer_filter == "not_clicked":
        if pin_offset is None and offer_trigger is not None:
            leads_q = leads_q.filter(grouped_subq.c.max_watch_time >= offer_trigger)
        leads_q = leads_q.filter(grouped_subq.c.clicked_offer_flag == 0)
    elif offer_filter == "clicked":
        leads_q = leads_q.filter(grouped_subq.c.clicked_offer_flag == 1)
    elif offer_filter == "clicked_whatsapp":
        leads_q = leads_q.filter(grouped_subq.c.clicked_whatsapp_flag == 1)

    safe_limit = max(1, min(int(limit or 20), 100))
    safe_page = max(1, int(page or 1))
    leads_total = leads_q.with_entities(func.count(grouped_subq.c.latest_id)).scalar() or 0
    total_pages = max(1, math.ceil(leads_total / safe_limit))
    if safe_page > total_pages:
        safe_page = total_pages
    offset_rows = (safe_page - 1) * safe_limit

    order_cols = (
        (grouped_subq.c.max_watch_time.asc(), grouped_subq.c.latest_id.asc())
        if sort_order == "asc"
        else (grouped_subq.c.max_watch_time.desc(), grouped_subq.c.latest_id.desc())
    )
    lead_rows = (
        leads_q.order_by(*order_cols)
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
                    "phone": "".join(str(row.phone or "").split()),
                    "email": row.email or "",
                    "watch_time_seconds": int(max_watch_time or 0),
                    "clicked_offer": bool(clicked_offer_flag),
                    "clicked_support_whatsapp": bool(clicked_whatsapp_flag),
                    "access_count": int(access_count or 1),
                    "created_at": last_access.isoformat() if last_access else None,
                }
                for row, max_watch_time, clicked_offer_flag, clicked_whatsapp_flag, access_count, last_access in lead_rows
            ],
            "total": leads_total,
            "page": safe_page,
            "limit": safe_limit,
            "total_pages": total_pages,
        },
    }


def export_webinar_retention_leads(
    db: Session,
    webinar: Webinar,
    period: str = "all",
    pin_offset: Optional[int] = None,
    offer_filter: str = "all",
    sort_order: str = "desc",
    fmt: str = "csv",
    max_rows: int = 10000,
) -> Tuple[str, str]:
    """Exporta todos os leads filtrados da Retenção & Funil em CSV (UTF-8 BOM) ou TXT."""
    cutoff_utc = _resolve_period_start_utc(period)
    offer_trigger: Optional[int] = int(webinar.offers[0].trigger_seconds) if webinar.offers else None

    base_q = db.query(WebinarAttendee).filter(WebinarAttendee.webinar_id == webinar.id)
    if cutoff_utc is not None:
        base_q = base_q.filter(WebinarAttendee.created_at >= cutoff_utc)

    identity_expr = func.coalesce(
        func.nullif(func.lower(func.trim(WebinarAttendee.email)), ""),
        func.nullif(func.trim(WebinarAttendee.phone), ""),
        func.cast(WebinarAttendee.id, String),
    )

    grouped_subq = (
        base_q.with_entities(
            identity_expr.label("person_key"),
            func.max(WebinarAttendee.id).label("latest_id"),
            func.max(func.coalesce(WebinarAttendee.watch_time_seconds, 0)).label("max_watch_time"),
            func.max(case((WebinarAttendee.clicked_offer == True, 1), else_=0)).label("clicked_offer_flag"),  # noqa: E712
            func.max(case((WebinarAttendee.clicked_support_whatsapp == True, 1), else_=0)).label("clicked_whatsapp_flag"),  # noqa: E712
            func.count(WebinarAttendee.id).label("access_count"),
            func.max(WebinarAttendee.created_at).label("last_access"),
        )
        .group_by(identity_expr)
        .subquery()
    )

    leads_q = db.query(
        WebinarAttendee,
        grouped_subq.c.max_watch_time,
        grouped_subq.c.clicked_offer_flag,
        grouped_subq.c.clicked_whatsapp_flag,
        grouped_subq.c.access_count,
        grouped_subq.c.last_access,
    ).join(grouped_subq, WebinarAttendee.id == grouped_subq.c.latest_id)

    if pin_offset is not None:
        leads_q = leads_q.filter(grouped_subq.c.max_watch_time >= max(0, int(pin_offset)))
    if offer_filter == "saw_offer":
        if offer_trigger is not None:
            leads_q = leads_q.filter(grouped_subq.c.max_watch_time >= offer_trigger)
        else:
            leads_q = leads_q.filter(grouped_subq.c.latest_id == -1)
    elif offer_filter == "not_clicked":
        if pin_offset is None and offer_trigger is not None:
            leads_q = leads_q.filter(grouped_subq.c.max_watch_time >= offer_trigger)
        leads_q = leads_q.filter(grouped_subq.c.clicked_offer_flag == 0)
    elif offer_filter == "clicked":
        leads_q = leads_q.filter(grouped_subq.c.clicked_offer_flag == 1)
    elif offer_filter == "clicked_whatsapp":
        leads_q = leads_q.filter(grouped_subq.c.clicked_whatsapp_flag == 1)

    order_cols = (
        (grouped_subq.c.max_watch_time.asc(), grouped_subq.c.latest_id.asc())
        if sort_order == "asc"
        else (grouped_subq.c.max_watch_time.desc(), grouped_subq.c.latest_id.desc())
    )
    rows = leads_q.order_by(*order_cols).limit(max(1, min(max_rows, 10000))).all()

    def fmt_brt(dt: Optional[datetime]) -> str:
        if not dt:
            return ""
        aware = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt
        return aware.astimezone(SAO_PAULO_TZ).strftime("%d/%m/%Y %H:%M")

    if fmt == "txt":
        lines = [f"Leads — {webinar.title} (Filtro: {offer_filter} | Período: {period})", "=" * 68]
        for row, max_wt, c_offer, c_wpp, acc_cnt, last_acc in rows:
            phone_clean = re.sub(r"\s+", "", str(row.phone or ""))
            status_offer = "Clicou na oferta" if c_offer else "Não clicou no link"
            wpp_txt = " | Clicou no WhatsApp" if c_wpp else ""
            lines.append(
                f"{row.name} | {phone_clean} | {row.email or '-'} | "
                f"Assistiu {_format_mm_ss(max_wt)} | {int(acc_cnt or 1)} acesso(s) | "
                f"{status_offer}{wpp_txt} | {fmt_brt(last_acc)}"
            )
        return "\n".join(lines) + "\n", "text/plain; charset=utf-8"

    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow([
        "Nome",
        "Telefone",
        "E-mail",
        "Tempo Assistido",
        "Segundos Assistidos",
        "Acessos",
        "Clicou na Oferta",
        "Clicou no WhatsApp",
        "Ultimo Acesso (BRT)",
    ])
    for row, max_wt, c_offer, c_wpp, acc_cnt, last_acc in rows:
        phone_clean = re.sub(r"\s+", "", str(row.phone or ""))
        writer.writerow([
            row.name,
            phone_clean,
            row.email or "",
            _format_mm_ss(max_wt),
            int(max_wt or 0),
            int(acc_cnt or 1),
            "Sim" if c_offer else "Não",
            "Sim" if c_wpp else "Não",
            fmt_brt(last_acc),
        ])
    return buf.getvalue(), "text/csv; charset=utf-8"
