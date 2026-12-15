"""Testes unitários para o WebSocket em tempo real de gravações do LiveFlow Meet."""
import os
import sys
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.websockets import WebSocketDisconnect

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.main import app
from app.models.user import User
from app.models.webinar import Webinar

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


client = TestClient(app)


@pytest.fixture(autouse=True)
def _ensure_db_override():
    app.dependency_overrides[get_db] = override_get_db
    yield


def _setup_owner_and_webinar():
    db = TestingSessionLocal()
    db.query(Webinar).delete()
    db.query(User).delete()
    user = User(
        name="Admin Meet",
        email="admin-rec-ws@hotwebinar.com",
        hashed_password="x",
        role="admin",
        is_active=True,
        active_session_id="sess-rec-ws-1",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    webinar = Webinar(
        user_id=user.id,
        title="Call Teste WS",
        slug="call-teste-ws",
        transmission_type="live_meeting",
        duration_seconds=1800,
        base_viewers=10,
        status="active",
    )
    db.add(webinar)
    db.commit()
    db.refresh(webinar)
    uid, wid, slug = user.id, webinar.id, webinar.slug
    db.close()
    token = create_access_token({"sub": str(uid), "role": "admin", "session_id": "sess-rec-ws-1"})
    return token, wid, slug


def test_recordings_ws_rejeita_sem_token():
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/v1/webinars/1/recordings/ws"):
            pass


def test_recordings_ws_recebe_upload_status_e_gravacao_salva_em_tempo_real():
    token, webinar_id, slug = _setup_owner_and_webinar()

    with patch("app.api.v1.endpoints.webinars_recordings_ws.SessionLocal", TestingSessionLocal):
        with client.websocket_connect(f"/api/v1/webinars/{webinar_id}/recordings/ws?token={token}") as ws:
            connected_evt = ws.receive_json()
            assert connected_evt["type"] == "connected"
            assert connected_evt["webinar_id"] == webinar_id

            # 1. Notificação de início de upload
            res_status = client.post(
                f"/api/v1/webinars/public/{slug}/recordings/upload-status",
                json={
                    "recording_id": "rec-live-1",
                    "title": "Gravação - Call Teste WS",
                    "status": "uploading",
                    "recorded_by": "Aryaraj",
                },
            )
            assert res_status.status_code == 202
            uploading_evt = ws.receive_json()
            assert uploading_evt["type"] == "recording_uploading"
            assert uploading_evt["recording_id"] == "rec-live-1"

            # 2. Registro final da gravação dispara broadcast recording_saved
            res_save = client.post(
                f"/api/v1/webinars/public/{slug}/recordings",
                json={
                    "id": "rec-live-1",
                    "title": "Gravação - Call Teste WS",
                    "video_url": "https://cdn.b2.example.com/rec-live-1.webm",
                    "s3_key": "hotwebinar/videos/rec-live-1.webm",
                    "duration_seconds": 42,
                },
            )
            assert res_save.status_code == 201
            saved_evt = ws.receive_json()
            assert saved_evt["type"] == "recording_saved"
            assert saved_evt["recording"]["id"] == "rec-live-1"
            assert saved_evt["recording"]["storage"] == "backblaze_b2"
