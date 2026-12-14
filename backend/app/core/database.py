from contextlib import contextmanager
from typing import Optional, Tuple
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from app.core.config import settings
from app.core.logger import logger

_URL_PLACEHOLDERS = ("seu-", "sua-", "exemplo")


def normalize_db_url(raw_url: str) -> str:
    """Normaliza prefixo postgresql:// para postgresql+psycopg2://."""
    url = (raw_url or "").strip()
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return url


def is_pgbouncer_enabled(
    use_pgbouncer: Optional[bool] = None,
    pgbouncer_url: Optional[str] = None,
) -> bool:
    """Verifica se o modo PgBouncer está ativo e possui uma URL válida configurada."""
    enabled = settings.USE_PGBOUNCER if use_pgbouncer is None else bool(use_pgbouncer)
    if not enabled:
        return False

    candidate = (settings.PGBOUNCER_DATABASE_URL if pgbouncer_url is None else pgbouncer_url) or ""
    candidate = candidate.strip()
    if not candidate or any(p in candidate.lower() for p in _URL_PLACEHOLDERS):
        logger.warning(
            "[DB] USE_PGBOUNCER está ativado, mas PGBOUNCER_DATABASE_URL está vazia ou com placeholder. "
            "Mantendo conexão direta com o banco."
        )
        return False
    return True


def resolve_database_urls(
    direct_url: Optional[str] = None,
    use_pgbouncer: Optional[bool] = None,
    pgbouncer_url: Optional[str] = None,
) -> Tuple[str, str, bool]:
    """Retorna (app_db_url, direct_db_url, pgbouncer_active) com fallback seguro."""
    direct = normalize_db_url(settings.DATABASE_URL if direct_url is None else direct_url)
    if is_pgbouncer_enabled(use_pgbouncer=use_pgbouncer, pgbouncer_url=pgbouncer_url):
        bouncer = normalize_db_url(settings.PGBOUNCER_DATABASE_URL if pgbouncer_url is None else pgbouncer_url)
        return bouncer, direct, True
    return direct, direct, False


def build_db_engine(
    url: str,
    pool_size: Optional[int] = None,
    max_overflow: Optional[int] = None,
):
    """Cria uma instância de engine SQLAlchemy configurada para SQLite ou PostgreSQL."""
    normalized = normalize_db_url(url)
    if normalized.startswith("sqlite"):
        return create_engine(normalized, connect_args={"check_same_thread": False})

    connect_args = {"connect_timeout": 10}
    engine_kwargs = {
        "pool_size": settings.DB_POOL_SIZE if pool_size is None else pool_size,
        "max_overflow": settings.DB_MAX_OVERFLOW if max_overflow is None else max_overflow,
        "pool_recycle": 1800,
        "pool_pre_ping": True,
    }
    return create_engine(normalized, connect_args=connect_args, **engine_kwargs)


db_url, direct_db_url, PGBOUNCER_ACTIVE = resolve_database_urls()
engine = build_db_engine(db_url)

if PGBOUNCER_ACTIVE:
    direct_engine = build_db_engine(direct_db_url, pool_size=2, max_overflow=3)
    logger.info("[DB] PgBouncer ATIVO para conexões da API (migrações e backups permanecem na conexão direta).")
else:
    direct_engine = engine

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def open_db_session(app=None):
    """Abre uma sessão curta de banco de dados (compatível com dependency_overrides) e fecha ao sair."""
    db_provider = (getattr(app, "dependency_overrides", None) or {}).get(get_db, get_db)
    gen = db_provider()
    db = next(gen)
    try:
        yield db
    finally:
        gen.close()
