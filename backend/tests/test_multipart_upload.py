"""
Testes unitários para os endpoints de Upload Multipart Paralelo no Backblaze B2.
"""
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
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
def setup_mp_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    admin = User(
        email="mp-admin@example.com",
        name="MP Admin",
        hashed_password=get_password_hash("Admin@123"),
        role="superadmin",
        is_active=True,
        active_session_id="sess-mp-admin",
    )
    db.add(admin)
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.pop(get_db, None)


client = TestClient(app)


def _auth_headers() -> dict[str, str]:
    db = TestingSessionLocal()
    u = db.query(User).first()
    db.close()
    token = create_access_token({"sub": str(u.id), "role": u.role, "session_id": u.active_session_id})
    return {"Authorization": f"Bearer {token}"}


def test_multipart_upload_requires_auth():
    res = client.post(
        "/api/v1/webinars/multipart-upload/initiate",
        json={"filename": "video.mp4", "content_type": "video/mp4", "part_count": 3},
    )
    assert res.status_code == 401


def test_multipart_upload_initiate_complete_and_abort():
    headers = _auth_headers()
    mock_s3 = MagicMock()
    mock_s3.create_multipart_upload.return_value = {"UploadId": "up-xyz-123"}
    mock_s3.generate_presigned_url.side_effect = lambda op, Params, ExpiresIn: f"https://b2.example/part-{Params['PartNumber']}"

    with patch("app.services.webinar_service.is_b2_configured", return_value=True), \
         patch("app.services.webinar_service.get_s3_client", return_value=mock_s3):
        res_init = client.post(
            "/api/v1/webinars/multipart-upload/initiate",
            json={"filename": "aula.mp4", "content_type": "video/mp4", "part_count": 3},
            headers=headers,
        )
        assert res_init.status_code == 200
        data = res_init.json()
        assert data["upload_id"] == "up-xyz-123"
        assert len(data["part_urls"]) == 3

        res_complete = client.post(
            "/api/v1/webinars/multipart-upload/complete",
            json={
                "s3_key": data["s3_key"],
                "upload_id": "up-xyz-123",
                "parts": [
                    {"part_number": 2, "etag": '"etag2"'},
                    {"part_number": 1, "etag": '"etag1"'},
                    {"part_number": 3, "etag": '"etag3"'},
                ],
            },
            headers=headers,
        )
        assert res_complete.status_code == 200
        assert res_complete.json()["status"] == "ok"
        mock_s3.complete_multipart_upload.assert_called_once()

        res_abort = client.post(
            "/api/v1/webinars/multipart-upload/abort",
            json={"s3_key": data["s3_key"], "upload_id": "up-xyz-123"},
            headers=headers,
        )
        assert res_abort.status_code == 200
        mock_s3.abort_multipart_upload.assert_called_once()
