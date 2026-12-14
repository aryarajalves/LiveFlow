"""
Serviço de lógica de negócio para Webinars:
- Cálculo do Relógio Mestre (Master Clock) para sincronização temporal rigorosa;
- Geração de URLs pré-assinadas no Backblaze B2 para upload direto de vídeo (0 consumo de HD local).
"""
import math
import os
import re
from datetime import datetime, timezone
from typing import Dict, Any, List
from botocore.exceptions import ClientError
from app.core.config import settings
from app.core.logger import logger
from app.models.webinar import Webinar, WebinarChatMessage, WebinarOffer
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
        if settings.BACKBLAZE_CDN_URL and "seu-" not in settings.BACKBLAZE_CDN_URL:
            cdn_base = settings.BACKBLAZE_CDN_URL.rstrip("/")
            public_url = f"{cdn_base}/{s3_key}"
        else:
            endpoint = settings.B2_ENDPOINT_URL.rstrip("/")
            public_url = f"{endpoint}/{bucket}/{s3_key}"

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

    # Cálculo da audiência orgânica (base + oscilação dinâmica)
    # Variação suave dependente do minuto e segundo atual para criar consistência
    time_factor = math.sin(current_time / 18.0) * 8.0
    jitter = (int(current_time) % 7) - 3
    current_viewers = max(20, int(webinar.base_viewers + time_factor + jitter))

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
        "active_offer": active_offer,
        "past_messages": past_messages,
    }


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

    return {
        "slug": webinar.slug,
        "title": webinar.title,
        "transmission_type": getattr(webinar, "transmission_type", "recorded") or "recorded",
        "meet_url": getattr(webinar, "meet_url", None),
        "schedule_type": schedule_type,
        "logo_url": getattr(webinar, "logo_url", None),
        "landing_page_config": getattr(webinar, "landing_page_config", None),
        "duration_seconds": webinar.duration_seconds,
        "base_viewers": webinar.base_viewers,
        "next_session_seconds": next_sec,
        "next_session_formatted": formatted,
    }
