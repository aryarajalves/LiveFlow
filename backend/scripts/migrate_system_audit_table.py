"""
Script de migração para criação da tabela system_health_audits.
Executável tanto em PostgreSQL quanto em SQLite.
"""
from sqlalchemy import text

from app.core.database import engine


def migrate():
    print("Iniciando migração da tabela system_health_audits...")
    dialect = engine.dialect.name
    pk_def = "INTEGER PRIMARY KEY AUTOINCREMENT" if dialect == "sqlite" else "SERIAL PRIMARY KEY"
    json_def = "JSON" if dialect == "sqlite" else "JSONB"

    with engine.connect() as conn:
        conn.execute(text(f"""
            CREATE TABLE IF NOT EXISTS system_health_audits (
                id {pk_def},
                trigger_type VARCHAR(20) NOT NULL DEFAULT 'manual',
                status VARCHAR(20) NOT NULL DEFAULT 'ok',
                triggered_by_user_id INTEGER NULL,
                duration_ms FLOAT NOT NULL DEFAULT 0.0,
                error_count INTEGER NOT NULL DEFAULT 0,
                warning_count INTEGER NOT NULL DEFAULT 0,
                avg_db_query_ms FLOAT NOT NULL DEFAULT 0.0,
                max_db_query_ms FLOAT NOT NULL DEFAULT 0.0,
                total_sql_queries INTEGER NOT NULL DEFAULT 0,
                issues_json {json_def} NOT NULL DEFAULT '[]',
                perf_metrics_json {json_def} NOT NULL DEFAULT '{{}}',
                created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS ix_system_health_audits_created_at
            ON system_health_audits (created_at DESC);
        """))
        conn.commit()
    print("Migração da tabela system_health_audits concluída com sucesso!")


if __name__ == "__main__":
    migrate()
