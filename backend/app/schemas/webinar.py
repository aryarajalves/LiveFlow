"""
Schemas Pydantic para validação e serialização do ecossistema de Webinars.
"""
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

# ----------------- Chat Messages -----------------
class ChatMessageBase(BaseModel):
    offset_seconds: int = Field(ge=0, description="Segundo do vídeo em que a mensagem é liberada")
    author_name: str = Field(min_length=1, max_length=100)
    message_text: str = Field(min_length=1)
    is_moderator: bool = False

class ChatMessageCreate(ChatMessageBase):
    pass

class ChatMessageOut(ChatMessageBase):
    id: int
    webinar_id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

# ----------------- Offers -----------------
class OfferBase(BaseModel):
    trigger_seconds: int = Field(ge=0, description="Momento do vídeo em que o card surge")
    title: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    original_price: Optional[str] = None
    promo_price: str = Field(min_length=1, max_length=100)
    button_text: str = Field(default="QUERO GARANTIR MINHA VAGA", max_length=100)
    checkout_url: str = Field(min_length=1)
    countdown_seconds: int = Field(default=900, ge=10)
    initial_spots: int = Field(default=15, ge=1)

class OfferCreate(OfferBase):
    pass

class OfferOut(OfferBase):
    id: int
    webinar_id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

# ----------------- Webinars -----------------
class WebinarBase(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    slug: str = Field(min_length=2, max_length=120)
    transmission_type: str = Field(default="recorded") # 'recorded' | 'google_meet'
    meet_url: Optional[str] = None # Link direto da sala do Google Meet
    schedule_type: str = Field(default="just_in_time")
    video_url: Optional[str] = None
    video_s3_key: Optional[str] = None
    logo_url: Optional[str] = None
    landing_page_config: Optional[dict] = None
    duration_seconds: int = Field(default=2700, ge=60)
    base_viewers: int = Field(default=350, ge=1)
    status: str = Field(default="active")

class WebinarCreate(WebinarBase):
    chat_messages: Optional[List[ChatMessageCreate]] = []
    offer: Optional[OfferCreate] = None

class WebinarUpdate(BaseModel):
    title: Optional[str] = None
    slug: Optional[str] = None
    transmission_type: Optional[str] = None
    meet_url: Optional[str] = None
    schedule_type: Optional[str] = None
    video_url: Optional[str] = None
    video_s3_key: Optional[str] = None
    logo_url: Optional[str] = None
    landing_page_config: Optional[dict] = None
    duration_seconds: Optional[int] = None
    base_viewers: Optional[int] = None
    status: Optional[str] = None
    chat_messages: Optional[List[ChatMessageCreate]] = None
    offer: Optional[OfferCreate] = None

class WebinarOut(WebinarBase):
    id: int
    user_id: int
    created_at: datetime
    updated_at: datetime
    chat_messages: List[ChatMessageOut] = []
    offers: List[OfferOut] = []
    model_config = ConfigDict(from_attributes=True)

# ----------------- Master Clock Sync -----------------
class WebinarSyncResponse(BaseModel):
    slug: str
    title: str
    owner_id: Optional[int] = None
    video_url: Optional[str] = None
    transmission_type: str = "recorded"
    meet_url: Optional[str] = None
    logo_url: Optional[str] = None
    current_time: float # Segundo exato da transmissão atual
    total_duration: int
    is_live: bool
    is_ended: bool
    current_viewers: int
    active_offer: Optional[OfferOut] = None
    past_messages: List[ChatMessageOut] = []

# ----------------- Upload Backblaze B2 -----------------
class PresignedUploadRequest(BaseModel):
    filename: str = Field(min_length=3, max_length=255)
    content_type: str = Field(default="video/mp4")

class PresignedUploadResponse(BaseModel):
    upload_url: str
    s3_key: str
    public_url: str
    bucket: str

# ----------------- Inscrição de Leads (Landing Page) -----------------
class AttendeeCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=8, max_length=30)
    email: Optional[str] = None
    utm_source: Optional[str] = None
    utm_medium: Optional[str] = None
    utm_campaign: Optional[str] = None

class AttendeeOut(BaseModel):
    id: int
    webinar_id: int
    name: str
    phone: str
    email: Optional[str] = None
    session_type: str
    session_time: Optional[datetime] = None
    watch_time_seconds: int = 0
    clicked_offer: bool = False
    meet_url: Optional[str] = None
    utm_source: Optional[str] = None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class PaginatedAttendeesResponse(BaseModel):
    items: List[AttendeeOut]
    total: int
    page: int
    limit: int
    total_pages: int


class PublicAudienceChatCreate(BaseModel):
    author_name: str = Field(min_length=1, max_length=120)
    author_phone: Optional[str] = Field(default="", max_length=30)
    text: str = Field(min_length=1, max_length=2000)

class WebinarLandingInfo(BaseModel):
    slug: str
    title: str
    transmission_type: str = "recorded"
    meet_url: Optional[str] = None
    schedule_type: str
    logo_url: Optional[str] = None
    landing_page_config: Optional[dict] = None
    duration_seconds: int
    base_viewers: int
    next_session_seconds: int
    next_session_formatted: str

