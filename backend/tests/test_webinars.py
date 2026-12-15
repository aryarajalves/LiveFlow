"""
Testes unitários e de integração para o módulo de Webinars (Lives Simuladas / Evergreen).
Valida:
- CRUD de webinars com autenticação JWT;
- Proteção estrita contra IDOR (usuários não podem acessar/editar webinars alheios);
- Validação de unicidade de slugs;
- Geração de URLs de upload direto para o Backblaze B2 (0 armazenamento no disco do servidor);
- Relógio Mestre (Master Clock) e sincronização pública em tempo real;
- Envio de comentários no chat público.
"""
from datetime import datetime, timezone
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
from app.models.webinar import Webinar, WebinarChatMessage, WebinarOffer
from app.services.webinar_service import calculate_master_clock, generate_b2_video_upload_url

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
    # Cria Superadmin
    superadmin = User(
        email=settings.SUPERADMIN_EMAIL,
        name=settings.SUPERADMIN_NAME,
        hashed_password=get_password_hash(settings.SUPERADMIN_PASSWORD),
        role="superadmin",
        is_active=True,
    )
    # Cria Produtor 1
    producer1 = User(
        email="produtor1@hotwebinar.com",
        name="Produtor Alfa",
        hashed_password=get_password_hash("Senha@1234"),
        role="user",
        is_active=True,
    )
    # Cria Produtor 2
    producer2 = User(
        email="produtor2@hotwebinar.com",
        name="Produtor Beta",
        hashed_password=get_password_hash("Senha@1234"),
        role="user",
        is_active=True,
    )
    db.add_all([superadmin, producer1, producer2])
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.pop(get_db, None)

client = TestClient(app)

def get_auth_token(email: str, password: str = "Senha@1234") -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


# =========================================================================
# TESTES DE CRUD & SEGURANÇA (IDOR)
# =========================================================================

def test_create_webinar_with_chat_and_offer():
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {
        "title": "Webinar de Alta Conversão",
        "slug": "alta-conversao",
        "schedule_type": "just_in_time",
        "video_url": "https://cdn.hotwebinar.com/videos/live.mp4",
        "duration_seconds": 3600,
        "base_viewers": 450,
        "status": "active",
        "chat_messages": [
            {"offset_seconds": 30, "author_name": "Carlos", "message_text": "Boa noite!", "is_moderator": False},
            {"offset_seconds": 90, "author_name": "Suporte", "message_text": "Sejam bem-vindos!", "is_moderator": True},
        ],
        "offer": {
            "trigger_seconds": 1800,
            "title": "Mentoria Exclusiva",
            "description": "Apenas 10 vagas",
            "original_price": "R$ 1.997",
            "promo_price": "R$ 997",
            "button_text": "QUERO A MENTORIA",
            "checkout_url": "https://pay.hotmart.com/XYZ",
            "countdown_seconds": 600,
            "initial_spots": 10,
        },
    }
    res = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 201
    data = res.json()
    assert data["title"] == "Webinar de Alta Conversão"
    assert data["slug"] == "alta-conversao"
    assert len(data["chat_messages"]) == 2
    assert len(data["offers"]) == 1
    assert data["offers"][0]["promo_price"] == "R$ 997"


def test_create_webinar_duplicate_slug_rejected():
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {
        "title": "Primeiro Webinar",
        "slug": "mesmo-slug",
        "video_url": "https://cdn.hotwebinar.com/v1.mp4",
    }
    res1 = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})
    assert res1.status_code == 201

    # Tenta criar com o mesmo slug
    res2 = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})
    assert res2.status_code == 400
    assert "já está em uso" in res2.json()["detail"]


