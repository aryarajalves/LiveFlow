import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function PaginationBar({
  page = 1,
  totalPages = 1,
  totalItems = 0,
  onPrev,
  onNext,
  testIdPrefix = 'pagination',
}) {
  if (totalItems <= 0) return null;

  return (
    <div
      data-testid={`${testIdPrefix}-bar`}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 14px',
        marginTop: '10px',
        border: '1px solid #e2e8f0',
        background: '#f8fafc',
        borderRadius: '10px',
      }}
    >
      <button
        type="button"
        onClick={onPrev}
        disabled={page <= 1}
        data-testid={`btn-${testIdPrefix}-prev-page`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '6px 12px',
          borderRadius: '8px',
          border: '1px solid #cbd5e1',
          background: page <= 1 ? '#f1f5f9' : '#ffffff',
          color: page <= 1 ? '#94a3b8' : '#334155',
          fontSize: '12.5px',
          fontWeight: 600,
          cursor: page <= 1 ? 'not-allowed' : 'pointer',
        }}
      >
        <ChevronLeft size={14} />
        <span>Anterior</span>
      </button>

      <span
        data-testid={`${testIdPrefix}-page-indicator`}
        style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569' }}
      >
        Página {page} de {totalPages} · {totalItems} registro(s)
      </span>

      <button
        type="button"
        onClick={onNext}
        disabled={page >= totalPages}
        data-testid={`btn-${testIdPrefix}-next-page`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '6px 12px',
          borderRadius: '8px',
          border: '1px solid #cbd5e1',
          background: page >= totalPages ? '#f1f5f9' : '#ffffff',
          color: page >= totalPages ? '#94a3b8' : '#334155',
          fontSize: '12.5px',
          fontWeight: 600,
          cursor: page >= totalPages ? 'not-allowed' : 'pointer',
        }}
      >
        <span>Próxima</span>
        <ChevronRight size={14} />
      </button>
    </div>
  );
}
