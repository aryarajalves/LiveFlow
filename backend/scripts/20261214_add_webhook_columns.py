"""
Script de migração idempotente para adicionar suporte a Webhooks de saída por webinar:
- webinars.webhook_config (JSON)
- webinar_attendees.fired_webhook_events (JSON)

Compatível com PostgreSQL e SQLite.
"""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import inspect, text

from app.core.database import engine


def run_migration():
    dialect = engine.dialect.name
    with engine.connect() as conn:
        if dialect == "postgresql":
            conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS webhook_config JSON;"))
            conn.execute(text("ALTER TABLE webinar_attendees ADD COLUMN IF NOT EXISTS fired_webhook_events JSON;"))
            conn.commit()
        else:
            insp = inspect(conn)
            webinar_cols = {c["name"] for c in insp.get_columns("webinars")}
            if "webhook_config" not in webinar_cols:
                conn.execute(text("ALTER TABLE webinars ADD COLUMN webhook_config JSON;"))
            attendee_cols = {c["name"] for c in insp.get_columns("webinar_attendees")}
            if "fired_webhook_events" not in attendee_cols:
                conn.execute(text("ALTER TABLE webinar_attendees ADD COLUMN fired_webhook_events JSON;"))
            conn.commit()
    print(f"✅ Migração de Webhooks concluída com sucesso ({dialect}).")


if __name__ == "__main__":
    run_migration()
