"""Testes unitários para minutagem de comentários reais e respostas ao vivo de moderadores."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.main import app
from app.models.user import User
from app.models.webinar import MeetChatMessage, Webinar, WebinarChatMessage


SQLALCHEMY_DATABASE_URL = "sqlite://"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


@pytest.fixture(autouse=True)
def _ensure_db_override():
    app.dependency_overrides[get_db] = override_get_db
    yield


def _setup_user_and_webinar():
    db = TestingSessionLocal()
    db.query(MeetChatMessage).delete()
    db.query(WebinarChatMessage).delete()
    db.query(Webinar).delete()
    db.query(User).delete()

    user = User(
        name="Produtor Teste",
        email="produtor-mod@hotwebinar.com",
        hashed_password="hashed",
        role="admin",
        is_active=True,
        active_session_id="sess-mod-1",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    webinar = Webinar(
        user_id=user.id,
        title="Webinar Mod",
        slug="webinar-mod-live",
        transmission_type="recorded",
        video_url="https://cdn.example.com/v.mp4",
        duration_seconds=1800,
        base_viewers=100,
        status="active",
    )
    db.add(webinar)
    db.commit()
    db.refresh(webinar)
    user_id, webinar_id, slug = user.id, webinar.id, webinar.slug
    db.close()
    token = create_access_token({"sub": str(user_id), "role": "admin", "session_id": "sess-mod-1"})
    return {"Authorization": f"Bearer {token}"}, webinar_id, slug


def test_moderator_reply_requires_auth():
    res = client.post("/api/v1/webinars/1/moderator-reply", json={"text": "Olá!"})
    assert res.status_code == 401


def test_public_chat_captures_video_offset_and_moderator_replies_live_and_saves_to_script():
    headers, webinar_id, slug = _setup_user_and_webinar()

    res_pub = client.post(
        f"/api/v1/webinars/public/{slug}/chat-messages",
        json={
            "author_name": "Maria",
            "author_phone": "11999990000",
            "text": "Qual o valor?",
            "video_offset_seconds": 272,
        },
    )
    assert res_pub.status_code == 201
    msg_uid = res_pub.json()["id"]

    res_hist = client.get(f"/api/v1/webinars/{webinar_id}/meet-chat?channel=general&page=1&limit=20", headers=headers)
    assert res_hist.status_code == 200
    items = res_hist.json()["items"]
    assert len(items) == 1
    assert items[0]["videoOffsetSeconds"] == 272

    res_rep = client.post(
        f"/api/v1/webinars/{webinar_id}/moderator-reply",
        json={
            "author_name": "Equipe de Suporte",
            "text": "@Maria O valor promocional será liberado aos 10 min!",
            "parent_uid": msg_uid,
            "video_offset_seconds": 272,
            "save_to_script": True,
        },
        headers=headers,
    )
    assert res_rep.status_code == 200
    body = res_rep.json()
    assert body["saved_to_script"] is True
    assert body["message"]["isModerator"] is True

    res_live = client.get(f"/api/v1/webinars/public/{slug}/moderator-replies?since_ms=0")
    assert res_live.status_code == 200
    live_items = res_live.json()["items"]
    assert len(live_items) == 1
    assert "promocional" in live_items[0]["text"]

    db = TestingSessionLocal()
    script_rows = db.query(WebinarChatMessage).filter(WebinarChatMessage.webinar_id == webinar_id).all()
    db.close()
    assert len(script_rows) == 1
    assert script_rows[0].offset_seconds == 272
    assert script_rows[0].is_moderator is True

    # Exclusão sem auth retorna 401
    res_unauth = client.delete(f"/api/v1/webinars/{webinar_id}/meet-chat/{msg_uid}")
    assert res_unauth.status_code == 401

    # Exclusão autenticada remove mensagem principal e resposta da thread (2 registros)
    res_del = client.delete(f"/api/v1/webinars/{webinar_id}/meet-chat/{msg_uid}", headers=headers)
    assert res_del.status_code == 200
    assert res_del.json()["deleted"] == 2

    res_hist_after = client.get(f"/api/v1/webinars/{webinar_id}/meet-chat?channel=general&page=1&limit=20", headers=headers)
    assert res_hist_after.status_code == 200
    assert res_hist_after.json()["total"] == 0
