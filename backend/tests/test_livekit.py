"""
Testes unitários para o serviço e endpoint de tokens JWT do LiveKit SFU.
"""
from jose import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.core.database import Base, get_db
from app.core.config import settings
from app.core.security import get_password_hash
from app.models.user import User

SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_database():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    producer = User(
        email="produtor-lk@hotwebinar.com",
        name="Produtor LiveKit",
        hashed_password=get_password_hash("Senha@1234"),
        role="user",
        is_active=True,
    )
    db.add(producer)
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.pop(get_db, None)


client = TestClient(app)


def _create_meet_room(slug: str = "sala-livekit-100"):
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "produtor-lk@hotwebinar.com", "password": "Senha@1234"},
    )
    token = login_res.json()["access_token"]
    res = client.post(
        "/api/v1/webinars",
        json={"title": "Sala Escala 100+", "slug": slug, "transmission_type": "live_meeting"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201


def test_livekit_token_fallback_when_unconfigured():
    from unittest.mock import patch

    _create_meet_room("sala-sem-lk")
    with patch("app.api.v1.endpoints.webinars.is_livekit_configured", return_value=False):
        res = client.post(
            "/api/v1/webinars/public/sala-sem-lk/livekit-token",
            json={"peer_id": "peer-1", "user_name": "Naruto"},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["enabled"] is False
    assert body["token"] is None


def test_livekit_token_generation_and_missing_room():
    from unittest.mock import patch

    res_404 = client.post(
        "/api/v1/webinars/public/sala-inexistente/livekit-token",
        json={"peer_id": "peer-1", "user_name": "Naruto"},
    )
    assert res_404.status_code == 404

    _create_meet_room("sala-com-lk")
    with patch("app.services.livekit_service.settings") as mock_settings:
        mock_settings.LIVEKIT_URL = "ws://localhost:7880"
        mock_settings.LIVEKIT_API_KEY = "devkey"
        mock_settings.LIVEKIT_API_SECRET = "super_secret_livekit_key_123456"

        res = client.post(
            "/api/v1/webinars/public/sala-com-lk/livekit-token",
            json={"peer_id": "peer-naruto", "user_name": "Naruto"},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["enabled"] is True
    assert data["url"] == "ws://localhost:7880"
    assert data["room"] == "sala-com-lk"
    assert data["identity"] == "peer-naruto"

    decoded = jwt.decode(data["token"], "super_secret_livekit_key_123456", algorithms=["HS256"])
    assert decoded["iss"] == "devkey"
    assert decoded["sub"] == "peer-naruto"
    assert decoded["name"] == "Naruto"
    assert decoded["video"]["room"] == "sala-com-lk"
    assert decoded["video"]["roomJoin"] is True
