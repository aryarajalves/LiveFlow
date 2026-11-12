import React from 'react';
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
  Volume2,
} from 'lucide-react';

export default function MeetControlsDock({
  micOn,
  onToggleMic,
  cameraOn,
  onToggleCamera,
  noiseSuppressionOn,
  onToggleNoiseSuppression,
  isSharingScreen,
  onToggleScreenShare,
  isRecording,
  onToggleRecording,
  isHandRaised,
  onToggleHandRaise,
  hasRaisedHandsAnywhere = false,
  totalParticipants = 1,
  onOpenParticipantsModal,
  isChatOpen,
  onToggleChat,
  onLeave,
}) {
  return (
    <div className="meet-bottom-dock" data-testid="meet-bottom-dock">
      {/* 1. Microfone */}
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

      {/* 2. Supressor de Ruído */}
      <button
        type="button"
        className={`meet-dock-btn ${noiseSuppressionOn ? 'is-noise-on' : 'is-noise-off'}`}
        onClick={onToggleNoiseSuppression}
        data-testid="btn-meet-noise-suppression"
        title={noiseSuppressionOn ? 'Supressor de ruído ativado (filtrando ecos e ruídos de fundo)' : 'Ativar supressor de ruído'}
        aria-label="Supressor de Ruído"
      >
        <Sparkles size={17} />
        <span className="dock-pill-label">
          {noiseSuppressionOn ? 'Supressor Ativo' : 'Supressor'}
        </span>
      </button>

      {/* 3. Câmera */}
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

      {/* 4. Compartilhar Tela */}
      <button
        type="button"
        className={`meet-dock-btn ${isSharingScreen ? 'is-active-feature' : ''}`}
        onClick={onToggleScreenShare}
        data-testid="btn-meet-screenshare"
        title={isSharingScreen ? 'Parar apresentação' : 'Compartilhar tela'}
        aria-label="Compartilhar Tela"
      >
        <MonitorUp size={18} />
        <span>{isSharingScreen ? 'Parar Tela' : 'Compartilhar Tela'}</span>
      </button>

      {/* 5. Gravação */}
      <button
        type="button"
        className={`meet-dock-btn ${isRecording ? 'is-recording' : ''}`}
        onClick={onToggleRecording}
        data-testid="btn-meet-record"
        title={isRecording ? 'Parar gravação' : 'Gravar reunião'}
        aria-label="Gravação"
      >
        {isRecording ? <Square size={16} /> : <CircleDot size={18} />}
        <span>{isRecording ? 'Parar Gravação' : 'Gravar'}</span>
      </button>

      {/* 6. Levantar a Mão */}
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

      {/* 7. Lista de Participantes */}
      <button
        type="button"
        className={`meet-dock-btn ${hasRaisedHandsAnywhere ? 'has-hand-alert' : ''}`}
        onClick={onOpenParticipantsModal}
        data-testid="btn-dock-participants"
        title="Ver participantes da reunião e moderação"
        aria-label="Participantes"
      >
        <Users size={18} />
        <span>Pessoas ({totalParticipants})</span>
        {hasRaisedHandsAnywhere && <span className="dock-hand-notify-dot" title="Há mãos levantadas" />}
      </button>

      {/* 8. Chat */}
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

      {/* 9. Sair da Reunião */}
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
