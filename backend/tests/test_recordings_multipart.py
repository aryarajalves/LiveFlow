"""Testes unitários para o upload Multipart S3 (Backblaze B2) de gravações do LiveFlow Meet."""
import os
import sys
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.database import Base, get_db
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


def _create_webinar(slug: str = "call-multipart-test"):
    db = TestingSessionLocal()
    db.query(Webinar).delete()
    db.query(User).delete()
    user = User(
        name="Host Multipart",
        email="host-mp@hotwebinar.com",
        hashed_password="x",
        role="admin",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    webinar = Webinar(
        user_id=user.id,
        title="Call Multipart",
        slug=slug,
        transmission_type="live_meeting",
        duration_seconds=3600,
        base_viewers=10,
        status="active",
    )
    db.add(webinar)
    db.commit()
    db.close()
    return slug


def test_multipart_initiate_sem_b2_retorna_b2_configured_false():
    slug = _create_webinar("call-mp-off")
    with patch("app.api.v1.endpoints.webinars_recordings_ws.is_b2_configured", return_value=False):
        res = client.post(
            f"/api/v1/webinars/public/{slug}/recording-multipart/initiate",
            json={"filename": "live.webm", "content_type": "video/webm"},
        )
    assert res.status_code == 200
    assert res.json()["b2_configured"] is False


def test_multipart_fluxo_completo_initiate_part_urls_complete_e_abort():
    slug = _create_webinar("call-mp-on")
    fake_s3 = MagicMock()
    fake_s3.create_multipart_upload.return_value = {"UploadId": "up-id-123456"}
    fake_s3.generate_presigned_url.side_effect = (
        lambda op, Params, ExpiresIn: f"https://b2.example.com/part-{Params['PartNumber']}"
    )

    with (
        patch("app.api.v1.endpoints.webinars_recordings_ws.is_b2_configured", return_value=True),
        patch("app.services.s3_multipart_service.is_b2_configured", return_value=True),
        patch("app.services.s3_multipart_service.get_s3_client", return_value=fake_s3),
        patch("app.services.s3_multipart_service.settings.B2_BUCKET_NAME", "meu-bucket"),
    ):
        # 1. Initiate
        r_init = client.post(
            f"/api/v1/webinars/public/{slug}/recording-multipart/initiate",
            json={"filename": "live-longa.webm", "content_type": "video/webm"},
        )
        assert r_init.status_code == 200
        init_data = r_init.json()
        assert init_data["b2_configured"] is True
        assert init_data["upload_id"] == "up-id-123456"
        s3_key = init_data["s3_key"]

        # 2. Part URLs
        r_urls = client.post(
            f"/api/v1/webinars/public/{slug}/recording-multipart/part-urls",
            json={"s3_key": s3_key, "upload_id": "up-id-123456", "part_numbers": [1, 2]},
        )
        assert r_urls.status_code == 200
        parts_out = r_urls.json()["parts"]
        assert len(parts_out) == 2
        assert parts_out[0]["upload_url"].endswith("/part-1")
        assert parts_out[1]["upload_url"].endswith("/part-2")

        # 3. Bloqueia path traversal / chave fora da pasta de vídeos
        r_bad = client.post(
            f"/api/v1/webinars/public/{slug}/recording-multipart/part-urls",
            json={"s3_key": "outra-pasta/../segredo.webm", "upload_id": "up-id-123456", "part_numbers": [1]},
        )
        assert r_bad.status_code == 400

        # 4. Complete (mesmo fora de ordem, deve ordenar por PartNumber)
        r_comp = client.post(
            f"/api/v1/webinars/public/{slug}/recording-multipart/complete",
            json={
                "s3_key": s3_key,
                "upload_id": "up-id-123456",
                "parts": [
                    {"part_number": 2, "etag": '"etag-2"'},
                    {"part_number": 1, "etag": '"etag-1"'},
                ],
            },
        )
        assert r_comp.status_code == 200
        assert r_comp.json()["parts_count"] == 2
        call_kwargs = fake_s3.complete_multipart_upload.call_args.kwargs
        assert call_kwargs["MultipartUpload"]["Parts"] == [
            {"PartNumber": 1, "ETag": '"etag-1"'},
            {"PartNumber": 2, "ETag": '"etag-2"'},
        ]

        # 5. Abort
        r_abort = client.post(
            f"/api/v1/webinars/public/{slug}/recording-multipart/abort",
            json={"s3_key": s3_key, "upload_id": "up-id-123456"},
        )
        assert r_abort.status_code == 200
        assert r_abort.json()["status"] == "aborted"
        fake_s3.abort_multipart_upload.assert_called_once()
