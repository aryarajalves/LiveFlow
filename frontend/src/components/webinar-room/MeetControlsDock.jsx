import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  CircleDot,
  Square,
  Hand,
  Users,
  MessageSquare,
  PhoneOff,
  Sparkles,
  ScanFace,
  MoreVertical,
  UserCog,
  AlertTriangle,
  Film,
  Shield,
  Headphones,
  HeadphoneOff,
} from 'lucide-react';
import MeetReactionsPicker from './MeetReactionsPicker';

export default function MeetControlsDock({
  micOn,
  onToggleMic,
  cameraOn,
  onToggleCamera,
  isDeafened = false,
  onToggleDeafen,
  noiseSuppressionOn,
  onToggleNoiseSuppression,
  backgroundBlurOn = false,
  onToggleBackgroundBlur,
  isSharingScreen,
  canShareScreen = true,
  onToggleScreenShare,
  isRecording,
  onToggleRecording,
  isHandRaised,
  onToggleHandRaise,
  hasRaisedHandsAnywhere = false,
  totalParticipants = 1,
  canViewParticipants = true,
  onOpenParticipantsModal,
  onOpenProfileModal,
  onOpenPanicModal,
  onOpenVideoInjectionModal,
  onOpenLiveEngagementModal,
  waitingRoomEnabled = false,
  onToggleWaitingRoom,
  isChatOpen,
  onToggleChat,
  onSendReaction,
  onLeave,
}) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const menuWrapRef = useRef(null);

  useEffect(() => {
    if (!moreMenuOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [moreMenuOpen]);

  const hasActiveMoreFeature = Boolean(isRecording || backgroundBlurOn || hasRaisedHandsAnywhere);

  return (
    <div className="meet-bottom-dock" data-testid="meet-bottom-dock">
      {/* 1. Microfone (Essencial) */}
      <button
        type="button"
        className={`meet-dock-btn ${!micOn ? 'is-off' : ''}`}
        onClick={onToggleMic}
        data-testid="btn-meet-mic"
        title={micOn ? 'Desativar microfone' : 'Ativar microfone'}
        aria-label="Microfone"
      >
        {micOn ? <Mic size={19} /> : <MicOff size={19} />}
      </button>

      {/* 2. Câmera (Essencial) */}
      <button
        type="button"
        className={`meet-dock-btn ${!cameraOn ? 'is-off' : ''}`}
        onClick={onToggleCamera}
        data-testid="btn-meet-camera"
        title={cameraOn ? 'Desligar câmera' : 'Ligar câmera'}
        aria-label="Câmera"
      >
        {cameraOn ? <Video size={19} /> : <VideoOff size={19} />}
      </button>

      {/* 2.5 Mutar Fone de Ouvido (Deafen — não escutar áudio da chamada) */}
      {onToggleDeafen && (
        <button
          type="button"
          className={`meet-dock-btn ${isDeafened ? 'is-off' : ''}`}
          onClick={onToggleDeafen}
          data-testid="btn-meet-deafen"
          title={isDeafened ? 'Ativar áudio do fone de ouvido' : 'Mutar fone de ouvido (não escutar ninguém)'}
          aria-label="Fone de ouvido"
        >
          {isDeafened ? <HeadphoneOff size={19} /> : <Headphones size={19} />}
        </button>
      )}

      {/* 3. Compartilhar Tela (Essencial) */}
      <button
        type="button"
        className={`meet-dock-btn ${isSharingScreen ? 'is-active-feature' : ''}`}
        onClick={onToggleScreenShare}
        disabled={!canShareScreen && !isSharingScreen}
        data-testid="btn-meet-screenshare"
        title={
          !canShareScreen && !isSharingScreen
            ? 'Compartilhamento de tela bloqueado (aguarde liberação de um administrador)'
            : isSharingScreen
              ? 'Parar apresentação'
              : 'Compartilhar tela'
        }
        aria-label="Compartilhar Tela"
        style={!canShareScreen && !isSharingScreen ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
      >
        <MonitorUp size={18} />
        <span>{isSharingScreen ? 'Parar Tela' : !canShareScreen ? 'Tela Bloqueada' : 'Compartilhar Tela'}</span>
      </button>

      {/* 3.5 Reações ao Vivo (Estilo Google Meet) */}
      <MeetReactionsPicker onSendReaction={onSendReaction} />

      {/* 4. Levantar a Mão (Essencial) */}
      <button
        type="button"
        className={`meet-dock-btn btn-raise-hand ${isHandRaised ? 'is-hand-active' : ''}`}
        onClick={onToggleHandRaise}
        data-testid="btn-meet-raise-hand"
        title={isHandRaised ? 'Abaixar a mão' : 'Levantar a mão'}
        aria-label="Levantar a mão"
      >
        <Hand size={18} className={isHandRaised ? 'hand-wave-anim' : ''} />
        <span>{isHandRaised ? 'Mão Levantada' : 'Levantar Mão'}</span>
      </button>

      {/* 5. Chat (Essencial) */}
      {onToggleChat && (
        <button
          type="button"
          className={`meet-dock-btn ${isChatOpen ? 'is-active-feature' : ''}`}
          onClick={onToggleChat}
          data-testid="btn-dock-chat"
          title={isChatOpen ? 'Recolher chat' : 'Abrir chat'}
          aria-label="Chat"
        >
          <MessageSquare size={18} />
          <span>Chat</span>
        </button>
      )}

      {/* 6. Mais Opções (Agrupa os demais recursos estilo Google Meet) */}
      <div ref={menuWrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
        <button
          type="button"
          className={`meet-dock-btn ${moreMenuOpen ? 'is-active-feature' : ''}`}
          onClick={() => setMoreMenuOpen((prev) => !prev)}
          data-testid="btn-meet-more-options"
          title="Mais opções"
          aria-label="Mais opções"
          style={{ position: 'relative' }}
        >
          <MoreVertical size={18} />
          <span>Mais opções</span>
          {hasActiveMoreFeature && (
            <span
              className="dock-hand-notify-dot"
              style={{
                backgroundColor: isRecording ? '#ea4335' : hasRaisedHandsAnywhere ? '#facc15' : '#8ab4f8',
                boxShadow: 'none',
              }}
            />
          )}
        </button>

        {moreMenuOpen && (
          <div
            data-testid="meet-more-options-menu"
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 12px)',
              left: '50%',
              transform: 'translateX(-50%)',
              minWidth: '235px',
              background: '#202124',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: '14px',
              padding: '8px',
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.65)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              zIndex: 100,
            }}
          >
            {/* Supressor de Ruído */}
            <button
              type="button"
              className={`meet-dock-btn ${noiseSuppressionOn ? 'is-noise-on' : 'is-noise-off'}`}
              onClick={onToggleNoiseSuppression}
              data-testid="btn-meet-noise-suppression"
              style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
            >
              <Sparkles size={16} />
              <span className="dock-pill-label">
                {noiseSuppressionOn ? 'Supressor Ativo' : 'Supressor'}
              </span>
            </button>

            {/* Desfocar Fundo */}
            {onToggleBackgroundBlur && (
              <button
                type="button"
                className={`meet-dock-btn ${backgroundBlurOn ? 'is-noise-on' : 'is-noise-off'}`}
                onClick={onToggleBackgroundBlur}
                data-testid="btn-meet-bg-blur"
                style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
              >
                <ScanFace size={16} />
                <span className="dock-pill-label">
                  {backgroundBlurOn ? 'Fundo Borrado' : 'Borrar Fundo'}
                </span>
              </button>
            )}

            {/* Gravação */}
            <button
              type="button"
              className={`meet-dock-btn ${isRecording ? 'is-recording' : ''}`}
              onClick={() => {
                onToggleRecording();
                setMoreMenuOpen(false);
              }}
              data-testid="btn-meet-record"
              style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
            >
              {isRecording ? <Square size={15} /> : <CircleDot size={16} />}
              <span>{isRecording ? 'Parar Gravação' : 'Gravar Reunião'}</span>
            </button>

            {/* Lista de Participantes (Apenas Admin e Super Admin) */}
            {canViewParticipants && (
              <button
                type="button"
                className={`meet-dock-btn ${hasRaisedHandsAnywhere ? 'has-hand-alert' : ''}`}
                onClick={() => {
                  onOpenParticipantsModal();
                  setMoreMenuOpen(false);
                }}
                data-testid="btn-dock-participants"
                style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
              >
                <Users size={16} />
                <span>Pessoas ({totalParticipants})</span>
                {hasRaisedHandsAnywhere && <span className="dock-hand-notify-dot" title="Há mãos levantadas" />}
              </button>
            )}

            {/* Editar Minhas Informações (Nome, Foto/Logo e WhatsApp) */}
            {onOpenProfileModal && (
              <button
                type="button"
                className="meet-dock-btn is-noise-off"
                onClick={() => {
                  onOpenProfileModal();
                  setMoreMenuOpen(false);
                }}
                data-testid="btn-meet-edit-profile"
                style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
              >
                <UserCog size={16} />
                <span>Minhas Informações</span>
              </button>
            )}

            {/* Engajamento ao Vivo (Enquetes, Materiais e Anúncio Fixado - Apenas Moderadores) */}
            {canViewParticipants && onOpenLiveEngagementModal && (
              <button
                type="button"
                className="meet-dock-btn is-noise-off"
                onClick={() => {
                  onOpenLiveEngagementModal();
                  setMoreMenuOpen(false);
                }}
                data-testid="btn-open-live-engagement"
                style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
              >
                <Sparkles size={16} />
                <span>Engajamento ao Vivo</span>
              </button>
            )}

            {/* Sala de Espera (Aprovação Manual - Apenas Moderadores) */}
            {canViewParticipants && onToggleWaitingRoom && (
              <button
                type="button"
                className={`meet-dock-btn ${waitingRoomEnabled ? 'is-noise-on' : 'is-noise-off'}`}
                onClick={() => {
                  onToggleWaitingRoom(!waitingRoomEnabled);
                  setMoreMenuOpen(false);
                }}
                data-testid="btn-toggle-waiting-room"
                style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
              >
                <Shield size={16} />
                <span>{waitingRoomEnabled ? 'Sala de Espera: Ativa' : 'Sala de Espera: Desativada'}</span>
              </button>
            )}

            {/* Injetar Vídeo Gravado na Live (Apenas Moderadores) */}
            {canViewParticipants && onOpenVideoInjectionModal && (
              <button
                type="button"
                className="meet-dock-btn is-noise-off"
                onClick={() => {
                  onOpenVideoInjectionModal();
                  setMoreMenuOpen(false);
                }}
                data-testid="btn-open-video-injection"
                style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
              >
                <Film size={16} />
                <span>Injetar Vídeo Gravado</span>
              </button>
            )}

            {/* Botão de Pânico (Emergência - Apenas Moderadores) */}
            {canViewParticipants && onOpenPanicModal && (
              <button
                type="button"
                className="meet-dock-btn btn-hangup"
                onClick={() => {
                  onOpenPanicModal();
                  setMoreMenuOpen(false);
                }}
                data-testid="btn-meet-panic"
                style={{ width: '100%', justifyContent: 'flex-start', borderRadius: '10px', height: '40px' }}
              >
                <AlertTriangle size={16} />
                <span>Botão de Pânico</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 7. Sair da Reunião (Essencial) */}
      {onLeave && (
        <button
          type="button"
          className="meet-dock-btn btn-hangup"
          onClick={onLeave}
          data-testid="btn-meet-hangup"
          title="Sair da reunião"
          aria-label="Sair da reunião"
        >
          <PhoneOff size={18} />
          <span>Sair</span>
        </button>
      )}
    </div>
  );
}
