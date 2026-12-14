"""
Serviço de Sinalização WebRTC para Reuniões ao Vivo (LiveFlow Meet).
Gerencia conexões WebSocket, roteamento de ofertas/respostas SDP e candidatos ICE
entre múltiplos participantes na mesma sala.
"""
import time
from typing import Dict, Any, List
from fastapi import WebSocket
from app.core.logger import logger


class MeetingSignalingManager:
    def __init__(self):
        # slug -> {peer_id: WebSocket}
        self.rooms: Dict[str, Dict[str, WebSocket]] = {}
        # slug -> {peer_id: metadata}
        self.peer_metadata: Dict[str, Dict[str, Dict[str, Any]]] = {}
        # slug -> timestamp (segundos) de início da sala
        self.room_started_at: Dict[str, float] = {}

    async def connect(self, slug: str, peer_id: str, user_name: str, websocket: WebSocket, phone: str = "") -> List[Dict[str, Any]]:
        """Aceita a conexão WebSocket e notifica os participantes já presentes."""
        await websocket.accept()

        if slug not in self.rooms:
            self.rooms[slug] = {}
            self.peer_metadata[slug] = {}
            self.room_started_at[slug] = time.time()

        # Lista de participantes já existentes antes deste entrar
        existing_peers = [
            {
                "peer_id": pid,
                "user_name": meta.get("user_name", "Participante"),
                "phone": meta.get("phone", ""),
                "is_super_admin": bool(meta.get("is_super_admin", False)),
                "is_admin": bool(meta.get("is_admin", False)),
                "can_share_screen": bool(meta.get("can_share_screen", False)),
                "avatar_url": meta.get("avatar_url", ""),
                "camera_on": bool(meta.get("camera_on", True)),
                "mic_on": bool(meta.get("mic_on", True)),
            }
            for pid, meta in self.peer_metadata[slug].items()
            if pid != peer_id
        ]

        # O primeiro usuário a entrar na sala vazia torna-se o Super Admin da sala
        is_first_user = len(existing_peers) == 0

        # Registra novo participante
        self.rooms[slug][peer_id] = websocket
        self.peer_metadata[slug][peer_id] = {
            "user_name": user_name,
            "phone": phone or "",
            "is_super_admin": is_first_user,
            "is_admin": is_first_user,
            "can_share_screen": is_first_user,
            "avatar_url": "",
            "camera_on": True,
            "mic_on": True,
        }

        logger.info(f"[WebRTC Meet] Peer '{user_name}' ({peer_id}) conectou na sala '{slug}' (super_admin={is_first_user}). Total: {len(self.rooms[slug])}")

        # Notifica os outros participantes que alguém novo entrou
        await self.broadcast(
            slug,
            exclude_peer_id=peer_id,
            message={
                "type": "peer_joined",
                "peer_id": peer_id,
                "user_name": user_name,
                "phone": phone or "",
                "is_super_admin": is_first_user,
                "is_admin": is_first_user,
                "can_share_screen": is_first_user,
            },
        )

        return existing_peers

    def set_peer_admin(self, slug: str, target_peer_id: str, is_admin: bool):
        """Atualiza o status de admin de um participante na sala."""
        if slug in self.peer_metadata and target_peer_id in self.peer_metadata[slug]:
            self.peer_metadata[slug][target_peer_id]["is_admin"] = bool(is_admin)
            if is_admin:
                self.peer_metadata[slug][target_peer_id]["can_share_screen"] = True

    def set_peer_screen_share_permission(self, slug: str, target_peer_id: str, allowed: bool) -> bool:
        """Libera ou revoga a permissão de compartilhamento de tela para um participante."""
        if slug in self.peer_metadata and target_peer_id in self.peer_metadata[slug]:
            self.peer_metadata[slug][target_peer_id]["can_share_screen"] = bool(allowed)
            return True
        return False

    def is_peer_moderator(self, slug: str, peer_id: str) -> bool:
        """Verifica se o participante é Super Admin ou Admin da Live."""
        meta = self.peer_metadata.get(slug, {}).get(peer_id, {})
        return bool(meta.get("is_super_admin") or meta.get("is_admin"))

    def update_peer_media_state(self, slug: str, peer_id: str, data: Dict[str, Any]):
        """Persiste em memória o estado atual de mídia, nome, telefone e avatar_url do participante na sala."""
        meta = self.peer_metadata.get(slug, {}).get(peer_id)
        if not meta:
            return
        if "avatar_url" in data and isinstance(data["avatar_url"], str):
            meta["avatar_url"] = data["avatar_url"]
        if "user_name" in data and isinstance(data["user_name"], str) and data["user_name"].strip():
            meta["user_name"] = data["user_name"].strip()[:120]
        if "phone" in data and isinstance(data["phone"], str):
            meta["phone"] = data["phone"].strip()[:30]
        if "camera_on" in data:
            meta["camera_on"] = bool(data["camera_on"])
        if "mic_on" in data:
            meta["mic_on"] = bool(data["mic_on"])

    def transfer_super_admin(self, slug: str, from_peer_id: str, to_peer_id: str) -> str:
        """Transfere o cargo de Super Admin para outro participante; o antigo continua como Admin."""
        meta_room = self.peer_metadata.get(slug, {})
        if to_peer_id not in meta_room:
            return ""
        for pid, meta in meta_room.items():
            if pid == to_peer_id:
                meta["is_super_admin"] = True
                meta["is_admin"] = True
            elif pid == from_peer_id or meta.get("is_super_admin"):
                meta["is_super_admin"] = False
                meta["is_admin"] = True
        return meta_room[to_peer_id].get("user_name", "Participante")

    def get_room_started_at_ms(self, slug: str) -> int:
        """Retorna o timestamp de início da sala em milissegundos."""
        return int(self.room_started_at.get(slug, time.time()) * 1000)

    def is_peer_super_admin(self, slug: str, peer_id: str) -> bool:
        """Verifica se o participante informado é o Super Admin atual da sala."""
        return bool(self.peer_metadata.get(slug, {}).get(peer_id, {}).get("is_super_admin", False))

    async def close_room_by_host(self, slug: str, host_peer_id: str) -> bool:
        """Encerra a reunião para todos os participantes quando solicitado pelo Super Admin."""
        if not self.is_peer_super_admin(slug, host_peer_id):
            logger.warning(f"[WebRTC Meet] Tentativa não autorizada de encerrar sala '{slug}' pelo peer {host_peer_id}")
            return False

        host_name = self.peer_metadata.get(slug, {}).get(host_peer_id, {}).get("user_name", "Super Admin")
        logger.info(f"[WebRTC Meet] Super Admin '{host_name}' ({host_peer_id}) encerrou a sala '{slug}' para todos.")

        await self.broadcast(
            slug,
            exclude_peer_id=host_peer_id,
            message={
                "type": "meeting_ended_by_host",
                "host_peer_id": host_peer_id,
                "host_name": host_name,
            },
        )

        # Limpa a sala imediatamente para que desconexões subsequentes não disparem failover ou peer_left
        if slug in self.rooms:
            del self.rooms[slug]
        if slug in self.peer_metadata:
            del self.peer_metadata[slug]
        if slug in self.room_started_at:
            del self.room_started_at[slug]
        return True

    async def disconnect(self, slug: str, peer_id: str):
        """Remove o participante da sala, notifica os restantes e faz failover do Super Admin se necessário."""
        if slug in self.rooms and peer_id in self.rooms[slug]:
            peer_meta = self.peer_metadata.get(slug, {}).get(peer_id, {})
            user_name = peer_meta.get("user_name", "Participante")
            was_super_admin = bool(peer_meta.get("is_super_admin", False))
            del self.rooms[slug][peer_id]
            if peer_id in self.peer_metadata.get(slug, {}):
                del self.peer_metadata[slug][peer_id]

            logger.info(f"[WebRTC Meet] Peer '{user_name}' ({peer_id}) desconectou da sala '{slug}'. Restantes: {len(self.rooms.get(slug, {}))}")

            # Limpa a sala se ficou vazia
            if not self.rooms[slug]:
                del self.rooms[slug]
                if slug in self.peer_metadata:
                    del self.peer_metadata[slug]
                if slug in self.room_started_at:
                    del self.room_started_at[slug]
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
                # Failover automático do Super Admin: prioriza um Admin ao vivo, ou o mais antigo conectado
                if was_super_admin and slug in self.peer_metadata and self.peer_metadata[slug]:
                    remaining = self.peer_metadata[slug]
                    if not any(m.get("is_super_admin") for m in remaining.values()):
                        admin_candidates = [pid for pid, m in remaining.items() if m.get("is_admin")]
                        new_host_id = admin_candidates[0] if admin_candidates else next(iter(remaining.keys()))
                        remaining[new_host_id]["is_super_admin"] = True
                        remaining[new_host_id]["is_admin"] = True
                        new_host_name = remaining[new_host_id].get("user_name", "Participante")
                        logger.info(f"[WebRTC Meet] Failover Super Admin na sala '{slug}': '{new_host_name}' ({new_host_id})")
                        await self.broadcast(
                            slug,
                            message={
                                "type": "super_admin_transferred",
                                "new_super_admin_peer": new_host_id,
                                "previous_super_admin_peer": peer_id,
                                "new_super_admin_name": new_host_name,
                                "reason": "disconnect",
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
