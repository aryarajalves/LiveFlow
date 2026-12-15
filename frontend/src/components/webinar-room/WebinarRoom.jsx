import React, { useState, useEffect, useRef } from 'react';
import { PhoneOff, MessageSquare, MessageCircle } from 'lucide-react';
import WebinarPlayer from './WebinarPlayer';
import WebinarViewersCounter from './WebinarViewersCounter';
import WebinarChat from './WebinarChat';
import WebinarOfferCard from './WebinarOfferCard';
import WebinarEngagementOverlay from './WebinarEngagementOverlay';
import PostWebinarRedirectOverlay from './PostWebinarRedirectOverlay';
import useWebinarTrackingPixels from './useWebinarTrackingPixels';
import LiveMeetingRoom from './LiveMeetingRoom';
import './webinar-room.css';

// Roteiro de demonstração para simular interação orgânica em tempo real
const DEMO_SCRIPTED_MESSAGES = [
  { id: 'sc-1', offset: 2, author: 'Rodrigo Alves', text: 'Boa noite a todos! Muito ansioso por essa aula.' },
  { id: 'sc-2', offset: 5, author: 'Camila Duarte', text: 'O som e a imagem estão perfeitos aqui de SP!' },
  { id: 'sc-3', offset: 8, author: 'Marcos Vinicius', text: 'Fala mestre, acompanhando desde o início.' },
  {
    id: 'sc-4',
    offset: 11,
    author: 'Equipe de Suporte',
    text: 'Sejam bem-vindos! Se tiverem dúvidas durante a aula, mandem aqui no chat.',
    isModerator: true,
  },
  { id: 'sc-5', offset: 14, author: 'Fernanda Lima', text: 'Peguei papel e caneta para anotar tudo!' },
  { id: 'sc-6', offset: 18, author: 'Lucas Andrade', text: '111 ouvindo perfeitamente!' },
  { id: 'sc-7', offset: 22, author: 'Juliana Costa', text: 'Sensacional essa estratégia que você acabou de mostrar.' },
];

const DEMO_OFFER = {
  triggerTime: 12, // Surge aos 12 segundos da transmissão para demonstração visual
  title: 'Acesso VIP: Método LiveFlow Pro',
  description: 'Garanta a tecnologia completa de webinars automáticos com bônus exclusivos de lançamento.',
  originalPrice: 'R$ 997,00',
  promoPrice: '12x de R$ 49,90 ou R$ 497 à vista',
  buttonText: 'QUERO GARANTIR MINHA VAGA COM DESCONTO',
  checkoutUrl: 'https://pay.hotmart.com/demo',
  durationSeconds: 600,
  initialSpots: 12,
};

