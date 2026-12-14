import React, { useEffect, useState } from 'react';
import { Sparkles, Loader2, Clock, Minimize2 } from 'lucide-react';

function formatElapsed(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function VideoTranscribingModal({
  isOpen,
  onMinimize,
  title = 'Transcrevendo Vídeo com IA',
  description = 'Aguarde enquanto extraímos o áudio do vídeo e geramos a transcrição completa com minutagem.',
  statusLabel = 'Processando áudio e legenda...',
  modalTestId = 'video-transcribing-modal',
  backdropTestId = 'video-transcribing-backdrop',
  minimizeButtonTestId = 'btn-minimize-transcribing-modal',
  zIndex = 10060,
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setElapsedSeconds(0);
      return undefined;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !onMinimize) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onMinimize();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onMinimize]);

  if (!isOpen) return null;

  return (
    <div
      data-testid={backdropTestId}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex,
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="video-transcribing-title"
        data-testid={modalTestId}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)',
          color: '#0f172a',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '18px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: '#eef2ff',
              border: '1px solid #c7d2fe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              color: '#4f46e5',
            }}
          >
            <Sparkles size={22} />
          </div>
          <div>
            <h3 id="video-transcribing-title" style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
              {title}
            </h3>
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#475569', lineHeight: 1.45 }}>
              {description}
            </p>
          </div>
        </div>

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '14px 16px',
            marginBottom: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#4f46e5', fontWeight: 600 }}>
              <Loader2 size={16} className="animate-spin" />
              {statusLabel}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#334155', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
              <Clock size={14} />
              {formatElapsed(elapsedSeconds)}
            </span>
          </div>

          <div
            style={{
              width: '100%',
              height: '6px',
              borderRadius: '999px',
              background: '#e2e8f0',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: '45%',
                height: '100%',
                borderRadius: '999px',
                background: 'linear-gradient(90deg, #4f46e5, #6366f1)',
                animation: 'transcribingPulse 1.4s ease-in-out infinite alternate',
              }}
            />
          </div>
          <style>{`
            @keyframes transcribingPulse {
              0% { transform: translateX(0%); }
              100% { transform: translateX(120%); }
            }
          `}</style>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
          <button
            type="button"
            onClick={onMinimize}
            data-testid={minimizeButtonTestId}
            className="btn-modal-cancel"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}
          >
            <Minimize2 size={14} />
            <span>Continuar em Segundo Plano</span>
          </button>
        </div>
      </div>
    </div>
  );
}
