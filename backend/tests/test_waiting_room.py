"""Testes unitários para a Sala de Espera (Waiting Room) do LiveFlow Meet."""
import os
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.services.meeting_signaling_service import MeetingSignalingManager


class FakeWebSocket:
    def __init__(self):
        self.accepted = False
        self.closed = False
        self.sent = []

    async def accept(self):
        self.accepted = True

    async def send_json(self, data):
        self.sent.append(data)

    async def close(self, code=1000):
        self.closed = True


@pytest.mark.asyncio
async def test_sala_de_espera_retém_participante_e_admite_pelo_moderador():
    mgr = MeetingSignalingManager()
    slug = "call-espera-1"
    mgr.init_waiting_room(slug, True)
    assert mgr.is_waiting_room_enabled(slug) is True

    # 1. Host (Super Admin) entra direto
    ws_host = FakeWebSocket()
    await mgr.connect(slug, "host-1", "Aryaraj", ws_host, phone="+5585999999999")
    assert mgr.is_peer_moderator(slug, "host-1") is True

    # 2. Participante comum cai na sala de espera
    ws_guest = FakeWebSocket()
    await mgr.enqueue_waiting_peer(slug, "guest-1", "Maria", ws_guest, phone="+5511999990000")
    assert mgr.is_peer_waiting(slug, "guest-1") is True
    assert "guest-1" not in mgr.rooms[slug]
    assert any(m["type"] == "waiting_room_pending" for m in ws_guest.sent)
    assert any(m["type"] == "waiting_peer_joined" and m["peer"]["peer_id"] == "guest-1" for m in ws_host.sent)

    # 3. Host admite Maria
    admitted = await mgr.admit_waiting_peer(slug, "guest-1", "host-1", general_history=[])
    assert admitted is True
    assert mgr.is_peer_waiting(slug, "guest-1") is False
    assert "guest-1" in mgr.rooms[slug]
    assert any(m["type"] == "room_peers" and m.get("admitted_from_waiting_room") is True for m in ws_guest.sent)
    assert any(m["type"] == "peer_joined" and m["peer_id"] == "guest-1" for m in ws_host.sent)
    assert any(m["type"] == "waiting_peer_removed" and m["reason"] == "admitted" for m in ws_host.sent)


@pytest.mark.asyncio
async def test_sala_de_espera_recusa_participante_e_alterna_modo_ao_vivo():
    mgr = MeetingSignalingManager()
    slug = "call-espera-2"
    mgr.init_waiting_room(slug, True)

    ws_host = FakeWebSocket()
    await mgr.connect(slug, "host-1", "Aryaraj", ws_host)

    ws_guest = FakeWebSocket()
    await mgr.enqueue_waiting_peer(slug, "guest-2", "Carlos", ws_guest)

    # Host recusa entrada de Carlos
    rejected = await mgr.reject_waiting_peer(slug, "guest-2", "host-1")
    assert rejected is True
    assert ws_guest.closed is True
    assert any(m["type"] == "waiting_room_rejected" for m in ws_guest.sent)
    assert any(m["type"] == "waiting_peer_removed" and m["reason"] == "rejected" for m in ws_host.sent)

    # Host desativa Sala de Espera ao vivo
    toggled = await mgr.set_waiting_room_enabled(slug, "host-1", False)
    assert toggled is True
    assert mgr.is_waiting_room_enabled(slug) is False
    assert any(m["type"] == "waiting_room_toggled" and m["enabled"] is False for m in ws_host.sent)
