import os
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_LOCAL_CORS_ORIGINS = ["http://localhost:7080", "http://localhost:5173"]


def parse_cors_origins(raw_origins: str) -> list[str]:
    """Converte string separada por vírgulas em lista única e normalizada de origens CORS."""
    origins: list[str] = []
    for item in (raw_origins or "").split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins or list(_DEFAULT_LOCAL_CORS_ORIGINS)


class Settings(BaseSettings):
    PROJECT_NAME: str = "Projeto Base"
    API_V1_STR: str = "/api/v1"
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:7080,http://localhost:5173")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./app.db")
    DB_POOL_SIZE: int = int(os.getenv("DB_POOL_SIZE", "20"))
    DB_MAX_OVERFLOW: int = int(os.getenv("DB_MAX_OVERFLOW", "30"))
    # PgBouncer (Opcional - pooler externo para múltiplos containers/workers sem estourar o PostgreSQL)
    USE_PGBOUNCER: bool = os.getenv("USE_PGBOUNCER", "false").strip().lower() in ("1", "true", "yes", "on")
    PGBOUNCER_DATABASE_URL: str = os.getenv("PGBOUNCER_DATABASE_URL", "")

    SECRET_KEY: str = os.getenv("SECRET_KEY", "supersecret-jwt-key-projeto-base-981273491")
    ALGORITHM: str = "HS256"
    # 0 ou negativo desativa a expiração automática por tempo do token JWT
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 0

    @field_validator("ACCESS_TOKEN_EXPIRE_MINUTES", mode="before")
    @classmethod
    def parse_access_token_expire_minutes(cls, value):
        if value is None or (isinstance(value, str) and not value.strip()):
            return 0
        return int(value)

    # Pepper for password hashing (kept secret on the server)
    SECURITY_PASSWORD_PEPPER: str = os.getenv("SECURITY_PASSWORD_PEPPER", "custom-pepper-salt-projeto-base-secure-key-2026")

    # Super Admin credentials from ENV
    SUPERADMIN_EMAIL: str = os.getenv("SUPERADMIN_EMAIL", "aryarajmarketing@gmail.com")
    SUPERADMIN_PASSWORD: str = os.getenv("SUPERADMIN_PASSWORD", "SuperAdmin@2026!")
    SUPERADMIN_NAME: str = os.getenv("SUPERADMIN_NAME", "Super Admin")

    # Brevo Email API
    BREVO_API_KEY: str = os.getenv("BREVO_API_KEY", "")
    BREVO_SENDER_EMAIL: str = os.getenv("BREVO_SENDER_EMAIL", "")
    BREVO_SENDER_NAME: str = os.getenv("BREVO_SENDER_NAME", "Projeto Base")

    # Backblaze B2 / AWS S3 Configs para Backup Automático (Suporta tanto B2_* quanto BACKBLAZE_*)
    B2_ENDPOINT_URL: str = os.getenv("BACKBLAZE_ENDPOINT_URL") or os.getenv("B2_ENDPOINT_URL", "")
    B2_KEY_ID: str = os.getenv("BACKBLAZE_KEY_ID") or os.getenv("B2_KEY_ID", "")
    B2_APPLICATION_KEY: str = os.getenv("BACKBLAZE_APPLICATION_KEY") or os.getenv("B2_APPLICATION_KEY", "")
    B2_BUCKET_NAME: str = os.getenv("BACKBLAZE_BUCKET_NAME") or os.getenv("B2_BUCKET_NAME", "")
    BACKBLAZE_CDN_URL: str = os.getenv("BACKBLAZE_CDN_URL", "")
    B2_FOLDER: str = os.getenv("B2_FOLDER", "projetobase/backups/")
    B2_RETENTION_MAX: int = int(os.getenv("B2_RETENTION_MAX", "30"))

    # LiveKit SFU (Opcional - escala para 100+ participantes no LiveFlow Meet)
    LIVEKIT_URL: str = os.getenv("LIVEKIT_URL", "")
    LIVEKIT_API_KEY: str = os.getenv("LIVEKIT_API_KEY", "")
    LIVEKIT_API_SECRET: str = os.getenv("LIVEKIT_API_SECRET", "")

    # OpenAI (Opcional - transcrição Whisper e geração de roteiro de chat com IA)
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    OPENAI_CHAT_MODEL: str = os.getenv("OPENAI_CHAT_MODEL", "gpt-4o-mini")

    # Worker dedicado (desativa o scheduler dentro da API quando o container worker está ativo)
    ENABLE_IN_PROCESS_SCHEDULER: bool = os.getenv("ENABLE_IN_PROCESS_SCHEDULER", "false").strip().lower() in ("1", "true", "yes", "on")
    WORKER_POLL_INTERVAL_SECONDS: int = int(os.getenv("WORKER_POLL_INTERVAL_SECONDS", "30"))

    @property
    def CORS_ORIGINS(self) -> list[str]:
        """Lista de origens do frontend autorizadas no CORS."""
        return parse_cors_origins(self.FRONTEND_URL)

    model_config = SettingsConfigDict(case_sensitive=True)

settings = Settings()
