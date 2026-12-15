from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import engine, direct_engine, Base, SessionLocal
from app.core.security import get_password_hash
from app.core.logger import configure_uvicorn_logging, logger
from app.models.user import User
from app.models.backup import BackupSchedule, BackupHistory
from app.models.infrastructure import SystemAlertConfig, SystemPeakMetric, SystemConnectionHistory
from app.models.system_audit import SystemHealthAudit
from app.models.webinar import Webinar, WebinarChatMessage, WebinarOffer, WebinarAttendee
from app.api.v1.api import api_router
from app.services.scheduler import is_in_process_scheduler_enabled, scheduler, setup_scheduler

def init_superadmin():
    db: Session = SessionLocal()
    try:
        superadmin = db.query(User).filter(User.role == "superadmin").first()
        if not superadmin:
            # Check if email is used or create initial superadmin
            existing_email = db.query(User).filter(User.email == settings.SUPERADMIN_EMAIL).first()
            if not existing_email:
                superadmin = User(
                    email=settings.SUPERADMIN_EMAIL,
                    name=settings.SUPERADMIN_NAME,
                    hashed_password=get_password_hash(settings.SUPERADMIN_PASSWORD),
                    role="superadmin",
                    is_active=True
                )
                db.add(superadmin)
                db.commit()
            else:
                existing_email.role = "superadmin"
                existing_email.hashed_password = get_password_hash(settings.SUPERADMIN_PASSWORD)
                existing_email.name = settings.SUPERADMIN_NAME
                db.commit()
        else:
            # Superadmin exists: sync email, name and password from env if user updated .env
            superadmin.email = settings.SUPERADMIN_EMAIL
            superadmin.name = settings.SUPERADMIN_NAME
            superadmin.hashed_password = get_password_hash(settings.SUPERADMIN_PASSWORD)
            superadmin.is_active = True
            db.commit()
    finally:
        db.close()

@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_uvicorn_logging()
    # Retry loop com backoff para aguardar o Postgres iniciar com segurança
    import time
    for attempt in range(1, 11):
        try:
            Base.metadata.create_all(bind=direct_engine)
            break
        except Exception as e:
            if attempt == 10:
                logger.error(f"Falha ao conectar com o banco de dados após 10 tentativas: {e}")
                raise e
            logger.warning(f"Banco de dados ainda iniciando (tentativa {attempt}/10). Aguardando 2s...")
            time.sleep(2)

    # Ensure columns exist on already created tables
    try:
        with direct_engine.connect() as conn:
            from sqlalchemy import text
            try:
                conn.execute(text("ALTER TABLE invites ADD COLUMN IF NOT EXISTS used_by_email VARCHAR;"))
                conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS active_session_id VARCHAR(100);"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS logo_url TEXT;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS landing_page_config JSON;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS transmission_type VARCHAR(50) DEFAULT 'recorded';"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS meet_url TEXT;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS video_transcript JSON;"))
                conn.execute(text("ALTER TABLE meet_chat_messages ADD COLUMN IF NOT EXISTS video_offset_seconds INTEGER;"))
                conn.execute(text("ALTER TABLE meet_chat_messages ADD COLUMN IF NOT EXISTS is_moderator BOOLEAN DEFAULT FALSE NOT NULL;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS retention_pins JSON;"))
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS support_whatsapp_number VARCHAR(30);"))
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS support_whatsapp_message VARCHAR(500);"))
                conn.execute(text("ALTER TABLE webinar_attendees ADD COLUMN IF NOT EXISTS clicked_support_whatsapp BOOLEAN DEFAULT FALSE NOT NULL;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS peak_viewers INTEGER;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS peak_minute INTEGER;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS replay_enabled BOOLEAN DEFAULT FALSE NOT NULL;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS replay_expires_at TIMESTAMP;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS engagement_config JSON;"))
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS countdown_label VARCHAR(120) DEFAULT 'Bônus especial expira em';"))
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS hide_when_expired BOOLEAN DEFAULT FALSE NOT NULL;"))
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS min_spots INTEGER DEFAULT 2 NOT NULL;"))
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS spots_schedule JSON;"))
                conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS webhook_config JSON;"))
                conn.execute(text("ALTER TABLE webinar_attendees ADD COLUMN IF NOT EXISTS fired_webhook_events JSON;"))
                conn.commit()
            except Exception:
                pass
    except Exception as e:
        logger.warning(f"Aviso na verificação de colunas adicionais: {e}")

    # Seed initial superadmin from env
    init_superadmin()
    # Inicializa agendador apenas quando configurado para rodar no processo da API
    # (em ambientes com serviço worker dedicado, o container worker assume o APScheduler)
    if is_in_process_scheduler_enabled():
        setup_scheduler()
    else:
        logger.info("Scheduler em processo da API desativado (delegado ao serviço worker dedicado).")
    yield
    # Finaliza scheduler se estiver rodando
    if scheduler.running:
        scheduler.shutdown()

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=lifespan
)

cors_origins = settings.CORS_ORIGINS
logger.info(f"[CORS] Origens autorizadas: {cors_origins}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Erro inesperado em {request.method} {request.url.path}: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Erro interno do servidor. Tente novamente mais tarde."}
    )

app.include_router(api_router, prefix=settings.API_V1_STR)

@app.get("/health")
def health_check():
    return {"status": "ok", "app": settings.PROJECT_NAME}

@app.get("/")
def root():
    return {"message": f"Bem-vindo ao {settings.PROJECT_NAME}"}
