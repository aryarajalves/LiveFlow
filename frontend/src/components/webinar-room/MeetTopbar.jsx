import React, { useState } from 'react';
import { Check, Users, UserPlus, Maximize2, Minimize2, MessageSquare } from 'lucide-react';
import MeetDurationBadge from './MeetDurationBadge';

/**
 * Barra superior da sala LiveFlow Meet com status da chamada, cronômetro, participantes e ações rápidas.
 */
export default function MeetTopbar({
  slug,
  title,
  logoUrl,
  roomStartedAt,
  isModerator,
  isReconnecting = false,
  totalParticipants,
  hasRaisedHandsAnywhere,
  isRecording,
  formattedRecTime,
  isChatOpen,
  isFullscreen,
  onOpenParticipants,
  onToggleChat,
  onToggleFullscreen,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    if (navigator.clipboard) navigator.clipboard.writeText(`${window.location.origin}/live?slug=${slug}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="live-meeting-topbar">
      <div className="meeting-indicator">
        {logoUrl && (
          <img
            src={logoUrl}
            alt="Logo"
            className="meeting-brand-logo"
            data-testid="room-brand-logo"
            style={{ maxHeight: '24px', maxWidth: '90px', objectFit: 'contain', marginRight: '6px', borderRadius: '4px' }}
          />
        )}
        {isReconnecting ? (
          <span
            className="meeting-live-badge"
            data-testid="meeting-reconnecting-badge"
            style={{ background: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24', borderColor: 'rgba(245, 158, 11, 0.4)' }}
          >
            <span className="pulse-dot" style={{ backgroundColor: '#fbbf24' }} />
            Reconectando...
          </span>
        ) : (
          <span className="meeting-live-badge">
            <span className="pulse-dot" />
            Na Chamada
          </span>
        )}
        <span className="meeting-room-name" title={title}>{title}</span>
        <MeetDurationBadge startedAt={roomStartedAt} />
        {isModerator && (
          <button
            type="button"
            className={`meeting-multi-pill ${hasRaisedHandsAnywhere ? 'has-hands' : ''}`}
            onClick={onOpenParticipants}
            data-testid="badge-multi-participants"
            title="Abrir lista de participantes e moderação"
          >
            <Users size={12} />
            {totalParticipants} {totalParticipants === 1 ? 'participante' : 'participantes'}
            {hasRaisedHandsAnywhere && <span className="pill-hand-indicator">✋</span>}
          </button>
        )}
        {isRecording && (
          <span className="meeting-recording-badge" data-testid="recording-status-badge">
            <span className="rec-dot" />
            GRAVANDO {formattedRecTime}
          </span>
        )}
      </div>

      <div className="live-meeting-actions">
        {onToggleChat && (
          <button type="button" className={`btn-meeting-action ${isChatOpen ? 'active' : ''}`} onClick={onToggleChat} data-testid="btn-topbar-toggle-chat" title={isChatOpen ? 'Recolher chat' : 'Abrir chat'}>
            <MessageSquare size={14} /><span>{isChatOpen ? 'Recolher Chat' : 'Abrir Chat'}</span>
          </button>
        )}
        <button type="button" className={`btn-meeting-action ${copied ? 'copied' : ''}`} onClick={handleCopyLink} data-testid="btn-copy-meet-link" title="Copiar link de convite">
          {copied ? <Check size={14} /> : <UserPlus size={14} />}<span>{copied ? 'Link Copiado!' : 'Convidar'}</span>
        </button>
        <button type="button" className="btn-meeting-action" onClick={onToggleFullscreen} data-testid="btn-external-meet-tab" title={isFullscreen ? 'Restaurar' : 'Tela Cheia'}>
          {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}<span>{isFullscreen ? 'Restaurar' : 'Tela Cheia'}</span>
        </button>
      </div>
    </div>
  );
}
