"""
Rotas auxiliares de moderação e exclusão individual de mensagens do chat real.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.endpoints.users import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.models.webinar import Webinar
from app.services.meet_chat_service import delete_meet_chat_message_thread

router = APIRouter()


@router.delete("/{webinar_id}/meet-chat/{message_uid}")
def delete_single_meet_chat_message(
    webinar_id: int,
    message_uid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Exclui uma mensagem específica (e todas as respostas da sua thread) do histórico do chat."""
    webinar = db.query(Webinar).filter(Webinar.id == webinar_id).first()
    if not webinar:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webinar não encontrado.")
    if current_user.role != "superadmin" and webinar.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso não autorizado a este webinar.")

    deleted = delete_meet_chat_message_thread(db, webinar.id, message_uid)
    if deleted == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mensagem não encontrada.")
    return {"status": "ok", "deleted": deleted}
