"""
Serviço de Webhooks de Saída Comportamentais por Webinar (Zapier, n8n, Make, CRM).
Valida URL contra SSRF, evita disparos duplicados por lead e envia JSON em segundo plano.
"""
from datetime import datetime
import ipaddress
import re
import socket
import threading
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.logger import logger
from app.models.webinar import Webinar, WebinarAttendee

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")
WEBHOOK_TIMEOUT_SECONDS = 5
MAX_WEBHOOK_URL_LEN = 1000
MAX_WEBHOOK_SECRET_LEN = 255

WEBHOOK_EVENTS_CATALOG: Dict[str, Dict[str, str]] = {
    "lead_registered": {
        "status": "inscrito",
        "status_label": "Novo inscrito",
    },
    "saw_offer": {
        "status": "viu_a_oferta",
        "status_label": "Viu a oferta",
    },
    "clicked_offer": {
        "status": "clicou_na_oferta",
        "status_label": "Clicou na oferta",
    },
    "clicked_whatsapp": {
        "status": "clicou_no_whatsapp",
        "status_label": "Clicou no WhatsApp",
    },
    "watched_end": {
        "status": "assistiu_ate_o_final",
        "status_label": "Chegou ao final do vídeo",
    },
    "sent_chat_message": {
        "status": "enviou_mensagem_chat",
        "status_label": "Enviou mensagem no chat",
    },
}

ALLOWED_WEBHOOK_EVENTS = set(WEBHOOK_EVENTS_CATALOG.keys())


def _format_mm_ss(seconds: int) -> str:
    s = max(0, int(seconds or 0))
    return f"{s // 60:02d}:{s % 60:02d}"


def _clean_phone(phone: Optional[str]) -> str:
    return re.sub(r"\s+", "", str(phone or "")).strip()


def validate_webhook_url(url: str) -> Tuple[bool, str]:
    """Valida que a URL é http(s) pública e não aponta para IPs internos/loopback/metadata (proteção SSRF)."""
    cleaned = str(url or "").strip()
    if not cleaned:
        return False, "Informe a URL do webhook."
    if len(cleaned) > MAX_WEBHOOK_URL_LEN:
        return False, "URL do webhook excede o tamanho máximo permitido."

    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https"):
        return False, "A URL do webhook deve começar com http:// ou https://."

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        return False, "URL do webhook inválida."
    if hostname in ("localhost", "127.0.0.1", "::1", "0.0.0.0", "169.254.169.254") or hostname.endswith(".local"):
        return False, "URLs locais ou internas não são permitidas por segurança."

    # Verifica se o hostname já é um IP literal
    try:
        ip_obj = ipaddress.ip_address(hostname)
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_multicast or ip_obj.is_reserved:
            return False, "Endereços IP privados ou internos não são permitidos."
        return True, ""
    except ValueError:
        pass

    # Resolve DNS para bloquear domínios que apontem para IPs internos/metadata
    try:
        addr_infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
        for info in addr_infos:
            ip_str = info[4][0]
            ip_obj = ipaddress.ip_address(ip_str)
            if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_multicast or ip_obj.is_reserved:
                return False, "O domínio do webhook resolve para um endereço interno bloqueado."
    except socket.gaierror:
        # Em ambiente sem DNS externo ou domínio temporariamente indisponível, falha será reportada no envio
        pass
    except Exception as exc:
        logger.warning(f"[Webhook] Erro ao resolver host '{hostname}': {exc}")

    return True, ""


