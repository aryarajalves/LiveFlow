"""
Serviço de Persistência e Consulta do Histórico do Chat ao Vivo (LiveFlow Meet).
Armazena mensagens do Chat Geral e Chat Admins, threads, reações e horário em ms.
"""
from datetime import datetime, timedelta, timezone
import math
import time
from typing import Dict, Any, List, Tuple, Optional
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.logger import logger
from app.models.webinar import Webinar, MeetChatMessage, WebinarAttendee
from app.services.webhook_service import dispatch_webhook_event


def serialize_meet_chat_message(msg: MeetChatMessage) -> Dict[str, Any]:
    """Serializa uma mensagem do banco para o formato consumido pelo frontend."""
    return {
        "id": msg.message_uid,
        "authorName": msg.author_name,
        "authorPhone": "".join((msg.author_phone or "").split()),
        "text": msg.text,
        "parentId": msg.parent_uid,
        "reactions": msg.reactions or {},
        "videoOffsetSeconds": getattr(msg, "video_offset_seconds", None),
        "isModerator": bool(getattr(msg, "is_moderator", False)),
        "timestamp": msg.created_at_ms,
        "channel": msg.channel,
    }


def save_meet_chat_message(
    db: Session,
    slug: str,
    payload: Dict[str, Any],
    default_phone: str = "",
) -> Optional[MeetChatMessage]:
    """Persiste uma nova mensagem de chat (general ou admin) enviada na sala."""
    try:
        webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
        if not webinar:
            return None

        text = str(payload.get("text") or "").strip()
        if not text:
            return None

        channel = "admin" if payload.get("type") == "admin_chat_message" else "general"
        ts_ms = int(payload.get("timestamp") or int(time.time() * 1000))
        msg_uid = str(payload.get("id") or f"msg-{ts_ms}")

        msg_obj = MeetChatMessage(
            webinar_id=webinar.id,
            message_uid=msg_uid,
            channel=channel,
            author_name=str(payload.get("user_name") or "Participante")[:120],
            author_phone="".join(str(payload.get("phone") or default_phone or "").split())[:30],
            text=text,
            parent_uid=payload.get("parent_id") or None,
            reactions={},
            video_offset_seconds=payload.get("video_offset_seconds"),
            is_moderator=bool(payload.get("is_moderator", False)),
            created_at_ms=ts_ms,
        )
        db.add(msg_obj)
        db.commit()
        db.refresh(msg_obj)

        # Dispara webhook 'sent_chat_message' para participante real no chat geral
        if channel == "general" and not msg_obj.is_moderator:
            attendee_q = db.query(WebinarAttendee).filter(WebinarAttendee.webinar_id == webinar.id)
            attendee = None
            if msg_obj.author_phone:
                attendee = attendee_q.filter(WebinarAttendee.phone == msg_obj.author_phone).order_by(WebinarAttendee.id.desc()).first()
            if not attendee and msg_obj.author_name:
                attendee = attendee_q.filter(WebinarAttendee.name == msg_obj.author_name).order_by(WebinarAttendee.id.desc()).first()
            if attendee:
                dispatch_webhook_event(db, webinar, attendee, "sent_chat_message", extra={"chat_message": text})

        return msg_obj
    except Exception as e:
        db.rollback()
        logger.error(f"[Meet Chat] Erro ao salvar mensagem da sala '{slug}': {e}")
        return None


def toggle_meet_chat_reaction(
    db: Session,
    slug: str,
    message_uid: str,
    emoji: str,
    actor: str,
) -> bool:
    """Atualiza (adiciona ou remove) uma reação em uma mensagem salva do Meet."""
    if not message_uid or not emoji:
        return False
    try:
        webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
        if not webinar:
            return False

        msg_obj = (
            db.query(MeetChatMessage)
            .filter(
                MeetChatMessage.webinar_id == webinar.id,
                MeetChatMessage.message_uid == str(message_uid),
            )
            .first()
        )
        if not msg_obj:
            return False

        reactions = dict(msg_obj.reactions or {})
        users = list(reactions.get(emoji, []))
        actor_key = str(actor or "peer")
        if actor_key in users:
            users.remove(actor_key)
        else:
            users.append(actor_key)

        if users:
            reactions[emoji] = users
        elif emoji in reactions:
            del reactions[emoji]

        msg_obj.reactions = reactions
        flag_modified(msg_obj, "reactions")
        db.commit()
        return True
    except Exception as e:
        db.rollback()
        logger.error(f"[Meet Chat] Erro ao salvar reação na sala '{slug}': {e}")
        return False


