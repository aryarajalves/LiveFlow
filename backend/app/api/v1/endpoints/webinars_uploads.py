"""
Rotas de API para Upload de Vídeos (Backblaze B2 / Multipart) de Webinars.
"""
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.v1.endpoints.users import get_current_user
from app.core.logger import logger
from app.models.user import User
from app.schemas.webinar import (
    MultipartUploadAbortRequest,
    MultipartUploadCompleteRequest,
    MultipartUploadInitRequest,
    PresignedUploadRequest,
    PresignedUploadResponse,
)
from app.services.webinar_service import (
    abort_b2_multipart_upload,
    complete_b2_multipart_upload,
    generate_b2_video_upload_url,
    initiate_b2_multipart_upload,
)

router = APIRouter()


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