export default function WebinarRoom({
  slug,
  title = 'Como Escalar Vendas com Lives Automáticas Gravadas',
  videoUrl = 'https://cdn.plyr.io/static/demo/View_From_A_Blue_Moon_Trailer-576p.mp4',
  transmissionType = 'recorded',
  logoUrl = '',
  initialTime = 0,
  scriptedMessages,
  offer,
  userName = 'Participante Convidado',
  leadId = '',
  userPhone = '',
  isSuperAdmin = false,
  currentUserId = null,
  onBack,
}) {
  const [currentTime, setCurrentTime] = useState(initialTime);
  const [videoEnded, setVideoEnded] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [hasLeftMeeting, setHasLeftMeeting] = useState(false);
  const [endedByHostInfo, setEndedByHostInfo] = useState(null);
  const [liveMeetingChatMessages, setLiveMeetingChatMessages] = useState([]);
  const [liveMeetingAdminChatMessages, setLiveMeetingAdminChatMessages] = useState([]);
  const [liveModeratorMessages, setLiveModeratorMessages] = useState([]);
  const [canAccessAdminChat, setCanAccessAdminChat] = useState(Boolean(isSuperAdmin));
  const [liveMeetSticky, setLiveMeetSticky] = useState(null);
  const liveMeetingChatSenderRef = useRef(null);
  const liveMeetingAdminChatSenderRef = useRef(null);
  const liveMeetingChatReactorRef = useRef(null);
  const moderatorSinceMsRef = useRef(Date.now() - 5000);
  const currentTimeRef = useRef(initialTime || 0);
  const [liveData, setLiveData] = useState({
    title,
    ownerId: null,
    videoUrl,
    transmissionType,
    logoUrl,
    initialTime,
    currentViewers: 25,
    audience: { initial: 25, peak: 412, peakMinute: 15, totalDuration: 2700, offerTrigger: null },
    scriptedMessages: scriptedMessages !== undefined ? scriptedMessages : (slug ? [] : DEMO_SCRIPTED_MESSAGES),
    offer: offer !== undefined ? offer : (slug ? null : DEMO_OFFER),
  });
  const { trackOfferClick, trackWhatsappClick } = useWebinarTrackingPixels({ pixelsConfig: liveData.engagementConfig?.tracking_pixels, slug: liveData.slug || slug, title: liveData.title, currentTime, offerTriggerTime: liveData.offer?.triggerTime ?? null });

  // Atualiza os dados locais se as propriedades externas mudarem
  useEffect(() => {
    setLiveData((prev) => ({
      ...prev,
      title: title || prev.title,
      videoUrl: videoUrl || prev.videoUrl,
      transmissionType: transmissionType || prev.transmissionType,
      logoUrl: logoUrl || prev.logoUrl,
      initialTime: initialTime !== undefined ? initialTime : prev.initialTime,
      scriptedMessages: scriptedMessages !== undefined ? scriptedMessages : prev.scriptedMessages,
      offer: offer !== undefined ? offer : prev.offer,
    }));
  }, [title, videoUrl, transmissionType, logoUrl, initialTime, scriptedMessages, offer]);

  // Sincronização em tempo real com o Relógio Mestre (Master Clock) via API pública
  useEffect(() => {
    if (!slug) return;

    let isMounted = true;
    const fetchSync = async () => {
      try {
        const res = await fetch(`/api/v1/webinars/public/${slug}/sync`);
        if (res.ok) {
          const sync = await res.json();
          if (!isMounted) return;

          const rawScripted = Array.isArray(sync.scripted_messages)
            ? sync.scripted_messages
            : (Array.isArray(sync.past_messages) ? sync.past_messages : null);
          const mappedScripted = rawScripted
            ? rawScripted.map((m) => ({
                id: `db-sc-${m.id}`,
                offset: Number(m.offset_seconds || 0),
                author: m.author_name || 'Participante',
                text: m.message_text || '',
                isModerator: Boolean(m.is_moderator),
              }))
            : null;

          setLiveData((prev) => ({
            ...prev,
            title: sync.title || prev.title,
            ownerId: sync.owner_id ?? prev.ownerId,
            videoUrl: sync.video_url || prev.videoUrl,
            transmissionType: sync.transmission_type || prev.transmissionType,
            logoUrl: sync.logo_url || prev.logoUrl,
            initialTime: sync.current_time || 0,
            currentViewers: sync.current_viewers || prev.currentViewers,
            audience: { initial: sync.initial_viewers ?? 25, peak: sync.peak_viewers ?? 350, peakMinute: sync.peak_minute ?? 15, totalDuration: sync.total_duration ?? 2700, offerTrigger: sync.offer_trigger_seconds ?? null },
            engagementConfig: sync.engagement_config || null,
            scriptedMessages: mappedScripted !== null ? mappedScripted : prev.scriptedMessages,
            offer: sync.active_offer
              ? {
                  triggerTime: sync.active_offer.trigger_seconds,
                  title: sync.active_offer.title,
                  description: sync.active_offer.description,
                  originalPrice: sync.active_offer.original_price,
                  promoPrice: sync.active_offer.promo_price,
                  buttonText: sync.active_offer.button_text,
                  checkoutUrl: sync.active_offer.checkout_url,
                  durationSeconds: sync.active_offer.countdown_seconds,
                  initialSpots: sync.active_offer.initial_spots, minSpots: sync.active_offer.min_spots ?? 2, spotsSchedule: sync.active_offer.spots_schedule || [], countdownLabel: sync.active_offer.countdown_label, hideWhenExpired: Boolean(sync.active_offer.hide_when_expired),
                  supportWhatsappNumber: sync.active_offer.support_whatsapp_number || '',
                  supportWhatsappMessage: sync.active_offer.support_whatsapp_message || '',
                }
              : null,
          }));
          setCurrentTime(sync.current_time || 0);
          currentTimeRef.current = sync.current_time || 0;
        }
      } catch {
        // Fallback silencioso para dados locais
      }
    };

    fetchSync();
    return () => {
      isMounted = false;
    };
  }, [slug]);

  const handleTimeUpdate = (seconds) => {
    setCurrentTime(seconds);
    currentTimeRef.current = seconds;
  };

  const sendProgressEvent = (extra = {}) => {
    const targetSlug = liveData?.slug || slug;
    const numericLeadId = Number(leadId);
    if (isLiveMeeting || !targetSlug || !numericLeadId || Number.isNaN(numericLeadId)) return;
    fetch(`/api/v1/webinars/public/${targetSlug}/attendee-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lead_id: numericLeadId,
        watch_time_seconds: Math.max(0, Math.floor(currentTimeRef.current || 0)),
        ...extra,
      }),
    }).catch(() => {});
  };

  const handleLeaveMeeting = (leaveInfo = {}) => {
    if (leaveInfo?.endedByHost) {
      setEndedByHostInfo(leaveInfo.hostName || 'Super Admin');
    } else {
      setEndedByHostInfo(null);
    }
    try {
      window.close();
    } catch (_) {}
    setHasLeftMeeting(true);
  };

  const isLiveMeeting =
    liveData.transmissionType === 'live_meeting' ||
    liveData.transmissionType === 'google_meet' ||
    (!liveData.videoUrl && !videoUrl);

  // Polling leve de respostas ao vivo de moderadores para transmissões gravadas
  useEffect(() => {
    if (isLiveMeeting || !slug) return undefined;
    let isMounted = true;
    const pollModeratorReplies = async () => {
      try {
        const res = await fetch(`/api/v1/webinars/public/${slug}/moderator-replies?since_ms=${moderatorSinceMsRef.current}`);
        if (!res.ok || !isMounted) return;
        const data = await res.json().catch(() => ({}));
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length === 0) return;
        const maxTs = items.reduce((acc, item) => Math.max(acc, Number(item.timestamp || 0)), moderatorSinceMsRef.current);
        moderatorSinceMsRef.current = maxTs;
        setLiveModeratorMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const fresh = items.filter((m) => !existingIds.has(m.id));
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
      } catch {
        // Silencioso para não interromper a transmissão
      }
    };
    const interval = setInterval(pollModeratorReplies, 4000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isLiveMeeting, slug]);

  // Heartbeat silencioso de retenção (watch_time_seconds) a cada 15s na live gravada
  useEffect(() => {
    if (isLiveMeeting || !slug || !leadId || String(leadId).startsWith('lead-')) return undefined;
    const hb = setInterval(() => {
      sendProgressEvent();
    }, 15000);
    return () => clearInterval(hb);
  }, [isLiveMeeting, slug, leadId]);

  if (hasLeftMeeting) {
    return (
      <div
        className="webinar-room-page meet-left-screen"
        data-testid="meet-left-screen"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0b0f19',
          color: '#ffffff',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '460px',
            width: '100%',
            background: '#111827',
            border: '1px solid #1f2937',
            borderRadius: '16px',
            padding: '36px 28px',
            textAlign: 'center',
            boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'rgba(239, 68, 68, 0.15)',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px',
            }}
          >
            <PhoneOff size={32} />
          </div>
          <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '8px', color: '#f3f4f6' }}>
            {endedByHostInfo ? 'Reunião encerrada pelo anfitrião' : 'Você saiu da chamada'}
          </h2>
          <p style={{ fontSize: '14px', color: '#9ca3af', lineHeight: 1.5, marginBottom: endedByHostInfo ? '0' : '24px' }}>
            {endedByHostInfo
              ? `O Super Admin (${endedByHostInfo}) encerrou a chamada para todos os participantes.`
              : 'A sua conexão com a sala foi encerrada. Esta aba pode ser fechada com segurança.'}
          </p>
          {endedByHostInfo && liveData?.engagementConfig?.post_webinar_redirect?.enabled && (
            <PostWebinarRedirectOverlay redirectConfig={liveData.engagementConfig.post_webinar_redirect} isEnded={true} />
          )}
          {!endedByHostInfo && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button
                type="button"
                onClick={() => {
                  setEndedByHostInfo(null);
                  setHasLeftMeeting(false);
                }}
                data-testid="btn-rejoin-meeting"
                style={{
                  width: '100%',
                  padding: '12px 20px',
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: 600,
                  fontSize: '15px',
                  cursor: 'pointer',
                }}
              >
                Voltar para a reunião
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`webinar-room-page ${isLiveMeeting ? 'is-live-meeting' : ''}`} data-testid="webinar-room">
      {/* Barra de Topo da Sala (apenas em transmissões simuladas/gravadas; em reuniões ao vivo a própria sala possui sua barra integrada) */}
      {!isLiveMeeting && (
        <header className="webinar-room-header" data-testid="webinar-room-header">
          <div className="webinar-header-left">
            {liveData.logoUrl && (
              <img
                src={liveData.logoUrl}
                alt="Logo da Live"
                className="room-brand-logo"
                data-testid="room-brand-logo"
                style={{ maxHeight: '32px', maxWidth: '120px', objectFit: 'contain', marginRight: '12px', borderRadius: '4px' }}
              />
            )}
            <h1 className="webinar-title-text" title={liveData.title}>{liveData.title}</h1>
          </div>
          <div className="webinar-header-right" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {!isChatOpen && (
              <button
                type="button"
                onClick={() => setIsChatOpen(true)}
                data-testid="btn-reopen-chat"
                title="Abrir aba de comentários"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '999px',
                  border: '1px solid rgba(99, 102, 241, 0.45)',
                  background: 'rgba(79, 70, 229, 0.2)',
                  color: '#e0e7ff',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <MessageSquare size={15} />
                <span>Abrir Chat</span>
              </button>
            )}
            <WebinarViewersCounter baseCount={liveData.currentViewers} audience={liveData.audience} currentTime={currentTime} isActive={true} />
          </div>
        </header>
      )}

      {/* Grid Principal: Player de Vídeo + Coluna Lateral */}
      <div className={`webinar-room-grid ${!isChatOpen ? 'is-chat-collapsed' : ''}`} data-testid="webinar-room-grid">
        {/* Coluna do Vídeo e Oferta */}
        <section className="webinar-main-column">
          {isLiveMeeting ? (
            <LiveMeetingRoom
              slug={slug || 'sala-aovivo'}
              title={liveData.title}
              logoUrl={liveData.logoUrl}
              userName={userName}
              leadId={leadId}
              userPhone={userPhone}
              isSuperAdmin={Boolean(
                isSuperAdmin ||
                (currentUserId != null && liveData.ownerId != null && Number(currentUserId) === Number(liveData.ownerId))
              )}
              onLeave={handleLeaveMeeting}
              onChatMessagesChange={setLiveMeetingChatMessages}
              registerChatSender={(s) => { liveMeetingChatSenderRef.current = s; }}
              onAdminChatMessagesChange={setLiveMeetingAdminChatMessages}
              registerAdminChatSender={(s) => { liveMeetingAdminChatSenderRef.current = s; }}
              registerChatReactor={(r) => { liveMeetingChatReactorRef.current = r; }}
              onAdminStatusChange={setCanAccessAdminChat}
              engagementConfig={liveData.engagementConfig}
              onStickyAnnouncementChange={setLiveMeetSticky}
              isChatOpen={isChatOpen}
              onToggleChat={() => setIsChatOpen((prev) => !prev)}
            />
          ) : (
            <div style={{ width: '100%', maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="player-aspect-wrapper">
                <WebinarPlayer
                  videoUrl={liveData.videoUrl}
                  title={liveData.title}
                  initialTime={liveData.initialTime}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setVideoEnded(true)}
                />
              </div>
              <WebinarEngagementOverlay slug={slug} engagementConfig={liveData.engagementConfig} currentTime={currentTime} userName={userName} scriptedMessages={liveData.scriptedMessages} />
              <PostWebinarRedirectOverlay videoEnded={videoEnded} redirectConfig={liveData.engagementConfig?.post_webinar_redirect} />
            </div>
          )}

          {/* Oferta surge abaixo do vídeo apenas em transmissões gravadas/evergreen */}
          {!isLiveMeeting && (
            <div className="webinar-offer-slot">
              <WebinarOfferCard
                offer={liveData.offer}
                currentTime={currentTime}
                onOfferClick={() => { sendProgressEvent({ clicked_offer: true }); trackOfferClick(); }}
              />
              {liveData.offer?.supportWhatsappNumber && currentTime >= (liveData.offer?.triggerTime || 0) && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
                  <a
                    href={`https://wa.me/${String(liveData.offer.supportWhatsappNumber).replace(/\D/g, '')}?text=${encodeURIComponent(
                      liveData.offer.supportWhatsappMessage || 'Olá! Estou assistindo à live e tenho uma dúvida sobre a oferta.'
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="btn-discrete-whatsapp-support"
                    onClick={() => { sendProgressEvent({ clicked_support_whatsapp: true }); trackWhatsappClick(); }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '8px 14px',
                      borderRadius: '999px',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      background: 'rgba(16, 185, 129, 0.12)',
                      color: '#6ee7b7',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      textDecoration: 'none',
                    }}
                  >
                    <MessageCircle size={15} />
                    <span>Dúvidas? Falar com o Suporte no WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Coluna do Chat: em Reunião, o chat é em tempo real entre os participantes */}
        {isChatOpen && (
          <aside className="webinar-side-column" aria-label="Interações da Live">
            <WebinarChat
              currentTime={currentTime}
              scriptedMessages={isLiveMeeting ? [] : liveData.scriptedMessages}
              liveModeratorMessages={isLiveMeeting ? [] : liveModeratorMessages}
              userName={userName}
              chatTitle={isLiveMeeting ? 'Chat da Reunião' : 'Chat da Transmissão'}
              isLiveMeeting={isLiveMeeting}
              externalMessages={liveMeetingChatMessages}
              onSendExternalMessage={isLiveMeeting ? (text, parentId) => liveMeetingChatSenderRef.current?.(text, parentId) : undefined}
              canAccessAdminChat={canAccessAdminChat}
              adminMessages={liveMeetingAdminChatMessages}
              onSendAdminMessage={(text, parentId) => liveMeetingAdminChatSenderRef.current?.(text, parentId)}
              onReactMessage={(msgId, emoji, isAdmin) => liveMeetingChatReactorRef.current?.(msgId, emoji, isAdmin)}
              onEditMessage={(msgId, text, isAdmin) => liveMeetingChatReactorRef.current?.edit?.(msgId, text, isAdmin)}
              onDeleteMessage={(msgId, isAdmin) => liveMeetingChatReactorRef.current?.remove?.(msgId, isAdmin)}
              onToggleCollapse={() => setIsChatOpen(false)}
              stickyAnnouncement={isLiveMeeting ? (liveMeetSticky || (liveData.engagementConfig?.sticky_announcement?.enabled ? { ...liveData.engagementConfig.sticky_announcement, offset_seconds: 0 } : null)) : liveData.engagementConfig?.sticky_announcement}
              onRecordedUserMessage={(text, videoSec) => {
                const targetSlug = liveData?.slug || slug;
                if (!targetSlug) return;
                fetch(`/api/v1/webinars/public/${targetSlug}/chat-messages`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    author_name: userName,
                    author_phone: userPhone,
                    text,
                    video_offset_seconds: Math.max(0, Math.floor(videoSec ?? currentTime ?? 0)),
                  }),
                }).catch(() => {});
              }}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
