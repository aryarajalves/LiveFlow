"""
Smoke test dinâmico autoatualizável para todas as rotas GET sem parâmetros.
Valida:
1. 0 erros HTTP 500 autenticado como Super Admin;
2. Rotas administrativas nunca retornam HTTP 200 para usuário comum;
3. 0 pares (METHOD, path) duplicados no roteamento.
"""
from collections import Counter

from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.system_audit import SystemHealthAudit
from app.models.user import User
from app.models.webinar import Webinar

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
def setup_smoke_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    superadmin = User(
        email="smoke-admin@example.com",
        name="Smoke Admin",
        hashed_password=get_password_hash("Smoke@123"),
        role="superadmin",
        is_active=True,
        active_session_id="smoke-sess-admin",
    )
    member = User(
        email="smoke-user@example.com",
        name="Smoke User",
        hashed_password=get_password_hash("Smoke@123"),
        role="user",
        is_active=True,
        active_session_id="smoke-sess-user",
    )
    db.add_all([superadmin, member])
    db.commit()
    db.refresh(superadmin)
    db.refresh(member)

    webinar = Webinar(
        user_id=superadmin.id,
        title="Webinar Smoke",
        slug="webinar-smoke",
        transmission_type="recorded",
        video_url="https://cdn.example.com/video.mp4",
        duration_seconds=600,
    )
    audit = SystemHealthAudit(trigger_type="manual", status="ok", triggered_by_user_id=superadmin.id)
    db.add_all([webinar, audit])
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.pop(get_db, None)


client = TestClient(app)


def _auth_header(role: str, session_id: str, user_id: int) -> dict[str, str]:
    token = create_access_token({"sub": str(user_id), "role": role, "session_id": session_id})
    return {"Authorization": f"Bearer {token}"}


def _discover_static_get_paths() -> list[str]:
    schema = app.openapi()
    paths = []
    for path, methods in schema.get("paths", {}).items():
        if "get" not in methods:
            continue
        if "{" in path or "}" in path:
            continue
        if any(skip in path for skip in ("/docs", "/redoc", "/openapi.json", "/test-", "/stream")):
            continue
        paths.append(path)
    return sorted(paths)


def test_no_duplicate_routes():
    pairs = []
    for route in app.routes:
        if isinstance(route, APIRoute):
            for method in route.methods or []:
                if method in {"HEAD", "OPTIONS"}:
                    continue
                pairs.append((method, route.path))
    duplicates = [pair for pair, count in Counter(pairs).items() if count > 1]
    assert not duplicates, f"Rotas duplicadas detectadas: {duplicates}"


def test_smoke_all_static_get_routes_no_500_for_superadmin():
    db = TestingSessionLocal()
    admin = db.query(User).filter(User.role == "superadmin").first()
    db.close()
    headers = _auth_header("superadmin", "smoke-sess-admin", admin.id)

    for path in _discover_static_get_paths():
        res = client.get(path, headers=headers)
        assert res.status_code < 500, f"Rota {path} retornou HTTP {res.status_code}: {res.text}"


def test_smoke_admin_routes_blocked_for_regular_user():
    db = TestingSessionLocal()
    member = db.query(User).filter(User.role == "user").first()
    db.close()
    headers = _auth_header("user", "smoke-sess-user", member.id)

    admin_prefixes = (
        f"{settings.API_V1_STR}/system-audit",
        f"{settings.API_V1_STR}/infrastructure",
        f"{settings.API_V1_STR}/logs",
        f"{settings.API_V1_STR}/backups",
        f"{settings.API_V1_STR}/auth/users",
    )
    for path in _discover_static_get_paths():
        if path.startswith(admin_prefixes):
            res = client.get(path, headers=headers)
            assert res.status_code != 200, f"Rota administrativa {path} retornou 200 para usuário comum!"
