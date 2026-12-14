"""Testes unitários para rastreamento de retenção, pinos, filtros de período e leads sem clique."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.main import app
from app.models.user import User
from app.models.webinar import Webinar, WebinarAttendee, WebinarOffer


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


def _setup_retention_data():
    db = TestingSessionLocal()
    db.query(WebinarAttendee).delete()
    db.query(WebinarOffer).delete()
    db.query(Webinar).delete()
    db.query(User).delete()

    user = User(
        name="Produtor Retenção",
        email="retencao@hotwebinar.com",
        hashed_password="hashed",
        role="admin",
        is_active=True,
        active_session_id="sess-ret-1",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    webinar = Webinar(
        user_id=user.id,
        title="Live Retenção",
        slug="live-retencao",
        transmission_type="recorded",
        video_url="https://cdn.example.com/v.mp4",
        duration_seconds=1800,
        base_viewers=100,
        status="active",
        retention_pins=[
            {"id": "p1", "label": "Boas-vindas", "offset_seconds": 0},
            {"id": "p2", "label": "Pitch", "offset_seconds": 600},
        ],
    )
    db.add(webinar)
    db.commit()
    db.refresh(webinar)

    offer = WebinarOffer(
        webinar_id=webinar.id,
        trigger_seconds=600,
        title="Oferta Retenção",
        promo_price="R$ 497",
        checkout_url="https://pay.hotmart.com/demo",
        support_whatsapp_number="5511999998888",
        support_whatsapp_message="Dúvida sobre a oferta",
    )
    db.add(offer)

    lead_1 = WebinarAttendee(webinar_id=webinar.id, name="Ana", phone="11911111111", watch_time_seconds=700, clicked_offer=False)
    lead_2 = WebinarAttendee(webinar_id=webinar.id, name="Bia", phone="11922222222", watch_time_seconds=900, clicked_offer=True)
    lead_3 = WebinarAttendee(webinar_id=webinar.id, name="Caio", phone="11933333333", watch_time_seconds=120, clicked_offer=False)
    db.add_all([lead_1, lead_2, lead_3])
    db.commit()
    db.refresh(lead_1)

    uid, wid, slug, l1_id = user.id, webinar.id, webinar.slug, lead_1.id
    db.close()
    token = create_access_token({"sub": str(uid), "role": "admin", "session_id": "sess-ret-1"})
    return {"Authorization": f"Bearer {token}"}, wid, slug, l1_id


def test_retention_metrics_requires_auth():
    res = client.get("/api/v1/webinars/1/retention-metrics")
    assert res.status_code == 401


def test_attendee_progress_and_retention_metrics_filtering():
    headers, wid, slug, l1_id = _setup_retention_data()

    # Atualiza progresso sem regredir e registra clique no WhatsApp
    res_prog = client.post(
        f"/api/v1/webinars/public/{slug}/attendee-progress",
        json={"lead_id": l1_id, "watch_time_seconds": 850, "clicked_support_whatsapp": True},
    )
    assert res_prog.status_code == 200
    assert res_prog.json()["watch_time_seconds"] == 850
    assert res_prog.json()["clicked_support_whatsapp"] is True

    # Consulta métricas filtrando quem chegou no Pitch (600s) e NÃO clicou no link
    res_metrics = client.get(
        f"/api/v1/webinars/{wid}/retention-metrics?period=today&pin_offset=600&offer_filter=not_clicked&page=1&limit=10",
        headers=headers,
    )
    assert res_metrics.status_code == 200
    data = res_metrics.json()
    assert data["summary"]["total_leads"] == 3
    assert data["summary"]["offer_reached_count"] == 2
    assert data["summary"]["offer_clicked_count"] == 1
    assert data["summary"]["offer_not_clicked_count"] == 1
    assert data["summary"]["whatsapp_clicked_count"] == 1
    assert len(data["pins"]) == 2
    assert data["leads"]["total"] == 1
    assert data["leads"]["items"][0]["name"] == "Ana"
    assert data["leads"]["items"][0]["clicked_offer"] is False


def test_retention_metrics_returns_empty_pins_when_none_saved():
    headers, wid, _, _ = _setup_retention_data()
    db = TestingSessionLocal()
    webinar = db.query(Webinar).filter(Webinar.id == wid).first()
    webinar.retention_pins = []
    db.commit()
    db.close()

    res_metrics = client.get(f"/api/v1/webinars/{wid}/retention-metrics", headers=headers)
    assert res_metrics.status_code == 200
    assert res_metrics.json()["pins"] == []