def test_idor_protection_between_producers():
    token_p1 = get_auth_token("produtor1@hotwebinar.com")
    token_p2 = get_auth_token("produtor2@hotwebinar.com")

    # Produtor 1 cria o webinar
    payload = {
        "title": "Webinar Secreto P1",
        "slug": "secreto-p1",
        "video_url": "https://cdn.hotwebinar.com/v.mp4",
    }
    res_create = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token_p1}"})
    webinar_id = res_create.json()["id"]

    # Produtor 2 tenta visualizar os detalhes via rota autenticada
    res_get = client.get(f"/api/v1/webinars/{webinar_id}", headers={"Authorization": f"Bearer {token_p2}"})
    assert res_get.status_code == 403
    assert "não autorizado" in res_get.json()["detail"].lower()

    # Produtor 2 tenta atualizar o webinar de Produtor 1
    res_update = client.put(f"/api/v1/webinars/{webinar_id}", json={"title": "Hacked"}, headers={"Authorization": f"Bearer {token_p2}"})
    assert res_update.status_code == 403

    # Produtor 2 tenta deletar o webinar de Produtor 1
    res_del = client.delete(f"/api/v1/webinars/{webinar_id}", headers={"Authorization": f"Bearer {token_p2}"})
    assert res_del.status_code == 403


def test_update_and_delete_webinar_by_owner():
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {
        "title": "Webinar Original",
        "slug": "original-slug",
        "video_url": "https://cdn.hotwebinar.com/orig.mp4",
        "duration_seconds": 1800,
    }
    create_res = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})
    webinar_id = create_res.json()["id"]

    # Atualiza
    update_res = client.put(
        f"/api/v1/webinars/{webinar_id}",
        json={"title": "Webinar Atualizado", "base_viewers": 600},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert update_res.status_code == 200
    assert update_res.json()["title"] == "Webinar Atualizado"
    assert update_res.json()["base_viewers"] == 600

    # Deleta
    del_res = client.delete(f"/api/v1/webinars/{webinar_id}", headers={"Authorization": f"Bearer {token}"})
    assert del_res.status_code == 204

    # Busca após deleção
    get_res = client.get(f"/api/v1/webinars/{webinar_id}", headers={"Authorization": f"Bearer {token}"})
    assert get_res.status_code == 404


# =========================================================================
# TESTES DE UPLOAD DIRETO PARA BACKBLAZE B2 (ZERO STORAGE LOCAL)
# =========================================================================

def test_presigned_upload_url_generation():
    from unittest.mock import patch
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {"filename": "minha_aula_ao_vivo.mp4", "content_type": "video/mp4"}

    # Caso 1: Sem credenciais configuradas, deve retornar 400 orientativo
    with patch("app.services.webinar_service.is_b2_configured", return_value=False):
        res_unconfigured = client.post("/api/v1/webinars/upload-url", json=payload, headers={"Authorization": f"Bearer {token}"})
        assert res_unconfigured.status_code == 400
        assert "Backblaze B2 não está configurado" in res_unconfigured.json()["detail"]

    # Caso 2: Com credenciais válidas ativas, gera URL pré-assinada
    with patch("app.services.webinar_service.is_b2_configured", return_value=True), \
         patch("app.services.webinar_service.get_s3_client") as mock_s3:
        mock_s3.return_value.generate_presigned_url.return_value = "https://s3.backblaze.com/test-upload"
        with patch("app.services.webinar_service.settings") as mock_settings:
            mock_settings.B2_BUCKET_NAME = "meu-bucket-real"
            mock_settings.BACKBLAZE_CDN_URL = "https://cdn.exemplo.com"
            res2 = client.post("/api/v1/webinars/upload-url", json=payload, headers={"Authorization": f"Bearer {token}"})
            assert res2.status_code == 200
            data = res2.json()
            assert "upload_url" in data
            assert "s3_key" in data
            assert "public_url" in data
            assert "minha_aula_ao_vivo.mp4" in data["s3_key"]


# =========================================================================
# TESTES DE SINCRONIZAÇÃO PÚBLICA & MASTER CLOCK
# =========================================================================

def test_public_sync_master_clock():
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {
        "title": "Live Master Clock",
        "slug": "live-sincronizada",
        "schedule_type": "just_in_time",
        "video_url": "https://cdn.hotwebinar.com/stream.mp4",
        "duration_seconds": 3600,
        "base_viewers": 300,
        "status": "active",
        "chat_messages": [
            {"offset_seconds": 0, "author_name": "Mod", "message_text": "Live iniciada!", "is_moderator": True},
            {"offset_seconds": 3500, "author_name": "Final", "message_text": "Quase no fim!", "is_moderator": False},
        ],
        "offer": {
            "trigger_seconds": 60,
            "title": "Oferta Relâmpago",
            "promo_price": "R$ 497",
            "checkout_url": "https://checkout.com/xyz",
        },
    }
    client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})

    # Consulta pública sem token de autorização
    res_sync = client.get("/api/v1/webinars/public/live-sincronizada/sync")
    assert res_sync.status_code == 200
    data = res_sync.json()
    assert data["slug"] == "live-sincronizada"
    assert data["total_duration"] == 3600
    assert "current_time" in data
    assert data["current_viewers"] >= 20
    assert len(data["past_messages"]) >= 1


