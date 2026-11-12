import React from 'react';
import { MicOff, Shield, Hand } from 'lucide-react';

export default function MeetParticipantTile({
  peer,
  isLocal = false,
  localCameraOn = true,
  localMicOn = true,
  isLocalHandRaised = false,
  isLocalAdmin = false,
  canModerate = false,
  onAttachStream,
  onMuteRemotePeer,
  onLowerHand,
}) {
  const name = isLocal ? peer.name : (peer.name || 'Participante');
  const isCameraOn = isLocal ? localCameraOn : (peer.cameraOn !== false);
  const isMicOn = isLocal ? localMicOn : (peer.micOn !== false);
  const handRaised = isLocal ? isLocalHandRaised : Boolean(peer.handRaised);
  const isAdmin = isLocal ? isLocalAdmin : Boolean(peer.isAdmin);

  const getInitials = (text) => {
    if (!text || !text.trim()) return 'P';
    const parts = text.trim().split(' ').filter(Boolean);
    return parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div
      className={`meet-participant-tile ${handRaised ? 'has-hand-raised' : ''}`}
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

      {/* Conteúdo de Vídeo ou Avatar */}
      {isCameraOn && (isLocal || peer.stream) ? (
        <video
          autoPlay
          playsInline
          muted={isLocal}
          className={`meet-tile-video ${isLocal ? 'is-local' : 'is-remote'}`}
          data-testid={isLocal ? 'meet-local-video' : `meet-peer-video-${peer.id}`}
          ref={(el) => onAttachStream && onAttachStream(el, isLocal ? peer.stream : peer.stream)}
        />
      ) : (
        <div className="meet-tile-avatar-wrap" data-testid={isLocal ? 'meet-local-avatar' : `meet-peer-avatar-${peer.id}`}>
          <div className={`meet-tile-avatar ${isMicOn ? 'speaking' : ''}`}>
            {getInitials(name)}
          </div>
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
        <span>{name} {isLocal ? '(Você)' : ''}</span>
      </div>

      {/* Controles de Moderação Rápida para Superadmin e Admins */}
      {canModerate && !isLocal && (
        <div className="meet-tile-mod-actions">
          {isMicOn && (
            <button
              type="button"
              className="btn-mod-quick-mute"
              onClick={() => onMuteRemotePeer && onMuteRemotePeer(peer.id, name)}
              title="Silenciar participante"
              data-testid={`btn-quick-mute-${peer.id}`}
            >
              <MicOff size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
