"""
Testes unitários e de regressão para garantir que o endpoint WebSocket do LiveFlow Meet
não retenha conexões do pool de banco de dados nem cause exaustão de QueuePool.
"""
from contextlib import ExitStack, asynccontextmanager, contextmanager
import threading
import time
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool, QueuePool

from app.main import app
from app.core.database import Base, get_db
from app.core.security import get_password_hash
from app.models.user import User
from app.models.webinar import Webinar, WebinarAttendee, MeetChatMessage


def _seed_webinar_and_attendee(session_factory, slug: str = "sala-pool-teste"):
    """Cria produtor, webinar e inscrito de teste em banco isolado."""
    db = session_factory()
    try:
        user = User(
            email="pool-host@hotwebinar.com",
            name="Host Pool",
            hashed_password=get_password_hash("Senha@1234"),
            role="superadmin",
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

        webinar = Webinar(
            user_id=user.id,
            title="Sala Teste Pool",
            slug=slug,
            transmission_type="live_meeting",
            status="active",
        )
        db.add(webinar)
        db.commit()
        db.refresh(webinar)

        attendee = WebinarAttendee(
            webinar_id=webinar.id,
            name="Lead Convidado",
            phone="+5585988887777",
            email="lead@teste.com",
        )
        db.add(attendee)
        db.commit()
        db.refresh(attendee)
        return webinar.id, attendee.id
    finally:
        db.close()


def _build_instrumented_db():
    """Cria engine SQLite in-memory com contador thread-safe de sessões abertas/fechadas."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    lock = threading.Lock()
    stats = {"active_sessions": 0, "total_opened": 0, "total_closed": 0}

    def override_get_db():
        db = TestingSessionLocal()
        with lock:
            stats["active_sessions"] += 1
            stats["total_opened"] += 1
        try:
            yield db
        finally:
            db.close()
            with lock:
                stats["active_sessions"] -= 1
                stats["total_closed"] += 1

    return engine, TestingSessionLocal, override_get_db, stats


@contextmanager
def _shared_loop_test_client():
    """Abre TestClient em contexto (event loop único compartilhado entre WebSockets) sem disparar lifespan real."""
    @asynccontextmanager
    async def _noop_lifespan(_app):
        yield

    original_lifespan = app.router.lifespan_context
    app.router.lifespan_context = _noop_lifespan
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.router.lifespan_context = original_lifespan


def test_websocket_nao_retem_sessoes_db_com_multiplas_conexoes_abertas():
    """Garante 0 sessões ativas presas mesmo com 5 WebSockets simultâneos na mesma sala."""
    engine, SessionFactory, override_get_db, stats = _build_instrumented_db()
    slug = "sala-sem-vazamento"
    _seed_webinar_and_attendee(SessionFactory, slug=slug)

    app.dependency_overrides[get_db] = override_get_db
    try:
        with _shared_loop_test_client() as client:
            with ExitStack() as stack:
                sockets = []
                for idx in range(5):
                    ws = stack.enter_context(
                        client.websocket_connect(
                            f"/api/v1/webinars/public/{slug}/ws?peer_id=peer-{idx}&user_name=User{idx}"
                        )
                    )
                    init_msg = ws.receive_json()
                    assert init_msg["type"] == "room_peers"
                    sockets.append(ws)
                    # Mesmo enquanto os sockets permanecem abertos, nenhuma sessão DB fica retida
                    assert stats["active_sessions"] == 0
                    assert stats["total_opened"] == stats["total_closed"]

                assert stats["total_opened"] > 0
                assert stats["active_sessions"] == 0
    finally:
        app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=engine)


def test_websocket_chat_promocao_reacao_e_telefone_liberam_sessao_imediatamente():
    """Valida persistência de chat/admin/reações, resolução de telefone por lead_id e liberação imediata da sessão."""
    engine, SessionFactory, override_get_db, stats = _build_instrumented_db()
    slug = "sala-chat-sessao-curta"
    webinar_id, attendee_id = _seed_webinar_and_attendee(SessionFactory, slug=slug)

    app.dependency_overrides[get_db] = override_get_db
    try:
        with _shared_loop_test_client() as client:
            with client.websocket_connect(
                f"/api/v1/webinars/public/{slug}/ws?peer_id=host-1&user_name=Host"
            ) as ws_host:
                host_init = ws_host.receive_json()
                assert host_init["is_super_admin"] is True
                assert stats["active_sessions"] == 0

                opened_before_admin_msg = stats["total_opened"]
                # Host envia mensagem no Chat Admins antes do segundo participante entrar
                ws_host.send_json({
                    "type": "admin_chat_message",
                    "id": "adm-1",
                    "user_name": "Host",
                    "text": "Mensagem secreta de admin",
                    "timestamp": 1732500001000,
                })
                deadline = time.monotonic() + 2.0
                while stats["total_opened"] == opened_before_admin_msg and time.monotonic() < deadline:
                    time.sleep(0.01)
                assert stats["total_opened"] > opened_before_admin_msg
                assert stats["active_sessions"] == 0

                with client.websocket_connect(
                    f"/api/v1/webinars/public/{slug}/ws?peer_id=guest-1&user_name=Convidado&lead_id={attendee_id}"
                ) as ws_guest:
                    guest_init = ws_guest.receive_json()
                    assert guest_init["type"] == "room_peers"
                    assert guest_init["phone"] == "+5585988887777"
                    assert guest_init["admin_chat_history"] == []
                    assert stats["active_sessions"] == 0

                    ws_host.receive_json()  # peer_joined

                    # Convidado envia mensagem pública e reação
                    ws_guest.send_json({
                        "type": "chat_message",
                        "id": "msg-pub-1",
                        "user_name": "Convidado",
                        "text": "Olá a todos!",
                        "timestamp": 1732500002000,
                    })
                    chat_evt = ws_host.receive_json()
                    assert chat_evt["type"] == "chat_message"
                    assert stats["active_sessions"] == 0

                    ws_host.send_json({
                        "type": "chat_reaction",
                        "message_id": "msg-pub-1",
                        "emoji": "🔥",
                        "from_peer": "host-1",
                    })
                    react_evt = ws_guest.receive_json()
                    assert react_evt["type"] == "chat_reaction"
                    assert stats["active_sessions"] == 0

                    # Host promove convidado a Admin e ele recebe o histórico de admin sincronizado
                    ws_host.send_json({
                        "type": "admin_role",
                        "target_peer": "guest-1",
                        "is_admin": True,
                    })
                    role_evt = ws_guest.receive_json()
                    sync_evt = ws_guest.receive_json()
                    assert role_evt["type"] == "admin_role"
                    assert sync_evt["type"] == "admin_chat_history_sync"
                    assert len(sync_evt["messages"]) == 1
                    assert sync_evt["messages"][0]["text"] == "Mensagem secreta de admin"
                    assert stats["active_sessions"] == 0

        # Confirma persistência real no banco
        check_db = SessionFactory()
        try:
            saved = (
                check_db.query(MeetChatMessage)
                .filter(MeetChatMessage.webinar_id == webinar_id)
                .order_by(MeetChatMessage.created_at_ms.asc())
                .all()
            )
            assert len(saved) == 2
            assert saved[0].channel == "admin"
            assert saved[1].channel == "general"
            assert saved[1].reactions == {"🔥": ["host-1"]}
        finally:
            check_db.close()

        assert stats["total_opened"] == stats["total_closed"]
    finally:
        app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=engine)


def test_websocket_nao_estoura_queue_pool_com_limite_1_conexao(tmp_path):
    """
    Teste de regressão de exaustão de pool:
    Com QueuePool(pool_size=1, max_overflow=0, pool_timeout=1), antes este cenário
    dava TimeoutError na 2ª conexão simultânea. Agora 5 WebSockets simultâneos funcionam sem erro.
    """
    db_file = tmp_path / "queue_pool_regression.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False, "timeout": 10},
        poolclass=QueuePool,
        pool_size=1,
        max_overflow=0,
        pool_timeout=1,
    )
    PooledSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    slug = "sala-queuepool-1"
    _seed_webinar_and_attendee(PooledSessionLocal, slug=slug)

    def override_pooled_get_db():
        db = PooledSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_pooled_get_db
    try:
        with _shared_loop_test_client() as client:
            with ExitStack() as stack:
                sockets = []
                for idx in range(5):
                    ws = stack.enter_context(
                        client.websocket_connect(
                            f"/api/v1/webinars/public/{slug}/ws?peer_id=pool-peer-{idx}&user_name=Peer{idx}"
                        )
                    )
                    msg = ws.receive_json()
                    assert msg["type"] == "room_peers"
                    sockets.append(ws)

                # Envia uma mensagem no chat enquanto todos os 5 continuam conectados no mesmo pool de 1 conexão
                sockets[0].send_json({
                    "type": "chat_message",
                    "id": "pool-msg-1",
                    "user_name": "Peer0",
                    "text": "Pool único funcionando para 5 peers!",
                    "timestamp": 1732500005000,
                })
                # Drena broadcasts do último peer para confirmar entrega sem timeout de pool
                received_types = []
                for _ in range(1):
                    evt = sockets[1].receive_json()
                    received_types.append(evt["type"])
                assert len(received_types) == 1
    finally:
        app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
