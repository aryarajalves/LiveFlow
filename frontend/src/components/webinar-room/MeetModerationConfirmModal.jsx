import React, { useEffect } from 'react';
import { Shield, Crown, Monitor } from 'lucide-react';

/**
 * Popup centralizado de confirmação para ações sensíveis de permissão no Meet:
 * Tornar/Remover Admin, Passar Superadmin e Liberar/Bloquear Tela.
 * Regra UX: backdrop escuro, NÃO fecha ao clicar fora, fecha via ESC ou 1 único botão Cancelar.
 */
export default function MeetModerationConfirmModal({ pendingAction, onCancel, onConfirm }) {
  useEffect(() => {
    if (!pendingAction) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && onCancel) onCancel();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [pendingAction, onCancel]);

  if (!pendingAction) return null;

  const isSuper = pendingAction.kind === 'transfer_super_admin';
  const isScreen = pendingAction.kind === 'screen_share';
  const Icon = isSuper ? Crown : isScreen ? Monitor : Shield;
  const accentColor = isSuper ? '#f59e0b' : '#6366f1';

  return (
    <div
      data-testid="meet-mod-confirm-backdrop"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10080,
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
        data-testid="meet-mod-confirm-modal"
        style={{
          width: '100%',
          maxWidth: '430px',
          background: '#0f172a',
          border: `1px solid ${isSuper ? 'rgba(245, 158, 11, 0.5)' : 'rgba(99, 102, 241, 0.45)'}`,
          borderRadius: '14px',
          padding: '22px',
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.6)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: isSuper ? 'rgba(245, 158, 11, 0.16)' : 'rgba(99, 102, 241, 0.18)',
              color: accentColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon size={18} />
          </div>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
            {pendingAction.title}
          </h3>
        </div>

        <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#cbd5e1', lineHeight: 1.55 }}>
          {pendingAction.description}
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            onClick={onCancel}
            data-testid="btn-cancel-mod-confirm"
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
            onClick={() => onConfirm(pendingAction)}
            data-testid="btn-confirm-mod-action"
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              background: accentColor,
              color: isSuper ? '#0f172a' : '#ffffff',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {pendingAction.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
