import React, { useState, useRef, useEffect, useContext } from 'react';
import { X, Video, Check } from 'lucide-react';
import WebinarChatTimelineEditor from './WebinarChatTimelineEditor';
import WebinarOfferEditor from './WebinarOfferEditor';
import WebinarLandingEditor from './WebinarLandingEditor';
import { DEFAULT_WEBINAR_FORM } from './webinarModalDefaults';
import WebinarAttendeesTab from './WebinarAttendeesTab';
import WebinarRecordingsTab from './WebinarRecordingsTab';
import WebinarChatHistoryTab from './WebinarChatHistoryTab';
import WebinarRetentionTab from './WebinarRetentionTab';
import WebinarGeneralTab from './WebinarGeneralTab';
import WebinarModalTabs from './WebinarModalTabs';
import WebinarEngagementReplayTab from './WebinarEngagementReplayTab';
import WebinarWebhooksTab from './WebinarWebhooksTab';
import WebinarPixelsTab from './WebinarPixelsTab';
import VideoTranscriptModal from './VideoTranscriptModal';
import VideoTranscribingModal from './VideoTranscribingModal';
import TranscribeConfirmModal from './TranscribeConfirmModal';
import { ToastContext } from '../../context/ToastContext';
import { useVideoUpload } from '../../context/VideoUploadContext';
import './webinar-modal.css';

