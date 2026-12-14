import React from 'react';
import { History, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';

export default function AuditHistorySection({
  items = [],
  page = 1,
  totalPages = 1,
  selectedAuditId,
  onSelectAudit,
  onPageChange,
  onRequestDelete,
}) {
  return (
    <div className="audit-card" data-testid="audit-history-section">
      <div className="audit-card-header">
        <div className="audit-card-title-row">
          <History size={18} className="text-indigo" />
          <h3>Histórico de Auditorias</h3>
        </div>
        {totalPages > 1 && (
          <div className="audit-pagination">
            <button
              type="button"
              className="audit-btn-secondary"
              data-audit-ignore="true"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="audit-meta-text">Página {page} de {totalPages}</span>
            <button
              type="button"
              className="audit-btn-secondary"
              data-audit-ignore="true"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="audit-empty-text">Nenhuma auditoria executada ainda.</p>
      ) : (
        <div className="audit-history-list">
          {items.map((item) => {
            const isSelected = selectedAuditId === item.id;
            const dateStr = item.created_at
              ? new Date(item.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
              : '-';
            return (
              <div
                key={item.id}
                className={`audit-history-row ${isSelected ? 'is-selected' : ''}`}
                onClick={() => onSelectAudit(item)}
              >
                <div className="audit-history-info">
                  <strong>Auditoria #{item.id}</strong>
                  <span className="audit-meta-text">
                    {dateStr} · {item.duration_ms} ms · {item.error_count} erro(s) · {item.warning_count} aviso(s)
                  </span>
                </div>
                <div className="audit-history-actions">
                  <span className={`audit-badge ${item.status === 'ok' ? 'audit-badge-ok' : item.status === 'warning' ? 'audit-badge-warn' : 'audit-badge-err'}`}>
                    {item.status === 'ok' ? 'OK' : item.status === 'warning' ? 'Avisos' : 'Crítico'}
                  </span>
                  <button
                    type="button"
                    className="audit-icon-danger"
                    title="Excluir auditoria"
                    data-audit-ignore="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestDelete(item);
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
