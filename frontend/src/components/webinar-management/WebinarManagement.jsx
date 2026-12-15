import React, { useState, useEffect, useCallback } from 'react';
import { Video, Sparkles } from 'lucide-react';
import WebinarList from './WebinarList';
import WebinarModal from './WebinarModal';
import DeleteWebinarModal from './DeleteWebinarModal';
import { useToast } from '../../context/ToastContext';
import { useVideoUpload } from '../../context/VideoUploadContext';
import './webinar-management.css';

const mapBackendToFrontend = (item) => ({
  id: item.id,
  title: item.title,
  slug: item.slug,
  transmissionType: item.transmission_type || 'recorded',
  meetUrl: item.meet_url || '',
  scheduleType: item.schedule_type,
  videoUrl: item.video_url,
  videoS3Key: item.video_s3_key,
  logoUrl: item.logo_url || '',
  landingPageConfig: item.landing_page_config || null,
  videoTranscript: Array.isArray(item.video_transcript) ? item.video_transcript : [],
  retentionPins: Array.isArray(item.retention_pins) ? item.retention_pins : [],
  replayEnabled: Boolean(item.replay_enabled),
  replayExpiresAt: item.replay_expires_at ? String(item.replay_expires_at).slice(0, 16) : '',
  engagementConfig: item.engagement_config || { polls: [], handouts: [], floating_reactions_enabled: true },
  webhookConfig: item.webhook_config || { enabled: false, url: '', secret: '', events: [] },
  durationMinutes: Math.round((item.duration_seconds || 2700) / 60),
  baseViewers: item.base_viewers ?? 25,
  peakViewers: item.peak_viewers ?? item.base_viewers ?? 450,
  peakMinute: item.peak_minute ?? Math.max(1, Math.round(((item.duration_seconds || 2700) / 60) * 0.35)),
  status: item.status || 'active',
  scriptedMessages: (item.chat_messages || []).map((m) => ({
    id: `msg-${m.id || Math.random()}`,
    offset: Number(m.offset_seconds || 0),
    offsetSeconds: Number(m.offset_seconds || 0),
    author: m.author_name,
    text: m.message_text,
    isModerator: m.is_moderator,
  })),
  offer: item.offers && item.offers.length > 0 ? {
    enabled: true,
    triggerTime: item.offers[0].trigger_seconds,
    title: item.offers[0].title,
    description: item.offers[0].description,
    originalPrice: item.offers[0].original_price,
    promoPrice: item.offers[0].promo_price,
    buttonText: item.offers[0].button_text,
    checkoutUrl: item.offers[0].checkout_url,
    durationSeconds: item.offers[0].countdown_seconds,
    countdownLabel: item.offers[0].countdown_label || 'Bônus especial expira em',
    hideWhenExpired: Boolean(item.offers[0].hide_when_expired),
    initialSpots: item.offers[0].initial_spots,
    minSpots: item.offers[0].min_spots ?? 2,
    spotsSchedule: Array.isArray(item.offers[0].spots_schedule) ? item.offers[0].spots_schedule : [],
    supportWhatsappNumber: item.offers[0].support_whatsapp_number || '',
    supportWhatsappMessage: item.offers[0].support_whatsapp_message || '',
  } : null,
});

