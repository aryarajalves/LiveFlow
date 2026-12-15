"""
Script de migração idempotente para adicionar colunas de escassez dinâmica (min_spots e spots_schedule) em webinar_offers.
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
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(webinar_offers)")).fetchall()}
            if "min_spots" not in cols:
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN min_spots INTEGER DEFAULT 2 NOT NULL;"))
            if "spots_schedule" not in cols:
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN spots_schedule JSON;"))
        else:
            conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS min_spots INTEGER DEFAULT 2 NOT NULL;"))
            conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS spots_schedule JSON;"))
        conn.commit()
    logger.info("[Migração] Colunas min_spots e spots_schedule verificadas/criadas em webinar_offers.")


if __name__ == "__main__":
    migrate()
