import React from 'react';
import { Mic, MicOff, Shield, Hand, Maximize2, Minimize2, Monitor } from 'lucide-react';
import MeetBackgroundBlurVideo from './MeetBackgroundBlurVideo';
import './meet-tile-maximize.css';

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #1a73e8, #6366f1)',
  'linear-gradient(135deg, #059669, #10b981)',
  'linear-gradient(135deg, #9333ea, #ec4899)',
  'linear-gradient(135deg, #d97706, #f59e0b)',
  'linear-gradient(135deg, #0284c7, #06b6d4)',
  'linear-gradient(135deg, #e11d48, #fb7185)',
  'linear-gradient(135deg, #4f46e5, #0ea5e9)',
  'linear-gradient(135deg, #0d9488, #14b8a6)',
];

function getAvatarGradient(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

export default function MeetParticipantTile({
  peer,
  isLocal = false,
  localCameraOn = true,
  localMicOn = true,
  isLocalHandRaised = false,
  isLocalAdmin = false,
  backgroundBlurOn = false,
  onBlurStreamChange,
  canModerate = false,
  isMaximized = false,
  isSpeaking = false,
  onToggleMaximize,
  onAttachStream,
  onMuteRemotePeer,
  onRequestUnmutePeer,
  onLowerHand,
  reactions = [],
}) {
  const name = isLocal ? peer.name : (peer.name || 'Participante');
  const isRemoteSharing = Boolean(!isLocal && peer.isSharingScreen);
  const isCameraOn = isLocal ? localCameraOn : Boolean(peer.cameraOn !== false || isRemoteSharing);
  const isMicOn = isLocal ? localMicOn : (peer.micOn !== false);
  const handRaised = isLocal ? isLocalHandRaised : Boolean(peer.handRaised);
  const isAdmin = isLocal ? isLocalAdmin : Boolean(peer.isAdmin);
  const tileId = isLocal ? 'local' : peer.id;

  const getInitials = (text) => {
    if (!text || !text.trim()) return 'P';
    const parts = text.trim().split(' ').filter(Boolean);
    return parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div
      className={`meet-participant-tile ${handRaised ? 'has-hand-raised' : ''} ${isMaximized ? 'is-maximized' : ''} ${isSpeaking ? 'is-speaking' : ''}`}
      data-testid={isLocal ? 'meet-local-participant-tile' : `meet-peer-${peer.id}`}
    >
      {/* Badge Flutuante de Mão Levantada */}
      {handRaised && (
        <div className="meet-tile-hand-badge" data-testid={`hand-badge-${isLocal ? 'local' : peer.id}`}>
          <Hand size={14} className="hand-icon-bounce" />
          <span>Mão levantada</span>
          {canModerate && !isLocal && (
            <button
              type="button"
              className="btn-tile-lower-hand"
              onClick={() => onLowerHand && onLowerHand(peer.id)}
              title="Abaixar mão do participante"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* Áudio remoto dedicado: mantém som ativo mesmo com a câmera desligada */}
      {!isLocal && peer.stream && (
        <audio
          autoPlay
          playsInline
          data-testid={`meet-peer-audio-${peer.id}`}
          ref={(el) => onAttachStream && onAttachStream(el, peer.stream)}
        />
      )}

      {/* Conteúdo de Vídeo ou Avatar */}
      {isCameraOn && (isLocal || peer.stream) ? (
        isLocal ? (
          <MeetBackgroundBlurVideo
            stream={peer.stream}
            blurEnabled={backgroundBlurOn}
            muted={true}
            className="meet-tile-video is-local"
            testId="meet-local-video"
            videoRefCallback={(el) => onAttachStream && onAttachStream(el, peer.stream)}
            onProcessedStream={onBlurStreamChange}
          />
        ) : (
          <video
            autoPlay
            playsInline
            muted={true}
            className={isRemoteSharing ? 'meet-tile-screenshare' : 'meet-tile-video is-remote'}
            data-testid={`meet-peer-video-${peer.id}`}
            ref={(el) => onAttachStream && onAttachStream(el, peer.stream)}
          />
        )
      ) : (
        <div className="meet-tile-avatar-wrap" data-testid={isLocal ? 'meet-local-avatar' : `meet-peer-avatar-${peer.id}`}>
          <div
            className={`meet-tile-avatar ${isSpeaking ? 'speaking' : ''}`}
            style={peer.avatarUrl ? { padding: 0, overflow: 'hidden' } : { background: getAvatarGradient(name) }}
          >
            {peer.avatarUrl ? (
              <img
                src={peer.avatarUrl}
                alt={name}
                data-testid={isLocal ? 'meet-local-avatar-img' : `meet-peer-avatar-img-${peer.id}`}
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
              />
            ) : (
              getInitials(name)
            )}
          </div>
        </div>
      )}

      {/* Reações flutuantes sobre o vídeo */}
      {reactions.length > 0 && (
        <div className="meet-tile-reactions-layer" data-testid={`tile-reactions-layer-${tileId}`}>
          {reactions.map((r) => (
            <span
              key={r.id}
              className="meet-floating-reaction"
              data-testid={`tile-reaction-${tileId}`}
              style={{ left: `${r.offsetX}%` }}
            >
              {r.emoji}
            </span>
          ))}
        </div>
      )}

      {/* Barra Inferior com Nome e Badges */}
      <div className="meet-tile-label">
        {!isMicOn && <MicOff size={13} color="#ea4335" data-testid={`mic-off-icon-${isLocal ? 'local' : peer.id}`} />}
        {isAdmin && (
          <span className="meet-admin-badge" title="Administrador da Live" data-testid={`admin-badge-${isLocal ? 'local' : peer.id}`}>
            <Shield size={11} /> Admin
          </span>
        )}
        {isRemoteSharing && (
          <span className="meet-presenting-badge" data-testid={`presenting-badge-${peer.id}`}>
            <Monitor size={11} /> Apresentando
          </span>
        )}
        <span>{name} {isLocal ? '(Você)' : ''}</span>
      </div>

      {/* Ações no Canto Superior Direito: Moderação Rápida + Maximizar/Restaurar */}
      <div className="meet-tile-top-actions">
        {canModerate && !isLocal && (
          <div className="meet-tile-mod-actions">
            {isMicOn ? (
              <button
                type="button"
                className="btn-mod-quick-unmute"
                onClick={() => onMuteRemotePeer && onMuteRemotePeer(peer.id, name)}
                title="Microfone ativo — clique para silenciar"
                data-testid={`btn-quick-mute-${peer.id}`}
              >
                <Mic size={13} />
              </button>
            ) : (
              <button
                type="button"
                className="btn-mod-quick-mute"
                onClick={() => onRequestUnmutePeer && onRequestUnmutePeer(peer.id, name)}
                title="Microfone mutado — clique para pedir para ativar"
                data-testid={`btn-quick-unmute-${peer.id}`}
              >
                <MicOff size={13} />
              </button>
            )}
          </div>
        )}
        {onToggleMaximize && (
          <button
            type="button"
            className={`btn-tile-maximize ${isRemoteSharing || isMaximized ? 'always-visible' : ''} ${isMaximized ? 'is-maximized' : ''}`}
            onClick={() => onToggleMaximize(tileId)}
            title={isMaximized ? 'Restaurar visualização em grade (Esc)' : 'Maximizar tela'}
            data-testid={isLocal ? 'btn-maximize-local' : `btn-maximize-peer-${peer.id}`}
          >
            {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {(isRemoteSharing || isMaximized) && (
              <span>{isMaximized ? 'Restaurar' : 'Maximizar'}</span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
