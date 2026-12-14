import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base
from app.models.user import User
from app.models.webinar import Webinar
from app.services.meet_chat_service import (
    save_meet_chat_message,
    toggle_meet_chat_reaction,
    get_meet_chat_history_by_slug,
    get_meet_chat_history_for_webinar,
    clear_meet_chat_history_for_webinar,
)


@pytest.fixture()
def db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    user = User(id=1, name="Host Teste", email="host@test.com", hashed_password="x", is_active=True, role="superadmin")
    session.add(user)
    session.commit()
    try:
        yield session
    finally:
        session.close()


def test_persistencia_chat_geral_admin_threads_e_reacoes(db):
    webinar = Webinar(
        user_id=1,
        title="Reunião Persistente",
        slug="reuniao-persistente-chat",
        transmission_type="live_meeting",
    )
    db.add(webinar)
    db.commit()
    db.refresh(webinar)

    # Salva mensagem raiz no Chat Geral
    m1 = save_meet_chat_message(
        db,
        webinar.slug,
        {
            "type": "chat_message",
            "id": "msg-101",
            "user_name": "Aryaraj",
            "phone": "+558599999999",
            "text": "Olá pessoal!",
            "timestamp": 1732450000000,
        },
    )
    assert m1 is not None
    assert m1.channel == "general"

    # Salva resposta em thread
    m2 = save_meet_chat_message(
        db,
        webinar.slug,
        {
            "type": "chat_message",
            "id": "msg-102",
            "user_name": "Naruto",
            "text": "Oi!",
            "parent_id": "msg-101",
            "timestamp": 1732450010000,
        },
    )
    assert m2 is not None
    assert m2.parent_uid == "msg-101"

    # Salva mensagem no Chat Admins
    m3 = save_meet_chat_message(
        db,
        webinar.slug,
        {
            "type": "admin_chat_message",
            "id": "adm-103",
            "user_name": "Aryaraj",
            "text": "Nota interna dos admins",
            "timestamp": 1732450020000,
        },
    )
    assert m3 is not None
    assert m3.channel == "admin"

    # Adiciona e depois remove reação
    assert toggle_meet_chat_reaction(db, webinar.slug, "msg-101", "👍", "peer-2") is True
    gen_only, adm_empty = get_meet_chat_history_by_slug(db, webinar.slug, include_admin=False)
    assert len(gen_only) == 2
    assert len(adm_empty) == 0
    assert gen_only[0]["reactions"] == {"👍": ["peer-2"]}

    gen_all, adm_all = get_meet_chat_history_by_slug(db, webinar.slug, include_admin=True)
    assert len(gen_all) == 2
    assert len(adm_all) == 1
    assert adm_all[0]["text"] == "Nota interna dos admins"

    # Consulta para o painel e limpeza
    full = get_meet_chat_history_for_webinar(db, webinar.id)
    assert len(full["general"]) == 2
    assert len(full["admin"]) == 1

    deleted = clear_meet_chat_history_for_webinar(db, webinar.id)
    assert deleted == 3
    after = get_meet_chat_history_for_webinar(db, webinar.id)
    assert after == {"general": [], "admin": []}
