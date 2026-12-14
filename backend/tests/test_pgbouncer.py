"""
Testes unitários para o suporte opcional ao PgBouncer (USE_PGBOUNCER / PGBOUNCER_DATABASE_URL).
Garante ativação condicional, normalização de URL, fallback seguro e preservação da URL direta
para migrações e backups (pg_dump).
"""
from unittest.mock import patch

from app.core.database import (
    PGBOUNCER_ACTIVE,
    direct_engine,
    engine,
    is_pgbouncer_enabled,
    normalize_db_url,
    resolve_database_urls,
)
from app.services.backup_service import parse_db_url


def test_pgbouncer_desativado_por_padrao_usa_conexao_direta():
    """Com USE_PGBOUNCER=false, app_db_url e direct_db_url apontam para o PostgreSQL direto."""
    app_url, direct_url, active = resolve_database_urls(
        direct_url="postgresql://postgres:senha@db:5432/hotwebina",
        use_pgbouncer=False,
        pgbouncer_url="postgresql://postgres:senha@pgbouncer:6432/hotwebina",
    )
    assert active is False
    assert app_url == "postgresql+psycopg2://postgres:senha@db:5432/hotwebina"
    assert direct_url == app_url


def test_pgbouncer_ativo_separa_url_da_api_e_url_direta():
    """Com USE_PGBOUNCER=true e URL válida, a API usa PgBouncer e direct_url permanece no Postgres direto."""
    app_url, direct_url, active = resolve_database_urls(
        direct_url="postgresql://postgres:senha@db:5432/hotwebina",
        use_pgbouncer=True,
        pgbouncer_url="postgresql://postgres:senha@pgbouncer:6432/hotwebina",
    )
    assert active is True
    assert app_url == "postgresql+psycopg2://postgres:senha@pgbouncer:6432/hotwebina"
    assert direct_url == "postgresql+psycopg2://postgres:senha@db:5432/hotwebina"
    assert normalize_db_url("sqlite:///./app.db") == "sqlite:///./app.db"


def test_pgbouncer_fallback_quando_url_vazia_ou_placeholder():
    """Se USE_PGBOUNCER=true mas a URL estiver vazia ou com placeholder, faz fallback seguro."""
    assert is_pgbouncer_enabled(use_pgbouncer=True, pgbouncer_url="") is False
    assert is_pgbouncer_enabled(use_pgbouncer=True, pgbouncer_url="postgresql://user:pass@seu-host:6432/db") is False
    assert is_pgbouncer_enabled(use_pgbouncer=True, pgbouncer_url="postgresql://user:pass@exemplo:6432/db") is False

    app_url, direct_url, active = resolve_database_urls(
        direct_url="postgresql://postgres:senha@db:5432/hotwebina",
        use_pgbouncer=True,
        pgbouncer_url="",
    )
    assert active is False
    assert app_url == direct_url


def test_consistencia_direct_engine_e_backup_sem_pgbouncer():
    """Valida que sem PgBouncer ativo direct_engine aponta para engine e backup_service lê DATABASE_URL direta."""
    if not PGBOUNCER_ACTIVE:
        assert direct_engine is engine

    with patch("app.services.backup_service.settings") as mock_settings:
        mock_settings.DATABASE_URL = "postgresql+psycopg2://postgres:secret@db:5432/hotwebina"
        mock_settings.USE_PGBOUNCER = True
        mock_settings.PGBOUNCER_DATABASE_URL = "postgresql+psycopg2://postgres:secret@pgbouncer:6432/hotwebina"
        parsed = parse_db_url()
        assert parsed["host"] == "db"
        assert parsed["port"] == "5432"
        assert parsed["database"] == "hotwebina"
