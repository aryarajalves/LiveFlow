import React, { useState, useEffect } from 'react';
import { Cloud, Trash2 } from 'lucide-react';
import './meet-participants-modal.css';

export default function MeetRecordingSaveModal({
  isOpen,
  defaultTitle = 'Gravação da Reunião',
  durationSeconds = 0,
  onSave,
  onDiscard,
}) {
  const [recordingName, setRecordingName] = useState(defaultTitle);

  useEffect(() => {
    if (isOpen) {
      setRecordingName(defaultTitle);
    }
  }, [isOpen, defaultTitle]);

  if (!isOpen) return null;

  const mins = String(Math.floor(durationSeconds / 60)).padStart(2, '0');
  const secs = String(durationSeconds % 60).padStart(2, '0');

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = recordingName.trim() || defaultTitle;
    onSave(clean);
  };

  return (
    <div
      className="meet-modal-backdrop"
      data-testid="meet-recording-save-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meet-rec-save-title"
    >
      <div
        className="meet-modal-card"
        data-testid="meet-recording-save-modal"
        style={{
          maxWidth: '440px',
          width: '100%',
          background: 'linear-gradient(180deg, #1b1f2a 0%, #141720 100%)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.78)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="meet-rec-save-title" style={{ margin: '0 0 6px', fontSize: '18px', fontWeight: 700, color: '#f8fafc' }}>
          Salvar Gravação no Backblaze B2
        </h3>
        <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#94a3b8' }}>
          Duração registrada: <strong style={{ color: '#e2e8f0' }}>{mins}:{secs}</strong>. Defina o nome do arquivo antes de enviar.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label htmlFor="recording-name-input" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
              Nome da gravação
            </label>
            <input
              id="recording-name-input"
              type="text"
              value={recordingName}
              onChange={(e) => setRecordingName(e.target.value)}
              placeholder="Ex: Mentoria Turma A - Aula 01"
              maxLength={120}
              autoFocus
              data-testid="input-recording-name"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(148, 163, 184, 0.3)',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#f8fafc',
                fontSize: '14px',
                outline: 'none',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={onDiscard}
              data-testid="btn-discard-recording"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 14px',
                borderRadius: '9px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: 'transparent',
                color: '#cbd5e1',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Trash2 size={14} />
              <span>Descartar</span>
            </button>
            <button
              type="submit"
              data-testid="btn-confirm-save-recording"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: '#ffffff',
                fontSize: '13.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Cloud size={15} />
              <span>Enviar para Backblaze</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
