"""
Modelos SQLAlchemy para o ecossistema de Webinars (Lives Simuladas / Evergreen).
"""
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, BigInteger, String, Boolean, DateTime, ForeignKey, Text, JSON
from sqlalchemy.orm import relationship
from app.core.database import Base

def utc_now():
    return datetime.now(timezone.utc)

class Webinar(Base):
    __tablename__ = "webinars"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    slug = Column(String(120), unique=True, index=True, nullable=False)
    schedule_type = Column(String(50), default="just_in_time", nullable=False) # 'just_in_time', 'instant', 'recurring'
    
    # Tipo de transmissão: 'recorded' (vídeo gravado/simulado) ou 'google_meet' (chamada externa ao vivo)
    transmission_type = Column(String(50), default="recorded", nullable=False)
    meet_url = Column(Text, nullable=True) # Link da sala do Google Meet (ex: https://meet.google.com/xyz-abcd-efg)

    # Armazenamento em nuvem: link direto do Backblaze B2 / CDN externa (0 consumo de HD local)
    video_url = Column(Text, nullable=True)
    video_s3_key = Column(String(255), nullable=True) # Referência da chave no bucket B2 se hospedado internamente
    logo_url = Column(Text, nullable=True) # Logomarca opcional da transmissão para branding na Landing Page e Live
    landing_page_config = Column(JSON, nullable=True) # Textos e elementos customizáveis da página de inscrição
    video_transcript = Column(JSON, nullable=True) # Transcrição com timestamps gerada via IA (Whisper)
    retention_pins = Column(JSON, nullable=True) # Pinos/marcos de retenção da live gravada
    
    duration_seconds = Column(Integer, default=2700, nullable=False) # Duração padrão: 45 min
    base_viewers = Column(Integer, default=350, nullable=False)
    peak_viewers = Column(Integer, nullable=True)
    peak_minute = Column(Integer, nullable=True)
    replay_enabled = Column(Boolean, default=False, nullable=False)
    replay_expires_at = Column(DateTime, nullable=True)
    engagement_config = Column(JSON, nullable=True)
    webhook_config = Column(JSON, nullable=True)
    status = Column(String(30), default="active", nullable=False) # 'active', 'draft', 'archived'

    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)

    # Relacionamentos
    user = relationship("User")
    chat_messages = relationship("WebinarChatMessage", back_populates="webinar", cascade="all, delete-orphan", order_by="WebinarChatMessage.offset_seconds")
    offers = relationship("WebinarOffer", back_populates="webinar", cascade="all, delete-orphan")
    attendees = relationship("WebinarAttendee", back_populates="webinar", cascade="all, delete-orphan")
    meet_chat_messages = relationship("MeetChatMessage", back_populates="webinar", cascade="all, delete-orphan", order_by="MeetChatMessage.created_at_ms")


class WebinarChatMessage(Base):
    __tablename__ = "webinar_chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    webinar_id = Column(Integer, ForeignKey("webinars.id", ondelete="CASCADE"), nullable=False, index=True)
    offset_seconds = Column(Integer, nullable=False, index=True) # Momento do vídeo em que a mensagem é liberada
    author_name = Column(String(100), nullable=False)
    message_text = Column(Text, nullable=False)
    is_moderator = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    webinar = relationship("Webinar", back_populates="chat_messages")


class WebinarOffer(Base):
    __tablename__ = "webinar_offers"

    id = Column(Integer, primary_key=True, index=True)
    webinar_id = Column(Integer, ForeignKey("webinars.id", ondelete="CASCADE"), nullable=False, index=True)
    trigger_seconds = Column(Integer, default=600, nullable=False) # Momento do vídeo em que a oferta surge
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    original_price = Column(String(50), nullable=True)
    promo_price = Column(String(100), nullable=False)
    button_text = Column(String(100), default="QUERO GARANTIR MINHA VAGA", nullable=False)
    checkout_url = Column(Text, nullable=False)
    countdown_seconds = Column(Integer, default=900, nullable=False) # Tempo de escassez da oferta (15 min)
    countdown_label = Column(String(120), default="Bônus especial expira em", nullable=True)
    hide_when_expired = Column(Boolean, default=False, nullable=False)
    initial_spots = Column(Integer, default=15, nullable=False)
    min_spots = Column(Integer, default=2, nullable=False)
    spots_schedule = Column(JSON, nullable=True)
    support_whatsapp_number = Column(String(30), nullable=True)
    support_whatsapp_message = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    webinar = relationship("Webinar", back_populates="offers")


class WebinarAttendee(Base):
    """Lead que se inscreveu para assistir à transmissão ao vivo."""
    __tablename__ = "webinar_attendees"

    id = Column(Integer, primary_key=True, index=True)
    webinar_id = Column(Integer, ForeignKey("webinars.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(255), nullable=True, index=True)
    phone = Column(String(30), nullable=False, index=True)
    session_type = Column(String(50), default="just_in_time", nullable=False)
    session_time = Column(DateTime, nullable=True)
    watch_time_seconds = Column(Integer, default=0, nullable=False)
    clicked_offer = Column(Boolean, default=False, nullable=False)
    clicked_support_whatsapp = Column(Boolean, default=False, nullable=False)
    fired_webhook_events = Column(JSON, nullable=True)
    utm_source = Column(String(100), nullable=True)
    utm_medium = Column(String(100), nullable=True)
    utm_campaign = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    webinar = relationship("Webinar", back_populates="attendees")


class MeetChatMessage(Base):
    __tablename__ = "meet_chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    webinar_id = Column(Integer, ForeignKey("webinars.id", ondelete="CASCADE"), nullable=False, index=True)
    message_uid = Column(String(100), nullable=False, index=True)
    channel = Column(String(20), default="general", nullable=False, index=True)  # 'general' ou 'admin'
    author_name = Column(String(120), nullable=False)
    author_phone = Column(String(30), nullable=True)
    text = Column(Text, nullable=False)
    parent_uid = Column(String(100), nullable=True, index=True)
    reactions = Column(JSON, default=dict, nullable=False)
    video_offset_seconds = Column(Integer, nullable=True)
    is_moderator = Column(Boolean, default=False, nullable=False)
    created_at_ms = Column(BigInteger, nullable=False, index=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    webinar = relationship("Webinar", back_populates="meet_chat_messages")
