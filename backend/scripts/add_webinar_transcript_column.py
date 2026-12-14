"""
Script de migração para adicionar a coluna video_transcript na tabela webinars.
Executável tanto em PostgreSQL quanto em SQLite.
"""
from sqlalchemy import text

from app.core.database import engine


def migrate():
    print("Iniciando migração da coluna video_transcript em webinars...")
    dialect = engine.dialect.name
    with engine.connect() as conn:
        if dialect == "sqlite":
            cols = [row[1] for row in conn.execute(text("PRAGMA table_info(webinars);")).fetchall()]
            if "video_transcript" not in cols:
                conn.execute(text("ALTER TABLE webinars ADD COLUMN video_transcript JSON;"))
        else:
            conn.execute(text("ALTER TABLE webinars ADD COLUMN IF NOT EXISTS video_transcript JSON;"))
        conn.commit()
    print("Migração de video_transcript concluída com sucesso!")


if __name__ == "__main__":
    migrate()
