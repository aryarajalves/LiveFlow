"""
Script de migração para adicionar a coluna logo_url na tabela webinars:
- webinars.logo_url (TEXT NULL)

Armazena a URL da logo customizada da transmissão para exibição na Landing Page e na Sala de Live.
Executável em PostgreSQL e SQLite.
"""
from sqlalchemy import text
from app.core.database import engine

def migrate():
    print("Iniciando migração da coluna logo_url na tabela webinars...")
    with engine.connect() as conn:
        conn.execute(text("""
            ALTER TABLE webinars 
            ADD COLUMN IF NOT EXISTS logo_url TEXT NULL;
        """))
        conn.commit()
    print("Migração da coluna logo_url concluída com sucesso!")

if __name__ == "__main__":
    migrate()