def test_public_sync_draft_webinar_blocked():
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {
        "title": "Live em Rascunho",
        "slug": "rascunho-secreto",
        "video_url": "https://cdn.hotwebinar.com/v.mp4",
        "status": "draft",
    }
    client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})

    # Deve bloquear acesso público
    res = client.get("/api/v1/webinars/public/rascunho-secreto/sync")
    assert res.status_code == 403
    assert "não está disponível" in res.json()["detail"]


def test_submit_public_chat_message():
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {
        "title": "Live com Chat Aberto",
        "slug": "live-chat-aberto",
        "video_url": "https://cdn.hotwebinar.com/v.mp4",
        "status": "active",
    }
    client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})

    chat_payload = {
        "offset_seconds": 120,
        "author_name": "Visitante João",
        "message_text": "Muito boa essa aula!",
    }
    res = client.post("/api/v1/webinars/public/live-chat-aberto/chat", json=chat_payload)
    assert res.status_code == 201
    data = res.json()
    assert data["author_name"] == "Visitante João"
    assert data["is_moderator"] is False


def test_calculate_master_clock_fixed_time():
    webinar = Webinar(
        slug="clock-test",
        title="Clock Test",
        schedule_type="just_in_time",
        video_url="https://video.mp4",
        duration_seconds=900, # 15 min
        base_viewers=200,
        chat_messages=[],
        offers=[],
    )
    # Simula exatamente 14h05m30s UTC -> Ciclo começou às 14h00m00s (5 min e 30s passados = 330s)
    simulated_now = datetime(2026, 11, 10, 14, 5, 30, tzinfo=timezone.utc)
    result = calculate_master_clock(webinar, now_utc=simulated_now)

    assert result["current_time"] == 330.0
    assert result["is_live"] is True
    assert result["is_ended"] is False
    assert result["current_viewers"] > 180


# =========================================================================
# TESTES DE LANDING PAGE E CAPTURA DE LEADS (INSCRIÇÃO)
# =========================================================================

def test_landing_page_public_info():
    token = get_auth_token("produtor1@hotwebinar.com")
    payload = {
        "title": "Masterclass de Conversão",
        "slug": "masterclass-lp",
        "schedule_type": "just_in_time",
        "video_url": "https://cdn.hotwebinar.com/v.mp4",
        "status": "active",
        "base_viewers": 380,
    }
    client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token}"})

    res = client.get("/api/v1/webinars/public/masterclass-lp/landing")
    assert res.status_code == 200
    data = res.json()
    assert data["title"] == "Masterclass de Conversão"
    assert data["slug"] == "masterclass-lp"
    assert data["schedule_type"] == "just_in_time"
    assert "next_session_seconds" in data
    assert "Começa em" in data["next_session_formatted"]


