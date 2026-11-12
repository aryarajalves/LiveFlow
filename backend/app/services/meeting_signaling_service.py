"""
Serviço de Sinalização WebRTC para Reuniões ao Vivo (LiveFlow Meet).
Gerencia conexões WebSocket, roteamento de ofertas/respostas SDP e candidatos ICE
entre múltiplos participantes na mesma sala.
"""
from typing import Dict, Any, List
from fastapi import WebSocket
from app.core.logger import logger


class MeetingSignalingManager:
    def __init__(self):
        # slug -> {peer_id: WebSocket}
        self.rooms: Dict[str, Dict[str, WebSocket]] = {}
        # slug -> {peer_id: metadata}
        self.peer_metadata: Dict[str, Dict[str, Dict[str, Any]]] = {}

    async def connect(self, slug: str, peer_id: str, user_name: str, websocket: WebSocket) -> List[Dict[str, Any]]:
        """Aceita a conexão WebSocket e notifica os participantes já presentes."""
        await websocket.accept()

        if slug not in self.rooms:
            self.rooms[slug] = {}
            self.peer_metadata[slug] = {}

        # Lista de participantes já existentes antes deste entrar
        existing_peers = [
            {"peer_id": pid, "user_name": meta.get("user_name", "Participante")}
            for pid, meta in self.peer_metadata[slug].items()
            if pid != peer_id
        ]

        # Registra novo participante
        self.rooms[slug][peer_id] = websocket
        self.peer_metadata[slug][peer_id] = {
            "user_name": user_name,
        }

        logger.info(f"[WebRTC Meet] Peer '{user_name}' ({peer_id}) conectou na sala '{slug}'. Total: {len(self.rooms[slug])}")

        # Notifica os outros participantes que alguém novo entrou
        await self.broadcast(
            slug,
            exclude_peer_id=peer_id,
            message={
                "type": "peer_joined",
                "peer_id": peer_id,
                "user_name": user_name,
            },
        )

        return existing_peers

    async def disconnect(self, slug: str, peer_id: str):
        """Remove o participante da sala e notifica os restantes."""
        if slug in self.rooms and peer_id in self.rooms[slug]:
            user_name = self.peer_metadata.get(slug, {}).get(peer_id, {}).get("user_name", "Participante")
            del self.rooms[slug][peer_id]
            if peer_id in self.peer_metadata.get(slug, {}):
                del self.peer_metadata[slug][peer_id]

            logger.info(f"[WebRTC Meet] Peer '{user_name}' ({peer_id}) desconectou da sala '{slug}'. Restantes: {len(self.rooms.get(slug, {}))}")

            # Limpa a sala se ficou vazia
            if not self.rooms[slug]:
                del self.rooms[slug]
                if slug in self.peer_metadata:
                    del self.peer_metadata[slug]
            else:
                # Avisa os demais que o peer saiu
                await self.broadcast(
                    slug,
                    exclude_peer_id=peer_id,
                    message={
                        "type": "peer_left",
                        "peer_id": peer_id,
                    },
                )

    async def broadcast(self, slug: str, message: Dict[str, Any], exclude_peer_id: str = None):
        """Envia mensagem para todos os participantes de uma sala."""
        if slug not in self.rooms:
            return

        dead_peers = []
        for pid, ws in list(self.rooms[slug].items()):
            if exclude_peer_id and pid == exclude_peer_id:
                continue
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.warning(f"[WebRTC Meet] Falha ao enviar broadcast para {pid}: {e}")
                dead_peers.append(pid)

        for pid in dead_peers:
            if pid in self.rooms.get(slug, {}):
                del self.rooms[slug][pid]
            if pid in self.peer_metadata.get(slug, {}):
                del self.peer_metadata[slug][pid]

    async def relay_to_peer(self, slug: str, to_peer_id: str, message: Dict[str, Any]):
        """Envia mensagem ponto-a-ponto para um peer específico (SDP Offer/Answer/ICE)."""
        if slug not in self.rooms:
            return

        target_ws = self.rooms[slug].get(to_peer_id)
        if target_ws:
            try:
                await target_ws.send_json(message)
            except Exception as e:
                logger.warning(f"[WebRTC Meet] Falha ao rotear mensagem para {to_peer_id}: {e}")


# Instância singleton do gerenciador de sinalização
meeting_signaling = MeetingSignalingManager()
