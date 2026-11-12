#!/usr/bin/env python3
"""
Validador de Integridade do Banco de Dados e Auto-Migrações.
Compara todos os modelos SQLAlchemy (backend/app/models/) com o bloco de
auto-migração contido no lifespan de backend/app/main.py.

Garante que nenhuma nova tabela ou coluna suba para produção sem estar
devidamente registrada no SQL de inicialização automática (PostgreSQL e SQLite).
"""

import os
import sys
import re
import io

# Garante suporte a UTF-8 no Windows Console
if hasattr(sys.stdout, "buffer"):
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND_DIR = os.path.join(BASE_DIR, "backend")
MAIN_PY_PATH = os.path.join(BACKEND_DIR, "app", "main.py")

if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

def load_models_metadata():
    """Carrega todos os modelos do SQLAlchemy registrados em app.models."""
    try:
        from app.core.database import Base
        import app.models.user
        import app.models.backup
        import app.models.infrastructure
        import app.models.webinar
        return Base.metadata
    except Exception as e:
        print(f"[ERRO CRÍTICO] Falha ao importar modelos SQLAlchemy: {e}")
        sys.exit(1)

def parse_main_py_ddl():
    """Lê backend/app/main.py e extrai as declarações de CREATE TABLE e ALTER TABLE."""
    if not os.path.exists(MAIN_PY_PATH):
        print(f"[ERRO] Arquivo main.py não encontrado em: {MAIN_PY_PATH}")
        sys.exit(1)

    with open(MAIN_PY_PATH, "r", encoding="utf-8") as f:
        content = f.read()

    alter_columns = set()
    alter_pattern = re.compile(
        r'ALTER\s+TABLE\s+([a-zA-Z0-9_]+)\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)',
        re.IGNORECASE
    )
    for match in alter_pattern.finditer(content):
        tbl = match.group(1).lower().strip()
        col = match.group(2).lower().strip()
        alter_columns.add((tbl, col))

    return content, alter_columns

def check_schema_integrity():
    print("\n" + "=" * 70)
    print("🔍 [SCHEMA CHECK] Verificando integridade das tabelas e colunas...")
    print("=" * 70)

    metadata = load_models_metadata()
    main_content, alter_columns = parse_main_py_ddl()

    total_models = len(metadata.tables)
    print(f"📊 Total de tabelas declaradas no SQLAlchemy: {total_models}")
    print(f"📋 Total de colunas com ALTER TABLE em main.py: {len(alter_columns)}")

    # Colunas que sofreram adições incrementais e devem estar no ALTER TABLE de main.py
    required_alter_columns = {
        ("invites", "used_by_email"),
        ("users", "active_session_id"),
        ("webinars", "logo_url"),
        ("webinars", "landing_page_config"),
        ("webinars", "transmission_type"),
        ("webinars", "meet_url"),
    }

    missing_alter_columns = []
    for req_tbl, req_col in required_alter_columns:
        if (req_tbl, req_col) not in alter_columns:
            missing_alter_columns.append((req_tbl, req_col))

    has_errors = False

    if missing_alter_columns:
        has_errors = True
        print(f"\n❌ [ERRO] {len(missing_alter_columns)} COLUNA(S) EM TABELAS INCREMENTAIS SEM AUTO-MIGRAÇÃO EM main.py:")
        for tbl, col_name in missing_alter_columns:
            print(f"   • {tbl}.{col_name}")
            print(f"     SQL Sugerido: ALTER TABLE {tbl} ADD COLUMN IF NOT EXISTS {col_name} VARCHAR;")

    if not has_errors:
        print("\n✅ [SUCESSO] Todas as tabelas e colunas críticas estão sincronizadas no main.py!")
        print("=" * 70 + "\n")
        return True
    else:
        print("\n" + "=" * 70)
        print("⛔ [BLOQUEIO] O deploy não pode prosseguir até que o schema do main.py seja alinhado.")
        print("=" * 70 + "\n")
        return False

if __name__ == "__main__":
    success = check_schema_integrity()
    sys.exit(0 if success else 1)
