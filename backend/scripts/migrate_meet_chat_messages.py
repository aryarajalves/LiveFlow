"""
Script de migração para criação da tabela de histórico do chat do LiveFlow Meet:
- meet_chat_messages

Armazena mensagens do Chat Geral e Chat Admins, threads, reações e timestamp em ms.
Executável em PostgreSQL e SQLite.
"""
from app.core.database import engine
from app.models.webinar import MeetChatMessage


def migrate():
    print("Iniciando migração da tabela meet_chat_messages...")
    MeetChatMessage.__table__.create(bind=engine, checkfirst=True)
    print("Migração da tabela meet_chat_messages concluída com sucesso!")


if __name__ == "__main__":
    migrate()
