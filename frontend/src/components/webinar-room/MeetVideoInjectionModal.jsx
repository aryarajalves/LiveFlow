import React, { useState, useEffect, useRef } from 'react';
import { Film, X, Play, UploadCloud, Loader2, CheckCircle2, Link2 } from 'lucide-react';

const ALLOWED_VIDEO_EXTS = /\.(mp4|webm|mov|m4v)$/i;

function uploadFileWithProgress(uploadUrl, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Falha no envio do arquivo (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Erro de rede ao enviar o vídeo para o armazenamento.'));
    xhr.send(file);
  });
}

export default function MeetVideoInjectionModal({ isOpen, slug, onClose, onStartVideo }) {
  const [videoUrl, setVideoUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setError('');
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !uploading && onClose) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose, uploading]);

  if (!isOpen) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;

    const isVideoMime = (file.type || '').startsWith('video/');
    if (!isVideoMime && !ALLOWED_VIDEO_EXTS.test(file.name || '')) {
      setError('Selecione um arquivo de vídeo válido (MP4, WebM ou MOV).');
      return;
    }

    setError('');
    setUploading(true);
    setUploadProgress(5);
    setUploadedFileName(file.name);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const contentType = file.type || 'video/mp4';
      const endpoint = token
        ? '/api/v1/webinars/upload-url'
        : `/api/v1/webinars/public/${encodeURIComponent(slug || 'live')}/recording-upload-url`;

      const presignRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ filename: file.name, content_type: contentType }),
      });

      const presignData = await presignRes.json().catch(() => ({}));
      if (!presignRes.ok || !presignData.upload_url || !presignData.public_url) {
        throw new Error(presignData.detail || 'Armazenamento em nuvem (Backblaze B2) não configurado para upload.');
      }

      await uploadFileWithProgress(presignData.upload_url, file, setUploadProgress);
      setVideoUrl(presignData.public_url);
    } catch (err) {
      setUploadedFileName('');
      setUploadProgress(0);
      setError(err.message || 'Erro ao fazer upload do vídeo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (uploading) return;
    const cleaned = videoUrl.trim();
    if (!/^https?:\/\/.+/i.test(cleaned)) {
      setError('Faça o upload de um arquivo de vídeo ou informe uma URL válida (https://...).');
      return;
    }
    if (onStartVideo) onStartVideo({ videoUrl: cleaned, title: title.trim() || 'Vídeo em Transmissão' });
    setVideoUrl('');
    setTitle('');
    setUploadedFileName('');
    setUploadProgress(0);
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
            disabled={uploading}
            data-testid="btn-close-video-injection"
            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: uploading ? 'not-allowed' : 'pointer', padding: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 14px 0', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.45 }}>
          Envie um vídeo do seu computador para reproduzir em tela cheia no palco principal de forma sincronizada para todos os espectadores.
        </p>

        <form onSubmit={handleSubmit} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
            onChange={handleFileChange}
            data-testid="input-injected-video-file"
            style={{ display: 'none' }}
          />

          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            data-testid="dropzone-injected-video-upload"
            style={{
              border: '1.5px dashed rgba(129, 140, 248, 0.55)',
              borderRadius: '12px',
              padding: '18px 14px',
              background: 'rgba(30, 41, 59, 0.7)',
              textAlign: 'center',
              cursor: uploading ? 'wait' : 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {uploading ? (
              <>
                <Loader2 size={24} color="#818cf8" className="spin" />
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0' }} data-testid="video-injection-upload-status">
                  Enviando "{uploadedFileName}"... {uploadProgress}%
                </div>
                <div style={{ width: '100%', height: '6px', background: '#334155', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${uploadProgress}%`, height: '100%', background: '#6366f1', transition: 'width 0.2s ease' }} />
                </div>
              </>
            ) : uploadedFileName && videoUrl ? (
              <>
                <CheckCircle2 size={24} color="#34d399" />
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#6ee7b7' }} data-testid="video-injection-upload-done">
                  Vídeo pronto: {uploadedFileName}
                </div>
                <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>Clique aqui para trocar o arquivo</span>
              </>
            ) : (
              <>
                <UploadCloud size={24} color="#818cf8" />
                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#f8fafc' }}>
                  Clique para selecionar um vídeo do computador
                </div>
                <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>MP4, WebM ou MOV · Upload direto para a nuvem</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowUrlInput((prev) => !prev)}
            data-testid="btn-toggle-injected-video-url"
            style={{
              alignSelf: 'flex-start',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              fontSize: '11.5px',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <Link2 size={12} />
            <span>{showUrlInput ? 'Ocultar campo de URL externa' : 'Ou colar link direto (opcional)'}</span>
          </button>

          {showUrlInput && (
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
          )}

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
              disabled={uploading}
              style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #334155', background: 'transparent', color: '#cbd5e1', fontSize: '13px', fontWeight: 600, cursor: uploading ? 'not-allowed' : 'pointer' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={uploading || !videoUrl.trim()}
              data-testid="btn-start-injected-video"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '8px',
                border: 'none',
                background: uploading || !videoUrl.trim() ? '#334155' : '#4f46e5',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 700,
                cursor: uploading || !videoUrl.trim() ? 'not-allowed' : 'pointer',
              }}
            >
              {uploading ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
              <span>{uploading ? 'Enviando...' : 'Transmitir Vídeo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
