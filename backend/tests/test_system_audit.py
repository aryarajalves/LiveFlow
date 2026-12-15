"""
Testes unitários para os endpoints e serviço de Auditoria da Plataforma (/api/v1/system-audit).
"""
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.infrastructure import SystemPeakMetric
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
def setup_audit_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    admin = User(
        email="audit-admin@liveflow.test",
        name="Audit Admin",
        hashed_password=get_password_hash("Admin@123"),
        role="superadmin",
        is_active=True,
        active_session_id="sess-audit-admin",
    )
    user = User(
        email="audit-user@liveflow.test",
        name="Audit User",
        hashed_password=get_password_hash("User@123"),
        role="user",
        is_active=True,
        active_session_id="sess-audit-user",
    )
    db.add_all([admin, user])
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.pop(get_db, None)


client = TestClient(app)


def _get_headers(role: str) -> dict[str, str]:
    db = TestingSessionLocal()
    u = db.query(User).filter(User.role == role).first()
    db.close()
    token = create_access_token({"sub": str(u.id), "role": u.role, "session_id": u.active_session_id})
    return {"Authorization": f"Bearer {token}"}


def test_run_attach_list_and_delete_system_audit():
    headers = _get_headers("superadmin")

    # 1. Executa auditoria backend
    res_run = client.post("/api/v1/system-audit/run", json={"simulate_write": True, "check_integrations": True}, headers=headers)
    assert res_run.status_code == 200
    data = res_run.json()
    audit_id = data["id"]
    assert data["total_sql_queries"] >= 1
    assert data["perf_metrics_json"]["write_simulation"]["status"] == "ok"
    integration_names = [i["name"] for i in data["perf_metrics_json"]["integrations"]]
    assert "PgBouncer (Pooler SQL)" in integration_names

    # Garante que a simulação com rollback não deixou resíduos
    db = TestingSessionLocal()
    assert db.query(SystemPeakMetric).filter(SystemPeakMetric.metric_type == "audit_probe").count() == 0
    db.close()

    # 2. Anexa relatório de UI com 1 erro
    ui_payload = {
        "total_screens": 2,
        "ok_screens": 1,
        "error_screens": 1,
        "total_buttons_tested": 12,
        "duration_ms": 450.5,
        "screens": [
            {"section": "Gerenciar Webinars", "status": "ok", "buttons_tested": 8, "duration_ms": 220.0, "errors": []},
            {"section": "Gestão de Usuário", "status": "error", "buttons_tested": 4, "duration_ms": 230.5, "errors": ["HTTP 500 em /api/v1/auth/users"]},
        ],
    }
    res_patch = client.patch(f"/api/v1/system-audit/history/{audit_id}/ui-audit", json=ui_payload, headers=headers)
    assert res_patch.status_code == 200
    patched = res_patch.json()
    assert patched["error_count"] >= 1
    assert patched["status"] == "critical"
    assert patched["perf_metrics_json"]["ui_audit"]["total_buttons_tested"] == 12

    # 3. Lista histórico paginado
    res_hist = client.get("/api/v1/system-audit/history?page=1&limit=10", headers=headers)
    assert res_hist.status_code == 200
    hist = res_hist.json()
    assert hist["total"] == 1
    assert hist["items"][0]["id"] == audit_id

    # 4. Exclui histórico
    res_del = client.delete(f"/api/v1/system-audit/history/{audit_id}", headers=headers)
    assert res_del.status_code == 200

    res_del_404 = client.delete(f"/api/v1/system-audit/history/{audit_id}", headers=headers)
    assert res_del_404.status_code == 404


def test_regular_user_cannot_access_system_audit():
    headers = _get_headers("user")
    assert client.post("/api/v1/system-audit/run", json={}, headers=headers).status_code == 403
    assert client.get("/api/v1/system-audit/history", headers=headers).status_code == 403


def test_audit_detects_openai_retention_webhooks_pixels_redirect_and_schedule_issues():
    from app.models.webinar import Webinar

    headers = _get_headers("superadmin")
    db = TestingSessionLocal()
    user = db.query(User).filter(User.role == "superadmin").first()
    db.query(Webinar).delete()
    db.add(
        Webinar(
            user_id=user.id,
            title="Webinar Config Quebrada",
            slug="webinar-config-quebrada",
            transmission_type="recorded",
            video_url="https://cdn.example.com/v.mp4",
            status="active",
            webhook_config={"enabled": True, "url": "", "events": []},
            engagement_config={
                "tracking_pixels": {"meta_pixel_id": "abc-invalido"},
                "post_webinar_redirect": {"enabled": True, "url": ""},
                "session_access_rules": {"start_hour": "08:00", "end_hour": ""},
            },
        )
    )
    db.commit()
    db.close()

    res = client.post(
        "/api/v1/system-audit/run",
        json={"check_integrations": True, "simulate_write_rollback": True},
        headers=headers,
    )
    assert res.status_code == 200
    body = res.json()

    integration_names = [i["name"] for i in body["perf_metrics_json"]["integrations"]]
    assert any("OpenAI" in name for name in integration_names)

    module_names = [m["module"] for m in body["perf_metrics_json"]["modules"]]
    assert "Retenção & Funil (SQL Agrupado)" in module_names
    assert "Inscritos Agrupados (Paginação)" in module_names

    categories = {issue["category"] for issue in body["issues_json"]}
    assert "Webhooks" in categories
    assert "Pixels & Rastreamento" in categories
    assert "Conversão" in categories
    assert "Controle de Sessão" in categories
