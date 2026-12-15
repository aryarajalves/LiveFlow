"""Testes unitários para Bloqueio de Reentrada e Controle de Dias/Horários por Sessão (BRT)."""
from datetime import datetime
import os
import sys
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app
from app.models.user import User
from app.models.webinar import Webinar, WebinarAttendee
from app.services.session_access_service import check_webinar_schedule_access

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


def _setup_access_webinar(rules):
    app.dependency_overrides[get_db] = override_get_db
    db = TestingSessionLocal()
    db.query(WebinarAttendee).delete()
    db.query(Webinar).delete()
    db.query(User).delete()

    user = User(
        name="Admin Access",
        email="access@hotwebinar.com",
        hashed_password="hashed",
        role="admin",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    webinar = Webinar(
        user_id=user.id,
        title="Live Controlada",
        slug="live-controlada",
        transmission_type="recorded",
        duration_seconds=1800,
        status="active",
        engagement_config={"session_access_rules": rules},
    )
    db.add(webinar)
    db.commit()
    db.refresh(webinar)
    wid, slug = webinar.id, webinar.slug
    db.close()
    return wid, slug


def test_schedule_access_blocks_outside_days_and_hours_in_brasilia():
    sp = ZoneInfo("America/Sao_Paulo")
    w = Webinar(
        title="Teste Horário",
        slug="teste-horario",
        engagement_config={
            "session_access_rules": {
                "allowed_days": [1, 2, 3, 4, 5],  # Seg a Sex
                "start_hour": "09:00",
                "end_hour": "18:00",
                "blocked_message": "Somente dias úteis das 09h às 18h.",
            }
        },
    )

    # Terça 14:00 BRT -> liberado
    ok, _ = check_webinar_schedule_access(w, now_sp=datetime(2026, 12, 15, 14, 0, tzinfo=sp))
    assert ok is True

    # Terça 20:30 BRT -> bloqueado
    ok_late, msg_late = check_webinar_schedule_access(w, now_sp=datetime(2026, 12, 15, 20, 30, tzinfo=sp))
    assert ok_late is False
    assert "09h às 18h" in msg_late

    # Domingo 11:00 BRT -> bloqueado
    ok_sun, _ = check_webinar_schedule_access(w, now_sp=datetime(2026, 12, 20, 11, 0, tzinfo=sp))
    assert ok_sun is False


def test_register_blocks_reentry_for_same_email_or_phone():
    _, slug = _setup_access_webinar({
        "block_reentry": True,
        "blocked_message": "Acesso único já utilizado.",
    })

    # 1ª entrada -> sucesso (201)
    r1 = client.post(
        f"/api/v1/webinars/public/{slug}/register",
        json={"name": "Carlos Silva", "phone": "+5511988887777", "email": "carlos@example.com"},
    )
    assert r1.status_code == 201

    # 2ª entrada com mesmo e-mail -> 403 bloqueado
    r2 = client.post(
        f"/api/v1/webinars/public/{slug}/register",
        json={"name": "Carlos Outro", "phone": "+5511911112222", "email": "CARLOS@example.com"},
    )
    assert r2.status_code == 403
    assert "Acesso único já utilizado." in r2.json()["detail"]

    # 3ª entrada com mesmo telefone (mesmo sem e-mail) -> 403 bloqueado
    r3 = client.post(
        f"/api/v1/webinars/public/{slug}/register",
        json={"name": "Carlos Telefone", "phone": "+55 11988887777"},
    )
    assert r3.status_code == 403
