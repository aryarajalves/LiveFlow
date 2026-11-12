"""
Script de migração para adicionar as colunas transmission_type e meet_url na tabela webinars:
- webinars.transmission_type (VARCHAR(50) DEFAULT 'recorded')
- webinars.meet_url (TEXT NULL)

Permite ao produtor configurar se o evento é uma transmissão gravada/simulada
ou uma reunião ao vivo externa (ex: Google Meet).
Executável em PostgreSQL e SQLite.
"""
from sqlalchemy import text
from app.core.database import engine

def migrate():
    print("Iniciando migração das colunas transmission_type e meet_url na tabela webinars...")
    with engine.connect() as conn:
        conn.execute(text("""
            ALTER TABLE webinars 
            ADD COLUMN IF NOT EXISTS transmission_type VARCHAR(50) DEFAULT 'recorded';
        """))
        conn.execute(text("""
            ALTER TABLE webinars 
            ADD COLUMN IF NOT EXISTS meet_url TEXT NULL;
        """))
        conn.commit()
    print("Migração das colunas transmission_type e meet_url concluída com sucesso!")

if __name__ == "__main__":
    migrate()
