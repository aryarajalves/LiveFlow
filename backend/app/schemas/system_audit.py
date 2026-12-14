"""
Schemas Pydantic estritos para os endpoints de Auditoria da Plataforma.
"""
from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, Field


class UiAuditScreenItem(BaseModel):
    section: str = Field(..., min_length=1, max_length=160)
    status: str = Field(..., pattern="^(ok|error)$")
    buttons_tested: int = Field(0, ge=0, le=5000)
    duration_ms: float = Field(0.0, ge=0.0, le=600000.0)
    errors: List[str] = Field(default_factory=list, max_length=50)
    entity_id: Optional[str] = Field(None, max_length=64)
    entity_title: Optional[str] = Field(None, max_length=160)


class UiAuditReportPayload(BaseModel):
    total_screens: int = Field(..., ge=0, le=500)
    ok_screens: int = Field(..., ge=0, le=500)
    error_screens: int = Field(..., ge=0, le=500)
    total_buttons_tested: int = Field(..., ge=0, le=20000)
    duration_ms: float = Field(..., ge=0.0, le=1200000.0)
    screens: List[UiAuditScreenItem] = Field(default_factory=list, max_length=300)


class SystemAuditRunRequest(BaseModel):
    simulate_write: bool = True
    check_integrations: bool = True


class SystemAuditResponse(BaseModel):
    id: int
    trigger_type: str
    status: str
    triggered_by_user_id: Optional[int] = None
    duration_ms: float
    error_count: int
    warning_count: int
    avg_db_query_ms: float
    max_db_query_ms: float
    total_sql_queries: int
    issues_json: List[Any]
    perf_metrics_json: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class SystemAuditHistoryResponse(BaseModel):
    items: List[SystemAuditResponse]
    total: int
    page: int
    limit: int
    total_pages: int
