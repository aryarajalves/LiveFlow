import pytest
from unittest.mock import AsyncMock
from app.services.meeting_signaling_service import MeetingSignalingManager


@pytest.mark.asyncio
async def test_close_room_by_host_permite_super_admin_encerrar_para_todos():
    manager = MeetingSignalingManager()
    ws_host = AsyncMock()
    ws_guest = AsyncMock()

    await manager.connect("sala-teste", "peer-host", "Anfitrião", ws_host)
    await manager.connect("sala-teste", "peer-guest", "Convidado", ws_guest)

    closed = await manager.close_room_by_host("sala-teste", "peer-host")

    assert closed is True
    ws_guest.send_json.assert_any_await({
        "type": "meeting_ended_by_host",
        "host_peer_id": "peer-host",
        "host_name": "Anfitrião",
    })
    assert "sala-teste" not in manager.rooms
    assert "sala-teste" not in manager.peer_metadata


@pytest.mark.asyncio
async def test_close_room_by_host_bloqueia_participante_comum():
    manager = MeetingSignalingManager()
    ws_host = AsyncMock()
    ws_guest = AsyncMock()

    await manager.connect("sala-teste-2", "peer-host", "Anfitrião", ws_host)
    await manager.connect("sala-teste-2", "peer-guest", "Convidado", ws_guest)

    closed = await manager.close_room_by_host("sala-teste-2", "peer-guest")

    assert closed is False
    assert "sala-teste-2" in manager.rooms
    assert len(manager.rooms["sala-teste-2"]) == 2


@pytest.mark.asyncio
async def test_disconnect_super_admin_sozinho_faz_failover_para_admin():
    manager = MeetingSignalingManager()
    ws_host = AsyncMock()
    ws_admin = AsyncMock()

    await manager.connect("sala-teste-3", "peer-host", "Host", ws_host)
    await manager.connect("sala-teste-3", "peer-admin", "CoHost", ws_admin)
    manager.set_peer_admin("sala-teste-3", "peer-admin", True)

    await manager.disconnect("sala-teste-3", "peer-host")

    assert "sala-teste-3" in manager.rooms
    assert manager.is_peer_super_admin("sala-teste-3", "peer-admin") is True
    ws_admin.send_json.assert_any_await({
        "type": "super_admin_transferred",
        "new_super_admin_peer": "peer-admin",
        "previous_super_admin_peer": "peer-host",
        "new_super_admin_name": "CoHost",
        "reason": "disconnect",
    })


@pytest.mark.asyncio
async def test_permissao_compartilhar_tela_padrao_e_liberacao():
    manager = MeetingSignalingManager()
    ws_host = AsyncMock()
    ws_guest = AsyncMock()

    await manager.connect("sala-tela", "peer-host", "Host", ws_host)
    await manager.connect("sala-tela", "peer-guest", "Convidado", ws_guest)

    assert manager.peer_metadata["sala-tela"]["peer-host"]["can_share_screen"] is True
    assert manager.peer_metadata["sala-tela"]["peer-guest"]["can_share_screen"] is False
    assert manager.is_peer_moderator("sala-tela", "peer-host") is True
    assert manager.is_peer_moderator("sala-tela", "peer-guest") is False

    ok = manager.set_peer_screen_share_permission("sala-tela", "peer-guest", True)
    assert ok is True
    assert manager.peer_metadata["sala-tela"]["peer-guest"]["can_share_screen"] is True


@pytest.mark.asyncio
async def test_room_started_at_e_limpo_ao_fechar_sala():
    manager = MeetingSignalingManager()
    ws_host = AsyncMock()

    await manager.connect("sala-tempo", "peer-host", "Host", ws_host)
    started_ms = manager.get_room_started_at_ms("sala-tempo")
    assert isinstance(started_ms, int)
    assert started_ms > 0
    assert "sala-tempo" in manager.room_started_at

    await manager.disconnect("sala-tempo", "peer-host")
    assert "sala-tempo" not in manager.room_started_at


@pytest.mark.asyncio
async def test_avatar_url_persistido_no_media_state_para_novos_participantes():
    manager = MeetingSignalingManager()
    ws_host = AsyncMock()
    ws_guest = AsyncMock()

    await manager.connect("sala-avatar", "peer-host", "Host", ws_host)
    manager.update_peer_media_state("sala-avatar", "peer-host", {
        "avatar_url": "data:image/jpeg;base64,HOST_LOGO",
        "camera_on": False,
        "mic_on": True,
    })

    existing = await manager.connect("sala-avatar", "peer-guest", "ConvidadoSemLogo", ws_guest)
    assert len(existing) == 1
    assert existing[0]["avatar_url"] == "data:image/jpeg;base64,HOST_LOGO"
    assert existing[0]["camera_on"] is False
