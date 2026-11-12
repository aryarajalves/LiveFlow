# 🚀 Automações e Validações Pré-Push / Pré-Release (GitHub - LiveFlow)

Este documento descreve detalhadamente todas as **automações, verificadores de integridade, scripts de segurança e testes** executados no projeto antes de qualquer envio de atualização ao repositório GitHub (`https://github.com/aryarajalves/LiveFlow.git`).

---

## 📌 Visão Geral do Fluxo Pré-Push

Antes de commitar e subir alterações para a branch `main`, o projeto conta com uma esteira rigorosa de **10 etapas automatizadas** que impedem quebras em produção, vazamentos de credenciais, regressões visuais/lógicas ou falhas de segurança.

```mermaid
flowchart TD
    A["Início: Preparação da Atualização"] --> B["1. Validador de Schema do Banco (check_db_schema.py)"]
    B --> C["2. Scanner de Segredos e Credenciais (check_secrets.py)"]
    C --> D["3. Sincronia de Variáveis de Ambiente (check_env_sync.py)"]
    D --> E["4. Verificador de Limites de Código / Clean Code (check_limits.py)"]
    E --> F["5. Auditoria de Segurança de Dependências (audit_security.py)"]
    F --> G["6. Auditoria de Endpoints e Autenticação (audit_endpoints.py)"]
    G --> H["7. Otimização de Conexões e Índices de FK (check_db_optimization.py)"]
    H --> I["8. Bateria de Testes Unitários Backend (Pytest)"]
    I --> J["9. Bateria de Testes Unitários Frontend (Vitest)"]
    J --> K["10. Build de Produção do Frontend (npm run build)"]
    K --> L["11. Incremento de Versão Decimal (release.py)"]
    L --> M["12. Higienização da Raiz e Git Commit (Conventional Commits pt-BR)"]
    M --> N["Push Seguro para GitHub (https://github.com/aryarajalves/LiveFlow.git)"]
```

---

## 🛠️ Detalhamento dos 10 Pilares

| Pilar | Script / Comando | Responsabilidade Principal | Bloqueia Release? |
|---|---|---|:---:|
| **1. Banco de Dados** | `python scripts/check_db_schema.py` | Checar sincronia Models SQLAlchemy vs `main.py` | Sim |
| **2. Segredos** | `python scripts/check_secrets.py` | Detectar chaves de API, senhas e tokens reais | Sim |
| **3. Variáveis** | `python scripts/check_env_sync.py` | Garantir que `os.getenv` está no `.env.example` | Sim |
| **4. Clean Code** | `python scripts/check_limits.py` | Checar teto de linhas (Backend: 1000, Frontend: 500) | Sim |
| **5. Dependências** | `python scripts/audit_security.py` | `pip-audit` e `npm audit` (0 vulnerabilidades) | Sim |
| **6. APIs / Endpoints** | `python scripts/audit_endpoints.py` | Documentação OpenAPI e Autenticação Obrigatória | Sim |
| **7. Conexões & Índices** | `python scripts/check_db_optimization.py` | Pooling, 100% Índices em FKs e 0 Session Leaks | Sim |
| **8. Testes Backend** | `docker exec hotwebina-backend pytest tests/` | Validação funcional de regras e endpoints | Sim |
| **9. Testes Frontend** | `npm test -- --run` | Validação de componentes e hooks Vitest | Sim |
| **10. Frontend Build** | `npm run build` | Compilar versão final do Nginx (`frontend/dist`) | Sim |

---

## 🚀 Execução Unificada

Para rodar toda a esteira completa dos 10 pilares de uma única vez:

```bash
python scripts/release.py
```

Se qualquer etapa encontrar pendências ou falhar, o fluxo é **imediatamente interrompido**, apontando com exatidão a causa do problema.