def edit_meet_chat_message(
    db: Session,
    slug: str,
    message_uid: str,
    new_text: str,
    actor_name: str = "",
    is_moderator: bool = False,
) -> bool:
    """Edita o texto de uma mensagem do chat do Meet (somente o próprio autor)."""
    cleaned = str(new_text or "").strip()[:2000]
    if not message_uid or not cleaned:
        return False
    try:
        webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
        if not webinar:
            return False
        msg_obj = (
            db.query(MeetChatMessage)
            .filter(
                MeetChatMessage.webinar_id == webinar.id,
                MeetChatMessage.message_uid == str(message_uid),
            )
            .first()
        )
        if not msg_obj:
            return False
        if not is_moderator and actor_name and (msg_obj.author_name or "").strip() != actor_name.strip():
            return False
        msg_obj.text = cleaned
        db.commit()
        return True
    except Exception as e:
        db.rollback()
        logger.error(f"[Meet Chat] Erro ao editar mensagem '{message_uid}' na sala '{slug}': {e}")
        return False


def delete_meet_chat_message(
    db: Session,
    slug: str,
    message_uid: str,
    actor_name: str = "",
    is_moderator: bool = False,
) -> bool:
    """Exclui uma mensagem do chat do Meet (e suas respostas de thread) pelo autor ou moderador."""
    if not message_uid:
        return False
    try:
        webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
        if not webinar:
            return False
        msg_obj = (
            db.query(MeetChatMessage)
            .filter(
                MeetChatMessage.webinar_id == webinar.id,
                MeetChatMessage.message_uid == str(message_uid),
            )
            .first()
        )
        if not msg_obj:
            return False
        if not is_moderator and actor_name and (msg_obj.author_name or "").strip() != actor_name.strip():
            return False
        db.query(MeetChatMessage).filter(
            MeetChatMessage.webinar_id == webinar.id,
            MeetChatMessage.parent_uid == str(message_uid),
        ).delete(synchronize_session=False)
        db.delete(msg_obj)
        db.commit()
        return True
    except Exception as e:
        db.rollback()
        logger.error(f"[Meet Chat] Erro ao excluir mensagem '{message_uid}' na sala '{slug}': {e}")
        return False


