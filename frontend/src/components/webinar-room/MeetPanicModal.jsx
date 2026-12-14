import React, { useState, useEffect } from 'react';
import { AlertTriangle, X, ExternalLink, RefreshCw } from 'lucide-react';

export default function MeetPanicModal({ isOpen, slug, onClose, onTriggerPanic }) {
  const [mode, setMode] = useState('backup_room'); // 'backup_room' | 'external_url'
  const [customUrl, setCustomUrl] = useState('');
  const [reason, setReason] = useState('Instabilidade técnica detectada. Redirecionando todos para a sala reserva...');

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleConfirm = (e) => {
    e.preventDefault();
    const targetUrl = mode === 'backup_room'
      ? `/live?slug=${encodeURIComponent(`${slug}-reserva-${Date.now().toString().slice(-4)}`)}`
      : customUrl.trim();
    if (!targetUrl) return;
    if (onTriggerPanic) onTriggerPanic({ targetUrl, reason: reason.trim() });
  };

  return (
    <div
      data-testid="meet-panic-backdrop"
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.78)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10070, padding: '20px' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="meet-panic-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: '460px', background: '#ffffff', border: '1px solid #fecaca', borderRadius: '16px', padding: '24px', boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)', color: '#0f172a' }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#fef2f2', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#991b1b' }}>Botão de Pânico (Emergência)</h3>
              <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#64748b' }}>Redireciona todos os participantes conectados na hora.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleConfirm} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', borderRadius: '10px', border: `1px solid ${mode === 'backup_room' ? '#dc2626' : '#e2e8f0'}`, background: mode === 'backup_room' ? '#fef2f2' : '#f8fafc', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
            <input type="radio" name="panicMode" checked={mode === 'backup_room'} onChange={() => setMode('backup_room')} data-testid="radio-panic-backup-room" />
            <RefreshCw size={15} />
            <span>Criar e migrar todos para sala reserva limpa agora</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', borderRadius: '10px', border: `1px solid ${mode === 'external_url' ? '#dc2626' : '#e2e8f0'}`, background: mode === 'external_url' ? '#fef2f2' : '#f8fafc', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
            <input type="radio" name="panicMode" checked={mode === 'external_url'} onChange={() => setMode('external_url')} data-testid="radio-panic-external-url" />
            <ExternalLink size={15} />
            <span>Redirecionar para outro link (https://...)</span>
          </label>

          {mode === 'external_url' && (
            <input
              type="url"
              required
              placeholder="https://..."
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              autoComplete="off"
              className="text-input"
              data-testid="input-panic-target-url"
            />
          )}

          <input
            type="text"
            placeholder="Mensagem de aviso na tela..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            autoComplete="off"
            className="text-input"
            data-testid="input-panic-reason"
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <button type="button" onClick={onClose} data-testid="btn-cancel-panic" style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              Cancelar
            </button>
            <button type="submit" data-testid="btn-confirm-panic" style={{ padding: '9px 16px', borderRadius: '8px', border: 'none', background: '#dc2626', color: '#ffffff', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>
              Acionar Pânico Agora
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
