"""Serviço de Upload Multipart S3 para gravações longas no Backblaze B2."""
from typing import Any, Dict, List

from app.core.config import settings
from app.core.logger import logger
from app.services.storage import get_s3_client
from app.services.webinar_service import (
    B2_VIDEOS_FOLDER,
    _build_public_video_url,
    is_b2_configured,
    sanitize_filename,
)

# Tamanho padrão de cada parte: 10 MB (mínimo aceito pelo S3/B2 é 5 MB exceto última parte)
DEFAULT_MULTIPART_PART_SIZE_BYTES = 10 * 1024 * 1024


def _validate_video_s3_key(s3_key: str) -> str:
    """Garante que a chave S3 pertence à pasta oficial de vídeos do projeto."""
    folder = B2_VIDEOS_FOLDER if B2_VIDEOS_FOLDER.endswith("/") else f"{B2_VIDEOS_FOLDER}/"
    cleaned = (s3_key or "").strip().lstrip("/")
    if not cleaned or ".." in cleaned or not cleaned.startswith(folder):
        raise ValueError("Chave S3 inválida para upload de gravação.")
    return cleaned


def initiate_b2_multipart_upload(filename: str, content_type: str = "video/webm") -> Dict[str, Any]:
    """Inicia um upload Multipart S3 no Backblaze B2 e retorna upload_id, s3_key e public_url."""
    if not is_b2_configured():
        raise ValueError("Backblaze B2 não configurado no servidor.")

    s3 = get_s3_client()
    if not s3:
        raise RuntimeError("Não foi possível inicializar o cliente S3/B2.")

    safe_filename = sanitize_filename(filename)
    folder = B2_VIDEOS_FOLDER if B2_VIDEOS_FOLDER.endswith("/") else f"{B2_VIDEOS_FOLDER}/"
    s3_key = f"{folder}{safe_filename}"
    bucket = settings.B2_BUCKET_NAME

    try:
        response = s3.create_multipart_upload(
            Bucket=bucket,
            Key=s3_key,
            ContentType=content_type or "video/webm",
        )
        upload_id = response["UploadId"]
        public_url = _build_public_video_url(s3_key)
        logger.info(f"[B2 Multipart] Upload iniciado para '{s3_key}' (upload_id={upload_id[:12]}...)")
        return {
            "upload_id": upload_id,
            "s3_key": s3_key,
            "public_url": public_url,
            "bucket": bucket,
            "part_size_bytes": DEFAULT_MULTIPART_PART_SIZE_BYTES,
        }
    except Exception as exc:
        logger.error(f"[B2 Multipart] Erro ao iniciar multipart para '{s3_key}': {exc}")
        raise RuntimeError(f"Falha ao iniciar upload multipart no B2: {exc}") from exc


def generate_b2_multipart_part_urls(
    s3_key: str,
    upload_id: str,
    part_numbers: List[int],
) -> List[Dict[str, Any]]:
    """Gera URLs pré-assinadas upload_part para envio direto de cada parte ao Backblaze B2."""
    if not is_b2_configured():
        raise ValueError("Backblaze B2 não configurado no servidor.")

    safe_key = _validate_video_s3_key(s3_key)
    s3 = get_s3_client()
    if not s3:
        raise RuntimeError("Não foi possível inicializar o cliente S3/B2.")

    bucket = settings.B2_BUCKET_NAME
    urls: List[Dict[str, Any]] = []
    try:
        for part_num in part_numbers:
            presigned = s3.generate_presigned_url(
                "upload_part",
                Params={
                    "Bucket": bucket,
                    "Key": safe_key,
                    "UploadId": upload_id,
                    "PartNumber": int(part_num),
                },
                ExpiresIn=3600,
            )
            urls.append({"part_number": int(part_num), "upload_url": presigned})
        return urls
    except Exception as exc:
        logger.error(f"[B2 Multipart] Erro ao gerar URLs das partes de '{safe_key}': {exc}")
        raise RuntimeError(f"Falha ao gerar URLs das partes no B2: {exc}") from exc


def complete_b2_multipart_upload(
    s3_key: str,
    upload_id: str,
    parts: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Finaliza e monta o arquivo completo no Backblaze B2 a partir das partes enviadas."""
    if not is_b2_configured():
        raise ValueError("Backblaze B2 não configurado no servidor.")

    safe_key = _validate_video_s3_key(s3_key)
    s3 = get_s3_client()
    if not s3:
        raise RuntimeError("Não foi possível inicializar o cliente S3/B2.")

    ordered_parts = sorted(
        [{"PartNumber": int(p["part_number"]), "ETag": str(p["etag"]).strip()} for p in parts],
        key=lambda item: item["PartNumber"],
    )
    if not ordered_parts:
        raise ValueError("Nenhuma parte informada para concluir o upload multipart.")

    bucket = settings.B2_BUCKET_NAME
    try:
        s3.complete_multipart_upload(
            Bucket=bucket,
            Key=safe_key,
            UploadId=upload_id,
            MultipartUpload={"Parts": ordered_parts},
        )
        public_url = _build_public_video_url(safe_key)
        logger.info(f"[B2 Multipart] Upload concluído para '{safe_key}' com {len(ordered_parts)} parte(s).")
        return {"s3_key": safe_key, "public_url": public_url, "parts_count": len(ordered_parts)}
    except Exception as exc:
        logger.error(f"[B2 Multipart] Erro ao concluir multipart de '{safe_key}': {exc}")
        raise RuntimeError(f"Falha ao concluir upload multipart no B2: {exc}") from exc


def abort_b2_multipart_upload(s3_key: str, upload_id: str) -> bool:
    """Aborta um upload multipart inacabado no Backblaze B2 para evitar partes órfãs."""
    if not is_b2_configured():
        return False
    safe_key = _validate_video_s3_key(s3_key)
    s3 = get_s3_client()
    if not s3:
        return False
    try:
        s3.abort_multipart_upload(
            Bucket=settings.B2_BUCKET_NAME,
            Key=safe_key,
            UploadId=upload_id,
        )
        logger.info(f"[B2 Multipart] Upload abortado para '{safe_key}' (upload_id={upload_id[:12]}...).")
        return True
    except Exception as exc:
        logger.warning(f"[B2 Multipart] Erro ao abortar multipart de '{safe_key}': {exc}")
        return False
