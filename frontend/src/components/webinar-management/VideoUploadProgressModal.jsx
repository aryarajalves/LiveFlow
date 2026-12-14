import React, { useState, useEffect } from 'react';
import { UploadCloud, CheckCircle, AlertTriangle, Film, Minimize2, Maximize2, X } from 'lucide-react';
import './video-upload-progress.css';

export default function VideoUploadProgressModal({
  isOpen,
  fileName,
  fileSize = 0,
  loadedBytes = 0,
  percent = 0,
  elapsedSeconds = 0,
  speedBytesPerSec = 0,
  etaSeconds = 0,
  status = 'uploading', // 'uploading' | 'success' | 'error'
  errorMessage = '',
  defaultMinimized = false,
  onCancel,
}) {
  const [isMinimized, setIsMinimized] = useState(Boolean(defaultMinimized));

  useEffect(() => {
    if (isOpen) {
      setIsMinimized(Boolean(defaultMinimized));
    }
  }, [isOpen, defaultMinimized]);

  if (!isOpen) return null;

  const formatMB = (bytes) => (bytes / (1024 * 1024)).toFixed(1);
  const isDone = status === 'success';
  const isError = status === 'error';

  const formatTime = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const formatSpeed = (bytesPerSec) => {
    if (!bytesPerSec || bytesPerSec <= 0) return '--';
    if (bytesPerSec >= 1024 * 1024) {
      return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
    }
    return `${Math.round(bytesPerSec / 1024)} KB/s`;
  };

  const formatETA = (sec) => {
    if (percent >= 100 || isDone) return 'Concluído';
    if (!sec || sec <= 0 || !isFinite(sec)) return 'Calculando...';
    if (sec < 60) return `~${sec}s restantes`;
    const m = Math.floor(sec / 60);
    const rem = sec % 60;
    return `~${m}m ${rem}s restantes`;
  };

  if (isMinimized) {
    return (
      <div className="upload-background-widget" data-testid="upload-background-widget">
        <div className="upload-bg-header">
          <div className="upload-bg-title-wrap">
            {isDone ? (
              <CheckCircle size={18} className="text-emerald-400" />
            ) : isError ? (
              <AlertTriangle size={18} className="text-rose-400" />
            ) : (
              <UploadCloud size={18} className="text-indigo-400 animate-bounce" />
            )}
            <div className="upload-bg-texts">
              <strong title={fileName}>
                {isDone ? 'Vídeo enviado!' : isError ? 'Erro no envio' : `Enviando: ${fileName || 'vídeo.mp4'}`}
              </strong>
              <span>
                {isDone
                  ? '100% concluído'
                  : isError
                  ? (errorMessage || 'Falha no envio')
                  : `${percent}% · ${formatSpeed(speedBytesPerSec)} · ${formatETA(etaSeconds)}`}
              </span>
            </div>
          </div>
          <div className="upload-bg-actions">
            <button
              type="button"
              className="upload-bg-icon-btn"
              onClick={() => setIsMinimized(false)}
              title="Expandir detalhes do envio"
              data-testid="btn-upload-expand"
            >
              <Maximize2 size={14} />
            </button>
            <button
              type="button"
              className="upload-bg-icon-btn is-danger"
              onClick={onCancel}
              title={isDone ? 'Fechar' : 'Cancelar envio'}
              data-testid="btn-upload-cancel"
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <div className="upload-progress-bar-track" style={{ marginBottom: 0 }}>
          <div
            className={`upload-progress-bar-fill ${status}`}
            style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
            data-testid="upload-progress-fill"
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="upload-progress-backdrop"
      data-testid="upload-progress-backdrop"
      onClick={(e) => e.stopPropagation()} // Regra experiencia-usuario: NÃO fechar ao clicar fora
    >
      <div
        className="upload-progress-card"
        data-testid="upload-progress-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Popup */}
        <div className="upload-progress-header">
          <div className={`upload-status-icon-box ${status}`}>
            {isDone ? (
              <CheckCircle size={28} className="text-emerald-400" />
            ) : isError ? (
              <AlertTriangle size={28} className="text-rose-400" />
            ) : (
              <UploadCloud size={28} className="text-indigo-400 animate-bounce" />
            )}
          </div>
          <div>
            <h3 className="upload-progress-title">
              {isDone
                ? 'Vídeo Enviado com Sucesso!'
                : isError
                ? 'Falha no Envio do Vídeo'
                : 'Enviando Vídeo para o Backblaze B2'}
            </h3>
            <p className="upload-progress-subtitle">
              {isDone
                ? 'Arquivo processado e pronto para a sua transmissão.'
                : isError
                ? 'Não foi possível concluir o envio do arquivo.'
                : 'Transferência direta sem consumo de espaço no disco do servidor.'}
            </p>
          </div>
        </div>

        {/* Informações do Arquivo */}
        <div className="upload-file-details">
          <div className="upload-file-name-row">
            <div className="upload-file-icon">
              <Film size={18} />
            </div>
            <span className="upload-file-name" title={fileName}>
              {fileName || 'video-gravado.mp4'}
            </span>
          </div>

          <div className="upload-file-metrics">
            <span className="upload-mb-text">
              {fileSize > 0
                ? `${formatMB(loadedBytes)} MB de ${formatMB(fileSize)} MB`
                : 'Calculando tamanho...'}
            </span>
            <span className="upload-percent-text">{percent}%</span>
          </div>
        </div>

        {/* Barra de Progresso Neon */}
        <div className="upload-progress-bar-track" aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100">
          <div
            className={`upload-progress-bar-fill ${status}`}
            style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
            data-testid="upload-progress-fill"
          />
        </div>

        {/* Métricas de Tempo e Velocidade em Tempo Real */}
        {!isDone && !isError && (
          <div className="upload-live-stats" data-testid="upload-live-stats">
            <div className="live-stat-item">
              <span className="live-stat-label">⏱️ Decorrido</span>
              <span className="live-stat-value" data-testid="upload-stat-elapsed">
                {formatTime(elapsedSeconds)}
              </span>
            </div>
            <div className="live-stat-item">
              <span className="live-stat-label">⚡ Velocidade</span>
              <span className="live-stat-value" data-testid="upload-stat-speed">
                {formatSpeed(speedBytesPerSec)}
              </span>
            </div>
            <div className="live-stat-item">
              <span className="live-stat-label">⏳ Estimativa</span>
              <span className="live-stat-value" data-testid="upload-stat-eta">
                {formatETA(etaSeconds)}
              </span>
            </div>
          </div>
        )}

        {/* Mensagem de Erro se houver */}
        {isError && (
          <div className="upload-error-banner" data-testid="upload-error-banner">
            <p>{errorMessage || 'Ocorreu um erro durante a transferência para o Backblaze B2.'}</p>
          </div>
        )}

        {/* Rodapé com botões de 2º plano e cancelamento */}
        <div className="upload-progress-footer" style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
          {!isDone && !isError && (
            <button
              type="button"
              className="btn-upload-action btn-minimize"
              onClick={() => setIsMinimized(true)}
              data-testid="btn-upload-minimize"
            >
              <Minimize2 size={14} />
              <span>Segundo Plano</span>
            </button>
          )}
          <button
            type="button"
            className={`btn-upload-action ${isDone ? 'btn-done' : 'btn-cancel'}`}
            onClick={onCancel}
            data-testid="btn-upload-cancel"
          >
            {isDone ? 'Concluir' : isError ? 'Fechar' : 'Cancelar Envio'}
          </button>
        </div>
      </div>
    </div>
  );
}
