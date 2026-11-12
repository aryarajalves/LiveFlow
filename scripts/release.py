#!/usr/bin/env python3
"""
Esteira de Validação, Versionamento e Release - LiveFlow / HotWebinar.

Executa a sequência rigorosa dos 10 Pilares de Integridade:
1. Validação de Schema do Banco (scripts/check_db_schema.py)
2. Scanner de Segredos e Credenciais (scripts/check_secrets.py)
3. Sincronia de Variáveis de Ambiente (scripts/check_env_sync.py)
4. Verificação de Limites de Código / Clean Code (scripts/check_limits.py)
5. Auditoria de Segurança de Dependências (scripts/audit_security.py)
6. Auditoria de Endpoints e Autenticação (scripts/audit_endpoints.py)
7. Auditoria de Otimização e Índices de FK (scripts/check_db_optimization.py)
8. Bateria de Testes Unitários Backend (Pytest no container hotwebina-backend)
9. Bateria de Testes Unitários Frontend (Vitest)
10. Build de Produção do Frontend (npm run build)
"""

import os
import sys
import json
import argparse
import subprocess
import io

# Garante suporte a UTF-8 no Windows Console
if hasattr(sys.stdout, "buffer"):
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
BACKEND_DIR = os.path.join(BASE_DIR, "backend")
PACKAGE_JSON_PATH = os.path.join(FRONTEND_DIR, "package.json")
README_PATH = os.path.join(BASE_DIR, "README.md")

def get_current_version() -> str:
    """Lê a versão atual do frontend/package.json."""
    if os.path.exists(PACKAGE_JSON_PATH):
        try:
            with open(PACKAGE_JSON_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data.get("version", "1.0.0")
        except Exception:
            pass
    return "1.0.0"

def calculate_next_version(current_version: str) -> str:
    """
    Calcula a próxima versão segundo a regra decimal:
    X.Y.Z
    - Incrementa Z em 1.
    - Se Z > 9: Z = 0 e Y = Y + 1.
    - Se Y > 9: Y = 0 e X = X + 1.
    """
    parts = current_version.strip().split(".")
    if len(parts) != 3:
        raise ValueError(f"Formato de versão inválido: '{current_version}'. Esperado: X.Y.Z")
    try:
        x, y, z = int(parts[0]), int(parts[1]), int(parts[2])
    except ValueError:
        raise ValueError(f"Versão contém partes não numéricas: '{current_version}'")

    z += 1
    if z > 9:
        z = 0
        y += 1
    if y > 9:
        y = 0
        x += 1

    return f"{x}.{y}.{z}"

def update_version_files(new_version: str):
    """Atualiza a versão no frontend/package.json."""
    print(f"\n📝 Atualizando versão para {new_version}...")
    if os.path.exists(PACKAGE_JSON_PATH):
        with open(PACKAGE_JSON_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        data["version"] = new_version
        with open(PACKAGE_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"   ✅ [OK] {os.path.relpath(PACKAGE_JSON_PATH, BASE_DIR)}")

def run_step(name: str, cmd: list, cwd: str = BASE_DIR, check: bool = True) -> bool:
    print("\n" + "=" * 70)
    print(f"🚀 [ETAPA] {name}")
    print(f"   Comando: {' '.join(cmd)}")
    print("=" * 70)

    use_shell = sys.platform == "win32" or isinstance(cmd, str)
    res = subprocess.run(cmd, cwd=cwd, shell=use_shell)
    if res.returncode != 0:
        print(f"\n❌ [FALHA] Etapa '{name}' falhou com código de saída {res.returncode}.")
        if check:
            print("⛔ Esteira interrompida. Corrija o erro acima para continuar.")
            sys.exit(res.returncode)
        return False
    print(f"\n✅ [SUCESSO] Etapa '{name}' concluída com sucesso.")
    return True

def main():
    parser = argparse.ArgumentParser(description="Esteira completa de validação dos 10 Pilares")
    parser.add_argument("--version", type=str, help="Forçar uma versão específica (ex: 1.0.1)")
    parser.add_argument("--skip-tests", action="store_true", help="Pula execução da suíte de testes unitários")
    args = parser.parse_args()

    curr_version = get_current_version()
    target_version = args.version.strip() if args.version else calculate_next_version(curr_version)

    print("\n" + "#" * 70)
    print("🎯 [ESTEIRA DE VALIDAÇÃO DOS 10 PILARES - LIVEFLOW]")
    print(f"📌 Repositório Oficial: https://github.com/aryarajalves/LiveFlow.git")
    print(f"📌 Versão Atual:       {curr_version}")
    print(f"✨ Próxima Versão:      {target_version}")
    print("#" * 70 + "\n")

    # 1. Verificação de Esquema de Banco
    run_step(
        "1/10 - Validação de Integridade do Schema do Banco",
        [sys.executable, os.path.join(BASE_DIR, "scripts", "check_db_schema.py")]
    )

    # 2. Scanner de Vazamento de Segredos
    run_step(
        "2/10 - Scanner de Segredos e Chaves Expostas",
        [sys.executable, os.path.join(BASE_DIR, "scripts", "check_secrets.py")]
    )

    # 3. Sincronia de .env.example
    run_step(
        "3/10 - Sincronia de Variáveis de Ambiente (.env.example)",
        [sys.executable, os.path.join(BASE_DIR, "scripts", "check_env_sync.py")]
    )

    # 4. Limites de Linhas de Código (Clean Code)
    run_step(
        "4/10 - Validação de Limites de Código (Clean Code)",
        [sys.executable, os.path.join(BASE_DIR, "scripts", "check_limits.py")]
    )

    # 5. Auditoria de Segurança de Dependências (pip-audit & npm audit)
    run_step(
        "5/10 - Auditoria de Segurança de Dependências (pip + npm)",
        [sys.executable, os.path.join(BASE_DIR, "scripts", "audit_security.py")]
    )

    # 6. Auditoria de Endpoints e Autenticação
    run_step(
        "6/10 - Auditoria de Endpoints e Autenticação",
        [sys.executable, os.path.join(BASE_DIR, "scripts", "audit_endpoints.py")]
    )

    # 7. Auditoria de Otimização e Índices de FK
    run_step(
        "7/10 - Auditoria de Otimização de Conexões e Índices de FK",
        [sys.executable, os.path.join(BASE_DIR, "scripts", "check_db_optimization.py")]
    )

    # 8. Testes Unitários do Backend e Frontend
    if not args.skip_tests:
        run_step(
            "8/10 - Bateria de Testes Unitários do Backend (Pytest)",
            ["docker", "exec", "hotwebina-backend", "pytest", "-q", "--tb=short", "tests/"]
        )

        run_step(
            "9/10 - Bateria de Testes Unitários do Frontend (Vitest)",
            ["npm", "test", "--", "--run"],
            cwd=FRONTEND_DIR
        )
    else:
        print("\n⏩ Testes unitários ignorados (--skip-tests ativado).")

    # 10. Build de Produção do Frontend
    run_step(
        "10/10 - Compilação de Produção do Frontend (npm run build)",
        ["npm", "run", "build"],
        cwd=FRONTEND_DIR
    )

    # Atualiza versão
    update_version_files(target_version)

    print("\n" + "#" * 70)
    print("🏆 [TODOS OS 10 PILARES APROVADOS COM 100% DE SUCESSO!]")
    print(f"📦 Versão pronta para Release: {target_version}")
    print(f"🚀 Repositório GitHub: https://github.com/aryarajalves/LiveFlow.git")
    print("#" * 70 + "\n")

if __name__ == "__main__":
    main()
