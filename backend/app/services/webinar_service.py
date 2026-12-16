"""
Serviço de lógica de negócio para Webinars:
- Cálculo do Relógio Mestre (Master Clock) para sincronização temporal rigorosa;
- Geração de URLs pré-assinadas no Backblaze B2 para upload direto de vídeo (0 consumo de HD local).
"""
import math
import os
import re
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from botocore.exceptions import ClientError
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.logger import logger
from app.models.webinar import Webinar, WebinarAttendee, WebinarChatMessage, WebinarOffer
from app.services.session_access_service import check_webinar_schedule_access
from app.services.storage import get_s3_client

B2_VIDEOS_FOLDER = os.getenv("B2_VIDEOS_FOLDER", "hotwebinar/videos/")

def is_b2_configured() -> bool:
    """Verifica se o Backblaze B2 possui credenciais reais e configuradas no .env."""
    if not settings.B2_ENDPOINT_URL or not settings.B2_KEY_ID or not settings.B2_APPLICATION_KEY or not settings.B2_BUCKET_NAME:
        return False
    # Detecta valores de exemplo/placeholders padrão do .env
    placeholders = ["seu-application-key-id", "seu-application-key-secreto", "seu-bucket-de-backup", "exemplo"]
    if any(p in settings.B2_KEY_ID for p in placeholders) or any(p in settings.B2_APPLICATION_KEY for p in placeholders) or any(p in settings.B2_BUCKET_NAME for p in placeholders):
        return False
    return True

def sanitize_filename(filename: str) -> str:
    """Higieniza o nome do arquivo para gravação segura no Backblaze B2."""
    clean = re.sub(r'[^a-zA-Z0-9_.-]', '_', filename)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"{timestamp}_{clean}"

def _build_public_video_url(s3_key: str) -> str:
    bucket = settings.B2_BUCKET_NAME
    if settings.BACKBLAZE_CDN_URL and "seu-" not in settings.BACKBLAZE_CDN_URL:
        return f"{settings.BACKBLAZE_CDN_URL.rstrip('/')}/{s3_key}"
    return f"{settings.B2_ENDPOINT_URL.rstrip('/')}/{bucket}/{s3_key}"


def generate_b2_video_upload_url(filename: str, content_type: str = "video/mp4") -> Dict[str, str]:
    """
    Gera uma URL pré-assinada (Presigned URL) para upload direto ao Backblaze B2.
    O vídeo trafega diretamente do navegador do produtor para a nuvem da Backblaze,
    garantindo que NENHUM byte seja salvo no disco do servidor.
    """
    if not is_b2_configured():
        raise ValueError(
            "O Backblaze B2 não está configurado no servidor. "
            "Preencha as credenciais reais (BACKBLAZE_KEY_ID, BACKBLAZE_APPLICATION_KEY e BACKBLAZE_BUCKET_NAME) "
            "no arquivo backend/.env para habilitar uploads diretos para a nuvem sem consumir espaço em disco."
        )

    s3 = get_s3_client()
    safe_filename = sanitize_filename(filename)
    folder = B2_VIDEOS_FOLDER if B2_VIDEOS_FOLDER.endswith("/") else f"{B2_VIDEOS_FOLDER}/"
    s3_key = f"{folder}{safe_filename}"
    bucket = settings.B2_BUCKET_NAME

    try:
        # Gera URL PUT pré-assinada válida por 60 minutos
        upload_url = s3.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": bucket,
                "Key": s3_key,
                "ContentType": content_type,
            },
            ExpiresIn=3600,
        )

        # Monta a URL pública final via CDN ou endpoint direto do Backblaze
        public_url = _build_public_video_url(s3_key)

        logger.info(f"URL pré-assinada gerada para upload direto de vídeo no B2: {s3_key}")
        return {
            "upload_url": upload_url,
            "s3_key": s3_key,
            "public_url": public_url,
            "bucket": bucket
        }
    except ClientError as e:
        logger.error(f"Erro ao gerar URL pré-assinada no Backblaze B2: {e}")
        raise ValueError(f"Falha na comunicação com o Backblaze B2: {str(e)}")


