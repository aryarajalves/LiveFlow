"""
Script de migração idempotente para adicionar colunas de Sala de Replay e Engajamento Interativo em webinars.
Compatível com PostgreSQL e SQLite.
"""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import text
from app.core.database import direct_engine
from app.core.logger import logger


def migrate():
    dialect = direct_engine.dialect.name
    with direct_engine.connect() as conn:
        if dialect == "sqlite":
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(webinars)")).fetchall()}
            if "replay_enabled" not in cols:
                conn.execute(text("ALTER TABLE webinars ADD COLUMN replay_enabled BOOLEAN DEFAULT 0 NOT NULL;"))
            if "replay_expires_at" not in cols:
                conn.execute(text("ALTER TABLE webinars ADD COLUMN replay_expires_at TIMESTAMP;"))
            if "engagement_config" not in cols:
                conn.execute(text("ALTER TABLE webinars ADD COLUMN engagement_config JSON;"))
        else:
            conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS replay_enabled BOOLEAN DEFAULT FALSE NOT NULL;"))
            conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS replay_expires_at TIMESTAMP;"))
            conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS engagement_config JSON;"))
        conn.commit()
    logger.info("[Migração] Colunas replay_enabled, replay_expires_at e engagement_config verificadas/criadas em webinars.")


if __name__ == "__main__":
    migrate()
