"""
Script de migração idempotente: adiciona colunas video_offset_seconds e is_moderator em meet_chat_messages.
Compatível com PostgreSQL e SQLite.
"""
from sqlalchemy import inspect, text

from app.core.database import engine


def run_migration():
    print("Iniciando migração de video_offset_seconds e is_moderator em meet_chat_messages...")
    inspector = inspect(engine)
    if "meet_chat_messages" not in inspector.get_table_names():
        print("Tabela meet_chat_messages ainda não existe; será criada pelo Base.metadata.create_all.")
        return

    existing_cols = {col["name"] for col in inspector.get_columns("meet_chat_messages")}
    with engine.connect() as conn:
        if "video_offset_seconds" not in existing_cols:
            conn.execute(text("ALTER TABLE meet_chat_messages ADD COLUMN video_offset_seconds INTEGER;"))
        if "is_moderator" not in existing_cols:
            conn.execute(text("ALTER TABLE meet_chat_messages ADD COLUMN is_moderator BOOLEAN DEFAULT FALSE NOT NULL;"))
        conn.commit()
    print("Migração concluída com sucesso!")


if __name__ == "__main__":
    run_migration()
