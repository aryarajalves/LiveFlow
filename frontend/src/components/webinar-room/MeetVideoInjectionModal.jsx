import React, { useState, useEffect } from 'react';
import { Film, X, Play } from 'lucide-react';

export default function MeetVideoInjectionModal({ isOpen, onClose, onStartVideo }) {
  const [videoUrl, setVideoUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    setError('');
    const handleEsc = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = videoUrl.trim();
    if (!/^https?:\/\/.+/i.test(cleaned)) {
      setError('Informe uma URL válida começando com https:// ou http:// (ex.: link MP4/WebM do Backblaze B2).');
      return;
    }
    if (onStartVideo) onStartVideo({ videoUrl: cleaned, title: title.trim() || 'Vídeo em Transmissão' });
    setVideoUrl('');
    setTitle('');
    setError('');
  };

  return (
    <div
      data-testid="meet-video-injection-backdrop"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        data-testid="meet-video-injection-modal"
        style={{
          width: '100%',
          maxWidth: '480px',
          background: '#0f172a',
          border: '1px solid rgba(99, 102, 241, 0.45)',
          borderRadius: '16px',
          padding: '22px',
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Film size={18} color="#818cf8" />
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Injetar Vídeo Gravado na Live</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="btn-close-video-injection"
            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 14px 0', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.45 }}>
          O vídeo será reproduzido em tela cheia no palco principal de forma sincronizada para todos os espectadores da sala.
        </p>

        <form onSubmit={handleSubmit} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '5px' }}>
              URL do Vídeo (MP4 / WebM)
            </label>
            <input
              type="url"
              name="meet_injected_video_url"
              autoComplete="off"
              placeholder="https://.../depoimento.mp4"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              data-testid="input-injected-video-url"
              style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #334155', background: '#1e293b', color: '#f8fafc', fontSize: '13px', boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '5px' }}>
              Título (opcional)
            </label>
            <input
              type="text"
              name="meet_injected_video_title"
              autoComplete="off"
              placeholder="Ex: Depoimento de Aluno"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              data-testid="input-injected-video-title"
              style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #334155', background: '#1e293b', color: '#f8fafc', fontSize: '13px', boxSizing: 'border-box' }}
            />
          </div>

          {error && <div style={{ fontSize: '12px', color: '#f87171' }}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #334155', background: 'transparent', color: '#cbd5e1', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="btn-start-injected-video"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
            >
              <Play size={14} />
              <span>Transmitir Vídeo</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
