"""
Script de migração idempotente para adicionar colunas de cronômetro regressivo (countdown_label e hide_when_expired) em webinar_offers.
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
            if "countdown_label" not in cols:
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN countdown_label VARCHAR(120) DEFAULT 'Bônus especial expira em';"))
            if "hide_when_expired" not in cols:
                conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN hide_when_expired BOOLEAN DEFAULT 0 NOT NULL;"))
        else:
            conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS countdown_label VARCHAR(120) DEFAULT 'Bônus especial expira em';"))
            conn.execute(text("ALTER TABLE webinar_offers ADD COLUMN IF NOT EXISTS hide_when_expired BOOLEAN DEFAULT FALSE NOT NULL;"))
        conn.commit()
    logger.info("[Migração] Colunas countdown_label e hide_when_expired verificadas/criadas em webinar_offers.")


if __name__ == "__main__":
    migrate()