const mapFrontendToBackend = (formData) => ({
  title: formData.title,
  slug: formData.slug,
  transmission_type: formData.transmissionType || 'recorded',
  meet_url: formData.meetUrl || null,
  schedule_type: formData.scheduleType || 'just_in_time',
  video_url: formData.videoUrl,
  video_s3_key: formData.videoS3Key || null,
  logo_url: formData.logoUrl || null,
  landing_page_config: formData.landingPageConfig || null,
  video_transcript: Array.isArray(formData.videoTranscript) && formData.videoTranscript.length > 0 ? formData.videoTranscript : null,
  retention_pins: Array.isArray(formData.retentionPins) ? formData.retentionPins : null,
  replay_enabled: Boolean(formData.replayEnabled),
  replay_expires_at: formData.replayExpiresAt ? new Date(formData.replayExpiresAt).toISOString() : null,
  engagement_config: formData.engagementConfig || null,
  webhook_config: formData.webhookConfig || null,
  duration_seconds: (formData.durationMinutes || 45) * 60,
  base_viewers: formData.baseViewers || 25,
  peak_viewers: formData.peakViewers || null,
  peak_minute: formData.peakMinute || null,
  status: formData.status || 'active',
  chat_messages: (formData.scriptedMessages || []).map((m) => ({
    offset_seconds: Math.max(0, Number(m.offset !== undefined ? m.offset : (m.offsetSeconds || 0))),
    author_name: m.author || 'Participante',
    message_text: m.text || '',
    is_moderator: Boolean(m.isModerator),
  })),
  offer: formData.offer && formData.offer.enabled !== false && Boolean(formData.offer.title?.trim()) ? {
    trigger_seconds: formData.offer.triggerTime || 600,
    title: formData.offer.title,
    description: formData.offer.description || '',
    original_price: formData.offer.originalPrice || '',
    promo_price: formData.offer.promoPrice || '',
    button_text: formData.offer.buttonText || 'QUERO GARANTIR MINHA VAGA',
    checkout_url: formData.offer.checkoutUrl || '',
    countdown_seconds: formData.offer.durationSeconds || 900,
    countdown_label: formData.offer.countdownLabel || 'Bônus especial expira em',
    hide_when_expired: Boolean(formData.offer.hideWhenExpired),
    initial_spots: formData.offer.initialSpots || 10,
    min_spots: formData.offer.minSpots !== undefined ? Number(formData.offer.minSpots) : 2,
    spots_schedule: Array.isArray(formData.offer.spotsSchedule) ? formData.offer.spotsSchedule : [],
    support_whatsapp_number: formData.offer.supportWhatsappNumber || null,
    support_whatsapp_message: formData.offer.supportWhatsappMessage || null,
  } : null,
});