def test_register_lead_and_list_with_idor():
    token_p1 = get_auth_token("produtor1@hotwebinar.com")
    token_p2 = get_auth_token("produtor2@hotwebinar.com")

    # Produtor 1 cria webinar
    payload = {
        "title": "Webinar com Inscrição de Leads",
        "slug": "webinar-leads",
        "video_url": "https://cdn.hotwebinar.com/v.mp4",
        "status": "active",
    }
    create_res = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token_p1}"})
    webinar_id = create_res.json()["id"]

    # Lead público se inscreve na Landing Page
    lead_payload = {
        "name": "Maria Silva",
        "phone": "(11) 98765-4321",
        "email": "maria.silva@exemplo.com",
        "utm_source": "instagram_ads",
        "utm_campaign": "lancamento_novembro",
    }
    reg_res = client.post("/api/v1/webinars/public/webinar-leads/register", json=lead_payload)
    assert reg_res.status_code == 201
    lead_data = reg_res.json()
    assert lead_data["name"] == "Maria Silva"
    assert lead_data["phone"] == "(11) 98765-4321"
    assert lead_data["email"] == "maria.silva@exemplo.com"
    assert lead_data["webinar_id"] == webinar_id

    # Produtor 1 (dono) lista os inscritos
    list_res = client.get(f"/api/v1/webinars/{webinar_id}/attendees", headers={"Authorization": f"Bearer {token_p1}"})
    assert list_res.status_code == 200
    attendees_payload = list_res.json()
    attendees = attendees_payload["items"]
    assert attendees_payload["total"] == 1
    assert len(attendees) == 1
    assert attendees[0]["name"] == "Maria Silva"

    # Produtor 2 tenta espionar os leads do Produtor 1 (Proteção IDOR)
    res_idor = client.get(f"/api/v1/webinars/{webinar_id}/attendees", headers={"Authorization": f"Bearer {token_p2}"})
    assert res_idor.status_code == 403
    assert "não autorizado" in res_idor.json()["detail"].lower()


def test_create_and_register_google_meet_webinar():
    token_p1 = get_auth_token("produtor1@hotwebinar.com")

    # Produtor 1 cria webinar do tipo Google Meet
    payload = {
        "title": "Mentoria ao Vivo no Google Meet",
        "slug": "mentoria-meet-ao-vivo",
        "transmission_type": "google_meet",
        "meet_url": "https://meet.google.com/xyz-abcd-efg",
        "status": "active",
    }
    create_res = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token_p1}"})
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["transmission_type"] == "google_meet"
    assert created["meet_url"] == "https://meet.google.com/xyz-abcd-efg"

    # Landing page pública retorna dados do Meet
    landing_res = client.get("/api/v1/webinars/public/mentoria-meet-ao-vivo/landing")
    assert landing_res.status_code == 200
    landing_data = landing_res.json()
    assert landing_data["transmission_type"] == "google_meet"
    assert landing_data["meet_url"] == "https://meet.google.com/xyz-abcd-efg"

    # Inscrição do lead retorna meet_url para redirecionamento
    lead_payload = {
        "name": "Lucas Santos",
        "phone": "+55 11 99999-8888",
        "email": "lucas@exemplo.com",
    }
    reg_res = client.post("/api/v1/webinars/public/mentoria-meet-ao-vivo/register", json=lead_payload)
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert reg_data["meet_url"] == "https://meet.google.com/xyz-abcd-efg"


def test_create_and_sync_live_meeting_webinar():
    token_p1 = get_auth_token("produtor1@hotwebinar.com")

    # Produtor cria webinar do tipo LiveFlow Meet (Opção 02: sala própria embutida sem link externo)
    payload = {
        "title": "Reunião de Fechamento ao Vivo",
        "slug": "reuniao-fechamento-liveflow",
        "transmission_type": "live_meeting",
        "status": "active",
    }
    create_res = client.post("/api/v1/webinars", json=payload, headers={"Authorization": f"Bearer {token_p1}"})
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["transmission_type"] == "live_meeting"

    # Landing page pública
    landing_res = client.get("/api/v1/webinars/public/reuniao-fechamento-liveflow/landing")
    assert landing_res.status_code == 200
    landing_data = landing_res.json()
    assert landing_data["transmission_type"] == "live_meeting"

    # Sincronização da sala ao vivo
    sync_res = client.get("/api/v1/webinars/public/reuniao-fechamento-liveflow/sync")
    assert sync_res.status_code == 200
    sync_data = sync_res.json()
    assert sync_data["transmission_type"] == "live_meeting"
    assert sync_data["is_live"] is True

    # Inscrição de lead
    reg_res = client.post("/api/v1/webinars/public/reuniao-fechamento-liveflow/register", json={
        "name": "Carlos Alencar",
        "phone": "+55 85 98888-7777",
        "email": "carlos@exemplo.com",
    })
    assert reg_res.status_code == 201


