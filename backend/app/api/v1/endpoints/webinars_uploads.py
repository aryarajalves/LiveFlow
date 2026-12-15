"""
Rotas de API para Upload de Vídeos (Backblaze B2 / Multipart) e Materiais (Handouts) de Webinars.
"""
from pathlib import Path
import re
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse

from app.api.v1.endpoints.users import get_current_user
from app.core.config import settings
from app.core.logger import logger
from app.models.user import User
from app.schemas.webinar import (
    MultipartUploadAbortRequest,
    MultipartUploadCompleteRequest,
    MultipartUploadInitRequest,
    PresignedUploadRequest,
    PresignedUploadResponse,
)
from app.services.storage import get_s3_client
from app.services.webinar_service import (
    _build_public_video_url,
    abort_b2_multipart_upload,
    complete_b2_multipart_upload,
    generate_b2_video_upload_url,
    initiate_b2_multipart_upload,
    is_b2_configured,
)

router = APIRouter()

ALLOWED_HANDOUT_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".txt", ".csv", ".zip", ".png", ".jpg", ".jpeg", ".webp",
}
MAX_HANDOUT_BYTES = 25 * 1024 * 1024
HANDOUTS_LOCAL_DIR = Path(__file__).resolve().parents[3] / "uploads_handouts"
SAFE_LOCAL_HANDOUT_RE = re.compile(r"^[a-f0-9]{32}\.[a-z0-9]+$")


def _validate_magic_bytes(ext: str, header: bytes) -> bool:
    """Valida a assinatura binária (magic bytes) para tipos estruturados e imagens."""
    if ext == ".pdf":
        return header.startswith(b"%PDF")
    if ext == ".png":
        return header.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in (".jpg", ".jpeg"):
        return header.startswith(b"\xff\xd8\xff")
    if ext == ".webp":
        return len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP"
    if ext in (".zip", ".docx", ".xlsx", ".pptx"):
        return header.startswith(b"PK\x03\x04") or header.startswith(b"PK\x05\x06")
    return True


@router.post("/upload-url", response_model=PresignedUploadResponse)
def get_video_upload_url(
    payload: PresignedUploadRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Gera URL pré-assinada do Backblaze B2 para upload direto de vídeo pelo navegador.
    Garante que nenhum byte trafegue ou seja salvo no disco rígido do servidor.
    """
    logger.info(f"Produtor {current_user.email} solicitou URL de upload para: {payload.filename}")
    try:
        url_data = generate_b2_video_upload_url(payload.filename, payload.content_type)
        return url_data
    except ValueError as e:
        logger.warning(f"Backblaze B2 não configurado: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )
    except Exception as e:
        logger.error(f"Erro ao gerar URL do Backblaze B2: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Não foi possível gerar a URL de upload para o Backblaze B2.",
        )


@router.post("/multipart-upload/initiate")
def initiate_video_multipart_upload(
    payload: MultipartUploadInitRequest,
    current_user: User = Depends(get_current_user),
):
    """Inicia upload multipart paralelo direto para o Backblaze B2."""
    try:
        return initiate_b2_multipart_upload(payload.filename, payload.content_type, payload.part_count)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"[B2 Multipart] Erro ao iniciar upload para {current_user.email}: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Falha ao iniciar upload multipart.")


@router.post("/multipart-upload/complete")
def complete_video_multipart_upload(
    payload: MultipartUploadCompleteRequest,
    current_user: User = Depends(get_current_user),
):
    """Finaliza upload multipart no Backblaze B2."""
    try:
        parts = [{"part_number": p.part_number, "etag": p.etag} for p in payload.parts]
        return complete_b2_multipart_upload(payload.s3_key, payload.upload_id, parts)
    except Exception as e:
        logger.error(f"[B2 Multipart] Erro ao finalizar upload para {current_user.email}: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Falha ao finalizar upload multipart.")


@router.post("/multipart-upload/abort")
def abort_video_multipart_upload(
    payload: MultipartUploadAbortRequest,
    current_user: User = Depends(get_current_user),
):
    """Aborta e limpa partes pendentes de um upload multipart no Backblaze B2."""
    try:
        return abort_b2_multipart_upload(payload.s3_key, payload.upload_id)
    except Exception as e:
        logger.warning(f"[B2 Multipart] Aviso ao abortar upload: {e}")
        return {"status": "aborted"}


@router.post("/handouts/upload")
async def upload_handout_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """Faz upload seguro de material para download (PDF, planilhas, slides, imagens) para B2 ou armazenamento local."""
    raw_name = (file.filename or "material").strip()
    ext = Path(raw_name).suffix.lower()
    if ext not in ALLOWED_HANDOUT_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tipo de arquivo não permitido. Envie PDF, Office, TXT, CSV, ZIP ou imagem PNG/JPG/WEBP.",
        )

    chunks = []
    total_size = 0
    while True:
        chunk = await file.read(65536)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > MAX_HANDOUT_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="O arquivo excede o limite máximo de 25 MB.",
            )
        chunks.append(chunk)

    content = b"".join(chunks)
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="O arquivo enviado está vazio.")

    if not _validate_magic_bytes(ext, content[:16]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O conteúdo do arquivo não corresponde à extensão informada.",
        )

    safe_name = f"{uuid.uuid4().hex}{ext}"
    clean_label = Path(raw_name).name[:120]

    if is_b2_configured():
        s3_key = f"hotwebinar/handouts/{safe_name}"
        try:
            s3 = get_s3_client()
            s3.put_object(
                Bucket=settings.B2_BUCKET_NAME,
                Key=s3_key,
                Body=content,
                ContentType=file.content_type or "application/octet-stream",
            )
            public_url = _build_public_video_url(s3_key)
            logger.info(f"[Handouts] Arquivo '{clean_label}' enviado ao B2 por {current_user.email}: {s3_key}")
            return {"public_url": public_url, "s3_key": s3_key, "filename": clean_label, "storage": "backblaze_b2"}
        except Exception as e:
            logger.error(f"[Handouts] Falha ao enviar ao B2, usando fallback local: {e}")

    HANDOUTS_LOCAL_DIR.mkdir(parents=True, exist_ok=True)
    target_path = (HANDOUTS_LOCAL_DIR / safe_name).resolve()
    if not target_path.is_relative_to(HANDOUTS_LOCAL_DIR.resolve()):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Caminho de arquivo inválido.")

    target_path.write_bytes(content)
    logger.info(f"[Handouts] Arquivo '{clean_label}' salvo localmente por {current_user.email}: {safe_name}")
    return {
        "public_url": f"/api/v1/webinars/public/handouts/{safe_name}",
        "s3_key": None,
        "filename": clean_label,
        "storage": "local",
    }


@router.get("/public/handouts/{filename}")
def download_local_handout(filename: str):
    """Entrega segura de materiais (handouts) salvos localmente com proteção contra Path Traversal."""
    if not SAFE_LOCAL_HANDOUT_RE.match(filename):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Arquivo não encontrado.")

    base_dir = HANDOUTS_LOCAL_DIR.resolve()
    target_path = (base_dir / filename).resolve()
    if not target_path.is_relative_to(base_dir) or not target_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Arquivo não encontrado.")

    return FileResponse(
        path=str(target_path),
        filename=filename,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )
