import React, { useState, useEffect, useMemo } from 'react';
import { Maximize2, Minimize2, ChevronLeft, ChevronRight } from 'lucide-react';
import MeetParticipantTile from './MeetParticipantTile';
import './meet-tile-maximize.css';

function getGridVariantClass(count) {
  if (count <= 1) return 'is-solo';
  if (count === 2) return 'is-multi grid-cols-2-row-1';
  if (count <= 4) return 'is-multi grid-cols-2-row-2';
  if (count <= 6) return 'is-multi grid-cols-3-row-2';
  return 'is-multi grid-cols-3-row-3';
}

export default function MeetStageGrid({
  isSharingScreen,
  onToggleScreenShare,
  screenVideoRef,
  screenStream,
  attachStream,
  peerId,
  userName,
  localAvatarUrl = '',
  cameraStream,
  cameraOn,
  micOn,
  isLocalHandRaised,
  isLocalAdmin,
  backgroundBlurOn,
  onBlurStreamChange,
  canModerate,
  remotePeers,
  onMuteRemotePeer,
  onRequestUnmutePeer,
  onLowerHand,
  tileReactions = {},
  speakingPeers = [],
  spotlightPeerId = null,
  onClearSpotlight,
  isDeafened = false,
  peerVolumes = {},
  onChangePeerVolume,
  pageSize = 9,
}) {
  const [maximizedTileId, setMaximizedTileId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  const spotlightTileId = spotlightPeerId ? (spotlightPeerId === peerId ? 'local' : spotlightPeerId) : null;
  const effectiveMaximizedTileId = maximizedTileId || spotlightTileId;
  const spotlightName = spotlightPeerId
    ? (spotlightPeerId === peerId
      ? `${userName} (Você)`
      : (remotePeers.find((p) => p.id === spotlightPeerId)?.name || 'Participante'))
    : '';

  const toggleMaximize = (tileId) => {
    setMaximizedTileId((prev) => (prev === tileId ? null : tileId));
  };

  // Permite sair do modo maximizado usando a tecla Esc
  useEffect(() => {
    if (!maximizedTileId) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMaximizedTileId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [maximizedTileId]);

  // Restaura automaticamente se o tile maximizado deixar de existir
  useEffect(() => {
    if (!maximizedTileId) return;
    if (maximizedTileId === 'local-screenshare' && !isSharingScreen) {
      setMaximizedTileId(null);
      return;
    }
    if (maximizedTileId !== 'local' && maximizedTileId !== 'local-screenshare') {
      const stillExists = remotePeers.some((p) => p.id === maximizedTileId);
      if (!stillExists) setMaximizedTileId(null);
    }
  }, [maximizedTileId, isSharingScreen, remotePeers]);

  // Ordena tiles priorizando destaque no palco, apresentação de tela, quem está falando, tile local e câmeras ligadas
  const allTiles = useMemo(() => {
    const sortedRemotes = [...remotePeers].sort((a, b) => {
      const score = (p) =>
        (spotlightPeerId === p.id ? 10 : 0) +
        (p.isSharingScreen ? 4 : 0) +
        (speakingPeers.includes(p.id) ? 2 : 0) +
        (p.cameraOn !== false && p.stream ? 1 : 0);
      return score(b) - score(a);
    });
    const list = [];
    if (isSharingScreen) list.push({ kind: 'local-screenshare', id: 'local-screenshare' });
    list.push({ kind: 'local', id: 'local' });
    sortedRemotes.forEach((peer) => list.push({ kind: 'remote', id: peer.id, peer }));
    return list;
  }, [isSharingScreen, remotePeers, speakingPeers, spotlightPeerId]);

  const totalPages = Math.max(1, Math.ceil(allTiles.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const visibleTiles = allTiles.slice((safePage - 1) * pageSize, safePage * pageSize);
  const visibleRemoteIds = new Set(visibleTiles.filter((t) => t.kind === 'remote').map((t) => t.id));
  const offpageAudioPeers = remotePeers.filter((p) => p.stream && !visibleRemoteIds.has(p.id));
  const gridClass = getGridVariantClass(visibleTiles.length);

  return (
    <div className={`meet-stage-area ${effectiveMaximizedTileId ? 'has-maximized-tile' : ''}`}>
      {spotlightPeerId && (
        <div
          className="meet-screenshare-banner"
          data-testid="spotlight-active-banner"
          style={{ background: 'rgba(79, 70, 229, 0.25)', borderBottom: '1px solid rgba(129, 140, 248, 0.4)' }}
        >
          <span>⭐ No Palco em Destaque: <strong>{spotlightName}</strong></span>
          {canModerate && onClearSpotlight && (
            <button
              type="button"
              className="btn-stop-screenshare"
              onClick={onClearSpotlight}
              data-testid="btn-clear-spotlight"
            >
              Devolver à plateia
            </button>
          )}
        </div>
      )}
      {isSharingScreen && (
        <div className="meet-screenshare-banner" data-testid="screenshare-active-banner">
          <span>🖥️ Você está compartilhando sua tela</span>
          <button
            type="button"
            className="btn-stop-screenshare"
            onClick={onToggleScreenShare}
            data-testid="btn-stop-screenshare"
          >
            Parar apresentação
          </button>
        </div>
      )}

      <div className={`meet-grid-stage ${gridClass}`} data-testid="meet-grid-stage">
        {visibleTiles.map((tile) => {
          if (tile.kind === 'local-screenshare') {
            const isLocalScreenMax = maximizedTileId === 'local-screenshare';
            return (
              <div
                key="local-screenshare"
                className={`meet-participant-tile ${isLocalScreenMax ? 'is-maximized' : ''}`}
                data-testid="meet-screenshare-tile"
              >
                <div className="meet-tile-top-actions">
                  <button
                    type="button"
                    className={`btn-tile-maximize always-visible ${isLocalScreenMax ? 'is-maximized' : ''}`}
                    onClick={() => toggleMaximize('local-screenshare')}
                    title={isLocalScreenMax ? 'Restaurar visualização em grade (Esc)' : 'Maximizar tela'}
                    data-testid="btn-maximize-local-screenshare"
                  >
                    {isLocalScreenMax ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    <span>{isLocalScreenMax ? 'Restaurar' : 'Maximizar'}</span>
                  </button>
                </div>
                <video
                  ref={(el) => {
                    if (screenVideoRef) screenVideoRef.current = el;
                    attachStream(el, screenStream);
                  }}
                  autoPlay
                  playsInline
                  muted
                  className="meet-tile-screenshare"
                />
                <div className="meet-tile-label">Tela de {userName}</div>
              </div>
            );
          }

          if (tile.kind === 'local') {
            return (
              <MeetParticipantTile
                key="local"
                isLocal={true}
                peer={{ id: peerId, name: userName, stream: cameraStream, avatarUrl: localAvatarUrl }}
                localCameraOn={cameraOn}
                localMicOn={micOn}
                isLocalHandRaised={isLocalHandRaised}
                isLocalAdmin={isLocalAdmin}
                backgroundBlurOn={backgroundBlurOn}
                onBlurStreamChange={onBlurStreamChange}
                canModerate={canModerate}
                isMaximized={effectiveMaximizedTileId === 'local'}
                isSpeaking={speakingPeers.includes(peerId)}
                onToggleMaximize={toggleMaximize}
                onAttachStream={attachStream}
                reactions={tileReactions[peerId] || []}
              />
            );
          }

          const peer = tile.peer;
          return (
            <MeetParticipantTile
              key={peer.id}
              isLocal={false}
              peer={peer}
              canModerate={canModerate}
              isMaximized={effectiveMaximizedTileId === peer.id}
              isSpeaking={speakingPeers.includes(peer.id)}
              onToggleMaximize={toggleMaximize}
              onAttachStream={attachStream}
              onMuteRemotePeer={onMuteRemotePeer}
              onRequestUnmutePeer={onRequestUnmutePeer}
              onLowerHand={onLowerHand}
              reactions={tileReactions[peer.id] || []}
              isDeafened={isDeafened}
              peerVolume={peerVolumes[peer.id] ?? 100}
              onChangeVolume={onChangePeerVolume ? (vol) => onChangePeerVolume(peer.id, vol) : undefined}
            />
          );
        })}
      </div>

      {/* Mantém áudio ativo de participantes que estão em outras páginas */}
      {offpageAudioPeers.length > 0 && (
        <div style={{ display: 'none' }} aria-hidden="true">
          {offpageAudioPeers.map((peer) => {
            const pVol = peerVolumes[peer.id] ?? 100;
            return (
              <audio
                key={`offpage-${peer.id}`}
                autoPlay
                playsInline
                muted={Boolean(isDeafened || pVol === 0)}
                data-testid={`meet-offpage-audio-${peer.id}`}
                ref={(el) => {
                  attachStream(el, peer.stream);
                  if (el) el.volume = Math.max(0, Math.min(1, pVol / 100));
                }}
              />
            );
          })}
        </div>
      )}

      {totalPages > 1 && !maximizedTileId && (
        <div className="meet-stage-pagination" data-testid="meet-stage-pagination">
          <button
            type="button"
            className="meet-stage-page-btn"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            data-testid="btn-stage-prev-page"
          >
            <ChevronLeft size={14} />
            <span>Anterior</span>
          </button>
          <span className="meet-stage-page-indicator" data-testid="stage-page-indicator">
            Página {safePage} de {totalPages} • {allTiles.length} na sala
          </span>
          <button
            type="button"
            className="meet-stage-page-btn"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
            data-testid="btn-stage-next-page"
          >
            <span>Próxima</span>
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