def initiate_b2_multipart_upload(filename: str, content_type: str, part_count: int) -> Dict[str, Any]:
    """Inicia um Multipart Upload no Backblaze B2 e gera URLs pré-assinadas para cada parte."""
    if not is_b2_configured():
        raise ValueError("Backblaze B2 não está configurado no servidor.")

    s3 = get_s3_client()
    safe_filename = sanitize_filename(filename)
    folder = B2_VIDEOS_FOLDER if B2_VIDEOS_FOLDER.endswith("/") else f"{B2_VIDEOS_FOLDER}/"
    s3_key = f"{folder}{safe_filename}"
    bucket = settings.B2_BUCKET_NAME

    resp = s3.create_multipart_upload(Bucket=bucket, Key=s3_key, ContentType=content_type)
    upload_id = resp["UploadId"]
    part_urls = []
    for part_num in range(1, part_count + 1):
        url = s3.generate_presigned_url(
            "upload_part",
            Params={"Bucket": bucket, "Key": s3_key, "UploadId": upload_id, "PartNumber": part_num},
            ExpiresIn=7200,
        )
        part_urls.append({"part_number": part_num, "upload_url": url})

    logger.info(f"[B2 Multipart] Iniciado upload_id={upload_id} key={s3_key} partes={part_count}")
    return {
        "upload_id": upload_id,
        "s3_key": s3_key,
        "public_url": _build_public_video_url(s3_key),
        "bucket": bucket,
        "part_urls": part_urls,
    }


def complete_b2_multipart_upload(s3_key: str, upload_id: str, parts: List[Dict[str, Any]]) -> Dict[str, str]:
    """Finaliza um Multipart Upload no Backblaze B2 juntando todas as partes."""
    if not is_b2_configured():
        raise ValueError("Backblaze B2 não está configurado no servidor.")

    s3 = get_s3_client()
    bucket = settings.B2_BUCKET_NAME
    sorted_parts = sorted(parts, key=lambda p: int(p["part_number"]))
    s3.complete_multipart_upload(
        Bucket=bucket,
        Key=s3_key,
        UploadId=upload_id,
        MultipartUpload={"Parts": [{"PartNumber": int(p["part_number"]), "ETag": str(p["etag"])} for p in sorted_parts]},
    )
    logger.info(f"[B2 Multipart] Concluído upload_id={upload_id} key={s3_key} ({len(sorted_parts)} partes)")
    return {"status": "ok", "s3_key": s3_key, "public_url": _build_public_video_url(s3_key)}


def abort_b2_multipart_upload(s3_key: str, upload_id: str) -> Dict[str, str]:
    """Aborta e limpa partes pendentes de um Multipart Upload no Backblaze B2."""
    if not is_b2_configured():
        return {"status": "skipped"}
    s3 = get_s3_client()
    s3.abort_multipart_upload(Bucket=settings.B2_BUCKET_NAME, Key=s3_key, UploadId=upload_id)
    logger.info(f"[B2 Multipart] Abortado upload_id={upload_id} key={s3_key}")
    return {"status": "aborted"}


