import React from 'react';
import { UploadCloud, FileText, Sparkles, Clock } from 'lucide-react';

function formatVideoDuration(sec, fallbackMinutes = 0) {
  const totalSec = Math.round(Number(sec) || 0);
  if (totalSec > 0) {
    const mins = Math.floor(totalSec / 60);
    const remSecs = totalSec % 60;
    if (remSecs > 0) {
      return `${mins} min ${String(remSecs).padStart(2, '0')} s`;
    }
    return `${mins} min`;
  }
  const minsFallback = Math.round(Number(fallbackMinutes) || 0);
  return minsFallback > 0 ? `${minsFallback} min` : 'Aguardando vídeo...';
}

export default function WebinarGeneralTab({
  formData,
  isMeeting,
  activeTab,
  setActiveTab,
  handleChangeGeneral,
  uploading,
  uploadStatus,
  handleB2FileUpload,
  transcribing,
  handleTranscribeVideo,
  onOpenTranscript,
  effectiveVideoDurationSec,
  onVideoDurationDetected,
  uploadingLogo,
  handleLogoUpload,
}) {
  return (
    <div className="tab-pane-general" data-testid="pane-general">
      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Título da Transmissão</label>
          <input
            type="text"
            className="text-input"
            placeholder="Ex: Como Multiplicar Suas Vendas com Lives Automáticas"
            value={formData.title}
            onChange={(e) => handleChangeGeneral('title', e.target.value)}
            required
            data-testid="input-webinar-title"
          />
        </div>
      </div>

      <div className="form-row two-cols">
        <div className="form-group">
          <label className="input-label">Tipo de Evento</label>
          <select
            className="text-input select-input"
            value={formData.transmissionType || 'recorded'}
            onChange={(e) => {
              const val = e.target.value;
              handleChangeGeneral('transmissionType', val);
              if ((val === 'live_meeting' || val === 'google_meet') && (activeTab === 'chat' || activeTab === 'offer')) {
                setActiveTab('general');
              }
            }}
            data-testid="select-transmission-type"
          >
            <option value="recorded">🎬 Vídeo Gravado / Evergreen</option>
            <option value="live_meeting">📞 Reunião ao Vivo (LiveFlow Meet)</option>
          </select>
        </div>

        <div className="form-group">
          <label className="input-label">Identificador da URL (Slug)</label>
          <input
            type="text"
            className="text-input"
            placeholder="minha-live-secreta"
            value={formData.slug}
            onChange={(e) => handleChangeGeneral('slug', e.target.value)}
            required
            data-testid="input-webinar-slug"
          />
        </div>
      </div>

      {isMeeting ? (
        <div className="form-row">
          <div className="form-group full-width" data-testid="auto-meet-info-box">
            <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: '10px', padding: '14px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <span style={{ fontSize: '20px' }}>⚡</span>
              <div>
                <strong style={{ color: '#60a5fa', fontSize: '13px', display: 'block', marginBottom: '2px' }}>Sala de Reunião Criada Automaticamente</strong>
                <span style={{ fontSize: '12px', color: '#94a3b8', lineHeight: '1.4', display: 'block' }}>
                  Você não precisa colocar link! O LiveFlow cria e gerencia uma sala própria de videoconferência. Os inscritos se cadastram na Landing Page e entram direto na chamada ao vivo.
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="form-row">
          <div className="form-group full-width">
            <label className="input-label">Hospedagem do Vídeo da Live</label>
            <div className="video-source-box">
              <div className="video-upload-header">
                <span className="source-helper">Faça upload para o <strong>Backblaze B2</strong> ou informe uma URL externa.</span>
                <label className="btn-upload-b2-trigger" title="Upload para Backblaze B2" data-testid="btn-trigger-b2-upload">
                  <UploadCloud size={16} /><span>{uploading ? 'Enviando...' : 'Fazer Upload de Vídeo'}</span>
                  <input type="file" accept="video/*" style={{ display: 'none' }} disabled={uploading} onChange={handleB2FileUpload} data-testid="file-input-b2-upload" />
                </label>
              </div>
              <input type="url" className="text-input" placeholder="https://... URL no Backblaze B2 ou MP4 direto" value={formData.videoUrl} onChange={(e) => handleChangeGeneral('videoUrl', e.target.value)} required={!isMeeting} data-testid="input-webinar-videourl" />
              {formData.videoUrl && (
                <video
                  preload="metadata"
                  src={formData.videoUrl}
                  style={{ display: 'none' }}
                  onLoadedMetadata={(e) => {
                    const d = e.currentTarget.duration;
                    if (Number.isFinite(d) && d > 0) onVideoDurationDetected(Math.round(d));
                  }}
                />
              )}
              {uploadStatus && (
                <div className={`upload-status-badge ${uploadStatus.includes('Erro') ? 'status-error' : 'status-success'}`} data-testid="upload-status-indicator">{uploadStatus}</div>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={handleTranscribeVideo}
                  disabled={transcribing || !formData.videoUrl}
                  data-testid="btn-transcribe-video-ai"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4f46e5', fontSize: '12.5px', fontWeight: 600, cursor: transcribing ? 'wait' : 'pointer' }}
                >
                  <Sparkles size={14} />
                  <span>{transcribing ? 'Transcrevendo vídeo...' : 'Transcrever Vídeo (IA)'}</span>
                </button>
                {Array.isArray(formData.videoTranscript) && formData.videoTranscript.length > 0 && (
                  <button
                    type="button"
                    onClick={onOpenTranscript}
                    data-testid="btn-view-video-transcript"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: '1px solid #a7f3d0', background: '#ecfdf5', color: '#059669', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    <FileText size={14} />
                    <span>Ver Transcrição ({formData.videoTranscript.length} trechos)</span>
                  </button>
                )}
                {effectiveVideoDurationSec > 0 && (
                  <span
                    data-testid="video-duration-badge"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#334155', fontSize: '12.5px', fontWeight: 600 }}
                  >
                    <Clock size={14} />
                    <span>Duração: {formatVideoDuration(effectiveVideoDurationSec)}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Logomarca da Transmissão (Opcional - Exibida na Inscrição e Live)</label>
          <div className="logo-upload-box" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {formData.logoUrl && (
              <img src={formData.logoUrl} alt="Logo Preview" style={{ height: '34px', maxWidth: '80px', objectFit: 'contain', borderRadius: '4px', background: '#0f172a', padding: '2px', border: '1px solid #334155' }} data-testid="logo-preview-img" />
            )}
            <input
              type="url"
              className="text-input"
              placeholder="https://... URL da logo ou faça upload"
              value={formData.logoUrl || ''}
              onChange={(e) => handleChangeGeneral('logoUrl', e.target.value)}
              style={{ flex: 1 }}
              data-testid="input-webinar-logourl"
            />
            <label className="btn-upload-b2-trigger" style={{ whiteSpace: 'nowrap', cursor: 'pointer', padding: '8px 12px' }} data-testid="btn-upload-logo-trigger">
              <UploadCloud size={14} />
              <span>{uploadingLogo ? 'Enviando...' : 'Subir Logo'}</span>
              <input type="file" accept="image/*" style={{ display: 'none' }} disabled={uploadingLogo} onChange={handleLogoUpload} data-testid="file-input-logo" />
            </label>
          </div>
        </div>
      </div>

      {isMeeting && (
        <div className="form-row">
          <div className="form-group full-width">
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                padding: '12px 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(formData.engagementConfig?.waiting_room_enabled)}
                onChange={(e) =>
                  handleChangeGeneral('engagementConfig', {
                    ...(formData.engagementConfig || {}),
                    waiting_room_enabled: e.target.checked,
                  })
                }
                data-testid="checkbox-waiting-room-enabled"
                style={{ marginTop: '2px', accentColor: '#4f46e5' }}
              />
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a' }}>
                  Ativar Sala de Espera (aprovação manual de entrada)
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  Quando ativado, novos participantes ficam aguardando na sala de espera até um administrador liberar ou recusar a entrada.
                </div>
              </div>
            </label>
          </div>
        </div>
      )}

      {!isMeeting && (
        <div className="form-row three-cols">
          <div className="form-group">
            <label className="input-label">Audiência Inicial (00:00)</label>
            <input
              type="number"
              min="1"
              max="50000"
              className="text-input"
              value={formData.baseViewers ?? 25}
              onChange={(e) => handleChangeGeneral('baseViewers', parseInt(e.target.value, 10) || 25)}
              data-testid="input-webinar-viewers"
            />
          </div>
          <div className="form-group">
            <label className="input-label">Pico Máximo de Audiência</label>
            <input
              type="number"
              min="1"
              max="500000"
              className="text-input"
              value={formData.peakViewers ?? 450}
              onChange={(e) => handleChangeGeneral('peakViewers', parseInt(e.target.value, 10) || 450)}
              data-testid="input-webinar-peak-viewers"
            />
          </div>
          <div className="form-group">
            <label className="input-label">Minuto do Pico</label>
            <input
              type="number"
              min="1"
              max="360"
              className="text-input"
              value={formData.peakMinute ?? 15}
              onChange={(e) => handleChangeGeneral('peakMinute', parseInt(e.target.value, 10) || 15)}
              data-testid="input-webinar-peak-minute"
            />
          </div>
        </div>
      )}

      <div className={isMeeting ? 'form-row' : 'form-row three-cols'}>
        {!isMeeting && (
          <>
            <div className="form-group">
              <label className="input-label">Duração Total</label>
              <input
                type="text"
                className="text-input"
                value={formatVideoDuration(effectiveVideoDurationSec, formData.durationMinutes)}
                readOnly
                disabled
                title="Detectada automaticamente a partir do vídeo"
                style={{ backgroundColor: '#f1f5f9', color: '#475569', cursor: 'not-allowed', fontWeight: 600 }}
                data-testid="input-webinar-duration"
              />
            </div>
            <div className="form-group">
              <label className="input-label">Início da Transmissão</label>
              <select className="text-input select-input" value={formData.scheduleType || 'instant'} onChange={(e) => handleChangeGeneral('scheduleType', e.target.value)} data-testid="select-schedule-type">
                <option value="instant">▶️ Sempre do Início (00:00)</option>
                <option value="just_in_time">⏱️ Just-In-Time (a cada 15 min)</option>
              </select>
            </div>
          </>
        )}
        <div className={isMeeting ? 'form-group full-width' : 'form-group'}>
          <label className="input-label">Status da Transmissão</label>
          <select className="text-input select-input" value={formData.status} onChange={(e) => handleChangeGeneral('status', e.target.value)} data-testid="select-webinar-status">
            <option value="active">🟢 Ativo (No ar)</option>
            <option value="draft">🟡 Rascunho (Pausado)</option>
          </select>
        </div>
      </div>
    </div>
  );
}
