import React, { useEffect, useState, useContext } from 'react';
import { FileText, Copy, Check, X } from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';

function formatTimestamp(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function VideoTranscriptModal({ isOpen, segments = [], onClose }) {
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    const text = segments.map((s) => `[${formatTimestamp(s.start)}] ${s.text}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      addToast('Transcrição copiada!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast('Não foi possível copiar a transcrição.', 'error');
    }
  };

  return (
    <div
      data-testid="video-transcript-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10050,
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="video-transcript-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '680px',
          maxHeight: '85vh',
          background: '#ffffff',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '18px 22px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileText size={20} className="text-indigo" />
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>Transcrição do Vídeo (IA)</h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>{segments.length} trecho(s) com minutagem</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={handleCopy}
              data-testid="btn-copy-transcript"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copiado!' : 'Copiar'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar transcrição"
              data-testid="btn-close-transcript-x"
              style={{
                border: 'none',
                background: '#f1f5f9',
                borderRadius: '8px',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#475569',
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {segments.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '13px', margin: 0 }}>Nenhuma transcrição disponível.</p>
          ) : (
            segments.map((seg, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  gap: '12px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  fontSize: '13px',
                  lineHeight: 1.5,
                }}
              >
                <span style={{ fontWeight: 700, color: '#4f46e5', whiteSpace: 'nowrap' }}>
                  [{formatTimestamp(seg.start)}]
                </span>
                <span style={{ color: '#1e293b' }}>{seg.text}</span>
              </div>
            ))
          )}
        </div>

        <div style={{ padding: '14px 22px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onClose}
            data-testid="btn-close-transcript"
            style={{
              padding: '8px 18px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
