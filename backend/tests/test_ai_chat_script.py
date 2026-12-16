"""
Testes unitários para transcrição de vídeo por IA e geração de roteiro de chat.
"""
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.user import User
from app.models.webinar import Webinar
from app.services.ai_chat_script_service import validate_public_video_url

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
def setup_ai_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    admin = User(
        email="ai-admin@example.com",
        name="AI Admin",
        hashed_password=get_password_hash("Admin@123"),
        role="superadmin",
        is_active=True,
        active_session_id="sess-ai-admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    webinar = Webinar(
        user_id=admin.id,
        title="Webinar IA",
        slug="webinar-ia",
        transmission_type="recorded",
        video_url="https://cdn.example.com/aula.mp4",
        duration_seconds=1800,
    )
    db.add(webinar)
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


def test_validate_public_video_url_blocks_ssrf():
    with pytest.raises(ValueError):
        validate_public_video_url("http://127.0.0.1/video.mp4")
    with pytest.raises(ValueError):
        validate_public_video_url("http://169.254.169.254/latest/meta-data")
    with pytest.raises(ValueError):
        validate_public_video_url("file:///etc/passwd")


def test_ai_endpoints_require_auth():
    assert client.post("/api/v1/webinars/ai/transcribe", json={"video_url": "https://cdn.example.com/v.mp4"}).status_code == 401
    assert client.post("/api/v1/webinars/ai/generate-chat-script", json={"message_count": 10}).status_code == 401


def test_transcribe_saves_in_db_and_generates_chat_script():
    headers = _auth_headers()
    db = TestingSessionLocal()
    webinar_id = db.query(Webinar).first().id
    db.close()

    fake_segments = [
        {"start": 5, "end": 12, "text": "Olá pessoal, digitem 111 se estão ouvindo bem."},
        {"start": 45, "end": 55, "text": "Hoje vou mostrar os 7 erros técnicos."},
    ]
    with patch("app.api.v1.endpoints.webinars_ai.transcribe_video_from_url", return_value=fake_segments):
        res_tr = client.post(
            "/api/v1/webinars/ai/transcribe",
            json={"video_url": "https://cdn.example.com/aula.mp4", "webinar_id": webinar_id},
            headers=headers,
        )
    assert res_tr.status_code == 200
    assert res_tr.json()["total_segments"] == 2

    fake_msgs = [
        {"id": "ai-1", "offset": 8, "offsetSeconds": 8, "author": "Lucas", "text": "111 ouvindo perfeitamente!", "isModerator": False},
    ]
    with patch("app.api.v1.endpoints.webinars_ai.generate_chat_script_from_transcript", return_value=fake_msgs):
        res_gen = client.post(
            "/api/v1/webinars/ai/generate-chat-script",
            json={"webinar_id": webinar_id, "message_count": 20, "reference_names": "Lucas, Camila"},
            headers=headers,
        )
    assert res_gen.status_code == 200
    assert res_gen.json()["messages"][0]["author"] == "Lucas"


def test_normalize_script_offsets_spreads_clustered_messages():
    from app.services.ai_chat_script_service import _normalize_script_offsets

    clustered = [
        {"id": f"ai-{i}", "offset": 0, "offsetSeconds": 0, "author": f"Pessoa {i}", "text": f"Msg {i}", "isModerator": False}
        for i in range(10)
    ]
    normalized = _normalize_script_offsets(clustered, total_duration_seconds=600)
    offsets = [m["offset"] for m in normalized]

    assert len(set(offsets)) == len(offsets)
    assert max(offsets) > 300
    assert sum(1 for o in offsets if o <= 15) <= 2


