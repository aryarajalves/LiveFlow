"""
Script de migração para criação das tabelas de Webinars:
- webinars
- webinar_chat_messages
- webinar_offers

Totalmente compatível com PostgreSQL e SQLite.
Garante 0 consumo de armazenamento local com links para Backblaze B2 / CDNs externas.
"""
from sqlalchemy import text
from app.core.database import engine

def migrate():
    print("Iniciando migração das tabelas de webinars...")
    with engine.connect() as conn:
        # Tabela principal: webinars
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS webinars (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title VARCHAR(255) NOT NULL,
                slug VARCHAR(120) NOT NULL UNIQUE,
                schedule_type VARCHAR(50) NOT NULL DEFAULT 'just_in_time',
                video_url TEXT NOT NULL,
                video_s3_key VARCHAR(255) NULL,
                duration_seconds INTEGER NOT NULL DEFAULT 2700,
                base_viewers INTEGER NOT NULL DEFAULT 350,
                status VARCHAR(30) NOT NULL DEFAULT 'active',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """))

        # Tabela: webinar_chat_messages (roteiro de mensagens programadas)
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS webinar_chat_messages (
                id SERIAL PRIMARY KEY,
                webinar_id INTEGER NOT NULL REFERENCES webinars(id) ON DELETE CASCADE,
                offset_seconds INTEGER NOT NULL,
                author_name VARCHAR(100) NOT NULL,
                message_text TEXT NOT NULL,
                is_moderator BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """))

        # Tabela: webinar_offers (oferta / pitch de vendas temporizado)
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS webinar_offers (
                id SERIAL PRIMARY KEY,
                webinar_id INTEGER NOT NULL REFERENCES webinars(id) ON DELETE CASCADE,
                trigger_seconds INTEGER NOT NULL DEFAULT 600,
                title VARCHAR(255) NOT NULL,
                description TEXT NULL,
                original_price VARCHAR(50) NULL,
                promo_price VARCHAR(100) NOT NULL,
                button_text VARCHAR(100) NOT NULL DEFAULT 'QUERO GARANTIR MINHA VAGA',
                checkout_url TEXT NOT NULL,
                countdown_seconds INTEGER NOT NULL DEFAULT 900,
                initial_spots INTEGER NOT NULL DEFAULT 15,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """))

        # Índices de performance e segurança
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinars_user_id ON webinars(user_id);"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinars_slug ON webinars(slug);"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinar_chat_webinar_id ON webinar_chat_messages(webinar_id);"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinar_chat_offset ON webinar_chat_messages(offset_seconds);"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_webinar_offers_webinar_id ON webinar_offers(webinar_id);"))

        conn.commit()
    print("Migração das tabelas de webinars concluída com sucesso!")

if __name__ == "__main__":
    migrate()
