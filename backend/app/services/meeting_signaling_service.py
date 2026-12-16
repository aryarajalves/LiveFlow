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
        # slug -> bool (se sala de espera está ativa nesta reunião)
        self.waiting_room_enabled: Dict[str, bool] = {}
        # slug -> {peer_id: {peer_id, user_name, phone, websocket, joined_at}}
        self.waiting_peers: Dict[str, Dict[str, Dict[str, Any]]] = {}
        # Engajamento ao vivo por sala (disparado manualmente por moderadores)
        self.live_active_poll: Dict[str, Any] = {}
        self.live_released_handouts: Dict[str, List[str]] = {}
        self.live_sticky_announcement: Dict[str, Any] = {}

    def init_waiting_room(self, slug: str, default_enabled: bool) -> bool:
        """Inicializa o estado da sala de espera da reunião a partir do cadastro se ainda não estiver em memória."""
        if slug not in self.waiting_room_enabled:
            self.waiting_room_enabled[slug] = bool(default_enabled)
        return self.waiting_room_enabled[slug]

    def is_waiting_room_enabled(self, slug: str) -> bool:
        return bool(self.waiting_room_enabled.get(slug, False))

    def has_active_peers(self, slug: str) -> bool:
        return bool(self.rooms.get(slug))

    def is_peer_waiting(self, slug: str, peer_id: str) -> bool:
        return peer_id in self.waiting_peers.get(slug, {})

    def get_waiting_peers_list(self, slug: str) -> List[Dict[str, Any]]:
        return [
            {
                "peer_id": info["peer_id"],
                "user_name": info["user_name"],
                "phone": info.get("phone", ""),
                "joined_at": info.get("joined_at", 0),
            }
            for info in self.waiting_peers.get(slug, {}).values()
        ]

    async def broadcast_to_moderators(self, slug: str, message: Dict[str, Any]) -> None:
        """Envia notificação apenas para Admins e Super Admin conectados na sala."""
        if slug not in self.rooms:
            return
        for pid, ws in list(self.rooms[slug].items()):
            if self.is_peer_moderator(slug, pid):
                try:
                    await ws.send_json(message)
                except Exception as exc:
                    logger.warning(f"[WebRTC Meet] Falha ao notificar moderador {pid}: {exc}")

    async def enqueue_waiting_peer(
        self, slug: str, peer_id: str, user_name: str, websocket: WebSocket, phone: str = ""
    ) -> None:
        """Coloca participante na sala de espera até um administrador liberar ou recusar."""
        clean_phone = "".join((phone or "").split())[:30]
        await websocket.accept()
        entry = {
            "peer_id": peer_id,
            "user_name": user_name,
            "phone": clean_phone,
            "websocket": websocket,
            "joined_at": int(time.time() * 1000),
        }
        self.waiting_peers.setdefault(slug, {})[peer_id] = entry
        logger.info(f"[WebRTC Meet] Peer '{user_name}' ({peer_id}) entrou na Sala de Espera de '{slug}'.")
        await websocket.send_json({
            "type": "waiting_room_pending",
            "peer_id": peer_id,
            "room_slug": slug,
        })
        await self.broadcast_to_moderators(slug, {
            "type": "waiting_peer_joined",
            "peer": {
                "peer_id": peer_id,
                "user_name": user_name,
                "phone": clean_phone,
                "joined_at": entry["joined_at"],
            },
        })

    async def admit_waiting_peer(
        self, slug: str, target_peer_id: str, moderator_peer_id: str, general_history: List[Dict[str, Any]]
    ) -> bool:
        """Admite um participante da sala de espera para dentro da chamada."""
        if not self.is_peer_moderator(slug, moderator_peer_id):
            return False
        waiting_room = self.waiting_peers.get(slug, {})
        entry = waiting_room.pop(target_peer_id, None)
        if not entry:
            return False

        ws = entry["websocket"]
        user_name = entry["user_name"]
        phone = entry.get("phone", "")
        if slug not in self.rooms:
            self.rooms[slug] = {}
            self.peer_metadata[slug] = {}
            self.room_started_at[slug] = time.time()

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
            if pid != target_peer_id
        ]

        self.rooms[slug][target_peer_id] = ws
        self.peer_metadata[slug][target_peer_id] = {
            "user_name": user_name,
            "phone": phone,
            "is_super_admin": False,
            "is_admin": False,
            "can_share_screen": False,
            "avatar_url": "",
            "camera_on": True,
            "mic_on": True,
        }
        logger.info(f"[WebRTC Meet] Peer '{user_name}' ({target_peer_id}) admitido na sala '{slug}' por {moderator_peer_id}.")

        try:
            await ws.send_json({
                "type": "room_peers",
                "admitted_from_waiting_room": True,
                "peers": existing_peers,
                "phone": phone,
                "is_super_admin": False,
                "is_admin": False,
                "can_share_screen": False,
                "waiting_room_enabled": self.is_waiting_room_enabled(slug),
                "waiting_peers": [],
                "room_started_at": self.get_room_started_at_ms(slug),
                "chat_history": general_history,
                "admin_chat_history": [],
            })
        except Exception as exc:
            logger.warning(f"[WebRTC Meet] Falha ao notificar admissão de {target_peer_id}: {exc}")

        await self.broadcast(
            slug,
            exclude_peer_id=target_peer_id,
            message={
                "type": "peer_joined",
                "peer_id": target_peer_id,
                "user_name": user_name,
                "phone": phone,
                "is_super_admin": False,
                "is_admin": False,
                "can_share_screen": False,
            },
        )
        await self.broadcast_to_moderators(slug, {
            "type": "waiting_peer_removed",
            "peer_id": target_peer_id,
            "reason": "admitted",
        })
        return True

    async def reject_waiting_peer(self, slug: str, target_peer_id: str, moderator_peer_id: str) -> bool:
        """Recusa a entrada de um participante que está na sala de espera."""
        if not self.is_peer_moderator(slug, moderator_peer_id):
            return False
        waiting_room = self.waiting_peers.get(slug, {})
        entry = waiting_room.pop(target_peer_id, None)
        if not entry:
            return False
        logger.info(f"[WebRTC Meet] Peer '{entry['user_name']}' ({target_peer_id}) recusado na sala '{slug}' por {moderator_peer_id}.")
        try:
            await entry["websocket"].send_json({"type": "waiting_room_rejected"})
            await entry["websocket"].close(code=1008)
        except Exception:
            pass
        await self.broadcast_to_moderators(slug, {
            "type": "waiting_peer_removed",
            "peer_id": target_peer_id,
            "reason": "rejected",
        })
        return True

    async def set_waiting_room_enabled(self, slug: str, moderator_peer_id: str, enabled: bool) -> bool:
        """Alterna o modo Sala de Espera ao vivo (somente moderadores)."""
        if not self.is_peer_moderator(slug, moderator_peer_id):
            return False
        self.waiting_room_enabled[slug] = bool(enabled)
        logger.info(f"[WebRTC Meet] Sala de Espera da sala '{slug}' alterada para {enabled} por {moderator_peer_id}.")
        await self.broadcast_to_moderators(slug, {
            "type": "waiting_room_toggled",
            "enabled": bool(enabled),
            "by_peer": moderator_peer_id,
        })
        return True

    async def handle_waiting_room_event(
        self, slug: str, peer_id: str, data: Dict[str, Any], load_general_history
    ) -> bool:
        """Processa mensagens WS relacionadas à Sala de Espera; retorna True se tratada."""
        msg_type = data.get("type")
        if msg_type == "admit_waiting_peer" and data.get("target_peer"):
            history = await load_general_history()
            await self.admit_waiting_peer(slug, data["target_peer"], peer_id, history)
            return True
        if msg_type == "admit_all_waiting":
            if self.is_peer_moderator(slug, peer_id):
                history = await load_general_history()
                for target_pid in list(self.waiting_peers.get(slug, {}).keys()):
                    await self.admit_waiting_peer(slug, target_pid, peer_id, history)
            return True
        if msg_type == "reject_waiting_peer" and data.get("target_peer"):
            await self.reject_waiting_peer(slug, data["target_peer"], peer_id)
            return True
        if msg_type == "toggle_waiting_room":
            await self.set_waiting_room_enabled(slug, peer_id, bool(data.get("enabled")))
            return True
        if msg_type == "live_poll_launch":
            if self.is_peer_moderator(slug, peer_id) and isinstance(data.get("poll"), dict):
                self.live_active_poll[slug] = data["poll"]
                await self.broadcast(slug, {"type": "live_poll_updated", "poll": data["poll"]})
            return True
        if msg_type == "live_poll_close":
            if self.is_peer_moderator(slug, peer_id):
                self.live_active_poll.pop(slug, None)
                await self.broadcast(slug, {"type": "live_poll_updated", "poll": None})
            return True
        if msg_type == "live_handout_toggle":
            if self.is_peer_moderator(slug, peer_id) and data.get("handout_id"):
                hid = str(data["handout_id"])
                released = list(self.live_released_handouts.get(slug, []))
                if bool(data.get("released")):
                    if hid not in released:
                        released.append(hid)
                else:
                    released = [x for x in released if x != hid]
                self.live_released_handouts[slug] = released
                await self.broadcast(slug, {"type": "live_handouts_updated", "released_ids": released})
            return True
        if msg_type == "live_sticky_toggle":
            if self.is_peer_moderator(slug, peer_id):
                ann = data.get("announcement") if isinstance(data.get("announcement"), dict) else None
                self.live_sticky_announcement[slug] = ann
                await self.broadcast(slug, {"type": "live_sticky_updated", "announcement": ann})
            return True
        return False

    async def handle_chat_mutation_event(self, slug: str, peer_id: str, data: Dict[str, Any], ws_app) -> bool:
        """Processa edição (chat_message_edit) e exclusão (chat_message_delete) em tempo real com persistência."""
        import asyncio
        from app.core.database import open_db_session
        from app.services.meet_chat_service import delete_meet_chat_message, edit_meet_chat_message

        msg_type = data.get("type")
        if msg_type not in ("chat_message_edit", "chat_message_delete"):
            return False

        msg_id = str(data.get("message_id") or "").strip()
        if not msg_id:
            return True

        is_admin_channel = bool(data.get("is_admin_channel", False))
        is_mod = self.is_peer_moderator(slug, peer_id)
        if is_admin_channel and not is_mod:
            return True

        actor_name = str(self.peer_metadata.get(slug, {}).get(peer_id, {}).get("user_name") or data.get("user_name") or "")

        if msg_type == "chat_message_edit":
            new_text = str(data.get("text") or "").strip()[:2000]
            if not new_text:
                return True

            def _do_edit():
                with open_db_session(ws_app) as db:
                    return edit_meet_chat_message(db, slug, msg_id, new_text, actor_name=actor_name, is_moderator=is_mod)

            ok = await asyncio.to_thread(_do_edit)
            if ok:
                evt = {
                    "type": "chat_message_edited",
                    "message_id": msg_id,
                    "text": new_text,
                    "is_admin_channel": is_admin_channel,
                    "from_peer": peer_id,
                }
                if is_admin_channel:
                    await self.broadcast_to_moderators(slug, evt)
                else:
                    await self.broadcast(slug, evt, exclude_peer_id=peer_id)
            return True

        def _do_delete():
            with open_db_session(ws_app) as db:
                return delete_meet_chat_message(db, slug, msg_id, actor_name=actor_name, is_moderator=is_mod)

        ok = await asyncio.to_thread(_do_delete)
        if ok:
            evt = {
                "type": "chat_message_deleted",
                "message_id": msg_id,
                "is_admin_channel": is_admin_channel,
                "from_peer": peer_id,
            }
            if is_admin_channel:
                await self.broadcast_to_moderators(slug, evt)
            else:
                await self.broadcast(slug, evt, exclude_peer_id=peer_id)
        return True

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
        clean_phone = "".join((phone or "").split())[:30]
        self.rooms[slug][peer_id] = websocket
        self.peer_metadata[slug][peer_id] = {
            "user_name": user_name,
            "phone": clean_phone,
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
                "phone": clean_phone,
                "is_super_admin": is_first_user,
                "is_admin": is_first_user,
                "can_share_screen": is_first_user,
            },
        )

        # Sincroniza engajamento ao vivo ativo para participantes que entraram depois
        try:
            if self.live_active_poll.get(slug):
                await websocket.send_json({"type": "live_poll_updated", "poll": self.live_active_poll[slug]})
            if self.live_released_handouts.get(slug):
                await websocket.send_json({"type": "live_handouts_updated", "released_ids": self.live_released_handouts[slug]})
            if self.live_sticky_announcement.get(slug):
                await websocket.send_json({"type": "live_sticky_updated", "announcement": self.live_sticky_announcement[slug]})
        except Exception:
            pass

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
            meta["phone"] = "".join(data["phone"].split())[:30]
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
        for entry in list(self.waiting_peers.pop(slug, {}).values()):
            try:
                await entry["websocket"].send_json({"type": "meeting_ended_by_host", "host_name": host_name})
                await entry["websocket"].close(code=1000)
            except Exception:
                pass
        self.waiting_room_enabled.pop(slug, None)
        self.live_active_poll.pop(slug, None)
        self.live_released_handouts.pop(slug, None)
        self.live_sticky_announcement.pop(slug, None)
        return True

    async def disconnect(self, slug: str, peer_id: str):
        """Remove o participante da sala (ou da sala de espera), notifica os restantes e faz failover do Super Admin."""
        if slug in self.waiting_peers and peer_id in self.waiting_peers[slug]:
            entry = self.waiting_peers[slug].pop(peer_id, None)
            if not self.waiting_peers[slug]:
                self.waiting_peers.pop(slug, None)
            if entry:
                logger.info(f"[WebRTC Meet] Peer '{entry['user_name']}' ({peer_id}) saiu da Sala de Espera de '{slug}'.")
                await self.broadcast_to_moderators(slug, {
                    "type": "waiting_peer_removed",
                    "peer_id": peer_id,
                    "reason": "left",
                })
            return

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


def read_waiting_room_default(app, slug: str) -> bool:
    """Lê engagement_config.waiting_room_enabled do webinar em sessão curta (sem reter pool)."""
    from app.core.database import open_db_session
    from app.models.webinar import Webinar

    with open_db_session(app) as db:
        webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
        cfg = (webinar.engagement_config or {}) if webinar else {}
        return bool(cfg.get("waiting_room_enabled", False))
