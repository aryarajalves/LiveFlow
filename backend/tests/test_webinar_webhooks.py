"""Testes unitários para Webhooks de Saída Comportamentais por Webinar (SSRF, deduplicação e 6 eventos)."""
import os
import sys
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.main import app
from app.models.user import User
from app.models.webinar import MeetChatMessage, Webinar, WebinarAttendee, WebinarOffer
from app.services.meet_chat_service import save_meet_chat_message
from app.services.webhook_service import validate_webhook_url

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


def _setup_webhook_webinar(events=None):
    app.dependency_overrides[get_db] = override_get_db
    db = TestingSessionLocal()
    db.query(MeetChatMessage).delete()
    db.query(WebinarAttendee).delete()
    db.query(WebinarOffer).delete()
    db.query(Webinar).delete()
    db.query(User).delete()

    user = User(
        name="Admin Webhook",
        email="webhook@hotwebinar.com",
        hashed_password="hashed",
        role="admin",
        is_active=True,
        active_session_id="sess-wh-1",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    webinar = Webinar(
        user_id=user.id,
        title="Live Webhook",
        slug="live-webhook",
        transmission_type="recorded",
        video_url="https://cdn.example.com/v.mp4",
        duration_seconds=1000,
        base_viewers=100,
        status="active",
        webhook_config={
            "enabled": True,
            "url": "https://hooks.example.com/catch/123",
            "secret": "meu-segredo-123",
            "events": events or [
                "lead_registered",
                "saw_offer",
                "clicked_offer",
                "clicked_whatsapp",
                "watched_end",
                "sent_chat_message",
            ],
        },
    )
    db.add(webinar)
    db.commit()
    db.refresh(webinar)

    offer = WebinarOffer(
        webinar_id=webinar.id,
        trigger_seconds=600,
        title="Oferta Webhook",
        promo_price="R$ 297",
        checkout_url="https://pay.hotmart.com/wh",
    )
    db.add(offer)
    db.commit()

    uid, wid, slug = user.id, webinar.id, webinar.slug
    db.close()
    token = create_access_token({"sub": str(uid), "role": "admin", "session_id": "sess-wh-1"})
    return {"Authorization": f"Bearer {token}"}, wid, slug


def test_validate_webhook_url_blocks_ssrf_and_invalid_schemes():
    for blocked in [
        "http://127.0.0.1:8000/hook",
        "http://localhost/hook",
        "http://169.254.169.254/latest/meta-data",
        "http://10.0.0.5/internal",
        "ftp://hooks.example.com/file",
    ]:
        ok, msg = validate_webhook_url(blocked)
        assert ok is False
        assert msg


def test_webhook_test_endpoint_requires_auth_and_sends_payload():
    headers, wid, _ = _setup_webhook_webinar()

    res_unauth = client.post(
        f"/api/v1/webinars/{wid}/webhooks/test",
        json={"url": "https://hooks.example.com/test", "event": "clicked_offer"},
    )
    assert res_unauth.status_code == 401

    # Bloqueio SSRF no endpoint de teste
    res_ssrf = client.post(
        f"/api/v1/webinars/{wid}/webhooks/test",
        headers=headers,
        json={"url": "http://127.0.0.1/admin", "event": "clicked_offer"},
    )
    assert res_ssrf.status_code == 400

    mock_resp = MagicMock(status_code=200)
    with patch("app.services.webhook_service.socket.getaddrinfo", return_value=[(2, 1, 6, "", ("93.184.216.34", 443))]), \
         patch("app.services.webhook_service.httpx.post", return_value=mock_resp) as post_mock:
        res_ok = client.post(
            f"/api/v1/webinars/{wid}/webhooks/test",
            headers=headers,
            json={"url": "https://hooks.example.com/catch", "secret": "tok-abc", "event": "clicked_whatsapp"},
        )
        assert res_ok.status_code == 200
        body = res_ok.json()
        assert body["ok"] is True
        assert body["payload"]["event"] == "clicked_whatsapp"
        assert body["payload"]["status"] == "clicou_no_whatsapp"
        assert post_mock.called
        assert post_mock.call_args.kwargs["headers"]["X-Webhook-Secret"] == "tok-abc"


def test_behavioral_webhook_events_fire_once_without_duplicates():
    _, _, slug = _setup_webhook_webinar()
    dispatched = []

    class ImmediateThread:
        def __init__(self, target, args=(), daemon=True):
            self._target = target
            self._args = args

        def start(self):
            self._target(*self._args)

    def fake_post(url, json=None, headers=None, timeout=None):
        dispatched.append({"url": url, "json": json, "headers": headers})
        return MagicMock(status_code=200)

    with patch("app.services.webhook_service.socket.getaddrinfo", return_value=[(2, 1, 6, "", ("93.184.216.34", 443))]), \
         patch("app.services.webhook_service.threading.Thread", ImmediateThread), \
         patch("app.services.webhook_service.httpx.post", side_effect=fake_post):

        # 1. Novo inscrito -> lead_registered
        res_reg = client.post(
            f"/api/v1/webinars/public/{slug}/register",
            json={"name": "Helena Costa", "phone": "+55 41981768460", "email": "helena@example.com"},
        )
        assert res_reg.status_code in (200, 201)
        lead_id = res_reg.json()["id"]

        # 2. Progresso atingindo oferta (600s), clicando na oferta, clicando WhatsApp e chegando no fim (950s >= 90%)
        res_p1 = client.post(
            f"/api/v1/webinars/public/{slug}/attendee-progress",
            json={"lead_id": lead_id, "watch_time_seconds": 950, "clicked_offer": True, "clicked_support_whatsapp": True},
        )
        assert res_p1.status_code == 200

        # 3. Repetir o mesmo progresso NÃO pode disparar novamente nenhum desses eventos
        res_p2 = client.post(
            f"/api/v1/webinars/public/{slug}/attendee-progress",
            json={"lead_id": lead_id, "watch_time_seconds": 980, "clicked_offer": True, "clicked_support_whatsapp": True},
        )
        assert res_p2.status_code == 200

        # 4. Mensagem no chat real -> sent_chat_message
        db = TestingSessionLocal()
        save_meet_chat_message(
            db,
            slug,
            {"user_name": "Helena Costa", "phone": "+55 41981768460", "text": "Adorei a aula!"},
        )
        db.close()

    fired_events = [d["json"]["event"] for d in dispatched]
    assert fired_events == [
        "lead_registered",
        "saw_offer",
        "clicked_offer",
        "clicked_whatsapp",
        "watched_end",
        "sent_chat_message",
    ]
    assert dispatched[0]["json"]["lead"]["phone"] == "+5541981768460"
    assert dispatched[0]["headers"]["X-Webhook-Secret"] == "meu-segredo-123"
    assert dispatched[-1]["json"]["extra"]["chat_message"] == "Adorei a aula!"