def test_generate_chat_script_completes_missing_count():
    import json
    from types import SimpleNamespace
    from unittest.mock import MagicMock
    from app.services.ai_chat_script_service import generate_chat_script_from_transcript

    first_batch = {
        "messages": [
            {"offset_seconds": 10 + i * 30, "author": f"Pessoa {i}", "text": f"Comentário {i}", "is_moderator": False}
            for i in range(4)
        ]
    }
    second_batch = {
        "messages": [
            {"offset_seconds": 200 + i * 40, "author": f"Extra {i}", "text": f"Comentário extra {i}", "is_moderator": False}
            for i in range(6)
        ]
    }

    fake_client = SimpleNamespace(
        chat=SimpleNamespace(
            completions=SimpleNamespace(
                create=MagicMock(
                    side_effect=[
                        SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(first_batch)))]),
                        SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(second_batch)))]),
                    ]
                )
            )
        )
    )

    transcript = [{"start": 0, "end": 600, "text": "Conteúdo completo da aula."}]
    with patch("app.services.ai_chat_script_service._get_openai_client", return_value=fake_client):
        result = generate_chat_script_from_transcript(transcript=transcript, message_count=10)

    assert len(result) == 10
    assert fake_client.chat.completions.create.call_count == 2


def test_build_gender_instruction_supports_only_and_percentage():
    from app.services.ai_chat_script_service import _build_gender_instruction

    only_women = _build_gender_instruction(100, 50)
    only_men = _build_gender_instruction(0, 50)
    mixed = _build_gender_instruction(80, 50)

    assert "100%" in only_women and "MULHERES" in only_women
    assert "100%" in only_men and "HOMENS" in only_men
    assert "80%" in mixed and "20%" in mixed

    headers = _auth_headers()
    with patch("app.api.v1.endpoints.webinars_ai.generate_chat_script_from_transcript", return_value=[]) as mock_gen:
        res = client.post(
            "/api/v1/webinars/ai/generate-chat-script",
            json={
                "transcript": [{"start": 0, "end": 10, "text": "Olá!"}],
                "message_count": 20,
                "female_percentage": 80,
                "presenter_name": "Aryaraj",
                "admin_names": "Equipe de Suporte, Marcos",
            },
            headers=headers,
        )
    assert res.status_code == 200
    assert mock_gen.call_args.kwargs["female_percentage"] == 80
    assert mock_gen.call_args.kwargs["presenter_name"] == "Aryaraj"
    assert mock_gen.call_args.kwargs["admin_names"] == "Equipe de Suporte, Marcos"


def test_build_audience_countries_instruction_and_endpoint_support():
    from app.services.ai_chat_script_service import _build_audience_countries_instruction

    instruction = _build_audience_countries_instruction(
        [
            {"country": "Brasil", "percentage": 60, "language": "Português (BR)"},
            {"country": "Portugal", "percentage": 25, "language": "Português (PT)"},
            {"country": "Estados Unidos", "percentage": 15, "language": "Inglês"},
        ],
        target_count=40,
    )
    assert "Brasil: 60%" in instruction
    assert "Português (BR)" in instruction
    assert "Portugal: 25%" in instruction
    assert "Português (PT)" in instruction
    assert "Estados Unidos: 15%" in instruction
    assert "Inglês" in instruction

    headers = _auth_headers()
    with patch(
        "app.api.v1.endpoints.webinars_ai.generate_chat_script_from_transcript",
        return_value=[{"id": "ai-1", "offset": 10, "author": "João", "text": "Olá de Lisboa!", "isModerator": False}],
    ) as mock_gen:
        res = client.post(
            "/api/v1/webinars/ai/generate-chat-script",
            json={
                "transcript": [{"start": 0, "end": 30, "text": "Bem-vindos!"}],
                "message_count": 20,
                "audience_countries": [
                    {"country": "Brasil", "percentage": 70, "language": "Português (BR)"},
                    {"country": "Estados Unidos", "percentage": 30, "language": "Português (BR)"},
                ],
            },
            headers=headers,
        )
    assert res.status_code == 200
    assert len(mock_gen.call_args.kwargs["audience_countries"]) == 2
    assert mock_gen.call_args.kwargs["audience_countries"][1]["country"] == "Estados Unidos"
    assert mock_gen.call_args.kwargs["audience_countries"][1]["percentage"] == 30
    assert mock_gen.call_args.kwargs["include_replies"] is True


