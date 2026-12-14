"""
Testes unitários para paginação real no banco em:
- GET /api/v1/webinars/{webinar_id}/attendees
- GET /api/v1/webinars/{webinar_id}/meet-chat
"""
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.user import User
from app.models.webinar import MeetChatMessage, Webinar, WebinarAttendee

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
def setup_pagination_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()

    admin = User(
        email="pag-admin@example.com",
        name="Pag Admin",
        hashed_password=get_password_hash("Admin@123"),
        role="superadmin",
        is_active=True,
        active_session_id="sess-pag-admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    webinar = Webinar(
        user_id=admin.id,
        title="Webinar Paginado",
        slug="webinar-paginado",
        transmission_type="meet",
        duration_seconds=3600,
    )
    db.add(webinar)
    db.commit()
    db.refresh(webinar)

    for i in range(1, 16):
        db.add(
            WebinarAttendee(
                webinar_id=webinar.id,
                name=f"Lead {i}",
                phone=f"+55119999900{i:02d}",
                email=f"lead{i}@example.com",
                session_type="instant",
            )
        )
        db.add(
            MeetChatMessage(
                webinar_id=webinar.id,
                message_uid=f"msg-{i}",
                channel="general",
                author_name=f"User {i}",
                text=f"Mensagem {i}",
                created_at_ms=1732450000000 + i * 1000,
            )
        )
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.pop(get_db, None)


client = TestClient(app)


def _auth_headers() -> dict[str, str]:
    db = TestingSessionLocal()
    admin = db.query(User).first()
    db.close()
    token = create_access_token({"sub": str(admin.id), "role": admin.role, "session_id": admin.active_session_id})
    return {"Authorization": f"Bearer {token}"}


def test_attendees_real_pagination_and_search():
    headers = _auth_headers()
    res1 = client.get("/api/v1/webinars/webinar-paginado/attendees?page=1&limit=10", headers=headers)
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["total"] == 15
    assert data1["total_pages"] == 2
    assert len(data1["items"]) == 10

    res2 = client.get("/api/v1/webinars/webinar-paginado/attendees?page=2&limit=10", headers=headers)
    assert res2.status_code == 200
    assert len(res2.json()["items"]) == 5

    res_search = client.get("/api/v1/webinars/webinar-paginado/attendees?search=Lead%2015", headers=headers)
    assert res_search.status_code == 200
    assert res_search.json()["total"] == 1
    assert res_search.json()["items"][0]["name"] == "Lead 15"


def test_meet_chat_real_pagination():
    headers = _auth_headers()
    res1 = client.get("/api/v1/webinars/webinar-paginado/meet-chat?channel=general&page=1&limit=10", headers=headers)
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["total"] == 15
    assert data1["total_pages"] == 2
    assert len(data1["items"]) == 10

    res2 = client.get("/api/v1/webinars/webinar-paginado/meet-chat?channel=general&page=2&limit=10", headers=headers)
    assert res2.status_code == 200
    assert len(res2.json()["items"]) == 5


def test_capture_public_audience_chat_message():
    headers = _auth_headers()
    res_post = client.post(
        "/api/v1/webinars/public/webinar-paginado/chat-messages",
        json={"author_name": "Lead Engajado", "author_phone": "+5511999998888", "text": "Excelente aula!"},
    )
    assert res_post.status_code == 201

    res_get = client.get("/api/v1/webinars/webinar-paginado/meet-chat?channel=general&page=1&limit=20", headers=headers)
    assert res_get.status_code == 200
    items = res_get.json()["items"]
    assert any(m["authorName"] == "Lead Engajado" and m["text"] == "Excelente aula!" for m in items)
