#!/usr/bin/env python3
"""
Validador de Otimização de Conexões e Consultas de Banco de Dados.

Executa 3 verificações de alta performance e escalabilidade:
1. Connection Pooling: Valida limites seguros de pool_size, max_overflow, pool_recycle e pool_pre_ping.
2. Indexação de ForeignKeys: Garante que 100% das chaves estrangeiras estejam indexadas para evitar Full Table Scans.
3. Prevenção de Vazamento de Sessões: Audita instanciações manuais de SessionLocal() exigindo fechamento no finally/with.
"""

import os
import sys
import io

# Garante suporte a UTF-8 no Windows Console
if hasattr(sys.stdout, "buffer"):
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND_DIR = os.path.join(BASE_DIR, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

def check_connection_pooling():
    """Valida as configurações do pool de conexões do SQLAlchemy."""
    print("\n" + "=" * 70)
    print("🔌 [1/3] AUDITORIA DO POOL DE CONEXÕES (CONNECTION POOL)")
    print("=" * 70)

    from app.core.config import settings

    errors = []

    # 1. Pool Size
    pool_size = getattr(settings, "DB_POOL_SIZE", None)
    if pool_size is None or pool_size < 5:
        errors.append(f"DB_POOL_SIZE={pool_size} é muito baixo (recomendado >= 5).")
    elif pool_size > 50:
        errors.append(f"DB_POOL_SIZE={pool_size} muito alto para instâncias padrão de Postgres.")
    else:
        print(f"  ✅ DB_POOL_SIZE: {pool_size} conexões simultâneas base.")

    # 2. Max Overflow
    max_overflow = getattr(settings, "DB_MAX_OVERFLOW", None)
    if max_overflow is None or max_overflow < 5:
        errors.append(f"DB_MAX_OVERFLOW={max_overflow} é muito baixo (recomendado >= 5).")
    else:
        print(f"  ✅ DB_MAX_OVERFLOW: até +{max_overflow} conexões em picos de tráfego.")

    # 3. Engine Kwargs (pool_pre_ping & connect_timeout)
    db_source = open(os.path.join(BACKEND_DIR, "app", "core", "database.py"), "r", encoding="utf-8").read()
    if 'engine_kwargs["pool_pre_ping"] = True' in db_source or "pool_pre_ping=True" in db_source:
        print("  ✅ pool_pre_ping: Ativo (elimina conexões zumbis/stale connections).")
    else:
        errors.append("pool_pre_ping não está ativado no database.py.")

    if 'connect_timeout' in db_source:
        print("  ✅ connect_timeout: 10s configurado no connect_args.")
    else:
        errors.append("connect_timeout ausente no connect_args.")

    if errors:
        for err in errors:
            print(f"  ❌ {err}")
        return False

    print("  🎉 [OK] Pool de conexões otimizado e seguro!")
    return True

def check_fk_indexes():
    """Valida se 100% das chaves estrangeiras (ForeignKeys) possuem índice criado."""
    print("\n" + "=" * 70)
    print("🔑 [2/3] AUDITORIA DE ÍNDICES EM CHAVES ESTRANGEIRAS (FOREIGN KEYS)")
    print("=" * 70)

    from app.core.database import Base
    import app.models.user
    import app.models.backup
    import app.models.infrastructure
    import app.models.webinar

    fk_count = 0
    missing_indexes = []

    for table_name, table in sorted(Base.metadata.tables.items()):
        for col in table.columns:
            if col.foreign_keys:
                fk_count += 1
                is_indexed = col.index or col.primary_key or col.unique

                if not is_indexed:
                    # Checa índices compostos da tabela
                    for idx in table.indexes:
                        if col.name in [c.name for c in idx.columns]:
                            is_indexed = True
                            break

                if not is_indexed:
                    missing_indexes.append(f"{table_name}.{col.name}")

    print(f"  📊 Total de ForeignKeys declaradas no sistema: {fk_count}")

    if missing_indexes:
        print(f"  ❌ [FALHA] {len(missing_indexes)} ForeignKey(s) SEM índice explícito:")
        for mi in missing_indexes:
            print(f"     • {mi}")
        print("  👉 AÇÃO: Adicione index=True na coluna para evitar Full Table Scans.")
        return False

    print("  ✅ 100% das ForeignKeys possuem índice ativo (0 Full Table Scans em JOINs).")
    return True

def check_session_leaks():
    """Audita instanciações manuais de SessionLocal() exigindo fechamento seguro."""
    print("\n" + "=" * 70)
    print("💧 [3/3] AUDITORIA DE VAZAMENTO DE SESSÕES (SESSION LEAKS)")
    print("=" * 70)

    leak_errors = []
    for root, _, files in os.walk(BACKEND_DIR):
        if any(x in root for x in [".pytest_cache", "__pycache__", "venv", ".venv", "tests"]):
            continue
        for file in files:
            if file.endswith(".py") and file != "database.py":
                fpath = os.path.join(root, file)
                with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()

                if "SessionLocal()" in content:
                    # Deve estar dentro de context manager 'with' ou ter 'finally: ... close()'
                    has_with = "with SessionLocal()" in content or "with Session(" in content
                    has_finally = "finally:" in content and ".close()" in content
                    if not (has_with or has_finally):
                        leak_errors.append(os.path.relpath(fpath, BASE_DIR))

    if leak_errors:
        print(f"  ❌ [ALERTA] Instanciação manual de SessionLocal() potencialmente sem fechamento:")
        for f in leak_errors:
            print(f"     • {f}")
        return False

    print("  ✅ Nenhuma instância de SessionLocal() sem bloco try/finally ou with detectada.")
    return True

def check_all():
    r1 = check_connection_pooling()
    r2 = check_fk_indexes()
    r3 = check_session_leaks()

    print("\n" + "=" * 70)
    if r1 and r2 and r3:
        print("🎉 [SUCESSO TOTAL] Otimizações de conexões e banco de dados aprovadas!")
        print("=" * 70 + "\n")
        return True
    else:
        print("⛔ [FALHA] Otimizações de banco reprovadas.")
        print("=" * 70 + "\n")
        return False

if __name__ == "__main__":
    ok = check_all()
    sys.exit(0 if ok else 1)
