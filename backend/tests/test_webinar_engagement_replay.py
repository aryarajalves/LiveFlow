"""Testes unitários para Sala de Replay, Enquetes Interativas e Botão de Pânico (WebSocket)."""
import os
import sys
from datetime import datetime, timedelta, timezone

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


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


@pytest.fixture(autouse=True)
def _ensure_db_override():
    app.dependency_overrides[get_db] = override_get_db
    yield


def _create_producer_headers():
    db = TestingSessionLocal()
    db.query(Webinar).delete()
    db.query(User).delete()
    user = User(
        name="Produtor Engajamento",
        email="engajamento@hotwebinar.com",
        hashed_password="x",
        role="admin",
        is_active=True,
        active_session_id="sess-eng-1",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    uid = user.id
    db.close()
    token = create_access_token({"sub": str(uid), "role": "admin", "session_id": "sess-eng-1"})
    return {"Authorization": f"Bearer {token}"}


def test_replay_room_active_expired_disabled_and_poll_vote():
    headers = _create_producer_headers()
    future_exp = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
    past_exp = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()

    res_create = client.post(
        "/api/v1/webinars",
        headers=headers,
        json={
            "title": "Live com Replay e Enquete",
            "slug": "live-replay-enquete",
            "schedule_type": "instant",
            "duration_seconds": 1800,
            "base_viewers": 25,
            "replay_enabled": True,
            "replay_expires_at": future_exp,
            "engagement_config": {
                "floating_reactions_enabled": True,
                "polls": [
                    {
                        "id": "poll-1",
                        "question": "Qual seu nível?",
                        "offset_seconds": 60,
                        "options": [
                            {"id": "opt-1", "label": "Iniciante", "votes": 0},
                            {"id": "opt-2", "label": "Avançado", "votes": 0},
                        ],
                    }
                ],
                "handouts": [{"id": "h-1", "title": "PDF", "url": "https://exemplo.com/aula.pdf", "offset_seconds": 120}],
            },
            "status": "active",
        },
    )
    assert res_create.status_code == 201
    wid = res_create.json()["id"]

    # Replay ativo
    res_rep = client.get("/api/v1/webinars/public/live-replay-enquete/replay")
    assert res_rep.status_code == 200
    body = res_rep.json()
    assert body["is_expired"] is False
    assert body["remaining_seconds"] > 0

    # Votar na enquete
    res_vote = client.post(
        "/api/v1/webinars/public/live-replay-enquete/polls/poll-1/vote",
        json={"option_id": "opt-2"},
    )
    assert res_vote.status_code == 200
    assert res_vote.json()["total_votes"] == 1
    assert res_vote.json()["poll"]["options"][1]["votes"] == 1

    # Replay expirado
    res_upd = client.put(
        f"/api/v1/webinars/{wid}",
        headers=headers,
        json={"replay_expires_at": past_exp},
    )
    assert res_upd.status_code == 200
    res_rep_exp = client.get("/api/v1/webinars/public/live-replay-enquete/replay")
    assert res_rep_exp.status_code == 200
    assert res_rep_exp.json()["is_expired"] is True
    assert res_rep_exp.json()["remaining_seconds"] == 0

    # Replay desativado -> 404
    client.put(f"/api/v1/webinars/{wid}", headers=headers, json={"replay_enabled": False})
    res_rep_off = client.get("/api/v1/webinars/public/live-replay-enquete/replay")
    assert res_rep_off.status_code == 404


def test_websocket_panic_redirect_only_moderator():
    slug = "sala-panico-ws"
    with client.websocket_connect(f"/api/v1/webinars/public/{slug}/ws?peer_id=host-1&user_name=Host") as ws_host:
        ws_host.receive_json()  # init
        with client.websocket_connect(f"/api/v1/webinars/public/{slug}/ws?peer_id=guest-1&user_name=Guest") as ws_guest:
            ws_guest.receive_json()  # init
            ws_host.receive_json()  # peer_joined

            # Guest comum não consegue acionar panic_redirect (não há broadcast)
            ws_guest.send_json({"type": "panic_redirect", "target_url": "/live?slug=invasao"})

            # Host consegue acionar panic_redirect e todos recebem
            ws_host.send_json({
                "type": "panic_redirect",
                "target_url": "/live?slug=sala-panico-ws-reserva-1234",
                "reason": "Mudando para sala reserva",
            })
            evt_host = ws_host.receive_json()
            evt_guest = ws_guest.receive_json()
            assert evt_host["type"] == "panic_redirect"
            assert evt_guest["type"] == "panic_redirect"
            assert evt_guest["target_url"] == "/live?slug=sala-panico-ws-reserva-1234"


def test_handout_upload_security_and_download():
    from unittest.mock import patch

    # 1. Exige autenticação
    res_unauth = client.post(
        "/api/v1/webinars/handouts/upload",
        files={"file": ("guia.pdf", b"%PDF-1.4\n1 0 obj", "application/pdf")},
    )
    assert res_unauth.status_code == 401

    headers = _create_producer_headers()

    # 2. Bloqueia .svg e .html (XSS)
    res_svg = client.post(
        "/api/v1/webinars/handouts/upload",
        headers=headers,
        files={"file": ("evil.svg", b"<svg onload=alert(1)>", "image/svg+xml")},
    )
    assert res_svg.status_code == 400

    # 3. Bloqueia PDF falso (magic bytes inválidos)
    res_fake_pdf = client.post(
        "/api/v1/webinars/handouts/upload",
        headers=headers,
        files={"file": ("falso.pdf", b"<html>not a pdf</html>", "application/pdf")},
    )
    assert res_fake_pdf.status_code == 400

    # 4. Aceita PDF válido no fallback local (UUID) e permite download seguro
    with patch("app.api.v1.endpoints.webinars_uploads.is_b2_configured", return_value=False):
        res_ok = client.post(
            "/api/v1/webinars/handouts/upload",
            headers=headers,
            files={"file": ("../../Checklist_Aula.pdf", b"%PDF-1.4\nconteudo", "application/pdf")},
        )
    assert res_ok.status_code == 200
    body = res_ok.json()
    assert body["storage"] == "local"
    assert body["public_url"].startswith("/api/v1/webinars/public/handouts/")
    assert "Checklist_Aula" not in body["public_url"]  # UUID no disco, nunca filename original

    res_dl = client.get(body["public_url"])
    assert res_dl.status_code == 200
    assert res_dl.headers.get("x-content-type-options") == "nosniff"
    assert res_dl.content.startswith(b"%PDF-1.4")

    # 5. Path traversal bloqueado
    res_trav = client.get("/api/v1/webinars/public/handouts/..%2Fmain.py")
    assert res_trav.status_code == 404
