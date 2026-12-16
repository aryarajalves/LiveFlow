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
    countdown_label: Optional[str] = Field(default="Bônus especial expira em", max_length=120)
    hide_when_expired: bool = False
    initial_spots: int = Field(default=15, ge=1)
    min_spots: int = Field(default=2, ge=0, le=1000)
    spots_schedule: Optional[List[dict]] = None
    support_whatsapp_number: Optional[str] = Field(default=None, max_length=30)
    support_whatsapp_message: Optional[str] = Field(default=None, max_length=500)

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
    video_transcript: Optional[List[dict]] = None
    retention_pins: Optional[List[dict]] = None
    duration_seconds: int = Field(default=2700, ge=60)
    base_viewers: int = Field(default=350, ge=1)
    peak_viewers: Optional[int] = Field(default=None, ge=1, le=500000)
    peak_minute: Optional[int] = Field(default=None, ge=1, le=360)
    replay_enabled: Optional[bool] = False
    replay_expires_at: Optional[datetime] = None
    engagement_config: Optional[dict] = None
    webhook_config: Optional[dict] = None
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
    video_transcript: Optional[List[dict]] = None
    retention_pins: Optional[List[dict]] = None
    duration_seconds: Optional[int] = None
    base_viewers: Optional[int] = None
    peak_viewers: Optional[int] = Field(default=None, ge=1, le=500000)
    peak_minute: Optional[int] = Field(default=None, ge=1, le=360)
    replay_enabled: Optional[bool] = None
    replay_expires_at: Optional[datetime] = None
    engagement_config: Optional[dict] = None
    webhook_config: Optional[dict] = None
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
    initial_viewers: int = 25
    peak_viewers: int = 350
    peak_minute: int = 15
    offer_trigger_seconds: Optional[int] = None
    engagement_config: Optional[dict] = None
    active_offer: Optional[OfferOut] = None
    past_messages: List[ChatMessageOut] = []
    scripted_messages: List[ChatMessageOut] = []

# ----------------- Upload Backblaze B2 -----------------
class PresignedUploadRequest(BaseModel):
    filename: str = Field(min_length=3, max_length=255)
    content_type: str = Field(default="video/mp4")

class PresignedUploadResponse(BaseModel):
    upload_url: str
    s3_key: str
    public_url: str
    bucket: str


class MultipartUploadInitRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_type: str = Field(default="video/mp4", max_length=100)
    part_count: int = Field(ge=1, le=2000)


class MultipartPartItem(BaseModel):
    part_number: int = Field(ge=1, le=2000)
    etag: str = Field(min_length=1, max_length=128)


class MultipartUploadCompleteRequest(BaseModel):
    s3_key: str = Field(min_length=1, max_length=512)
    upload_id: str = Field(min_length=1, max_length=512)
    parts: List[MultipartPartItem] = Field(min_length=1, max_length=2000)


class MultipartUploadAbortRequest(BaseModel):
    s3_key: str = Field(min_length=1, max_length=512)
    upload_id: str = Field(min_length=1, max_length=512)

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
    access_count: int = 1
    access_history: List[datetime] = []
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
    video_offset_seconds: Optional[int] = Field(default=None, ge=0, le=86400)


class ModeratorLiveReplyRequest(BaseModel):
    author_name: str = Field(default="Equipe de Suporte", min_length=1, max_length=120)
    text: str = Field(min_length=1, max_length=2000)
    parent_uid: Optional[str] = Field(default=None, max_length=100)
    video_offset_seconds: Optional[int] = Field(default=None, ge=0, le=86400)
    save_to_script: bool = False


class AttendeeProgressRequest(BaseModel):
    lead_id: int = Field(ge=1)
    watch_time_seconds: int = Field(default=0, ge=0, le=86400)
    clicked_offer: Optional[bool] = None
    clicked_support_whatsapp: Optional[bool] = None

class WebinarLandingInfo(BaseModel):
    slug: str
    title: str
    transmission_type: str = "recorded"
    meet_url: Optional[str] = None
    schedule_type: str
    logo_url: Optional[str] = None
    landing_page_config: Optional[dict] = None
    tracking_pixels: Optional[dict] = None
    access_status: Optional[dict] = None
    duration_seconds: int
    base_viewers: int
    next_session_seconds: int
    next_session_formatted: str



class TranscriptSegmentItem(BaseModel):
    start: int = Field(ge=0)
    end: int = Field(ge=0)
    text: str = Field(min_length=1, max_length=2000)


class TranscribeVideoRequest(BaseModel):
    video_url: str = Field(min_length=8, max_length=2000)
    webinar_id: Optional[int] = None


class AudienceCountryDistributionItem(BaseModel):
    country: str = Field(..., min_length=2, max_length=60)
    percentage: int = Field(..., ge=1, le=100)
    language: str = Field(default="Português (BR)", min_length=2, max_length=60)


class GenerateChatScriptRequest(BaseModel):
    webinar_id: Optional[int] = None
    transcript: Optional[List[TranscriptSegmentItem]] = Field(default=None, max_length=5000)
    message_count: int = Field(default=30, ge=5, le=150)
    female_percentage: int = Field(default=50, ge=0, le=100)
    audience_countries: Optional[List[AudienceCountryDistributionItem]] = Field(default=None, max_length=15)
    include_replies: bool = Field(default=True)
    presenter_name: Optional[str] = Field(default="", max_length=120)
    admin_names: Optional[str] = Field(default="", max_length=500)
    reference_names: Optional[str] = Field(default="", max_length=500)
    extra_instructions: Optional[str] = Field(default="", max_length=1000)


class GenerateRetentionPinsRequest(BaseModel):
    webinar_id: Optional[int] = None
    transcript: Optional[List[TranscriptSegmentItem]] = Field(default=None, max_length=5000)
    max_pins: int = Field(default=6, ge=2, le=12)


class PollVoteRequest(BaseModel):
    option_id: str = Field(min_length=1, max_length=80)


class GenerateReactionBurstsRequest(BaseModel):
    webinar_id: Optional[int] = None
    transcript: Optional[List[TranscriptSegmentItem]] = Field(default=None, max_length=5000)
    max_bursts: int = Field(default=5, ge=1, le=15)
