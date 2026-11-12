import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import './webinar-modal.css';

export default function DeleteWebinarModal({ isOpen, webinar, onConfirm, onClose }) {
  if (!isOpen || !webinar) return null;

  return (
    <div
      className="webinar-modal-backdrop"
      data-testid="delete-webinar-modal-backdrop"
      // Regra experiencia-usuario: NÃO deve fechar ao clicar fora do painel central
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="webinar-delete-modal-panel"
        data-testid="delete-webinar-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
      >
        <div className="delete-modal-icon-box">
          <AlertTriangle size={32} className="delete-modal-warning-icon" />
        </div>

        <h3 id="delete-modal-title" className="delete-modal-title">
          Excluir Webinar
        </h3>

        <p className="delete-modal-message">
          Tem certeza de que deseja excluir o webinar <strong>"{webinar.title}"</strong>?
          Todas as configurações de chat simulado, histórico e ofertas serão permanentemente apagadas.
        </p>

        <div className="delete-modal-actions">
          {/* Regra experiencia-usuario: Apenas 1 botão para cancelar/fechar além da ação principal */}
          <button
            type="button"
            className="btn-modal-cancel"
            onClick={onClose}
            data-testid="cancel-delete-webinar-btn"
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn-modal-danger"
            onClick={() => onConfirm(webinar.id)}
            data-testid="confirm-delete-webinar-btn"
          >
            Confirmar Exclusão
          </button>
        </div>
      </div>
    </div>
  );
}