export default function WebinarModal({ isOpen, initialData, onSave, onClose }) {
  const isEditing = Boolean(initialData?.id);
  const [activeTab, setActiveTab] = useState('general');
  const [formData, setFormData] = useState(() => initialData || DEFAULT_WEBINAR_FORM);
  const isMeeting = formData.transmissionType === 'live_meeting' || formData.transmissionType === 'google_meet';

  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribingModalOpen, setTranscribingModalOpen] = useState(false);
  const [transcribeConfirmOpen, setTranscribeConfirmOpen] = useState(false);
  const [transcriptModalOpen, setTranscriptModalOpen] = useState(false);
  const [videoDurationSec, setVideoDurationSec] = useState(null);
  const durationEditedManuallyRef = useRef(false);
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };
  const videoUpload = useVideoUpload();
  const isUploadingForThis = Boolean(
    videoUpload?.uploadState?.isOpen &&
    videoUpload?.uploadState?.status === 'uploading' &&
    (!videoUpload?.uploadState?.webinarId || videoUpload?.uploadState?.webinarId === formData.id)
  );
  const uploading = isUploadingForThis;
  const uploadStatus = isUploadingForThis
    ? `Enviando ${videoUpload.uploadState.fileName} em segundo plano (${videoUpload.uploadState.percent}%)...`
    : (videoUpload?.uploadState?.status === 'success' && (!videoUpload?.uploadState?.webinarId || videoUpload?.uploadState?.webinarId === formData.id))
      ? '✅ Vídeo carregado com sucesso no Backblaze B2!'
      : '';

  useEffect(() => {
    const onVideoUploaded = (ev) => {
      const detail = ev?.detail;
      if (!detail?.videoUrl) return;
      if (!detail.webinarId || detail.webinarId === formData.id) {
        setFormData((prev) => ({
          ...prev,
          videoUrl: detail.videoUrl,
          videoS3Key: detail.videoS3Key || prev.videoS3Key,
        }));
      }
    };
    window.addEventListener('liveflow:webinar-video-uploaded', onVideoUploaded);
    return () => window.removeEventListener('liveflow:webinar-video-uploaded', onVideoUploaded);
  }, [formData.id]);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingLogo(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const resAuth = await fetch('/api/v1/webinars/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ filename: file.name, content_type: file.type || 'image/png' }),
      });
      if (resAuth.ok) {
        const uploadData = await resAuth.json();
        await fetch(uploadData.upload_url, { method: 'PUT', headers: { 'Content-Type': file.type || 'image/png' }, body: file });
        setFormData((prev) => ({ ...prev, logoUrl: uploadData.public_url }));
      } else {
        throw new Error('Fallback local');
      }
    } catch {
      const reader = new FileReader();
      reader.onload = (ev) => setFormData((prev) => ({ ...prev, logoUrl: ev.target.result }));
      reader.readAsDataURL(file);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleB2FileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (videoUpload?.startVideoUpload) {
      await videoUpload.startVideoUpload(file, { webinarId: formData.id || null });
    }
  };

  const executeTranscribeVideo = async () => {
    setTranscribing(true);
    setTranscribingModalOpen(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch('/api/v1/webinars/ai/transcribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ video_url: formData.videoUrl.trim(), webinar_id: formData.id || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Falha ao transcrever vídeo.');
      setFormData((prev) => ({ ...prev, videoTranscript: data.segments || [] }));
      addToast(`Transcrição concluída (${(data.segments || []).length} trechos)!`, 'success');
    } catch (err) {
      addToast(err.message || 'Erro ao transcrever vídeo com IA.', 'error');
    } finally {
      setTranscribing(false);
      setTranscribingModalOpen(false);
    }
  };

  const handleTranscribeVideo = () => {
    if (!formData.videoUrl || !formData.videoUrl.trim()) {
      addToast('Informe ou envie um vídeo primeiro antes de transcrever.', 'error');
      return;
    }
    if (Array.isArray(formData.videoTranscript) && formData.videoTranscript.length > 0) {
      setTranscribeConfirmOpen(true);
      return;
    }
    executeTranscribeVideo();
  };

  useEffect(() => {
    setVideoDurationSec(null);
    durationEditedManuallyRef.current = false;
  }, [formData.videoUrl, isOpen]);

  const transcriptDurationSec = Array.isArray(formData.videoTranscript) && formData.videoTranscript.length > 0
    ? Math.max(...formData.videoTranscript.map((s) => Number(s.end || s.start || 0)))
    : 0;
  const effectiveVideoDurationSec = videoDurationSec || (transcriptDurationSec > 0 ? Math.round(transcriptDurationSec) : 0);

  useEffect(() => {
    if (!isOpen || isMeeting || effectiveVideoDurationSec <= 0 || durationEditedManuallyRef.current) return;
    const autoMinutes = Math.max(1, Math.ceil(effectiveVideoDurationSec / 60));
    setFormData((prev) => (prev.durationMinutes === autoMinutes ? prev : { ...prev, durationMinutes: autoMinutes }));
  }, [effectiveVideoDurationSec, isMeeting, isOpen]);

  if (!isOpen) return null;

  const handleChangeGeneral = (field, value) => {
    if (field === 'durationMinutes') {
      durationEditedManuallyRef.current = true;
    }
    setFormData((prev) => ({
      ...prev,
      [field]: value,
      ...(field === 'title' && !isEditing
        ? { slug: value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') }
        : {}),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(formData);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="webinar-modal-backdrop"
      data-testid="webinar-modal-backdrop"
      // Regra experiencia-usuario: NÃO fechar ao clicar fora
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="webinar-editor-modal-panel"
        data-testid="webinar-editor-modal"
        role="dialog"
        aria-modal="true"
      >
        {/* Header do Modal */}
        <div className="editor-modal-header">
          <div className="editor-header-title-box">
            <Video size={20} className="editor-header-icon" />
            <div>
              <h3>{isEditing ? 'Editar Webinar' : 'Criar Novo Webinar'}</h3>
              <p className="editor-header-subtitle">
                Configure a transmissão, os comentários do chat e a oferta temporizada.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-modal-close"
            onClick={onClose}
            title="Fechar"
            data-testid="close-webinar-modal-btn"
          >
            <X size={20} />
          </button>
        </div>

        {/* Abas de Navegação Interna */}
        <WebinarModalTabs
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isMeeting={isMeeting}
          isEditing={isEditing}
          scriptedMessagesCount={formData.scriptedMessages?.length || 0}
        />

        {/* Conteúdo do Formulário */}
        <form onSubmit={handleSave} className="editor-modal-form" data-testid="webinar-form">
          <div className="editor-modal-body">
            {/* Aba 1: Dados Gerais */}
            {activeTab === 'general' && (
              <WebinarGeneralTab
                formData={formData}
                isMeeting={isMeeting}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                handleChangeGeneral={handleChangeGeneral}
                uploading={uploading}
                uploadStatus={uploadStatus}
                handleB2FileUpload={handleB2FileUpload}
                transcribing={transcribing}
                handleTranscribeVideo={handleTranscribeVideo}
                onOpenTranscript={() => setTranscriptModalOpen(true)}
                effectiveVideoDurationSec={effectiveVideoDurationSec}
                onVideoDurationDetected={setVideoDurationSec}
                uploadingLogo={uploadingLogo}
                handleLogoUpload={handleLogoUpload}
              />
            )}

            {/* Aba 2: Roteiro do Chat (apenas para vídeos gravados) */}
            {activeTab === 'chat' && !isMeeting && (
              <div className="tab-pane-chat" data-testid="pane-chat">
                <WebinarChatTimelineEditor
                  messages={formData.scriptedMessages || []}
                  webinarId={formData.id}
                  videoTranscript={formData.videoTranscript || []}
                  onChange={(updated) => setFormData((prev) => ({ ...prev, scriptedMessages: updated }))}
                />
              </div>
            )}

            {/* Aba 3: Oferta & Pitch (apenas para vídeos gravados) */}
            {activeTab === 'offer' && !isMeeting && (
              <div className="tab-pane-offer" data-testid="pane-offer">
                <WebinarOfferEditor offer={formData.offer || {}} onChange={(updated) => setFormData((prev) => ({ ...prev, offer: updated }))} />
              </div>
            )}

            {/* Aba 4: Página de Inscrição */}
            {activeTab === 'landing' && (
              <div className="tab-pane-landing" data-testid="pane-landing">
                <WebinarLandingEditor config={formData.landingPageConfig} onChange={(cfg) => setFormData((prev) => ({ ...prev, landingPageConfig: cfg }))} />
              </div>
            )}

            {/* Aba 5: Inscritos / Leads Coletados */}
            {activeTab === 'attendees' && (
              <WebinarAttendeesTab webinarId={formData.id} webinarSlug={isEditing ? formData.slug : ''} />
            )}

            {activeTab === 'recordings' && isMeeting && (
              <WebinarRecordingsTab webinarId={formData.id} webinarSlug={isEditing ? formData.slug : ''} />
            )}
            {activeTab === 'retention' && !isMeeting && isEditing && (
              <WebinarRetentionTab
                webinarId={formData.id}
                pins={formData.retentionPins || []}
                videoTranscript={formData.videoTranscript || []}
                videoDurationSec={effectiveVideoDurationSec}
                onChangePins={(nextPins) => setFormData((prev) => ({ ...prev, retentionPins: nextPins }))}
              />
            )}
            {activeTab === 'engagement_replay' && !isMeeting && (
              <WebinarEngagementReplayTab
                webinarId={formData.id}
                slug={formData.slug}
                videoTranscript={formData.videoTranscript || []}
                replayEnabled={formData.replayEnabled}
                replayExpiresAt={formData.replayExpiresAt}
                engagementConfig={formData.engagementConfig}
                onChangeReplayEnabled={(val) => setFormData((prev) => ({ ...prev, replayEnabled: val }))}
                onChangeReplayExpiresAt={(val) => setFormData((prev) => ({ ...prev, replayExpiresAt: val }))}
                onChangeEngagementConfig={(cfg) => setFormData((prev) => ({ ...prev, engagementConfig: cfg }))}
              />
            )}
            {activeTab === 'webhooks' && !isMeeting && (
              <WebinarWebhooksTab
                webinarId={formData.id}
                webinarTitle={formData.title}
                webinarSlug={formData.slug}
                webhookConfig={formData.webhookConfig}
                onChangeWebhookConfig={(cfg) => setFormData((prev) => ({ ...prev, webhookConfig: cfg }))}
              />
            )}
            {activeTab === 'pixels' && !isMeeting && (
              <WebinarPixelsTab
                trackingPixels={formData.engagementConfig?.tracking_pixels}
                onChangeTrackingPixels={(nextPixels) =>
                  setFormData((prev) => ({
                    ...prev,
                    engagementConfig: { ...(prev.engagementConfig || {}), tracking_pixels: nextPixels },
                  }))
                }
              />
            )}
            {activeTab === 'chat_history' && (isMeeting || isEditing) && (
              <WebinarChatHistoryTab
                webinarId={formData.id}
                webinarSlug={isEditing ? formData.slug : ''}
                isRecordedMode={!isMeeting}
                onPromoteToScript={(msg) => setFormData((prev) => ({
                  ...prev,
                  scriptedMessages: [
                    ...(prev.scriptedMessages || []),
                    {
                      id: `sc-${Date.now()}`,
                      offset: msg.videoOffsetSeconds != null ? Number(msg.videoOffsetSeconds) : 15,
                      author: msg.authorName || 'Participante',
                      text: msg.text,
                      isModerator: Boolean(msg.isModerator),
                    },
                  ].sort((a, b) => a.offset - b.offset),
                }))}
              />
            )}
          </div>

          {/* Footer de Ações do Modal */}
          <div className="editor-modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={onClose} disabled={saving} data-testid="cancel-webinar-modal-btn">Cancelar</button>
            <button type="submit" className="btn-modal-primary" disabled={saving} data-testid="submit-webinar-btn">
              {saving ? <span>Salvando...</span> : (<><Check size={16} /><span>{isEditing ? 'Atualizar Webinar' : 'Publicar Webinar'}</span></>)}
            </button>
          </div>
        </form>
      </div>
      <VideoTranscriptModal
        isOpen={transcriptModalOpen}
        segments={formData.videoTranscript || []}
        onClose={() => setTranscriptModalOpen(false)}
      />
      <VideoTranscribingModal
        isOpen={transcribing && transcribingModalOpen}
        onMinimize={() => setTranscribingModalOpen(false)}
      />
      <TranscribeConfirmModal
        isOpen={transcribeConfirmOpen}
        segmentCount={Array.isArray(formData.videoTranscript) ? formData.videoTranscript.length : 0}
        onCancel={() => setTranscribeConfirmOpen(false)}
        onConfirm={() => {
          setTranscribeConfirmOpen(false);
          executeTranscribeVideo();
        }}
      />
    </div>
  );
}
