"""
Script de migração idempotente para adicionar colunas de curva de audiência (peak_viewers e peak_minute) em webinars.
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
            if "peak_viewers" not in cols:
                conn.execute(text("ALTER TABLE webinars ADD COLUMN peak_viewers INTEGER;"))
            if "peak_minute" not in cols:
                conn.execute(text("ALTER TABLE webinars ADD COLUMN peak_minute INTEGER;"))
        else:
            conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS peak_viewers INTEGER;"))
            conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS peak_minute INTEGER;"))
        conn.commit()
    logger.info("[Migração] Colunas peak_viewers e peak_minute verificadas/criadas em webinars.")


if __name__ == "__main__":
    migrate()
