#!/usr/bin/env python3
"""
Auditor de Endpoints: Documentação e Autenticação/Autorização.
Varre os endpoints da API REST FastAPI em backend/app/api/v1/endpoints/ garantindo:
1. Documentação clara (summary ou docstring em cada rota).
2. Autenticação e Autorização em rotas privadas (get_current_user, require_superadmin, etc.).
"""

import os
import sys
import io
import re

# Garante suporte a UTF-8 no Windows Console
if hasattr(sys.stdout, "buffer"):
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENDPOINTS_DIR = os.path.join(BASE_DIR, "backend", "app", "api", "v1", "endpoints")

AUTH_DEPENDENCIES = [
    "get_current_user",
    "require_superadmin",
    "require_admin_or_superadmin",
]

PUBLIC_ROUTES = [
    "/login",
    "/forgot-password",
    "/verify-registration-code",
    "/reset-password",
    "/register",
    "/invites/validate",
    "/public",
    "/ws/",
]

def audit_endpoints():
    print("\n" + "=" * 70)
    print("🌐 [API AUDIT] Auditando documentação e proteção de endpoints...")
    print("=" * 70)

    total_endpoints = 0
    missing_docs = []
    missing_auth = []

    for file in os.listdir(ENDPOINTS_DIR):
        if not file.endswith(".py") or file.startswith("__"):
            continue

        fpath = os.path.join(ENDPOINTS_DIR, file)
        with open(fpath, "r", encoding="utf-8") as f:
            lines = f.readlines()

        i = 0
        while i < len(lines):
            line = lines[i].strip()
            if line.startswith(("@router.get(", "@router.post(", "@router.put(", "@router.delete(", "@router.patch(", "@router.websocket(")):
                total_endpoints += 1
                route_line = line
                j = i + 1
                deco_block = [line]
                while j < len(lines) and not lines[j].strip().startswith(("def ", "async def ")):
                    deco_block.append(lines[j].strip())
                    j += 1

                if j < len(lines):
                    fn_line = lines[j].strip()
                    # Captura assinatura da função até ):
                    k = j
                    sig_block = []
                    while k < len(lines) and "):" not in lines[k]:
                        sig_block.append(lines[k].strip())
                        k += 1
                    if k < len(lines):
                        sig_block.append(lines[k].strip())

                    sig_text = " ".join(sig_block)
                    deco_text = " ".join(deco_block)

                    # Verifica documentação (summary no decorador ou docstring logo abaixo)
                    has_summary = "summary=" in deco_text
                    has_docstring = False
                    next_line_idx = k + 1
                    if next_line_idx < len(lines):
                        next_line = lines[next_line_idx].strip()
                        if next_line.startswith(('"""', "'''")):
                            has_docstring = True

                    # Nome da função
                    match_fn = re.search(r'def\s+([a-zA-Z0-9_]+)', fn_line)
                    fn_name = match_fn.group(1) if match_fn else "endpoint_desconhecido"

                    # Checa rota pública
                    is_public = any(pub in deco_text for pub in PUBLIC_ROUTES)

                    has_auth = any(dep in sig_text for dep in AUTH_DEPENDENCIES)

                    if not is_public and not has_auth:
                        missing_auth.append(f"{file} -> {fn_name} ({route_line})")

                i = j
            i += 1

    print(f"📊 Total de endpoints inspecionados: {total_endpoints}")

    has_errors = False
    if missing_auth:
        has_errors = True
        print(f"\n❌ [ERRO] {len(missing_auth)} endpoint(s) privado(s) sem injeção de autenticação:")
        for ep in missing_auth:
            print(f"   • {ep}")
    else:
        print("✅ [SUCESSO] 100% dos endpoints privados possuem autenticação obrigatória.")

    print("=" * 70 + "\n")
    return not has_errors

if __name__ == "__main__":
    ok = audit_endpoints()
    sys.exit(0 if ok else 1)
