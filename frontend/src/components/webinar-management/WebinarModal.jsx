import React, { useState, useRef, useEffect } from 'react';
import { X, Video, MessageSquare, ShoppingBag, Settings, Check, UploadCloud, FileText, Users } from 'lucide-react';
import WebinarChatTimelineEditor from './WebinarChatTimelineEditor';
import WebinarOfferEditor from './WebinarOfferEditor';
import WebinarLandingEditor from './WebinarLandingEditor';
import { DEFAULT_WEBINAR_FORM } from './webinarModalDefaults';
import WebinarAttendeesTab from './WebinarAttendeesTab';
import WebinarRecordingsTab from './WebinarRecordingsTab';
import WebinarChatHistoryTab from './WebinarChatHistoryTab';
import VideoUploadProgressModal from './VideoUploadProgressModal';
import './webinar-modal.css';

export default function WebinarModal({ isOpen, initialData, onSave, onClose }) {
  const isEditing = Boolean(initialData?.id);
  const [activeTab, setActiveTab] = useState('general');
  const [formData, setFormData] = useState(() => initialData || DEFAULT_WEBINAR_FORM);
  const isMeeting = formData.transmissionType === 'live_meeting' || formData.transmissionType === 'google_meet';

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadProgressModal, setUploadProgressModal] = useState({
    isOpen: false, fileName: '', fileSize: 0, loadedBytes: 0, percent: 0,
    elapsedSeconds: 0, speedBytesPerSec: 0, etaSeconds: null, status: 'uploading', errorMessage: '',
  });
  const currentXhrRef = useRef(null);
  const uploadTimerRef = useRef(null);
  const uploadStartTimeRef = useRef(0);
  const uploadStatsRef = useRef({ loaded: 0, total: 0 });

  const stopUploadTimer = () => {
    if (uploadTimerRef.current) {
      clearInterval(uploadTimerRef.current);
      uploadTimerRef.current = null;
    }
  };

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

  useEffect(() => {
    return () => {
      stopUploadTimer();
      if (currentXhrRef.current) currentXhrRef.current.abort();
    };
  }, []);

  const calcStats = (loaded, total) => {
    const elapsed = Math.max(1, Math.round((Date.now() - uploadStartTimeRef.current) / 1000));
    const speed = elapsed > 0 && loaded > 0 ? loaded / elapsed : 0;
    const remaining = Math.max(0, total - loaded);
    const eta = speed > 0 && remaining > 0 ? Math.round(remaining / speed) : null;
    return { elapsed, speed, eta };
  };

  const handleB2FileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    stopUploadTimer();
    uploadStatsRef.current = { loaded: 0, total: file.size };
    setUploadProgressModal({
      isOpen: true,
      fileName: file.name,
      fileSize: file.size,
      loadedBytes: 0,
      percent: 0,
      elapsedSeconds: 0,
      speedBytesPerSec: 0,
      etaSeconds: null,
      status: 'uploading',
      errorMessage: '',
    });
    setUploading(true);
    setUploadStatus(`Enviando ${file.name} diretamente para o Backblaze B2...`);

    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const resAuth = await fetch('/api/v1/webinars/upload-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ filename: file.name, content_type: file.type || 'video/mp4' }),
      });

      if (!resAuth.ok) {
        const errPayload = await resAuth.json().catch(() => ({}));
        const msg = errPayload.detail || 'Falha ao autorizar upload no Backblaze B2.';
        setUploadProgressModal((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
        setUploadStatus(`⚠️ ${msg}`);
        setUploading(false);
        return;
      }

      const uploadData = await resAuth.json();
      const xhr = new XMLHttpRequest();
      currentXhrRef.current = xhr;

      uploadStartTimeRef.current = Date.now();
      uploadTimerRef.current = setInterval(() => {
        const { loaded, total } = uploadStatsRef.current;
        const { elapsed, speed, eta } = calcStats(loaded, total);
        setUploadProgressModal((prev) => {
          if (!prev.isOpen || prev.status !== 'uploading') return prev;
          return { ...prev, elapsedSeconds: elapsed, speedBytesPerSec: speed, etaSeconds: eta };
        });
      }, 1000);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          uploadStatsRef.current = { loaded: event.loaded, total: event.total };
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          const { elapsed, speed, eta } = calcStats(event.loaded, event.total);
          setUploadProgressModal((prev) => ({
            ...prev,
            loadedBytes: event.loaded,
            fileSize: event.total,
            percent,
            elapsedSeconds: elapsed,
            speedBytesPerSec: speed,
            etaSeconds: eta,
            status: 'uploading',
          }));
        }
      };

      xhr.onload = () => {
        stopUploadTimer();
        if (xhr.status >= 200 && xhr.status < 300) {
          setUploadProgressModal((prev) => ({ ...prev, percent: 100, status: 'success' }));
          setFormData((prev) => ({
            ...prev,
            videoUrl: uploadData.public_url,
            videoS3Key: uploadData.s3_key,
          }));
          setUploadStatus('✅ Vídeo carregado com sucesso no Backblaze B2!');
          setUploading(false);
          setTimeout(() => {
            setUploadProgressModal((prev) => ({ ...prev, isOpen: false }));
          }, 1500);
        } else {
          const err = `Falha ao transferir para a nuvem Backblaze (HTTP ${xhr.status}).`;
          setUploadProgressModal((prev) => ({ ...prev, status: 'error', errorMessage: err }));
          setUploadStatus(`⚠️ ${err}`);
          setUploading(false);
        }
      };

      xhr.onerror = () => {
        stopUploadTimer();
        const err = 'Falha de conexão com o Backblaze B2. Verifique se o bucket e as regras de CORS estão ativas.';
        setUploadProgressModal((prev) => ({ ...prev, status: 'error', errorMessage: err }));
        setUploadStatus(`⚠️ ${err}`);
        setUploading(false);
      };

      xhr.open('PUT', uploadData.upload_url);
      xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
      xhr.send(file);
    } catch (err) {
      stopUploadTimer();
      setUploadProgressModal((prev) => ({ ...prev, status: 'error', errorMessage: err.message }));
      setUploadStatus(`⚠️ ${err.message}`);
      setUploading(false);
    }
  };

  const handleCancelUpload = () => {
    stopUploadTimer();
    if (currentXhrRef.current) {
      currentXhrRef.current.abort();
      currentXhrRef.current = null;
    }
    setUploadProgressModal((prev) => ({ ...prev, isOpen: false }));
    setUploading(false);
    setUploadStatus('');
  };

  if (!isOpen) return null;

  const handleChangeGeneral = (field, value) => {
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
        <div className="editor-subtabs-nav">
          <button type="button" className={`editor-subtab-btn ${activeTab === 'general' ? 'active' : ''}`} onClick={() => setActiveTab('general')} data-testid="tab-general-settings">
            <Settings size={15} /><span>Dados Gerais</span>
          </button>
          <button type="button" className={`editor-subtab-btn ${activeTab === 'landing' ? 'active' : ''}`} onClick={() => setActiveTab('landing')} data-testid="tab-landing-settings">
            <FileText size={15} /><span>Página de Inscrição</span>
          </button>
          {!isMeeting && (
            <>
              <button type="button" className={`editor-subtab-btn ${activeTab === 'chat' ? 'active' : ''}`} onClick={() => setActiveTab('chat')} data-testid="tab-chat-settings">
                <MessageSquare size={15} /><span>Roteiro do Chat ({formData.scriptedMessages?.length || 0})</span>
              </button>
              <button type="button" className={`editor-subtab-btn ${activeTab === 'offer' ? 'active' : ''}`} onClick={() => setActiveTab('offer')} data-testid="tab-offer-settings">
                <ShoppingBag size={15} /><span>Oferta & Pitch</span>
              </button>
            </>
          )}
          <button type="button" className={`editor-subtab-btn ${activeTab === 'attendees' ? 'active' : ''}`} onClick={() => setActiveTab('attendees')} data-testid="tab-attendees-settings">
            <Users size={15} /><span>Inscritos / Leads</span>
          </button>
          {isMeeting && (
            <button type="button" className={`editor-subtab-btn ${activeTab === 'recordings' ? 'active' : ''}`} onClick={() => setActiveTab('recordings')} data-testid="tab-recordings-settings"><Video size={15} /><span>Gravações</span></button>
          )}
          {(isMeeting || isEditing) && (
            <button type="button" className={`editor-subtab-btn ${activeTab === 'chat_history' ? 'active' : ''}`} onClick={() => setActiveTab('chat_history')} data-testid="tab-chat-history-settings"><MessageSquare size={15} /><span>{isMeeting ? 'Histórico do Chat' : 'Mensagens Reais'}</span></button>
          )}
        </div>

        {/* Conteúdo do Formulário */}
        <form onSubmit={handleSave} className="editor-modal-form" data-testid="webinar-form">
          <div className="editor-modal-body">
            {/* Aba 1: Dados Gerais */}
            {activeTab === 'general' && (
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
                        {uploadStatus && (
                          <div className={`upload-status-badge ${uploadStatus.includes('Erro') ? 'status-error' : 'status-success'}`} data-testid="upload-status-indicator">{uploadStatus}</div>
                        )}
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

                <div className={isMeeting ? 'form-row' : 'form-row three-cols'}>
                  {!isMeeting && (
                    <>
                      <div className="form-group">
                        <label className="input-label">Duração Total (Minutos)</label>
                        <input type="number" min="1" max="360" className="text-input" value={formData.durationMinutes} onChange={(e) => handleChangeGeneral('durationMinutes', parseInt(e.target.value, 10) || 45)} data-testid="input-webinar-duration" />
                      </div>
                      <div className="form-group">
                        <label className="input-label">Audiência Inicial</label>
                        <input type="number" min="10" max="50000" className="text-input" value={formData.baseViewers} onChange={(e) => handleChangeGeneral('baseViewers', parseInt(e.target.value, 10) || 300)} data-testid="input-webinar-viewers" />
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
            )}

            {/* Aba 2: Roteiro do Chat (apenas para vídeos gravados) */}
            {activeTab === 'chat' && !isMeeting && (
              <div className="tab-pane-chat" data-testid="pane-chat">
                <WebinarChatTimelineEditor messages={formData.scriptedMessages || []} onChange={(updated) => setFormData((prev) => ({ ...prev, scriptedMessages: updated }))} />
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
              <WebinarAttendeesTab webinarId={formData.id} webinarSlug={formData.slug} />
            )}

            {activeTab === 'recordings' && isMeeting && <WebinarRecordingsTab webinarId={formData.id} webinarSlug={formData.slug} />}
            {activeTab === 'chat_history' && (isMeeting || isEditing) && (
              <WebinarChatHistoryTab
                webinarId={formData.id}
                webinarSlug={formData.slug}
                isRecordedMode={!isMeeting}
                onPromoteToScript={(msg) => setFormData((prev) => ({
                  ...prev,
                  scriptedMessages: [...(prev.scriptedMessages || []), { id: `sc-${Date.now()}`, offset: 15, author: msg.authorName || 'Participante', text: msg.text, isModerator: false }].sort((a, b) => a.offset - b.offset),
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

      {/* Progresso de Upload em Segundo Plano */}
      <VideoUploadProgressModal {...uploadProgressModal} defaultMinimized={true} onCancel={handleCancelUpload} />
    </div>
  );
}