def test_live_meeting_websocket_signaling():
    """Valida a sinalização WebSocket WebRTC para múltiplos participantes na mesma sala."""
    slug = "sala-webrtc-teste"

    with client.websocket_connect(f"/api/v1/webinars/public/{slug}/ws?peer_id=peer-a&user_name=Aryaraj") as ws_a:
        # Peer A conecta e recebe a lista de peers vazia (1º usuário é Super Admin)
        data_a = ws_a.receive_json()
        assert data_a["type"] == "room_peers"
        assert len(data_a["peers"]) == 0
        assert data_a["is_super_admin"] is True

        # Peer B conecta na mesma sala (2º usuário não é Super Admin)
        with client.websocket_connect(f"/api/v1/webinars/public/{slug}/ws?peer_id=peer-b&user_name=Hokage") as ws_b:
            # Peer B recebe a lista contendo Peer A
            data_b = ws_b.receive_json()
            assert data_b["type"] == "room_peers"
            assert data_b["is_super_admin"] is False
            assert len(data_b["peers"]) == 1
            assert data_b["peers"][0]["peer_id"] == "peer-a"
            assert data_b["peers"][0]["user_name"] == "Aryaraj"
            assert data_b["peers"][0]["is_super_admin"] is True

            # Peer A recebe notificação que Peer B entrou
            joined_b = ws_a.receive_json()
            assert joined_b["type"] == "peer_joined"
            assert joined_b["peer_id"] == "peer-b"
            assert joined_b["user_name"] == "Hokage"

            # Peer B envia uma oferta SDP para Peer A
            ws_b.send_json({
                "type": "offer",
                "to_peer": "peer-a",
                "sdp": {"type": "offer", "sdp": "v=0..."},
            })

            # Peer A recebe a oferta roteada
            offer_received = ws_a.receive_json()
            assert offer_received["type"] == "offer"
            assert offer_received["from_peer"] == "peer-b"
            assert offer_received["sdp"]["sdp"] == "v=0..."

        # Quando Peer B desconecta, Peer A recebe peer_left
        left_b = ws_a.receive_json()
        assert left_b["type"] == "peer_left"
        assert left_b["peer_id"] == "peer-b"


def test_save_and_list_meeting_recordings():
    """Valida o salvamento e listagem das gravações da reunião (LiveFlow Meet / Backblaze B2)."""
    token = get_auth_token("produtor1@hotwebinar.com")
    headers = {"Authorization": f"Bearer {token}"}
    slug = "meet-rec-teste"
    create_res = client.post(
        "/api/v1/webinars",
        headers=headers,
        json={
            "title": "Reunião com Gravação",
            "slug": slug,
            "transmission_type": "live_meeting",
            "schedule_type": "instant",
            "duration_seconds": 1800,
            "base_viewers": 100,
            "status": "active",
        },
    )
    assert create_res.status_code == 201
    webinar_id = create_res.json()["id"]

    rec_res = client.post(
        f"/api/v1/webinars/public/{slug}/recordings",
        json={
            "id": "rec-test-1",
            "title": "Gravação Oficial",
            "video_url": "https://s3.us-west-004.backblazeb2.com/bucket/hotwebinar/videos/rec1.webm",
            "s3_key": "hotwebinar/videos/rec1.webm",
            "duration_seconds": 125,
            "recorded_by": "Aryaraj",
        },
    )
    assert rec_res.status_code == 201
    assert rec_res.json()["storage"] == "backblaze_b2"

    list_res = client.get(f"/api/v1/webinars/{webinar_id}/recordings", headers=headers)
    assert list_res.status_code == 200
    items = list_res.json()
    assert len(items) == 1
    assert items[0]["id"] == "rec-test-1"
    assert items[0]["s3_key"] == "hotwebinar/videos/rec1.webm"


