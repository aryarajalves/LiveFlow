import React from 'react';
import { Clock, Download } from 'lucide-react';
import {
  formatUploadBytes,
  formatUploadDuration,
  uploadRecordingToCloud,
} from './recordingUploadClient';

export { uploadRecordingToCloud };

export default function MeetRecordingBanner({
  slug,
  recordedVideoUrl,
  recordingUploadState,
  recordingUploadProgress = null,
  onDismiss,
}) {
  if (!recordedVideoUrl) return null;

  const isUploading = recordingUploadState === 'uploading';
  const percent = Math.min(100, Math.max(0, Number(recordingUploadProgress?.percent) || 0));
  const remainingPercent = Math.max(0, 100 - percent);
  const uploadedBytes = Number(recordingUploadProgress?.uploadedBytes) || 0;
  const totalBytes = Number(recordingUploadProgress?.totalBytes) || 0;
  const currentPart = Number(recordingUploadProgress?.currentPart) || 0;
  const totalParts = Number(recordingUploadProgress?.totalParts) || 0;
  const elapsedSeconds = Number(recordingUploadProgress?.elapsedSeconds) || 0;
  const estimatedRemainingSeconds = recordingUploadProgress?.estimatedRemainingSeconds;

  return (
    <div className="meet-recording-saved-bar" data-testid="recording-saved-banner">
      <div className="meet-rec-left" style={{ flex: 1, minWidth: '240px' }}>
        <span className="meet-rec-check-icon">{isUploading ? '☁️' : '✅'}</span>
        <div className="meet-rec-texts" style={{ flex: 1 }}>
          <div className="meet-rec-title-row">
            <strong className="meet-rec-title">Gravação finalizada!</strong>
            {isUploading && (
              <span className="meet-rec-timer-pill" data-testid="recording-upload-timer">
                <Clock size={12} />
                <span>{formatUploadDuration(elapsedSeconds)}</span>
                {typeof estimatedRemainingSeconds === 'number' && estimatedRemainingSeconds > 0 && (
                  <span className="meet-rec-eta">· ~{formatUploadDuration(estimatedRemainingSeconds)} restantes</span>
                )}
              </span>
            )}
          </div>

          <span className="meet-rec-cloud-pill" data-testid="recording-b2-status">
            {isUploading ? (
              <>
                ☁️ Enviando para o Backblaze B2: <strong>{percent}% enviado</strong> · faltam{' '}
                <strong>{remainingPercent}%</strong>
                {totalParts > 1 ? ` (Parte ${currentPart}/${totalParts})` : ''}
                {totalBytes > 0 ? ` · ${formatUploadBytes(uploadedBytes)} / ${formatUploadBytes(totalBytes)}` : ''}
              </>
            ) : recordingUploadState === 'saved_b2' ? (
              <>
                ☁️ Armazenada no Backblaze B2
                {elapsedSeconds > 0 ? ` · concluído em ${formatUploadDuration(elapsedSeconds)}` : ''}
              </>
            ) : (
              '☁️ Salva nas configurações do Meet'
            )}
          </span>

          {isUploading && (
            <div className="meet-rec-progress-track" data-testid="recording-upload-progress-bar">
              <div className="meet-rec-progress-fill" style={{ width: `${percent}%` }} />
            </div>
          )}
        </div>
      </div>
      <div className="meet-rec-actions">
        <a
          href={recordedVideoUrl}
          download={`reuniao-${slug}.webm`}
          className="meet-download-rec-link"
          data-testid="download-recording-link"
        >
          <Download size={14} />
          <span>Baixar Gravação</span>
        </a>
        <button
          type="button"
          className="meet-rec-dismiss-btn"
          onClick={onDismiss}
          data-testid="btn-dismiss-recording-banner"
          title="Fechar aviso"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