def get_meet_chat_history_by_slug(
    db: Session,
    slug: str,
    include_admin: bool = False,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Retorna o histórico (geral e opcionalmente admin) para carregamento ao entrar na sala."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        return [], []

    rows = (
        db.query(MeetChatMessage)
        .filter(MeetChatMessage.webinar_id == webinar.id)
        .order_by(MeetChatMessage.created_at_ms.asc(), MeetChatMessage.id.asc())
        .all()
    )
    general_msgs = [serialize_meet_chat_message(r) for r in rows if r.channel == "general"]
    admin_msgs = [serialize_meet_chat_message(r) for r in rows if r.channel == "admin"] if include_admin else []
    return general_msgs, admin_msgs


def get_meet_chat_history_for_webinar(db: Session, webinar_id: int) -> Dict[str, List[Dict[str, Any]]]:
    """Retorna o histórico completo (Chat Geral e Chat Admins) para exibição no painel."""
    rows = (
        db.query(MeetChatMessage)
        .filter(MeetChatMessage.webinar_id == webinar_id)
        .order_by(MeetChatMessage.created_at_ms.asc(), MeetChatMessage.id.asc())
        .all()
    )
    return {
        "general": [serialize_meet_chat_message(r) for r in rows if r.channel == "general"],
        "admin": [serialize_meet_chat_message(r) for r in rows if r.channel == "admin"],
    }


def get_meet_chat_history_paginated(
    db: Session,
    webinar_id: int,
    channel: str = "general",
    page: int = 1,
    limit: int = 20,
    date_filter: Optional[str] = None,
) -> Dict[str, Any]:
    """Retorna histórico paginado no banco de mensagens raiz do chat + suas respostas."""
    safe_limit = min(max(1, limit), 100)
    safe_page = max(1, page)

    query = db.query(MeetChatMessage).filter(
        MeetChatMessage.webinar_id == webinar_id,
        MeetChatMessage.channel == channel,
        MeetChatMessage.parent_uid.is_(None),
    )

    if date_filter:
        try:
            br_tz = ZoneInfo("America/Sao_Paulo")
            local_start = datetime.strptime(date_filter.strip(), "%Y-%m-%d").replace(tzinfo=br_tz)
            local_end = local_start + timedelta(days=1)
            start_ms = int(local_start.astimezone(timezone.utc).timestamp() * 1000)
            end_ms = int(local_end.astimezone(timezone.utc).timestamp() * 1000)
            query = query.filter(
                MeetChatMessage.created_at_ms >= start_ms,
                MeetChatMessage.created_at_ms < end_ms,
            )
        except ValueError:
            pass

    total = query.count()
    total_pages = max(1, math.ceil(total / safe_limit)) if total else 1
    offset = (safe_page - 1) * safe_limit
    root_rows = (
        query.order_by(MeetChatMessage.created_at_ms.desc(), MeetChatMessage.id.desc())
        .offset(offset)
        .limit(safe_limit)
        .all()
    )

    root_uids = [r.message_uid for r in root_rows]
    reply_rows: List[MeetChatMessage] = []
    if root_uids:
        reply_rows = (
            db.query(MeetChatMessage)
            .filter(
                MeetChatMessage.webinar_id == webinar_id,
                MeetChatMessage.channel == channel,
                MeetChatMessage.parent_uid.in_(root_uids),
            )
            .order_by(MeetChatMessage.created_at_ms.asc(), MeetChatMessage.id.asc())
            .all()
        )

    return {
        "items": [serialize_meet_chat_message(r) for r in root_rows],
        "replies": [serialize_meet_chat_message(r) for r in reply_rows],
        "total": total,
        "page": safe_page,
        "limit": safe_limit,
        "total_pages": total_pages,
    }


def clear_meet_chat_history_for_webinar(db: Session, webinar_id: int) -> int:
    """Remove todas as mensagens salvas do chat de um webinar/reunião."""
    deleted = (
        db.query(MeetChatMessage)
        .filter(MeetChatMessage.webinar_id == webinar_id)
        .delete(synchronize_session=False)
    )
    db.commit()
    logger.info(f"[Meet Chat] Histórico limpo para webinar_id={webinar_id} ({deleted} mensagens removidas).")
    return deleted


def get_live_moderator_replies(db: Session, slug: str, since_ms: int = 0) -> List[Dict[str, Any]]:
    """Retorna respostas de moderador enviadas pelo painel após since_ms para exibição ao vivo."""
    webinar = db.query(Webinar).filter(Webinar.slug == slug).first()
    if not webinar:
        return []

    rows = (
        db.query(MeetChatMessage)
        .filter(
            MeetChatMessage.webinar_id == webinar.id,
            MeetChatMessage.channel == "general",
            MeetChatMessage.is_moderator == True,  # noqa: E712
            MeetChatMessage.created_at_ms > since_ms,
        )
        .order_by(MeetChatMessage.created_at_ms.asc(), MeetChatMessage.id.asc())
        .limit(100)
        .all()
    )
    return [serialize_meet_chat_message(r) for r in rows]


def delete_meet_chat_message_thread(db: Session, webinar_id: int, message_uid: str) -> int:
    """Remove uma mensagem específica e todas as respostas da sua thread."""
    deleted = (
        db.query(MeetChatMessage)
        .filter(
            MeetChatMessage.webinar_id == webinar_id,
            (MeetChatMessage.message_uid == message_uid) | (MeetChatMessage.parent_uid == message_uid),
        )
        .delete(synchronize_session=False)
    )
    db.commit()
    logger.info(f"[Meet Chat] Mensagem '{message_uid}' e thread removidas de webinar_id={webinar_id} ({deleted} registros).")
    return deleted
