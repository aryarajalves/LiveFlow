"""
Serviço de Auditoria de Integridade e Velocidade da Plataforma (LiveFlow).
Executa profiling SQL por módulo, checagem de integrações, simulação segura com rollback
e consolidação do relatório de varredura de interface (UI Audit).
"""
from contextlib import contextmanager
import os
import re
import time
from typing import Any, Optional

from sqlalchemy import event, func, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import is_pgbouncer_enabled
from app.core.logger import logger
from app.models.backup import BackupHistory
from app.models.infrastructure import SystemAlertConfig, SystemPeakMetric
from app.models.system_audit import SystemHealthAudit
from app.models.user import Invite, User
from app.models.webinar import MeetChatMessage, Webinar, WebinarAttendee, WebinarChatMessage, WebinarOffer
from app.schemas.system_audit import UiAuditReportPayload
from app.services.retention_service import calculate_webinar_retention_metrics
from app.services.webinar_service import get_grouped_attendees_paginated
from app.services.webhook_service import normalize_webhook_config, validate_webhook_url

META_PIXEL_RE = re.compile(r"^\d{5,25}$")
GTM_ID_RE = re.compile(r"^GTM-[A-Z0-9]{4,20}$", re.IGNORECASE)
TIKTOK_PIXEL_RE = re.compile(r"^[A-Z0-9]{6,32}$", re.IGNORECASE)


@contextmanager
def _sql_profiler(db: Session):
    """Mede quantidade e duração (ms) das queries SQL executadas na sessão."""
    bind = db.get_bind()
    timings: list[float] = []
    start_stack: list[float] = []

    def before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        start_stack.append(time.perf_counter())

    def after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        if start_stack:
            elapsed_ms = (time.perf_counter() - start_stack.pop()) * 1000.0
            timings.append(elapsed_ms)

    event.listen(bind, "before_cursor_execute", before_cursor_execute)
    event.listen(bind, "after_cursor_execute", after_cursor_execute)
    try:
        yield timings
    finally:
        event.remove(bind, "before_cursor_execute", before_cursor_execute)
        event.remove(bind, "after_cursor_execute", after_cursor_execute)


def _classify_latency(ms: float) -> str:
    if ms < 50.0:
        return "fast"
    if ms < 150.0:
        return "attention"
    return "slow"