def delete_b2_video_object(s3_key: str) -> bool:
    """Remove um arquivo de vídeo/gravação diretamente do bucket no Backblaze B2."""
    if not s3_key:
        return False

    if not is_b2_configured():
        logger.warning(f"Backblaze B2 não configurado; ignorando exclusão remota de {s3_key}.")
        return False

    s3 = get_s3_client()
    bucket = settings.B2_BUCKET_NAME
    if not s3 or not bucket:
        return False

    try:
        s3.delete_object(Bucket=bucket, Key=s3_key)
        logger.info(f"Arquivo de vídeo removido do Backblaze B2 com sucesso: {s3_key}")
        return True
    except ClientError as e:
        err_code = e.response.get("Error", {}).get("Code", "")
        if err_code in ("NoSuchKey", "404"):
            logger.info(f"Objeto {s3_key} já não existia no Backblaze B2.")
            return True
        logger.error(f"Erro ao excluir objeto {s3_key} no Backblaze B2: {e}")
        raise RuntimeError(f"Falha ao remover gravação no Backblaze B2: {e}")
    except Exception as e:
        logger.error(f"Erro inesperado ao excluir objeto {s3_key} no Backblaze B2: {e}")
        raise RuntimeError(f"Falha ao remover gravação no Backblaze B2: {e}")


