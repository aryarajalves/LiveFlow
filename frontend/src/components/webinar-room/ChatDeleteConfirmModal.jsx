import React, { useEffect } from 'react';
import { Trash2 } from 'lucide-react';

/**
 * Popup centralizado de confirmação para exclusão de comentário no chat.
 * Regra UX: backdrop escuro, NÃO fecha ao clicar fora, fecha via ESC ou 1 único botão Cancelar.
 */
export default function ChatDeleteConfirmModal({ message, onCancel, onConfirm }) {
  useEffect(() => {
    if (!message) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && onCancel) onCancel();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [message, onCancel]);

  if (!message) return null;

  return (
    <div
      data-testid="chat-delete-confirm-backdrop"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="chat-delete-confirm-modal"
        style={{
          width: '100%',
          maxWidth: '420px',
          background: '#0f172a',
          border: '1px solid rgba(248, 113, 113, 0.45)',
          borderRadius: '14px',
          padding: '22px',
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.16)',
              color: '#f87171',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Trash2 size={18} />
          </div>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
            Excluir Comentário
          </h3>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#cbd5e1', lineHeight: 1.5 }}>
          Tem certeza que deseja excluir este comentário permanentemente do chat? Esta ação não pode ser desfeita.
        </p>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'rgba(30, 41, 59, 0.85)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            fontSize: '12.5px',
            color: '#e2e8f0',
            marginBottom: '16px',
            wordBreak: 'break-word',
          }}
        >
          <strong style={{ color: '#93c5fd', display: 'block', marginBottom: '2px' }}>{message.author}</strong>
          <span>"{message.text}"</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            onClick={onCancel}
            data-testid="btn-cancel-delete-chat-msg"
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #334155',
              background: 'transparent',
              color: '#cbd5e1',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm(message)}
            data-testid="btn-confirm-delete-chat-msg"
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              background: '#dc2626',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Excluir Comentário
          </button>
        </div>
      </div>
    </div>
  );
}
