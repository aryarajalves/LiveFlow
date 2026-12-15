"""Testes unitários para edição e exclusão de mensagens no Chat da Reunião (DB)."""
import os
import sys

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.database import Base
from app.models.user import User
from app.models.webinar import MeetChatMessage, Webinar
from app.services.meet_chat_service import (
    delete_meet_chat_message,
    edit_meet_chat_message,
    save_meet_chat_message,
)

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def test_editar_e_excluir_mensagem_do_chat_da_reuniao():
    db = TestingSessionLocal()
    try:
        user = User(name="Admin", email="chat-mut@hotwebinar.com", hashed_password="x", role="admin", is_active=True)
        db.add(user)
        db.commit()
        db.refresh(user)

        webinar = Webinar(
            user_id=user.id,
            title="Call Chat Mut",
            slug="call-chat-mut",
            transmission_type="live_meeting",
            duration_seconds=1800,
            base_viewers=10,
            status="active",
        )
        db.add(webinar)
        db.commit()
        db.refresh(webinar)

        save_meet_chat_message(db, "call-chat-mut", {"id": "msg-1", "user_name": "Aryaraj", "text": "Original"})
        save_meet_chat_message(db, "call-chat-mut", {"id": "msg-reply-1", "parent_id": "msg-1", "user_name": "Hok", "text": "Resposta"})

        # Outro usuário comum não pode editar mensagem de Aryaraj
        assert edit_meet_chat_message(db, "call-chat-mut", "msg-1", "Hackeado", actor_name="Hok", is_moderator=False) is False

        # Autor pode editar a própria mensagem
        assert edit_meet_chat_message(db, "call-chat-mut", "msg-1", "Editado com sucesso", actor_name="Aryaraj", is_moderator=False) is True
        saved = db.query(MeetChatMessage).filter(MeetChatMessage.message_uid == "msg-1").first()
        assert saved.text == "Editado com sucesso"

        # Moderador pode excluir mensagem e suas respostas de thread
        assert delete_meet_chat_message(db, "call-chat-mut", "msg-1", actor_name="Admin", is_moderator=True) is True
        assert db.query(MeetChatMessage).filter(MeetChatMessage.message_uid == "msg-1").first() is None
        assert db.query(MeetChatMessage).filter(MeetChatMessage.message_uid == "msg-reply-1").first() is None
    finally:
        db.close()
