"""
Script de migração para criação da tabela de inscritos/leads:
- webinar_attendees

Armazena Nome, WhatsApp, E-mail, UTMs e métricas de engajamento do lead.
Executável em PostgreSQL e SQLite.
"""
from sqlalchemy import text
from app.core.database import engine

def migrate():
    print("Iniciando migração da tabela webinar_attendees...")
    with engine.connect() as conn:
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS webinar_attendees (
                id SERIAL PRIMARY KEY,
                webinar_id INTEGER NOT NULL REFERENCES webinars(id) ON DELETE CASCADE,
                name VARCHAR(120) NOT NULL,
                email VARCHAR(255) NULL,
                phone VARCHAR(30) NOT NULL,
                session_type VARCHAR(50) NOT NULL DEFAULT 'just_in_time',
                session_time TIMESTAMP WITH TIME ZONE NULL,
                watch_time_seconds INTEGER NOT NULL DEFAULT 0,
                clicked_offer BOOLEAN NOT NULL DEFAULT FALSE,
                utm_source VARCHAR(100) NULL,
                utm_medium VARCHAR(100) NULL,
                utm_campaign VARCHAR(100) NULL,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """))

        # Índices de performance
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinar_attendees_webinar_id ON webinar_attendees(webinar_id);"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinar_attendees_phone ON webinar_attendees(phone);"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinar_attendees_email ON webinar_attendees(email);"))

        conn.commit()
    print("Migração da tabela webinar_attendees concluída com sucesso!")

if __name__ == "__main__":
    migrate()
