"""
Script de migração para adicionar a coluna landing_page_config na tabela webinars:
- webinars.landing_page_config (JSON/TEXT NULL)

Armazena as configurações e textos customizáveis da página de captura/inscrição
(headline, subtítulo, bullets de benefícios, prova social e botão de ação).
Executável em PostgreSQL e SQLite.
"""
from sqlalchemy import text
from app.core.database import engine

def migrate():
    print("Iniciando migração da coluna landing_page_config na tabela webinars...")
    with engine.connect() as conn:
        conn.execute(text("""
            ALTER TABLE webinars 
            ADD COLUMN IF NOT EXISTS landing_page_config JSON NULL;
        """))
        conn.commit()
    print("Migração da coluna landing_page_config concluída com sucesso!")

if __name__ == "__main__":
    migrate()
