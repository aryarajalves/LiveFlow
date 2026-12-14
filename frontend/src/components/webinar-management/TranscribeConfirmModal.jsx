import React, { useEffect } from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';

export default function TranscribeConfirmModal({ isOpen, segmentCount = 0, onCancel, onConfirm }) {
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
      data-testid="transcribe-confirm-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10065,
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="transcribe-confirm-title"
        data-testid="transcribe-confirm-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '450px',
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)',
          color: '#0f172a',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '22px' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: '#fef3c7',
              border: '1px solid #fde68a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              color: '#d97706',
            }}
          >
            <AlertTriangle size={22} />
          </div>
          <div>
            <h3 id="transcribe-confirm-title" style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
              Transcrever vídeo novamente?
            </h3>
            <p style={{ margin: '8px 0 0', fontSize: '13.5px', color: '#475569', lineHeight: 1.5 }}>
              Este vídeo já possui uma transcrição salva com <strong style={{ color: '#0f172a' }}>{segmentCount} trechos</strong>. Gerar uma nova transcrição substituirá a atual e consumirá créditos da API da OpenAI.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '14px', borderTop: '1px solid #f1f5f9' }}>
          <button
            type="button"
            onClick={onCancel}
            data-testid="btn-cancel-retranscribe"
            className="btn-modal-cancel"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="btn-confirm-retranscribe"
            className="btn-modal-primary"
          >
            <Sparkles size={15} />
            <span>Transcrever Novamente</span>
          </button>
        </div>
      </div>
    </div>
  );
}
