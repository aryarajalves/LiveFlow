import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, PhoneOff } from 'lucide-react';
import WebinarPlayer from './WebinarPlayer';
import WebinarViewersCounter from './WebinarViewersCounter';
import WebinarChat from './WebinarChat';
import WebinarOfferCard from './WebinarOfferCard';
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
  scriptedMessages = DEMO_SCRIPTED_MESSAGES,
  offer = DEMO_OFFER,
  userName = 'Participante Convidado',
  leadId = '',
  userPhone = '',
  isSuperAdmin = false,
  currentUserId = null,
  onBack,
}) {
  const [currentTime, setCurrentTime] = useState(initialTime);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [hasLeftMeeting, setHasLeftMeeting] = useState(false);
  const [endedByHostInfo, setEndedByHostInfo] = useState(null);
  const [liveMeetingChatMessages, setLiveMeetingChatMessages] = useState([]);
  const [liveMeetingAdminChatMessages, setLiveMeetingAdminChatMessages] = useState([]);
  const [canAccessAdminChat, setCanAccessAdminChat] = useState(Boolean(isSuperAdmin));
  const liveMeetingChatSenderRef = useRef(null);
  const liveMeetingAdminChatSenderRef = useRef(null);
  const liveMeetingChatReactorRef = useRef(null);
  const [liveData, setLiveData] = useState({
    title,
    ownerId: null,
    videoUrl,
    transmissionType,
    logoUrl,
    initialTime,
    currentViewers: 412,
    scriptedMessages,
    offer,
  });

  // Atualiza os dados locais se as propriedades externas mudarem
  useEffect(() => {
    setLiveData((prev) => ({
      ...prev,
      title: title || prev.title,
      videoUrl: videoUrl || prev.videoUrl,
      transmissionType: transmissionType || prev.transmissionType,
      logoUrl: logoUrl || prev.logoUrl,
      initialTime: initialTime !== undefined ? initialTime : prev.initialTime,
      scriptedMessages: scriptedMessages || prev.scriptedMessages,
      offer: offer || prev.offer,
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

          setLiveData((prev) => ({
            ...prev,
            title: sync.title || prev.title,
            ownerId: sync.owner_id ?? prev.ownerId,
            videoUrl: sync.video_url || prev.videoUrl,
            transmissionType: sync.transmission_type || prev.transmissionType,
            logoUrl: sync.logo_url || prev.logoUrl,
            initialTime: sync.current_time || 0,
            currentViewers: sync.current_viewers || prev.currentViewers,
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
                  initialSpots: sync.active_offer.initial_spots,
                }
              : prev.offer,
          }));
          setCurrentTime(sync.current_time || 0);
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
            {onBack && (
              <button
                type="button"
                className="room-back-btn"
                onClick={onBack}
                data-testid="room-back-btn"
                title="Voltar ao Painel"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <ArrowLeft size={16} />
                <span>Voltar ao Painel</span>
              </button>
            )}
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
          <div className="webinar-header-right">
            <WebinarViewersCounter baseCount={liveData.currentViewers} isActive={true} />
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
              registerChatSender={(sender) => {
                liveMeetingChatSenderRef.current = sender;
              }}
              onAdminChatMessagesChange={setLiveMeetingAdminChatMessages}
              registerAdminChatSender={(sender) => {
                liveMeetingAdminChatSenderRef.current = sender;
              }}
              registerChatReactor={(reactor) => {
                liveMeetingChatReactorRef.current = reactor;
              }}
              onAdminStatusChange={setCanAccessAdminChat}
              isChatOpen={isChatOpen}
              onToggleChat={() => setIsChatOpen((prev) => !prev)}
            />
          ) : (
            <div className="player-aspect-wrapper">
              <WebinarPlayer
                videoUrl={liveData.videoUrl}
                title={liveData.title}
                initialTime={liveData.initialTime}
                onTimeUpdate={handleTimeUpdate}
              />
            </div>
          )}

          {/* Oferta surge abaixo do vídeo apenas em transmissões gravadas/evergreen */}
          {!isLiveMeeting && (
            <div className="webinar-offer-slot">
              <WebinarOfferCard offer={liveData.offer} currentTime={currentTime} />
            </div>
          )}
        </section>

        {/* Coluna do Chat: em Reunião, o chat é em tempo real entre os participantes */}
        {isChatOpen && (
          <aside className="webinar-side-column" aria-label="Interações da Live">
            <WebinarChat
              currentTime={currentTime}
              scriptedMessages={isLiveMeeting ? [] : liveData.scriptedMessages}
              userName={userName}
              chatTitle={isLiveMeeting ? 'Chat da Reunião' : 'Chat da Transmissão'}
              isLiveMeeting={isLiveMeeting}
              externalMessages={liveMeetingChatMessages}
              onSendExternalMessage={(text, parentId) => liveMeetingChatSenderRef.current?.(text, parentId)}
              canAccessAdminChat={canAccessAdminChat}
              adminMessages={liveMeetingAdminChatMessages}
              onSendAdminMessage={(text, parentId) => liveMeetingAdminChatSenderRef.current?.(text, parentId)}
              onReactMessage={(msgId, emoji, isAdmin) => liveMeetingChatReactorRef.current?.(msgId, emoji, isAdmin)}
              onToggleCollapse={() => setIsChatOpen(false)}
              onRecordedUserMessage={(text) => {
                if (!liveData?.slug) return;
                fetch(`/api/v1/webinars/public/${liveData.slug}/chat-messages`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ author_name: userName, author_phone: userPhone, text }),
                }).catch(() => {});
              }}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