def test_webrtc_super_admin_transfer_and_failover():
    """Valida a transferência manual de Super Admin e o failover automático caso o Super Admin caia."""
    slug = "sala-failover-superadmin"

    with client.websocket_connect(f"/api/v1/webinars/public/{slug}/ws?peer_id=peer-host&user_name=Host1") as ws_host:
        host_init = ws_host.receive_json()
        assert host_init["is_super_admin"] is True

        with client.websocket_connect(f"/api/v1/webinars/public/{slug}/ws?peer_id=peer-guest&user_name=Guest") as ws_guest:
            ws_guest.receive_json()
            ws_host.receive_json()  # peer_joined

            with client.websocket_connect(f"/api/v1/webinars/public/{slug}/ws?peer_id=peer-admin&user_name=AdminVivo") as ws_admin:
                ws_admin.receive_json()
                ws_host.receive_json()  # peer_joined
                ws_guest.receive_json()  # peer_joined

                # Host promove peer-admin a Admin da Live
                ws_host.send_json({"type": "admin_role", "target_peer": "peer-admin", "is_admin": True})
                ws_admin.receive_json()  # admin_role
                ws_guest.receive_json()  # admin_role

                # Quando o Super Admin (ws_host) desconecta/cai, o Super Admin passa para o Admin ao vivo (peer-admin)
                ws_host.close()

                msg1 = ws_admin.receive_json()
                msg2 = ws_admin.receive_json()
                events = [msg1, msg2]
                failover_evt = next(e for e in events if e["type"] == "super_admin_transferred")
                assert failover_evt["new_super_admin_peer"] == "peer-admin"
                assert failover_evt["reason"] == "disconnect"


