"""
Serviço de Controle de Acesso por Sessão e Bloqueio de Reentrada (Fuso America/Sao_Paulo).
Impede acesso fora dos dias/horários permitidos e bloqueia reentrada duplicada por e-mail/telefone.
"""
from datetime import datetime
import re
from typing import Any, Dict, Optional, Tuple
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.webinar import Webinar, WebinarAttendee

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")
HHMM_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def get_session_access_rules(webinar: Webinar) -> Dict[str, Any]:
    raw = (getattr(webinar, "engagement_config", None) or {}).get("session_access_rules")
    if not isinstance(raw, dict):
        return {
            "block_reentry": False,
            "allowed_days": [],
            "start_hour": "",
            "end_hour": "",
            "blocked_message": "",
        }
    allowed_days = []
    if isinstance(raw.get("allowed_days"), list):
        for d in raw.get("allowed_days"):
            try:
                di = int(d)
                if 0 <= di <= 6 and di not in allowed_days:
                    allowed_days.append(di)
            except (ValueError, TypeError):
                continue

    start_h = str(raw.get("start_hour") or "").strip()
    end_h = str(raw.get("end_hour") or "").strip()
    return {
        "block_reentry": bool(raw.get("block_reentry", False)),
        "allowed_days": allowed_days,
        "start_hour": start_h if HHMM_RE.match(start_h) else "",
        "end_hour": end_h if HHMM_RE.match(end_h) else "",
        "blocked_message": str(raw.get("blocked_message") or "").strip()[:300],
    }


def _to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def check_webinar_schedule_access(webinar: Webinar, now_sp: Optional[datetime] = None) -> Tuple[bool, str]:
    """Verifica se o momento atual (horário de Brasília) está dentro dos dias e horários permitidos."""
    rules = get_session_access_rules(webinar)
    allowed_days = rules["allowed_days"]
    start_hour = rules["start_hour"]
    end_hour = rules["end_hour"]

    if not allowed_days and not start_hour and not end_hour:
        return True, ""

    current = now_sp or datetime.now(SAO_PAULO_TZ)
    if current.tzinfo is None:
        current = current.replace(tzinfo=SAO_PAULO_TZ)
    else:
        current = current.astimezone(SAO_PAULO_TZ)

    # Converte weekday Python (0=Seg..6=Dom) para padrão JS/UI (0=Dom, 1=Seg..6=Sab)
    js_day = (current.weekday() + 1) % 7
    default_msg = rules["blocked_message"] or "Esta sessão está disponível apenas nos dias e horários programados."

    if allowed_days and js_day not in allowed_days:
        return False, default_msg

    if start_hour and end_hour:
        now_min = current.hour * 60 + current.minute
        start_min = _to_minutes(start_hour)
        end_min = _to_minutes(end_hour)
        if start_min <= end_min:
            if not (start_min <= now_min <= end_min):
                return False, default_msg
        else:
            # Janela que cruza meia-noite (ex: 22:00 até 02:00)
            if not (now_min >= start_min or now_min <= end_min):
                return False, default_msg

    return True, ""


def _normalize_digits(phone: Optional[str]) -> str:
    return re.sub(r"\D+", "", str(phone or ""))


def check_attendee_reentry(
    db: Session,
    webinar: Webinar,
    email: Optional[str],
    phone: Optional[str],
) -> Tuple[bool, str]:
    """Bloqueia reentrada duplicada do mesmo e-mail ou telefone quando block_reentry estiver ativado."""
    rules = get_session_access_rules(webinar)
    if not rules["block_reentry"]:
        return True, ""

    clean_email = str(email or "").strip().lower()
    clean_phone_raw = str(phone or "").strip()
    clean_phone_digits = _normalize_digits(clean_phone_raw)

    base_q = db.query(WebinarAttendee).filter(WebinarAttendee.webinar_id == webinar.id)

    already_attended = None
    if clean_email:
        already_attended = base_q.filter(func.lower(func.trim(WebinarAttendee.email)) == clean_email).first()

    if not already_attended and clean_phone_raw:
        already_attended = base_q.filter(func.trim(WebinarAttendee.phone) == clean_phone_raw).first()

    if not already_attended and len(clean_phone_digits) >= 8:
        # Compara últimos 8 dígitos para cobrir variações com/sem +55 ou espaço
        tail = clean_phone_digits[-8:]
        already_attended = base_q.filter(WebinarAttendee.phone.ilike(f"%{tail}")).first()

    if already_attended:
        msg = rules["blocked_message"] or "Você já participou desta sessão. O acesso é limitado a 1 entrada por participante."
        return False, msg

    return True, ""
