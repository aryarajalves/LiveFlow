import React, { useEffect } from 'react';
import { Calendar, Clock, X } from 'lucide-react';

export default function AttendeeAccessHistoryModal({
  lead,
  formatDate,
  onClose,
}) {
  useEffect(() => {
    if (!lead) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [lead, onClose]);

  if (!lead) return null;

  const history = Array.isArray(lead.access_history) && lead.access_history.length > 0
    ? lead.access_history
    : [lead.created_at];

  return (
    <div
      data-testid="attendee-history-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10060,
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="attendee-history-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          maxHeight: '85vh',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: '#eef2ff',
                color: '#4f46e5',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Clock size={18} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Histórico de Acessos
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                {lead.name || 'Lead'} · {history.length} {history.length === 1 ? 'acesso' : 'acessos'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar histórico de acessos"
            data-testid="btn-close-attendee-history-x"
            style={{
              border: 'none',
              background: '#f1f5f9',
              color: '#475569',
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          data-testid="attendee-history-list"
          style={{
            padding: '14px 20px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {history.map((dt, idx) => (
            <div
              key={`hist-${idx}`}
              data-testid={`attendee-history-item-${idx}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: idx === 0 ? '#f0fdf4' : '#f8fafc',
                border: `1px solid ${idx === 0 ? '#bbf7d0' : '#e2e8f0'}`,
              }}
            >
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>
                <Calendar size={14} style={{ color: idx === 0 ? '#16a34a' : '#64748b' }} />
                <span>{formatDate(dt)}</span>
              </div>
              {idx === 0 ? (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: '#dcfce7',
                    color: '#15803d',
                  }}
                >
                  Último acesso
                </span>
              ) : (
                <span style={{ fontSize: '11.5px', color: '#94a3b8', fontWeight: 600 }}>
                  #{history.length - idx}
                </span>
              )}
            </div>
          ))}
        </div>

        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            background: '#f8fafc',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="btn-modal-cancel"
            data-testid="btn-close-attendee-history"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
