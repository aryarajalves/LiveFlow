import React, { useEffect } from 'react';
import { Trash2 } from 'lucide-react';
import './system-audit-modals.css';

export default function AuditDeleteConfirmModal({ isOpen, auditItem, isDeleting, onCancel, onConfirm }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !isDeleting) onCancel();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isDeleting, onCancel]);

  if (!isOpen || !auditItem) return null;

  return (
    <div className="audit-modal-backdrop" role="dialog" aria-modal="true" data-testid="audit-delete-modal">
      <div className="audit-confirm-card" onClick={(e) => e.stopPropagation()}>
        <div className="audit-confirm-icon">
          <Trash2 size={22} />
        </div>
        <h3 className="audit-confirm-title">Excluir Registro de Auditoria</h3>
        <p className="audit-confirm-desc">
          Tem certeza que deseja excluir a auditoria <strong>#{auditItem.id}</strong>? Essa ação não poderá ser desfeita.
        </p>
        <div className="audit-confirm-actions">
          <button
            type="button"
            className="audit-btn-secondary"
            data-audit-ignore="true"
            disabled={isDeleting}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="audit-btn-danger"
            data-audit-ignore="true"
            disabled={isDeleting}
            onClick={() => onConfirm(auditItem.id)}
            data-testid="btn-confirm-delete-audit"
          >
            {isDeleting ? 'Excluindo...' : 'Excluir'}
          </button>
        </div>
      </div>
    </div>
  );
}