def calculate_master_clock(webinar: Webinar, now_utc: datetime = None) -> Dict[str, Any]:
    """
    Calcula a posição exata da linha do tempo da live gravada (Master Clock)
    baseando-se no relógio atômico do servidor.
    Garante que qualquer participante, mesmo após refresh (F5) ou atraso,
    assista no segundo sincronizado com o evento.
    """
    if now_utc is None:
        now_utc = datetime.now(timezone.utc)

    duration = webinar.duration_seconds
    schedule_type = webinar.schedule_type or "just_in_time"

    if schedule_type == "just_in_time":
        # Ciclos a cada 15 minutos (:00, :15, :30, :45 da hora atual)
        minute_slot = (now_utc.minute // 15) * 15
        cycle_start = now_utc.replace(minute=minute_slot, second=0, microsecond=0)
        elapsed = (now_utc - cycle_start).total_seconds()
        
        # Se a duração do webinar for maior que 15 min, o ciclo se estende pela duração
        if elapsed >= duration:
            is_ended = True
            is_live = False
            current_time = float(duration)
        else:
            is_ended = False
            is_live = True
            current_time = round(float(elapsed), 2)

    elif schedule_type == "instant":
        # Sessão instantânea começa do zero
        current_time = 0.0
        is_live = True
        is_ended = False

    else:
        # Recorrente ou agendamento padrão
        current_time = 0.0
        is_live = True
        is_ended = False

    # Cálculo da audiência orgânica em 3 fases (subida -> platô/pitch -> queda suave no final)
    audience_params = resolve_audience_params(webinar, duration)
    current_viewers = calculate_dynamic_viewers(
        current_time=current_time,
        total_duration=duration,
        initial_viewers=audience_params["initial_viewers"],
        peak_viewers=audience_params["peak_viewers"],
        peak_minute=audience_params["peak_minute"],
        offer_trigger_seconds=audience_params["offer_trigger_seconds"],
    )

    # Filtra comentários do roteiro já liberados até o momento atual
    past_messages = [
        msg for msg in webinar.chat_messages
        if msg.offset_seconds <= current_time
    ]

    # Identifica oferta ativa (se houver oferta e o trigger_seconds já foi atingido)
    active_offer = None
    if webinar.offers:
        target_offer = webinar.offers[0]
        if current_time >= target_offer.trigger_seconds:
            active_offer = target_offer

    return {
        "slug": webinar.slug,
        "title": webinar.title,
        "owner_id": getattr(webinar, "user_id", None),
        "video_url": webinar.video_url,
        "transmission_type": getattr(webinar, "transmission_type", "recorded") or "recorded",
        "meet_url": getattr(webinar, "meet_url", None),
        "logo_url": getattr(webinar, "logo_url", None),
        "current_time": current_time,
        "total_duration": duration,
        "is_live": is_live,
        "is_ended": is_ended,
        "current_viewers": current_viewers,
        "initial_viewers": audience_params["initial_viewers"],
        "peak_viewers": audience_params["peak_viewers"],
        "peak_minute": audience_params["peak_minute"],
        "offer_trigger_seconds": audience_params["offer_trigger_seconds"],
        "engagement_config": getattr(webinar, "engagement_config", None),
        "active_offer": active_offer,
        "past_messages": past_messages,
        "scripted_messages": sorted(list(webinar.chat_messages or []), key=lambda m: m.offset_seconds),
    }


def resolve_audience_params(webinar: Webinar, duration: int) -> Dict[str, Any]:
    """Resolve audiência inicial, pico máximo, minuto do pico e gatilho de oferta (retrocompatível)."""
    raw_peak = getattr(webinar, "peak_viewers", None)
    raw_base = int(getattr(webinar, "base_viewers", None) or 350)
    if raw_peak is not None:
        initial_viewers = max(1, raw_base)
        peak_viewers = max(initial_viewers, int(raw_peak))
    else:
        peak_viewers = max(10, raw_base)
        initial_viewers = max(5, round(peak_viewers * 0.12))

    raw_peak_min = getattr(webinar, "peak_minute", None)
    peak_minute = int(raw_peak_min) if raw_peak_min is not None else max(1, round((duration / 60.0) * 0.35))
    offer_trigger_seconds = int(webinar.offers[0].trigger_seconds) if getattr(webinar, "offers", None) else None

    return {
        "initial_viewers": initial_viewers,
        "peak_viewers": peak_viewers,
        "peak_minute": peak_minute,
        "offer_trigger_seconds": offer_trigger_seconds,
    }


def calculate_dynamic_viewers(
    current_time: float,
    total_duration: int,
    initial_viewers: int,
    peak_viewers: int,
    peak_minute: int,
    offer_trigger_seconds: int = None,
) -> int:
    """Calcula a audiência realista por segundo: subida até o pico, platô no pitch e queda suave no final."""
    dur = max(60.0, float(total_duration or 2700))
    t = max(0.0, min(dur, float(current_time or 0.0)))
    init_v = max(1, int(initial_viewers or 1))
    peak_v = max(init_v, int(peak_viewers or init_v))

    peak_sec = max(30.0, min(dur * 0.85, float(peak_minute or 15) * 60.0))

    if t <= peak_sec:
        p = t / peak_sec
        curve = 0.55 * (1.0 - (1.0 - p) ** 2) + 0.45 * (p * p * (3.0 - 2.0 * p))
        target = init_v + (peak_v - init_v) * curve
    else:
        if offer_trigger_seconds is not None:
            decay_start = max(
                peak_sec + 60.0,
                min(dur * 0.88, float(offer_trigger_seconds) + max(300.0, dur * 0.12)),
            )
        else:
            decay_start = max(peak_sec + 60.0, dur * 0.78)

        if t <= decay_start:
            target = peak_v * (0.97 + 0.03 * math.sin(t / 45.0))
        else:
            d = min(1.0, (t - decay_start) / max(60.0, dur - decay_start))
            final_target = max(init_v, int(round(peak_v * 0.70)))
            target = peak_v - (peak_v - final_target) * d

    return max(1, int(round(target)))


def calculate_landing_info(webinar: Webinar, now_utc: datetime = None) -> Dict[str, Any]:
    """
    Calcula os dados públicos para a Landing Page de Inscrição:
    - Próximo horário de sessão Just-in-time
    - Segundos restantes para a contagem regressiva
    """
    if now_utc is None:
        now_utc = datetime.now(timezone.utc)

    schedule_type = webinar.schedule_type or "just_in_time"

    if schedule_type == "just_in_time":
        minute_rem = 15 - (now_utc.minute % 15)
        next_sec = (minute_rem * 60) - now_utc.second
        if next_sec <= 0:
            next_sec = 15 * 60

        m = next_sec // 60
        s = next_sec % 60
        formatted = f"Começa em {m:02d}:{s:02d}"
    elif schedule_type == "instant":
        next_sec = 0
        formatted = "Acesso Imediato (Começa agora)"
    else:
        next_sec = 0
        formatted = "Sessão Agendada"

    raw_pixels = (getattr(webinar, "engagement_config", None) or {}).get("tracking_pixels")
    tracking_pixels = raw_pixels if isinstance(raw_pixels, dict) else None
    sched_allowed, sched_msg = check_webinar_schedule_access(webinar)

    return {
        "slug": webinar.slug,
        "title": webinar.title,
        "transmission_type": getattr(webinar, "transmission_type", "recorded") or "recorded",
        "meet_url": getattr(webinar, "meet_url", None),
        "schedule_type": schedule_type,
        "logo_url": getattr(webinar, "logo_url", None),
        "landing_page_config": getattr(webinar, "landing_page_config", None),
        "tracking_pixels": tracking_pixels,
        "access_status": {"allowed": sched_allowed, "message": sched_msg},
        "duration_seconds": webinar.duration_seconds,
        "base_viewers": webinar.base_viewers,
        "next_session_seconds": next_sec,
        "next_session_formatted": formatted,
    }


def get_grouped_attendees_paginated(
    db: Session,
    webinar_id: int,
    page: int = 1,
    limit: int = 20,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """Agrupa leads repetidos por pessoa (e-mail ou telefone) com paginação real no banco e histórico de acessos."""
    identity_expr = func.coalesce(
        func.nullif(func.lower(func.trim(WebinarAttendee.email)), ""),
        func.trim(WebinarAttendee.phone),
    )

    base_q = db.query(WebinarAttendee).filter(WebinarAttendee.webinar_id == webinar_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        base_q = base_q.filter(
            or_(
                WebinarAttendee.name.ilike(term),
                WebinarAttendee.phone.ilike(term),
                WebinarAttendee.email.ilike(term),
                WebinarAttendee.utm_source.ilike(term),
            )
        )

    grouped_subq = (
        base_q.with_entities(
            identity_expr.label("person_key"),
            func.max(WebinarAttendee.created_at).label("last_access"),
            func.max(WebinarAttendee.id).label("latest_id"),
            func.count(WebinarAttendee.id).label("access_count"),
        )
        .group_by(identity_expr)
        .subquery()
    )

    total = db.query(func.count()).select_from(grouped_subq).scalar() or 0
    total_pages = max(1, math.ceil(total / limit)) if total else 1
    offset = (page - 1) * limit

    page_groups = (
        db.query(grouped_subq.c.person_key, grouped_subq.c.access_count)
        .order_by(grouped_subq.c.last_access.desc(), grouped_subq.c.latest_id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    person_keys = [row.person_key for row in page_groups]
    if not person_keys:
        return {"items": [], "total": total, "page": page, "limit": limit, "total_pages": total_pages}

    rows = (
        db.query(WebinarAttendee, identity_expr.label("person_key"))
        .filter(WebinarAttendee.webinar_id == webinar_id, identity_expr.in_(person_keys))
        .order_by(WebinarAttendee.created_at.desc(), WebinarAttendee.id.desc())
        .all()
    )

    by_person: Dict[str, List[WebinarAttendee]] = {}
    for attendee, pkey in rows:
        by_person.setdefault(pkey, []).append(attendee)

    items: List[Dict[str, Any]] = []
    for pkey in person_keys:
        group_rows = by_person.get(pkey, [])
        if not group_rows:
            continue
        latest = group_rows[0]
        items.append({
            "id": latest.id,
            "webinar_id": latest.webinar_id,
            "name": latest.name,
            "phone": "".join(str(latest.phone or "").split()),
            "email": latest.email,
            "session_type": latest.session_type,
            "session_time": latest.session_time,
            "watch_time_seconds": max(int(r.watch_time_seconds or 0) for r in group_rows),
            "clicked_offer": any(bool(r.clicked_offer) for r in group_rows),
            "meet_url": getattr(latest, "meet_url", None),
            "utm_source": latest.utm_source,
            "created_at": latest.created_at,
            "access_count": len(group_rows),
            "access_history": [r.created_at for r in group_rows],
        })

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": total_pages,
    }