def _profile_modules(db: Session) -> tuple[list[dict[str, Any]], list[float], list[dict[str, Any]]]:
    """Executa consultas reais de leitura por módulo e registra latências e alertas."""
    modules: list[dict[str, Any]] = []
    all_timings: list[float] = []
    issues: list[dict[str, Any]] = []

    def measure(label: str, fn):
        t0 = time.perf_counter()
        with _sql_profiler(db) as timings:
            count_info = fn()
        total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        all_timings.extend(timings)
        status = _classify_latency(total_ms)
        modules.append({
            "module": label,
            "items_label": count_info,
            "db_ms": total_ms,
            "sql_queries": len(timings),
            "status": status,
        })
        if status == "slow":
            issues.append({
                "severity": "warning",
                "category": "Performance SQL",
                "section": label,
                "message": f"Consulta do módulo '{label}' levou {total_ms} ms ({len(timings)} queries).",
                "recommendation": "Verifique índices nas colunas de filtro/ordenação ou reduza o payload retornado.",
            })

    measure("Webinars & Transmissões", lambda: (
        f"{db.query(func.count(Webinar.id)).scalar() or 0} webinars · "
        f"{db.query(func.count(WebinarOffer.id)).scalar() or 0} ofertas"
    ))
    measure("Leads & Inscritos", lambda: (
        f"{db.query(func.count(WebinarAttendee.id)).scalar() or 0} inscritos"
    ))
    measure("Chat do Meet & Roteiro", lambda: (
        f"{db.query(func.count(MeetChatMessage.id)).scalar() or 0} msgs meet · "
        f"{db.query(func.count(WebinarChatMessage.id)).scalar() or 0} roteiro"
    ))
    measure("Usuários & Convites", lambda: (
        f"{db.query(func.count(User.id)).scalar() or 0} usuários · "
        f"{db.query(func.count(Invite.id)).scalar() or 0} convites"
    ))
    measure("Backups & Infraestrutura", lambda: (
        f"{db.query(func.count(BackupHistory.id)).scalar() or 0} backups · "
        f"{db.query(func.count(SystemPeakMetric.id)).scalar() or 0} picos"
    ))

    # Profiling real das queries agrupadas de Retenção & Leads no webinar gravado mais recente
    sample_recorded = (
        db.query(Webinar)
        .filter(Webinar.transmission_type == "recorded")
        .order_by(Webinar.id.desc())
        .first()
    )
    if sample_recorded:
        measure("Retenção & Funil (SQL Agrupado)", lambda: (
            f"{calculate_webinar_retention_metrics(db, sample_recorded, page=1, limit=10)['summary']['total_leads']} pessoas únicas"
        ))
        measure("Inscritos Agrupados (Paginação)", lambda: (
            f"{get_grouped_attendees_paginated(db, sample_recorded.id, page=1, limit=10)['total']} contatos únicos"
        ))

    # Verifica integridade de webinars gravados e configurações avançadas (webhooks, pixels, redirect, horários)
    webinars_to_audit = db.query(Webinar).order_by(Webinar.id.desc()).limit(50).all()
    for w in webinars_to_audit:
        if (w.transmission_type or "recorded") == "recorded":
            if not (w.video_url or "").strip() and not (w.video_s3_key or "").strip():
                issues.append({
                    "severity": "warning",
                    "category": "Integridade de Conteúdo",
                    "section": "Webinars & Transmissões",
                    "entity_id": str(w.id),
                    "entity_title": w.title,
                    "message": f"Webinar '{w.title}' (gravado) está sem vídeo configurado (URL ou S3).",
                    "recommendation": "Abra o webinar e informe uma URL de vídeo ou envie um arquivo para o Backblaze B2.",
                })

        # Webhooks de saída comportamentais
        wh_cfg = normalize_webhook_config(getattr(w, "webhook_config", None))
        if wh_cfg["enabled"]:
            ok_url, url_err = validate_webhook_url(wh_cfg["url"])
            if not ok_url:
                issues.append({
                    "severity": "warning",
                    "category": "Webhooks",
                    "section": "Webhooks de Saída",
                    "entity_id": str(w.id),
                    "entity_title": w.title,
                    "message": f"Webinar '{w.title}' está com Webhook ativado, mas a URL é inválida: {url_err}",
                    "recommendation": "Corrija a URL na aba Mais configurações → Webhooks ou desative o envio.",
                })
            elif not wh_cfg["events"]:
                issues.append({
                    "severity": "warning",
                    "category": "Webhooks",
                    "section": "Webhooks de Saída",
                    "entity_id": str(w.id),
                    "entity_title": w.title,
                    "message": f"Webinar '{w.title}' está com Webhook ativado sem nenhum evento marcado.",
                    "recommendation": "Marque pelo menos 1 evento na aba Webhooks para disparar o JSON.",
                })

        eng = w.engagement_config if isinstance(w.engagement_config, dict) else {}

        # Pixels de rastreamento (Meta, GTM, TikTok)
        pixels = eng.get("tracking_pixels") if isinstance(eng.get("tracking_pixels"), dict) else {}
        meta_id = str(pixels.get("meta_pixel_id") or "").strip()
        gtm_id = str(pixels.get("gtm_id") or "").strip()
        tiktok_id = str(pixels.get("tiktok_pixel_id") or "").strip()
        if (meta_id and not META_PIXEL_RE.match(meta_id)) or (gtm_id and not GTM_ID_RE.match(gtm_id)) or (tiktok_id and not TIKTOK_PIXEL_RE.match(tiktok_id)):
            issues.append({
                "severity": "warning",
                "category": "Pixels & Rastreamento",
                "section": "Rastreamento",
                "entity_id": str(w.id),
                "entity_title": w.title,
                "message": f"Webinar '{w.title}' possui ID de Pixel (Meta/GTM/TikTok) em formato inválido.",
                "recommendation": "Revise os IDs na aba Mais configurações → Pixels & Rastreamento.",
            })

        # Redirecionamento automático pós-live
        redir = eng.get("post_webinar_redirect") if isinstance(eng.get("post_webinar_redirect"), dict) else {}
        if redir.get("enabled"):
            redir_url = str(redir.get("url") or "").strip()
            if not (redir_url.startswith("http://") or redir_url.startswith("https://")):
                issues.append({
                    "severity": "warning",
                    "category": "Conversão",
                    "section": "Redirecionamento Pós-Live",
                    "entity_id": str(w.id),
                    "entity_title": w.title,
                    "message": f"Webinar '{w.title}' tem redirecionamento pós-live ativo sem URL http(s) válida.",
                    "recommendation": "Informe a URL de destino em Engajamento & Replay ou desative o redirecionamento.",
                })

        # Controle de horários por sessão
        rules = eng.get("session_access_rules") if isinstance(eng.get("session_access_rules"), dict) else {}
        start_h = str(rules.get("start_hour") or "").strip()
        end_h = str(rules.get("end_hour") or "").strip()
        if bool(start_h) != bool(end_h):
            issues.append({
                "severity": "warning",
                "category": "Controle de Sessão",
                "section": "Horários Permitidos",
                "entity_id": str(w.id),
                "entity_title": w.title,
                "message": f"Webinar '{w.title}' tem janela de horário incompleta (preencha horário inicial e final).",
                "recommendation": "Configure tanto o horário inicial quanto o final em Engajamento & Replay.",
            })

    return modules, all_timings, issues


