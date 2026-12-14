"""
Script de migração idempotente: adiciona colunas de retenção e suporte WhatsApp
em webinars, webinar_offers e webinar_attendees. Compatível com PostgreSQL e SQLite.
"""
from sqlalchemy import inspect, text

from app.core.database import engine


MIGRATIONS = [
    ("webinars", "retention_pins", "ALTER TABLE webinars ADD COLUMN retention_pins JSON;"),
    ("webinar_offers", "support_whatsapp_number", "ALTER TABLE webinar_offers ADD COLUMN support_whatsapp_number VARCHAR(30);"),
    ("webinar_offers", "support_whatsapp_message", "ALTER TABLE webinar_offers ADD COLUMN support_whatsapp_message VARCHAR(500);"),
    ("webinar_attendees", "clicked_support_whatsapp", "ALTER TABLE webinar_attendees ADD COLUMN clicked_support_whatsapp BOOLEAN DEFAULT FALSE NOT NULL;"),
]


def run_migration():
    print("Iniciando migração das colunas de retenção e suporte WhatsApp...")
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())

    with engine.connect() as conn:
        for table_name, col_name, sql_stmt in MIGRATIONS:
            if table_name not in tables:
                print(f"Tabela {table_name} ainda não existe; será criada pelo Base.metadata.create_all.")
                continue
            existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
            if col_name not in existing_cols:
                conn.execute(text(sql_stmt))
                print(f"Coluna {table_name}.{col_name} adicionada.")
        conn.commit()
    print("Migração concluída com sucesso!")


if __name__ == "__main__":
    run_migration()