export default function WebinarManagement({ onOpenLiveWebinar, onOpenLandingWebinar }) {
  const [webinars, setWebinars] = useState([]);

  const [loading, setLoading] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingWebinar, setEditingWebinar] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [webinarToDelete, setWebinarToDelete] = useState(null);
  const { addToast } = useToast();
  const videoUpload = useVideoUpload();

  const persistWebinars = (newItems) => {
    setWebinars(newItems);
    localStorage.setItem('hotwebinar_items', JSON.stringify(newItems));
  };

  const fetchWebinars = useCallback(async () => {
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    if (!token) return;
    try {
      setLoading(true);
      const res = await fetch('/api/v1/webinars', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped = data.map(mapBackendToFrontend);
          persistWebinars(mapped);
        }
      }
    } catch {
      // Falha silenciosa: mantém dados do localStorage
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWebinars();
  }, [fetchWebinars]);

  useEffect(() => {
    const onUploaded = () => { fetchWebinars(); };
    window.addEventListener('liveflow:webinar-video-uploaded', onUploaded);
    return () => window.removeEventListener('liveflow:webinar-video-uploaded', onUploaded);
  }, [fetchWebinars]);

  const handleCreateNew = () => {
    setEditingWebinar(null);
    setIsEditorOpen(true);
  };

  const handleEdit = (webinar) => {
    setEditingWebinar(webinar);
    setIsEditorOpen(true);
  };

  const handleSave = async (formData) => {
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    const isBackendId = typeof editingWebinar?.id === 'number';

    if (editingWebinar?.id) {
      // Atualização
      if (token && isBackendId) {
        try {
          const res = await fetch(`/api/v1/webinars/${editingWebinar.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(mapFrontendToBackend(formData)),
          });
          if (res.ok) {
            const updatedBackend = await res.json();
            const mapped = mapBackendToFrontend(updatedBackend);
            persistWebinars(webinars.map((item) => (item.id === mapped.id ? mapped : item)));
            addToast('Webinar atualizado com sucesso no banco de dados!', 'success');
            setIsEditorOpen(false);
            setEditingWebinar(null);
            return;
          }
        } catch {
          // Fallback para persistência local
        }
      }

      const updated = webinars.map((item) =>
        item.id === editingWebinar.id ? { ...formData, id: editingWebinar.id } : item
      );
      persistWebinars(updated);
      addToast('Webinar atualizado com sucesso!', 'success');
    } else {
      // Criação de novo
      if (token) {
        try {
          const res = await fetch('/api/v1/webinars', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(mapFrontendToBackend(formData)),
          });
          if (res.ok) {
            const createdBackend = await res.json();
            const mapped = mapBackendToFrontend(createdBackend);
            persistWebinars([mapped, ...webinars]);
            if (videoUpload?.uploadState?.isOpen && videoUpload?.uploadState?.status === 'uploading') {
              videoUpload.bindUploadTargetWebinar(mapped.id);
            }
            addToast('Webinar criado e persistido no PostgreSQL!', 'success');
            setIsEditorOpen(false);
            setEditingWebinar(null);
            return;
          } else {
            const errJson = await res.json();
            addToast(errJson.detail || 'Erro ao criar webinar.', 'error');
            return;
          }
        } catch {
          // Fallback para persistência local
        }
      }

      const newWebinar = {
        ...formData,
        id: `web-${Date.now()}`,
      };
      persistWebinars([newWebinar, ...webinars]);
      addToast('Webinar criado e salvo localmente!', 'success');
    }
    setIsEditorOpen(false);
    setEditingWebinar(null);
  };

  const handleDeletePrompt = (webinar) => {
    setWebinarToDelete(webinar);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async (id) => {
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    const isBackendId = typeof id === 'number';

    if (token && isBackendId) {
      try {
        await fetch(`/api/v1/webinars/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignora erro e deleta localmente
      }
    }

    const filtered = webinars.filter((item) => item.id !== id);
    persistWebinars(filtered);
    addToast('Webinar excluído com sucesso.', 'success');
    setIsDeleteModalOpen(false);
    setWebinarToDelete(null);
  };

  return (
    <div className="webinar-management-page" data-testid="webinar-management">
      {/* Header do Módulo */}
      <div className="management-header">
        <div className="management-title-box">
          <div className="module-icon-badge">
            <Video size={22} />
          </div>
          <div>
            <h2>Gerenciamento de Webinars</h2>
            <p className="management-subtitle">
              Cadastre e gerencie suas transmissões ao vivo simuladas (Evergreen & Just-in-Time).
            </p>
          </div>
        </div>
      </div>

      {/* Listagem de Webinars */}
      <WebinarList
        webinars={webinars}
        onCreateNew={handleCreateNew}
        onEdit={handleEdit}
        onDeletePrompt={handleDeletePrompt}
        onCopyLink={() => addToast('Link de acesso copiado!', 'success')}
        onOpenLive={(wb) => {
          if (onOpenLiveWebinar) {
            onOpenLiveWebinar(wb);
          } else {
            window.open(`/live?slug=${wb.slug}`, '_blank');
          }
        }}
      />

      {/* Modal de Criação / Edição de Webinar */}
      {isEditorOpen && (
        <WebinarModal
          isOpen={isEditorOpen}
          initialData={editingWebinar}
          onSave={handleSave}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingWebinar(null);
          }}
        />
      )}

      {/* Modal Centralizado de Confirmação de Exclusão */}
      <DeleteWebinarModal
        isOpen={isDeleteModalOpen}
        webinar={webinarToDelete}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setWebinarToDelete(null);
        }}
      />
    </div>
  );
}