def _check_integrations(db: Session) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Verifica saúde das integrações configuradas no LiveFlow."""
    integrations: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []

    # 1. Banco de Dados
    t0 = time.perf_counter()
    pgbouncer_ok = is_pgbouncer_enabled()
    try:
        db.execute(text("SELECT 1"))
        db_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        integrations.append({
            "name": "Banco de Dados (PostgreSQL/SQLite)",
            "status": "ok",
            "detail": f"Conectado ({db_ms} ms){' · via PgBouncer' if pgbouncer_ok else ' · conexão direta'}",
        })
    except Exception as exc:
        logger.error(f"[Auditoria] Falha ao testar conexão com o banco: {exc}")
        integrations.append({
            "name": "Banco de Dados (PostgreSQL/SQLite)",
            "status": "error",
            "detail": "Falha na conexão SQL",
        })
        issues.append({
            "severity": "error",
            "category": "Banco de Dados",
            "section": "Infraestrutura",
            "message": f"Falha ao executar SELECT 1 no banco: {exc}",
            "recommendation": "Verifique DATABASE_URL e a saúde do serviço PostgreSQL.",
        })

    # 1.1 PgBouncer (Pooler de Conexões)
    if pgbouncer_ok:
        integrations.append({
            "name": "PgBouncer (Pooler SQL)",
            "status": "ok",
            "detail": "Ativo (modo transaction habilitado)",
        })
    elif settings.USE_PGBOUNCER:
        integrations.append({
            "name": "PgBouncer (Pooler SQL)",
            "status": "warning",
            "detail": "USE_PGBOUNCER=true, mas URL inválida (fallback direto)",
        })
        issues.append({
            "severity": "warning",
            "category": "Banco de Dados",
            "section": "PgBouncer",
            "message": "USE_PGBOUNCER está ativado, mas PGBOUNCER_DATABASE_URL está vazia ou com placeholder.",
            "recommendation": "Preencha PGBOUNCER_DATABASE_URL no .env com a URL válida do contêiner PgBouncer.",
        })
    else:
        integrations.append({
            "name": "PgBouncer (Pooler SQL)",
            "status": "warning",
            "detail": "Desativado (operando em conexão direta)",
        })

    # 2. Backblaze B2 / S3
    has_b2 = all([settings.B2_ENDPOINT_URL, settings.B2_KEY_ID, settings.B2_APPLICATION_KEY, settings.B2_BUCKET_NAME])
    integrations.append({
        "name": "Backblaze B2 / S3 Storage",
        "status": "ok" if has_b2 else "warning",
        "detail": f"Bucket '{settings.B2_BUCKET_NAME}' configurado" if has_b2 else "Credenciais B2 não configuradas",
    })
    if not has_b2:
        issues.append({
            "severity": "warning",
            "category": "Integrações",
            "section": "Backblaze B2 / S3",
            "message": "Armazenamento em nuvem (Backblaze B2 / S3) não está configurado.",
            "recommendation": "Configure BACKBLAZE_ENDPOINT_URL, BACKBLAZE_KEY_ID, BACKBLAZE_APPLICATION_KEY e BACKBLAZE_BUCKET_NAME no .env.",
        })

    # 3. Provedor de E-mail (Brevo)
    has_brevo = bool(settings.BREVO_API_KEY and settings.BREVO_SENDER_EMAIL)
    integrations.append({
        "name": "Provedor de E-mail (Brevo)",
        "status": "ok" if has_brevo else "warning",
        "detail": f"Remetente: {settings.BREVO_SENDER_EMAIL}" if has_brevo else "BREVO_API_KEY ou remetente não configurado",
    })

    # 4. LiveKit SFU (Opcional)
    has_livekit = bool(settings.LIVEKIT_URL and settings.LIVEKIT_API_KEY and settings.LIVEKIT_API_SECRET)
    integrations.append({
        "name": "LiveKit SFU (Meet Escalável)",
        "status": "ok" if has_livekit else "warning",
        "detail": "SFU configurado e pronto" if has_livekit else "Operando em modo WebRTC P2P (sem SFU)",
    })

    # 5. Docker Socket (Logs)
    docker_sock_ok = os.path.exists("/var/run/docker.sock")
    integrations.append({
        "name": "Docker Logs Socket",
        "status": "ok" if docker_sock_ok else "warning",
        "detail": "Socket /var/run/docker.sock montado" if docker_sock_ok else "Socket Docker indisponível neste ambiente",
    })

    # 6. Webhook de Alertas
    alert_cfg = db.query(SystemAlertConfig).first()
    has_webhook = bool(alert_cfg and (alert_cfg.webhook_url or "").strip())
    integrations.append({
        "name": "Webhook de Alertas",
        "status": "ok" if has_webhook else "warning",
        "detail": "Webhook de alertas ativo" if has_webhook else "Nenhum webhook configurado em Alertas",
    })

    # 7. OpenAI API (Transcrição Whisper + Roteiro/Etapas/Palmas com IA)
    has_openai = bool((os.getenv("OPENAI_API_KEY") or "").strip())
    integrations.append({
        "name": "OpenAI API (Transcrição & IA)",
        "status": "ok" if has_openai else "warning",
        "detail": "Chave OPENAI_API_KEY configurada" if has_openai else "OPENAI_API_KEY não configurada no .env",
    })

    return integrations, issues


def _run_write_simulation(db: Session) -> dict[str, Any]:
    """Testa escrita em savepoint (begin_nested) e executa rollback para não alterar dados reais."""
    t0 = time.perf_counter()
    try:
        with db.begin_nested():
            probe = SystemPeakMetric(metric_type="audit_probe", peak_value=0.0, peak_details="rollback-probe")
            db.add(probe)
            db.flush()
            raise RuntimeError("rollback_probe")
    except RuntimeError as exc:
        if str(exc) != "rollback_probe":
            raise
    except Exception as exc:
        logger.error(f"[Auditoria] Falha na simulação de escrita com rollback: {exc}")
        return {"status": "error", "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2), "detail": str(exc)}

    return {
        "status": "ok",
        "duration_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "detail": "Savepoint + rollback executados sem resíduos",
    }


def _compute_overall_status(issues: list[dict[str, Any]]) -> tuple[int, int, str]:
    errors = sum(1 for i in issues if i.get("severity") == "error")
    warnings = sum(1 for i in issues if i.get("severity") == "warning")
    if errors > 0:
        return errors, warnings, "critical"
    if warnings > 0:
        return errors, warnings, "warning"
    return 0, 0, "ok"


def run_system_audit(
    db: Session,
    triggered_by_user_id: Optional[int] = None,
    trigger_type: str = "manual",
    simulate_write: bool = True,
    check_integrations: bool = True,
) -> SystemHealthAudit:
    """Executa auditoria completa de backend, salva histórico e retorna o registro."""
    logger.info(f"[Auditoria] Iniciando auditoria ({trigger_type}) por user_id={triggered_by_user_id}")
    t0 = time.perf_counter()

    modules, all_timings, module_issues = _profile_modules(db)
    integrations, integration_issues = _check_integrations(db) if check_integrations else ([], [])
    write_sim = _run_write_simulation(db) if simulate_write else {"status": "ok", "duration_ms": 0.0, "detail": "Desativada"}

    issues: list[dict[str, Any]] = [*module_issues, *integration_issues]
    if write_sim["status"] == "error":
        issues.append({
            "severity": "error",
            "category": "Escrita no Banco",
            "section": "Simulação com Rollback",
            "message": f"Falha ao simular gravação no banco: {write_sim['detail']}",
            "recommendation": "Verifique permissões de escrita e locks no PostgreSQL.",
        })

    checklist = [
        {"key": "sql_profiler", "label": "Consultas SQL & Latência por Módulo", "status": "warning" if any(m["status"] == "slow" for m in modules) else "ok", "detail": f"{len(modules)} módulos verificados"},
        {"key": "integrations", "label": "Integrações (Banco, B2/S3, Brevo, LiveKit)", "status": "error" if any(i["status"] == "error" for i in integrations) else ("warning" if any(i["status"] == "warning" for i in integrations) else "ok"), "detail": f"{len(integrations)} serviços checados"},
        {"key": "write_simulation", "label": "Simulação Segura com Rollback", "status": write_sim["status"], "detail": f"OK ({write_sim['duration_ms']} ms)" if write_sim["status"] == "ok" else write_sim["detail"]},
        {"key": "webinar_integrity", "label": "Integridade de Webinars & Meet", "status": "warning" if any(i.get("category") == "Integridade de Conteúdo" for i in issues) else "ok", "detail": "Verificação estrutural concluída"},
    ]

    error_count, warning_count, overall_status = _compute_overall_status(issues)
    total_sql_queries = len(all_timings)
    avg_db_ms = round(sum(all_timings) / total_sql_queries, 2) if total_sql_queries else 0.0
    max_db_ms = round(max(all_timings), 2) if total_sql_queries else 0.0
    duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    audit = SystemHealthAudit(
        trigger_type=trigger_type,
        status=overall_status,
        triggered_by_user_id=triggered_by_user_id,
        duration_ms=duration_ms,
        error_count=error_count,
        warning_count=warning_count,
        avg_db_query_ms=avg_db_ms,
        max_db_query_ms=max_db_ms,
        total_sql_queries=total_sql_queries,
        issues_json=issues,
        perf_metrics_json={
            "modules": modules,
            "integrations": integrations,
            "write_simulation": write_sim,
            "checklist": checklist,
            "ui_audit": None,
        },
    )
    db.add(audit)
    db.commit()
    db.refresh(audit)
    logger.info(f"[Auditoria] Concluída id={audit.id} status={overall_status} duration={duration_ms}ms")
    return audit


def attach_ui_audit_report(db: Session, audit_id: int, ui_report: UiAuditReportPayload) -> Optional[SystemHealthAudit]:
    """Anexa o relatório da varredura de telas/botões a uma auditoria existente."""
    audit = db.query(SystemHealthAudit).filter(SystemHealthAudit.id == audit_id).first()
    if not audit:
        return None

    perf = dict(audit.perf_metrics_json or {})
    issues = [i for i in (audit.issues_json or []) if i.get("category") != "Interface & UI"]
    checklist = [c for c in (perf.get("checklist") or []) if c.get("key") != "ui_audit"]

    ui_dict = ui_report.model_dump()
    perf["ui_audit"] = ui_dict

    for screen in ui_report.screens:
        if screen.status == "error" or screen.errors:
            for err in (screen.errors or ["Falha ao validar tela ou botões"]):
                issues.append({
                    "severity": "error",
                    "category": "Interface & UI",
                    "section": screen.section,
                    "entity_id": screen.entity_id,
                    "entity_title": screen.entity_title,
                    "message": err,
                    "recommendation": "Inspecione o console do navegador e a rota de API acionada por esta tela.",
                })

    checklist.append({
        "key": "ui_audit",
        "label": "Telas & Botões da Barra Lateral (UI)",
        "status": "error" if ui_report.error_screens > 0 else "ok",
        "detail": f"{ui_report.ok_screens}/{ui_report.total_screens} telas OK · {ui_report.total_buttons_tested} botões testados",
    })
    perf["checklist"] = checklist

    error_count, warning_count, overall_status = _compute_overall_status(issues)
    audit.perf_metrics_json = perf
    audit.issues_json = issues
    audit.error_count = error_count
    audit.warning_count = warning_count
    audit.status = overall_status

    db.commit()
    db.refresh(audit)
    return audit
