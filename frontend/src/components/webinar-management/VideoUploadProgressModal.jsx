import React from 'react';
import { UploadCloud, CheckCircle, AlertTriangle, Film } from 'lucide-react';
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
  onCancel,
}) {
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

        {/* Rodapé com botão único de controle */}
        <div className="upload-progress-footer">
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
