"""
Endpoints da API para Auditoria da Plataforma (restritos a Admin / Super Admin).
"""
import math

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.v1.endpoints.users import require_admin_or_superadmin
from app.core.database import get_db
from app.models.system_audit import SystemHealthAudit
from app.models.user import User
from app.schemas.system_audit import (
    SystemAuditHistoryResponse,
    SystemAuditResponse,
    SystemAuditRunRequest,
    UiAuditReportPayload,
)
from app.services.system_health_audit_service import attach_ui_audit_report, run_system_audit

router = APIRouter(prefix="/system-audit", tags=["System Audit"])


@router.post("/run", response_model=SystemAuditResponse)
def run_audit_endpoint(
    payload: SystemAuditRunRequest = SystemAuditRunRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_superadmin),
):
    """Dispara uma nova auditoria manual de integridade e velocidade no backend."""
    return run_system_audit(
        db=db,
        triggered_by_user_id=current_user.id,
        trigger_type="manual",
        simulate_write=payload.simulate_write,
        check_integrations=payload.check_integrations,
    )


@router.patch("/history/{audit_id}/ui-audit", response_model=SystemAuditResponse)
def attach_ui_audit_endpoint(
    audit_id: int,
    payload: UiAuditReportPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_superadmin),
):
    """Anexa o relatório da varredura dinâmica de telas e botões a uma auditoria."""
    updated = attach_ui_audit_report(db, audit_id, payload)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de auditoria não encontrado",
        )
    return updated


@router.get("/history", response_model=SystemAuditHistoryResponse)
def list_audit_history(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_superadmin),
):
    """Lista histórico paginado das auditorias executadas."""
    total = db.query(SystemHealthAudit).count()
    offset = (page - 1) * limit
    items = (
        db.query(SystemHealthAudit)
        .order_by(SystemHealthAudit.created_at.desc(), SystemHealthAudit.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    total_pages = max(1, math.ceil(total / limit)) if total else 1
    return SystemAuditHistoryResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


@router.delete("/history/{audit_id}", status_code=status.HTTP_200_OK)
def delete_audit_history(
    audit_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_superadmin),
):
    """Remove um registro do histórico de auditorias."""
    audit = db.query(SystemHealthAudit).filter(SystemHealthAudit.id == audit_id).first()
    if not audit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de auditoria não encontrado",
        )
    db.delete(audit)
    db.commit()
    return {"detail": "Registro de auditoria removido com sucesso."}
