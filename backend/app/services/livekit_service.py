"""
Serviço de integração com LiveKit SFU para reuniões em escala (100+ participantes) no LiveFlow Meet.
Assina tokens JWT de sala compatíveis com o LiveKit Server usando python-jose.
"""
import time
from typing import Dict, Any
from jose import jwt
from app.core.config import settings
from app.core.logger import logger


def is_livekit_configured() -> bool:
    """Verifica se URL e credenciais do servidor LiveKit estão preenchidas no ambiente."""
    url = (settings.LIVEKIT_URL or "").strip()
    api_key = (settings.LIVEKIT_API_KEY or "").strip()
    api_secret = (settings.LIVEKIT_API_SECRET or "").strip()
    if not url or not api_key or not api_secret:
        return False
    placeholders = ("seu-", "sua-", "exemplo")
    if any(p in url or p in api_key or p in api_secret for p in placeholders):
        return False
    return True


def create_livekit_token(
    room_name: str,
    identity: str,
    participant_name: str = "Participante",
    can_publish: bool = True,
    can_subscribe: bool = True,
    ttl_seconds: int = 14400,
) -> Dict[str, Any]:
    """Gera um token JWT assinado (HS256) para o participante conectar na sala do LiveKit."""
    if not is_livekit_configured():
        raise ValueError("LiveKit SFU não está configurado no servidor.")

    now = int(time.time())
    claims = {
        "iss": settings.LIVEKIT_API_KEY,
        "sub": identity,
        "name": participant_name or "Participante",
        "nbf": now - 5,
        "exp": now + ttl_seconds,
        "video": {
            "roomJoin": True,
            "room": room_name,
            "canPublish": can_publish,
            "canSubscribe": can_subscribe,
            "canPublishData": True,
        },
    }
    token = jwt.encode(claims, settings.LIVEKIT_API_SECRET, algorithm="HS256")
    logger.info(f"[LiveKit SFU] Token emitido para peer '{identity}' na sala '{room_name}'.")
    return {
        "enabled": True,
        "url": settings.LIVEKIT_URL.rstrip("/"),
        "token": token,
        "room": room_name,
        "identity": identity,
    }
