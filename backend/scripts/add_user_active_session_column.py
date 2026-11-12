"""
Script de migração para adicionar a coluna active_session_id na tabela users:
- users.active_session_id (VARCHAR NULL)

Permite rastrear o identificador da sessão ativa do usuário para impor sessão única por conta.
Se o mesmo usuário efetuar login em outro dispositivo ou navegador, a sessão anterior é invalidada.
Executável em PostgreSQL e SQLite.
"""
from sqlalchemy import text
from app.core.database import engine

def migrate():
    print("Iniciando migração da coluna active_session_id na tabela users...")
    with engine.connect() as conn:
        conn.execute(text("""
            ALTER TABLE users 
            ADD COLUMN IF NOT EXISTS active_session_id VARCHAR(100) NULL;
        """))
        conn.commit()
    print("Migração da coluna active_session_id concluída com sucesso!")

if __name__ == "__main__":
    migrate()