def test_rename_meeting_recording_com_protecao_idor():
    """Valida a renomeação de gravação do Meet pelo dono e o bloqueio IDOR para outro usuário."""
    p1_headers = {"Authorization": f"Bearer {get_auth_token('produtor1@hotwebinar.com')}"}
    p2_headers = {"Authorization": f"Bearer {get_auth_token('produtor2@hotwebinar.com')}"}

    create_res = client.post(
        "/api/v1/webinars",
        json={"title": "Sala Gravações", "slug": "sala-gravacoes-rename", "transmission_type": "live_meeting"},
        headers=p1_headers,
    )
    assert create_res.status_code == 201
    webinar_id = create_res.json()["id"]

    rec_res = client.post(
        "/api/v1/webinars/public/sala-gravacoes-rename/recordings",
        json={"id": "rec-rename-1", "title": "Original", "duration_seconds": 45},
    )
    assert rec_res.status_code == 201

    # Outro produtor não pode renomear (403)
    forbidden = client.patch(
        f"/api/v1/webinars/{webinar_id}/recordings/rec-rename-1",
        json={"title": "Invasão"},
        headers=p2_headers,
    )
    assert forbidden.status_code == 403

    # Dono renomeia com sucesso
    ok_res = client.patch(
        f"/api/v1/webinars/{webinar_id}/recordings/rec-rename-1",
        json={"title": "Mentoria Parte 1"},
        headers=p1_headers,
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["title"] == "Mentoria Parte 1"


def test_delete_meeting_recording_remove_banco_e_backblaze_com_idor():
    """Valida exclusão de gravação do banco e do Backblaze B2 pelo dono, com bloqueio IDOR."""
    from unittest.mock import patch

    p1_headers = {"Authorization": f"Bearer {get_auth_token('produtor1@hotwebinar.com')}"}
    p2_headers = {"Authorization": f"Bearer {get_auth_token('produtor2@hotwebinar.com')}"}

    create_res = client.post(
        "/api/v1/webinars",
        json={"title": "Sala Delete", "slug": "sala-gravacoes-delete", "transmission_type": "live_meeting"},
        headers=p1_headers,
    )
    assert create_res.status_code == 201
    webinar_id = create_res.json()["id"]

    rec_res = client.post(
        "/api/v1/webinars/public/sala-gravacoes-delete/recordings",
        json={
            "id": "rec-del-1",
            "title": "Gravação para Excluir",
            "video_url": "https://cdn.exemplo.com/hotwebinar/videos/rec-del-1.webm",
            "s3_key": "hotwebinar/videos/rec-del-1.webm",
            "duration_seconds": 35,
        },
    )
    assert rec_res.status_code == 201

    # Outro produtor não pode excluir (403)
    forbidden = client.delete(
        f"/api/v1/webinars/{webinar_id}/recordings/rec-del-1",
        headers=p2_headers,
    )
    assert forbidden.status_code == 403

    # Dono exclui e dispara remoção no bucket Backblaze B2
    with patch("app.services.webinar_service.is_b2_configured", return_value=True), \
         patch("app.services.webinar_service.get_s3_client") as mock_s3, \
         patch("app.services.webinar_service.settings") as mock_settings:
        mock_settings.B2_BUCKET_NAME = "meu-bucket-real"
        del_res = client.delete(
            f"/api/v1/webinars/{webinar_id}/recordings/rec-del-1",
            headers=p1_headers,
        )
        assert del_res.status_code == 200
        body = del_res.json()
        assert body["status"] == "ok"
        assert body["deleted_id"] == "rec-del-1"
        assert body["b2_deleted"] is True
        assert body["s3_key"] == "hotwebinar/videos/rec-del-1.webm"
        mock_s3.return_value.delete_object.assert_called_once_with(
            Bucket="meu-bucket-real",
            Key="hotwebinar/videos/rec-del-1.webm",
        )

    # Listagem fica vazia após exclusão
    list_res = client.get(f"/api/v1/webinars/{webinar_id}/recordings", headers=p1_headers)
    assert list_res.status_code == 200
    assert list_res.json() == []


def test_dynamic_audience_curve_and_peak_fields():
    """Valida a curva realista de audiência (inicial -> pico no minuto -> platô no pitch -> queda final) e persistência na API."""
    from app.services.webinar_service import calculate_dynamic_viewers

    at_start = calculate_dynamic_viewers(0, 2700, 25, 500, 15, offer_trigger_seconds=1800)
    at_rise = calculate_dynamic_viewers(450, 2700, 25, 500, 15, offer_trigger_seconds=1800)
    at_peak = calculate_dynamic_viewers(900, 2700, 25, 500, 15, offer_trigger_seconds=1800)
    at_pitch = calculate_dynamic_viewers(1900, 2700, 25, 500, 15, offer_trigger_seconds=1800)
    at_end = calculate_dynamic_viewers(2700, 2700, 25, 500, 15, offer_trigger_seconds=1800)

    assert at_start == 25
    assert 25 < at_rise < 500
    assert at_peak == 500
    assert at_pitch >= 470
    assert at_end == 350

    headers = {"Authorization": f"Bearer {get_auth_token('produtor1@hotwebinar.com')}"}
    create_res = client.post(
        "/api/v1/webinars",
        headers=headers,
        json={
            "title": "Live Curva Realista",
            "slug": "live-curva-realista",
            "schedule_type": "instant",
            "duration_seconds": 2700,
            "base_viewers": 25,
            "peak_viewers": 600,
            "peak_minute": 18,
            "status": "active",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["base_viewers"] == 25
    assert created["peak_viewers"] == 600
    assert created["peak_minute"] == 18

    sync_res = client.get("/api/v1/webinars/public/live-curva-realista/sync")
    assert sync_res.status_code == 200
    sync = sync_res.json()
    assert sync["initial_viewers"] == 25
    assert sync["peak_viewers"] == 600
    assert sync["peak_minute"] == 18
    assert sync["current_viewers"] == 25


def test_offer_countdown_label_and_hide_when_expired():
    """Valida persistência e retorno de countdown_label e hide_when_expired na oferta."""
    headers = {"Authorization": f"Bearer {get_auth_token('produtor1@hotwebinar.com')}"}
    res = client.post(
        "/api/v1/webinars",
        headers=headers,
        json={
            "title": "Live Oferta Regressiva",
            "slug": "live-oferta-regressiva",
            "schedule_type": "instant",
            "duration_seconds": 1800,
            "base_viewers": 25,
            "status": "active",
            "offer": {
                "trigger_seconds": 0,
                "title": "Oferta Relâmpago",
                "promo_price": "R$ 297",
                "checkout_url": "https://pay.hotmart.com/relampago",
                "countdown_seconds": 600,
                "countdown_label": "Desconto acaba em",
                "hide_when_expired": True,
                "initial_spots": 10,
            },
        },
    )
    assert res.status_code == 201
    offer = res.json()["offers"][0]
    assert offer["countdown_label"] == "Desconto acaba em"
    assert offer["hide_when_expired"] is True

    sync_res = client.get("/api/v1/webinars/public/live-oferta-regressiva/sync")
    assert sync_res.status_code == 200
    active_offer = sync_res.json()["active_offer"]
    assert active_offer["countdown_label"] == "Desconto acaba em"
    assert active_offer["hide_when_expired"] is True


def test_list_attendees_groups_same_person_with_access_history():
    """Valida que múltiplos acessos da mesma pessoa (mesmo e-mail) são consolidados em 1 lead com histórico de datas."""
    headers = {"Authorization": f"Bearer {get_auth_token('produtor1@hotwebinar.com')}"}
    create_res = client.post(
        "/api/v1/webinars",
        headers=headers,
        json={
            "title": "Live Agrupamento Leads",
            "slug": "live-agrupamento-leads",
            "schedule_type": "instant",
            "duration_seconds": 1800,
            "base_viewers": 25,
            "status": "active",
        },
    )
    assert create_res.status_code == 201
    wid = create_res.json()["id"]

    # 3 acessos da mesma pessoa (mesmo e-mail, telefones variados) + 1 de outra pessoa
    for phone in ["+55 85 98814-6141", "+55 85 98814-1614", "+55 85 99988-1144"]:
        r = client.post(
            "/api/v1/webinars/public/live-agrupamento-leads/register",
            json={"name": "ARYARAJ ALVES", "phone": phone, "email": "aryarajunity@gmail.com"},
        )
        assert r.status_code == 201

    r_other = client.post(
        "/api/v1/webinars/public/live-agrupamento-leads/register",
        json={"name": "Maria Souza", "phone": "+55 11 97777-6666", "email": "maria@teste.com"},
    )
    assert r_other.status_code == 201

    list_res = client.get(f"/api/v1/webinars/{wid}/attendees?page=1&limit=10", headers=headers)
    assert list_res.status_code == 200
    data = list_res.json()
    assert data["total"] == 2
    assert len(data["items"]) == 2

    ary_item = next(item for item in data["items"] if item["email"] == "aryarajunity@gmail.com")
    assert ary_item["access_count"] == 3
    assert len(ary_item["access_history"]) == 3


def test_offer_dynamic_scarcity_fields():
    """Valida persistência e retorno de min_spots e spots_schedule na oferta."""
    headers = {"Authorization": f"Bearer {get_auth_token('produtor1@hotwebinar.com')}"}
    schedule = [
        {"id": "sm-1", "offset_seconds": 300, "spots": 10},
        {"id": "sm-2", "offset_seconds": 600, "spots": 3},
    ]
    res = client.post(
        "/api/v1/webinars",
        headers=headers,
        json={
            "title": "Live Escassez Dinâmica",
            "slug": "live-escassez-dinamica",
            "schedule_type": "instant",
            "duration_seconds": 1800,
            "base_viewers": 25,
            "status": "active",
            "offer": {
                "trigger_seconds": 0,
                "title": "Oferta Escassa",
                "promo_price": "R$ 397",
                "checkout_url": "https://pay.hotmart.com/escassa",
                "countdown_seconds": 900,
                "initial_spots": 20,
                "min_spots": 1,
                "spots_schedule": schedule,
            },
        },
    )
    assert res.status_code == 201
    offer = res.json()["offers"][0]
    assert offer["min_spots"] == 1
    assert len(offer["spots_schedule"]) == 2
    assert offer["spots_schedule"][1]["spots"] == 3

    sync_res = client.get("/api/v1/webinars/public/live-escassez-dinamica/sync")
    assert sync_res.status_code == 200
    active_offer = sync_res.json()["active_offer"]
    assert active_offer["min_spots"] == 1
    assert active_offer["spots_schedule"][0]["spots"] == 10





