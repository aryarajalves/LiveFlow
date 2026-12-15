import React from 'react';
import { Download } from 'lucide-react';

export async function uploadRecordingToCloud({ slug, title, customTitle, userName, blob, durationSec, localUrl }) {
  const recId = `rec-${Date.now()}`;
  const finalTitle = (customTitle || `Gravação - ${title}`).trim();
  const safeSlug = finalTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `reuniao-${slug}`;
  const filename = `${safeSlug}-${Date.now()}.webm`;
  let finalVideoUrl = localUrl;
  let finalS3Key = '';
  let isB2 = false;

  // Notifica em tempo real (via WebSocket) os administradores na aba Gravações que o envio iniciou
  try {
    fetch(`/api/v1/webinars/public/${slug}/recordings/upload-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recording_id: recId,
        title: finalTitle,
        status: 'uploading',
        recorded_by: userName || 'Host',
      }),
    }).catch(() => {});
  } catch {}

  try {
    const presignRes = await fetch(`/api/v1/webinars/public/${slug}/recording-upload-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, content_type: 'video/webm' }),
    });
    if (presignRes && presignRes.ok) {
      const presignData = await presignRes.json();
      if (presignData.b2_configured && presignData.upload_url && blob && blob.size > 0) {
        const putRes = await fetch(presignData.upload_url, {
          method: 'PUT',
          headers: { 'Content-Type': 'video/webm' },
          body: blob,
        });
        if (putRes && putRes.ok) {
          finalVideoUrl = presignData.public_url || localUrl;
          finalS3Key = presignData.s3_key || '';
          isB2 = true;
        }
      }
    }
  } catch {}

  const recEntry = {
    id: recId,
    title: finalTitle,
    video_url: finalVideoUrl,
    s3_key: finalS3Key,
    duration_seconds: durationSec || 0,
    file_size_bytes: blob?.size || 0,
    recorded_by: userName || 'Host',
    storage: isB2 ? 'backblaze_b2' : 'local',
    created_at: new Date().toISOString(),
  };

  try {
    const key = `hotwebinar_recordings_${slug}`;
    const prev = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify([recEntry, ...prev]));
  } catch {}

  try {
    await fetch(`/api/v1/webinars/public/${slug}/recordings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(recEntry),
    });
  } catch {}

  return isB2 ? 'saved_b2' : 'saved_config';
}

export default function MeetRecordingBanner({
  slug,
  recordedVideoUrl,
  recordingUploadState,
  onDismiss,
}) {
  if (!recordedVideoUrl) return null;

  return (
    <div className="meet-recording-saved-bar" data-testid="recording-saved-banner">
      <div className="meet-rec-left">
        <span className="meet-rec-check-icon">✅</span>
        <div className="meet-rec-texts">
          <strong className="meet-rec-title">Gravação finalizada!</strong>
          <span className="meet-rec-cloud-pill" data-testid="recording-b2-status">
            {recordingUploadState === 'uploading'
              ? '☁️ Enviando para o Backblaze B2...'
              : recordingUploadState === 'saved_b2'
              ? '☁️ Armazenada no Backblaze B2'
              : '☁️ Salva nas configurações do Meet'}
          </span>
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
