import React, { useEffect } from 'react';
import { Trash2 } from 'lucide-react';

export default function BulkDeleteCommentsModal({ isOpen, count = 0, onCancel, onConfirm }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="bulk-delete-comments-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10070,
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-delete-comments-title"
        data-testid="bulk-delete-comments-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '430px',
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)',
          color: '#0f172a',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '20px' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              color: '#dc2626',
            }}
          >
            <Trash2 size={20} />
          </div>
          <div>
            <h3 id="bulk-delete-comments-title" style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
              Excluir comentários selecionados?
            </h3>
            <p style={{ margin: '8px 0 0', fontSize: '13.5px', color: '#475569', lineHeight: 1.5 }}>
              Você está prestes a remover <strong style={{ color: '#0f172a' }}>{count} comentário(s)</strong> do roteiro. Esta ação não pode ser desfeita depois de salvar o webinar.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '14px', borderTop: '1px solid #f1f5f9' }}>
          <button
            type="button"
            onClick={onCancel}
            data-testid="btn-cancel-bulk-delete-comments"
            className="btn-modal-cancel"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="btn-confirm-bulk-delete-comments"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '10px',
              border: 'none',
              background: '#dc2626',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Trash2 size={14} />
            <span>Excluir Comentários</span>
          </button>
        </div>
      </div>
    </div>
  );
}