def normalize_webhook_config(raw: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Sanitiza e normaliza a configuração de webhook salva no webinar."""
    if not isinstance(raw, dict):
        return {"enabled": False, "url": "", "secret": "", "events": []}

    raw_events = raw.get("events") if isinstance(raw.get("events"), list) else []
    clean_events: List[str] = []
    for ev in raw_events:
        ev_str = str(ev or "").strip()
        if ev_str in ALLOWED_WEBHOOK_EVENTS and ev_str not in clean_events:
            clean_events.append(ev_str)

    return {
        "enabled": bool(raw.get("enabled", False)),
        "url": str(raw.get("url") or "").strip()[:MAX_WEBHOOK_URL_LEN],
        "secret": str(raw.get("secret") or "").strip()[:MAX_WEBHOOK_SECRET_LEN],
        "events": clean_events,
    }


def build_webhook_payload(
    webinar: Webinar,
    attendee: Optional[WebinarAttendee],
    event_name: str,
    extra: Optional[Dict[str, Any]] = None,
    is_test: bool = False,
) -> Dict[str, Any]:
    """Monta o JSON padronizado pronto para consumo em Zapier, n8n, Make ou CRM."""
    meta = WEBHOOK_EVENTS_CATALOG.get(event_name, {"status": event_name, "status_label": event_name})
    offer_trigger = int(webinar.offers[0].trigger_seconds) if getattr(webinar, "offers", None) else None
    watch_sec = int(getattr(attendee, "watch_time_seconds", 0) or 0) if attendee else 645
    saw_offer = bool(offer_trigger is not None and watch_sec >= offer_trigger) if attendee else (event_name in ("saw_offer", "clicked_offer", "clicked_whatsapp"))

    lead_block: Dict[str, Any] = {
        "id": attendee.id if attendee else 0,
        "name": attendee.name if attendee else "Lead de Teste",
        "phone": _clean_phone(attendee.phone) if attendee else "+5511999998888",
        "email": (attendee.email or "") if attendee else "teste@exemplo.com",
        "watch_time_seconds": watch_sec,
        "watch_time_formatted": _format_mm_ss(watch_sec),
        "saw_offer": saw_offer,
        "clicked_offer": bool(attendee.clicked_offer) if attendee else (event_name == "clicked_offer"),
        "clicked_whatsapp": bool(getattr(attendee, "clicked_support_whatsapp", False)) if attendee else (event_name == "clicked_whatsapp"),
        "utm_source": (attendee.utm_source or "") if attendee else "teste_webhook",
    }

    payload: Dict[str, Any] = {
        "event": event_name,
        "status": meta["status"],
        "status_label": meta["status_label"],
        "test": is_test,
        "timestamp": datetime.now(SAO_PAULO_TZ).isoformat(),
        "webinar": {
            "id": webinar.id,
            "title": webinar.title,
            "slug": webinar.slug,
        },
        "lead": lead_block,
    }
    if extra:
        payload["extra"] = extra
    return payload


def _post_webhook_request(url: str, payload: Dict[str, Any], secret: str = "") -> Tuple[bool, Optional[int], str]:
    """Executa o POST HTTP com timeout curto e sem expor o secret em logs."""
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "LiveFlow-Webhook/1.0",
    }
    if secret:
        headers["X-Webhook-Secret"] = secret

    try:
        resp = httpx.post(url, json=payload, headers=headers, timeout=WEBHOOK_TIMEOUT_SECONDS)
        if 200 <= resp.status_code < 300:
            logger.info(f"[Webhook] Evento '{payload.get('event')}' entregue com sucesso (HTTP {resp.status_code}).")
            return True, resp.status_code, f"Webhook entregue com sucesso (HTTP {resp.status_code})."
        logger.warning(f"[Webhook] Destino respondeu HTTP {resp.status_code} para evento '{payload.get('event')}'.")
        return False, resp.status_code, f"O servidor de destino respondeu HTTP {resp.status_code}."
    except Exception as exc:
        logger.error(f"[Webhook] Falha ao enviar evento '{payload.get('event')}': {exc}")
        return False, None, f"Erro de conexão ao enviar webhook: {exc}"


def dispatch_webhook_event(
    db: Session,
    webinar: Webinar,
    attendee: WebinarAttendee,
    event_name: str,
    extra: Optional[Dict[str, Any]] = None,
) -> bool:
    """
    Dispara o webhook em segundo plano se o evento estiver habilitado no webinar
    e ainda não tiver sido enviado para este lead (sem duplicidade).
    """
    if event_name not in ALLOWED_WEBHOOK_EVENTS:
        return False

    cfg = normalize_webhook_config(getattr(webinar, "webhook_config", None))
    if not cfg["enabled"] or not cfg["url"] or event_name not in cfg["events"]:
        return False

    valid_url, err_msg = validate_webhook_url(cfg["url"])
    if not valid_url:
        logger.warning(f"[Webhook] Disparo ignorado no webinar #{webinar.id}: {err_msg}")
        return False

    fired = list(attendee.fired_webhook_events or []) if isinstance(attendee.fired_webhook_events, list) else []
    if event_name in fired:
        return False

    fired.append(event_name)
    attendee.fired_webhook_events = fired
    flag_modified(attendee, "fired_webhook_events")
    db.commit()

    payload = build_webhook_payload(webinar=webinar, attendee=attendee, event_name=event_name, extra=extra, is_test=False)
    thread = threading.Thread(
        target=_post_webhook_request,
        args=(cfg["url"], payload, cfg["secret"]),
        daemon=True,
    )
    thread.start()
    return True


def send_test_webhook(webinar: Webinar, url: str, secret: str = "", event_name: str = "clicked_offer") -> Dict[str, Any]:
    """Envia um payload JSON de exemplo de forma síncrona para validação no Zapier/n8n/Make."""
    safe_event = event_name if event_name in ALLOWED_WEBHOOK_EVENTS else "clicked_offer"
    valid_url, err_msg = validate_webhook_url(url)
    if not valid_url:
        raise ValueError(err_msg)

    payload = build_webhook_payload(
        webinar=webinar,
        attendee=None,
        event_name=safe_event,
        extra={"chat_message": "Mensagem de exemplo no chat"} if safe_event == "sent_chat_message" else None,
        is_test=True,
    )
    ok, http_status, message = _post_webhook_request(url.strip(), payload, (secret or "").strip())
    return {
        "ok": ok,
        "http_status": http_status,
        "message": message,
        "payload": payload,
    }