def test_build_replies_instruction_distingue_adm_produto_e_usuario_social():
    from app.services.ai_chat_script_service import _build_replies_instruction

    assert _build_replies_instruction(False, "Suporte") == ""
    instr = _build_replies_instruction(True, "Marcos (Admin)")
    assert "ADMINISTRADOR/MODERADOR (Marcos (Admin))" in instr
    assert "DÚVIDAS SOBRE O PRODUTO" in instr
    assert "OUTRO USUÁRIO COMUM" in instr
    assert "agradecimentos" in instr


def test_generate_retention_pins_endpoint_and_service():
    import json
    from types import SimpleNamespace
    from unittest.mock import MagicMock

    # 1. Exige autenticação
    res_unauth = client.post("/api/v1/webinars/ai/generate-retention-pins", json={"max_pins": 5})
    assert res_unauth.status_code == 401

    headers = _auth_headers()

    # 2. Sem transcrição retorna 400
    res_no_tx = client.post("/api/v1/webinars/ai/generate-retention-pins", json={"max_pins": 5}, headers=headers)
    assert res_no_tx.status_code == 400

    # 3. Com transcrição gera pinos ordenados e sem duplicar offset
    fake_pins_payload = {
        "pins": [
            {"label": "Oferta Principal", "offset_seconds": 420},
            {"label": "Abertura", "offset_seconds": 0},
            {"label": "Oferta Duplicada", "offset_seconds": 420},
            {"label": "Conteúdo Chave", "offset_seconds": 180},
        ]
    }
    fake_client = SimpleNamespace(
        chat=SimpleNamespace(
            completions=SimpleNamespace(
                create=MagicMock(
                    return_value=SimpleNamespace(
                        choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(fake_pins_payload)))]
                    )
                )
            )
        )
    )

    with patch("app.services.ai_chat_script_service._get_openai_client", return_value=fake_client):
        res_ok = client.post(
            "/api/v1/webinars/ai/generate-retention-pins",
            json={
                "transcript": [
                    {"start": 0, "end": 60, "text": "Boas vindas"},
                    {"start": 180, "end": 300, "text": "Conteúdo principal"},
                    {"start": 420, "end": 600, "text": "Hora da oferta"},
                ],
                "max_pins": 6,
            },
            headers=headers,
        )

    assert res_ok.status_code == 200
    pins = res_ok.json()["pins"]
    assert len(pins) == 3
    assert [p["offset_seconds"] for p in pins] == [0, 180, 420]
    assert pins[0]["label"] == "Abertura"
    assert pins[2]["label"] == "Oferta Principal"


def test_generate_reaction_bursts_endpoint_and_service():
    import json
    from types import SimpleNamespace
    from unittest.mock import MagicMock

    res_unauth = client.post("/api/v1/webinars/ai/generate-reaction-bursts", json={"max_bursts": 3})
    assert res_unauth.status_code == 401

    headers = _auth_headers()
    res_no_tx = client.post("/api/v1/webinars/ai/generate-reaction-bursts", json={"max_bursts": 3}, headers=headers)
    assert res_no_tx.status_code == 400

    fake_payload = {
        "bursts": [
            {"offset_seconds": 300, "emoji": "🔥", "intensity": "high", "duration_seconds": 6, "label": "Oferta"},
            {"offset_seconds": 90, "emoji": "👏", "intensity": "medium", "duration_seconds": 5, "label": "Insight"},
        ]
    }
    fake_client = SimpleNamespace(
        chat=SimpleNamespace(
            completions=SimpleNamespace(
                create=MagicMock(
                    return_value=SimpleNamespace(
                        choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(fake_payload)))]
                    )
                )
            )
        )
    )

    with patch("app.services.ai_chat_script_service._get_openai_client", return_value=fake_client):
        res_ok = client.post(
            "/api/v1/webinars/ai/generate-reaction-bursts",
            json={
                "transcript": [
                    {"start": 0, "end": 100, "text": "Insight forte"},
                    {"start": 250, "end": 350, "text": "Abertura da oferta"},
                ],
                "max_bursts": 5,
            },
            headers=headers,
        )

    assert res_ok.status_code == 200
    bursts = res_ok.json()["bursts"]
    assert len(bursts) == 2
    assert [b["offset_seconds"] for b in bursts] == [90, 300]
    assert bursts[0]["emoji"] == "👏"
    assert bursts[1]["emoji"] == "🔥"
