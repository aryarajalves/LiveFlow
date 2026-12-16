import React, { useState, useEffect } from 'react';
import { Users, X, Mic, MicOff, Shield, ShieldAlert, Hand, ChevronLeft, ChevronRight, Crown, Monitor, MonitorOff, Star } from 'lucide-react';
import MeetModerationConfirmModal from './MeetModerationConfirmModal';

export default function MeetParticipantsModal({
  isOpen,
  onClose,
  localUser,
  remotePeers = [],
  isLocalAdmin = false,
  isSuperAdmin = false,
  pageSize = 5,
  onPromoteAdmin,
  onTransferSuperAdmin,
  onToggleScreenSharePermission,
  onToggleLocalMic,
  onMutePeer,
  onRequestUnmutePeer,
  onLowerHand,
  spotlightPeerId = null,
  onSpotlightPeer,
  waitingPeers = [],
  onAdmitWaitingPeer,
  onAdmitAllWaiting,
  onRejectWaitingPeer,
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(pageSize);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingModAction, setPendingModAction] = useState(null);

  const canModerate = Boolean(isSuperAdmin || isLocalAdmin);
  const canManageAdmins = Boolean(isSuperAdmin);
  const totalCount = 1 + remotePeers.length;

  useEffect(() => {
    setItemsPerPage(pageSize);
  }, [pageSize]);

  useEffect(() => {
    if (isOpen) {
      setCurrentPage(1);
      setSearchQuery('');
      setPendingModAction(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !pendingModAction && onClose) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose, pendingModAction]);

  const allParticipants = [
    {
      id: 'local',
      name: localUser.name,
      phone: localUser.phone || '',
      isLocal: true,
      isAdmin: Boolean(isSuperAdmin || isLocalAdmin),
      isSuperAdmin: Boolean(isSuperAdmin),
      micOn: localUser.micOn,
      handRaised: localUser.handRaised,
    },
    ...remotePeers.map((p) => ({
      id: p.id,
      name: p.name || 'Participante',
      phone: p.phone || '',
      isLocal: false,
      isAdmin: Boolean(p.isAdmin || p.isSuperAdmin),
      isSuperAdmin: Boolean(p.isSuperAdmin),
      canShareScreen: Boolean(p.canShareScreen || p.isAdmin || p.isSuperAdmin),
      micOn: p.micOn !== false,
      handRaised: Boolean(p.handRaised),
    })),
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredParticipants = normalizedQuery
    ? allParticipants.filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(normalizedQuery) ||
          String(p.phone || '').toLowerCase().includes(normalizedQuery)
      )
    : allParticipants;

  const totalPages = Math.max(1, Math.ceil(filteredParticipants.length / itemsPerPage));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  if (!isOpen) return null;

  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * itemsPerPage;
  const paginatedParticipants = filteredParticipants.slice(startIdx, startIdx + itemsPerPage);
  const showingStart = filteredParticipants.length === 0 ? 0 : startIdx + 1;
  const showingEnd = Math.min(startIdx + itemsPerPage, filteredParticipants.length);

  const handsRaisedList = allParticipants.filter((p) => p.handRaised);
  const hasUnmutedRemotes = remotePeers.some((p) => p.micOn !== false);

  const handleMuteAll = () => {
    if (!onMutePeer) return;
    remotePeers.forEach((p) => {
      if (p.micOn !== false) {
        onMutePeer(p.id, p.name || 'Participante');
      }
    });
  };

  return (
    <div className="meet-modal-backdrop" data-testid="meet-participants-modal">
      <div className="meet-modal-card">
        {/* Header com 1 único botão de fechar */}
        <div className="meet-modal-header">
          <div className="meet-modal-title-wrap">
            <Users size={18} className="meet-modal-icon" />
            <h2>Participantes ({totalCount})</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {canModerate && hasUnmutedRemotes && (
              <button
                type="button"
                className="btn-mod-action btn-mute"
                onClick={handleMuteAll}
                data-testid="btn-mute-all-participants"
                title="Mutar todos os participantes com microfone ligado"
              >
                <MicOff size={13} />
                <span>Mutar Todos</span>
              </button>
            )}
            <button
              type="button"
              className="meet-modal-close-btn"
              onClick={onClose}
              data-testid="btn-close-participants-modal"
              title="Fechar"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Seção de Sala de Espera (Apenas Moderadores) */}
        {canModerate && waitingPeers.length > 0 && (
          <div
            className="meet-hands-raised-section"
            data-testid="section-waiting-room"
            style={{ background: 'rgba(99, 102, 241, 0.12)', borderBottomColor: 'rgba(129, 140, 248, 0.3)' }}
          >
            <div className="hands-section-title" style={{ justifyContent: 'space-between', color: '#a5b4fc' }}>
              <span>⏳ Sala de Espera ({waitingPeers.length})</span>
              {onAdmitAllWaiting && waitingPeers.length > 1 && (
                <button
                  type="button"
                  className="btn-mod-action btn-unmute"
                  onClick={onAdmitAllWaiting}
                  data-testid="btn-admit-all-waiting"
                >
                  Liberar Todos
                </button>
              )}
            </div>
            <div className="hands-list">
              {waitingPeers.map((wp) => (
                <div key={`wait-${wp.peer_id}`} className="hand-item" data-testid={`waiting-peer-${wp.peer_id}`}>
                  <span className="hand-participant-name">
                    {wp.user_name} {wp.phone ? `(${String(wp.phone).replace(/\s+/g, '')})` : ''}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {onAdmitWaitingPeer && (
                      <button
                        type="button"
                        className="btn-mod-action btn-unmute"
                        onClick={() => onAdmitWaitingPeer(wp.peer_id)}
                        data-testid={`btn-admit-${wp.peer_id}`}
                      >
                        Liberar
                      </button>
                    )}
                    {onRejectWaitingPeer && (
                      <button
                        type="button"
                        className="btn-mod-action btn-mute"
                        onClick={() => onRejectWaitingPeer(wp.peer_id)}
                        data-testid={`btn-reject-${wp.peer_id}`}
                      >
                        Recusar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Seção de Mãos Levantadas em Destaque */}
        {handsRaisedList.length > 0 && (
          <div className="meet-hands-raised-section" data-testid="section-hands-raised">
            <div className="hands-section-title">
              <Hand size={15} color="#facc15" />
              <span>Mãos Levantadas ({handsRaisedList.length})</span>
            </div>
            <div className="hands-list">
              {handsRaisedList.map((p) => (
                <div key={`hand-${p.id}`} className="hand-item">
                  <span className="hand-participant-name">
                    ✋ {p.name} {p.isLocal ? '(Você)' : ''}
                  </span>
                  {canModerate && (
                    <button
                      type="button"
                      className="btn-lower-hand"
                      onClick={() => onLowerHand && onLowerHand(p.id)}
                      data-testid={`btn-lower-hand-${p.id}`}
                    >
                      Abaixar mão
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Busca por nome ou telefone */}
        <div className="meet-participants-search-bar">
          <input
            type="text"
            name="meet_participants_search"
            autoComplete="off"
            className="meet-participants-search-input"
            placeholder="Buscar participante por nome ou telefone..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            data-testid="input-search-participants"
          />
        </div>

        {/* Lista Geral de Participantes (Paginada) */}
        <div className="meet-participants-list" data-testid="participants-list">
          {paginatedParticipants.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#9aa0a6', fontSize: '13px', padding: '18px 0' }}>
              Nenhum participante encontrado para "{searchQuery}".
            </div>
          ) : (
            paginatedParticipants.map((p) => (
              <div key={p.id} className="participant-row" data-testid={`participant-row-${p.id}`}>
                <div className="participant-row-header">
                  <div
                    className="participant-info"
                    style={canManageAdmins && !p.isLocal && !p.isSuperAdmin ? { cursor: 'pointer' } : undefined}
                    title={canManageAdmins && !p.isLocal && !p.isSuperAdmin ? (p.isAdmin ? 'Clique para remover de Admin' : 'Clique para tornar Admin da sala') : undefined}
                    onClick={() => {
                      if (canManageAdmins && !p.isLocal && !p.isSuperAdmin && onPromoteAdmin) {
                        setPendingModAction({
                          kind: 'admin_role', peerId: p.id, peerName: p.name, nextValue: !p.isAdmin,
                          title: p.isAdmin ? 'Remover Admin da Live' : 'Tornar Admin da Live',
                          description: p.isAdmin ? `Remover privilégios de administrador de ${p.name}?` : `Conceder permissões de administrador da live para ${p.name}?`,
                          confirmLabel: p.isAdmin ? 'Remover Admin' : 'Confirmar Admin',
                        });
                      }
                    }}
                  >
                    <div className="participant-avatar-circle">
                      {(p.name || 'P').charAt(0).toUpperCase()}
                    </div>
                    <div className="participant-text">
                      <span className="participant-name">
                        {p.name} {p.isLocal ? '(Você)' : ''}
                      </span>
                      <div className="participant-tags">
                        {canModerate && p.phone && (
                          <span className="tag-phone" data-testid={`participant-phone-${p.id}`}>
                            📱 {String(p.phone).replace(/\s+/g, '')}
                          </span>
                        )}
                        {p.isAdmin && (
                          <span className="tag-admin" data-testid={`tag-admin-${p.id}`}>
                            <Shield size={11} /> {p.isSuperAdmin ? 'Host / Superadmin' : 'Admin da Live'}
                          </span>
                        )}
                        {p.handRaised && (
                          <span className="tag-hand-raised">
                            ✋ Mão Levantada
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Status do Microfone */}
                  <div className="participant-row-actions">
                    {(p.isLocal && onToggleLocalMic) || (canModerate && !p.isLocal) ? (
                      <button
                        type="button"
                        className={`mic-status-pill ${p.micOn ? 'on' : 'off'}`}
                        style={{ border: 'none', cursor: 'pointer' }}
                        data-testid={`btn-mic-pill-${p.id}`}
                        title={p.micOn ? 'Mutar microfone' : 'Desmutar microfone'}
                        onClick={() => {
                          if (p.isLocal) {
                            onToggleLocalMic();
                          } else if (p.micOn) {
                            onMutePeer && onMutePeer(p.id, p.name);
                          } else {
                            onRequestUnmutePeer && onRequestUnmutePeer(p.id, p.name);
                          }
                        }}
                      >
                        {p.micOn ? <Mic size={14} /> : <MicOff size={14} color="#ea4335" />}
                      </button>
                    ) : (
                      <span className={`mic-status-pill ${p.micOn ? 'on' : 'off'}`}>
                        {p.micOn ? <Mic size={14} /> : <MicOff size={14} color="#ea4335" />}
                      </span>
                    )}
                  </div>
                </div>

                {/* Ações de Moderação em linha dedicada com quebra automática (zero corte lateral) */}
                {canModerate && !p.isLocal && (
                  <div className="mod-buttons-group">
                    {/* Botão Mutar / Desmutar */}
                    {p.micOn ? (
                      <button
                        type="button"
                        className="btn-mod-action btn-mute"
                        onClick={() => onMutePeer && onMutePeer(p.id, p.name)}
                        title="Mutar microfone do participante"
                        data-testid={`btn-mute-${p.id}`}
                      >
                        <MicOff size={13} />
                        <span>Mutar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-mod-action btn-unmute"
                        onClick={() => onRequestUnmutePeer && onRequestUnmutePeer(p.id, p.name)}
                        title="Desmutar microfone do participante"
                        data-testid={`btn-ask-unmute-${p.id}`}
                      >
                        <Mic size={13} />
                        <span>Desmutar</span>
                      </button>
                    )}

                    {/* Botão Colocar no Palco / Tirar do Palco (Destaque de Participante) */}
                    {onSpotlightPeer && (
                      <button
                        type="button"
                        className={`btn-mod-action ${spotlightPeerId === p.id ? 'btn-demote-admin' : 'btn-promote-admin'}`}
                        onClick={() => onSpotlightPeer(spotlightPeerId === p.id ? null : p.id, p.name)}
                        title={spotlightPeerId === p.id ? 'Devolver participante para a plateia' : 'Colocar participante em destaque no palco'}
                        data-testid={spotlightPeerId === p.id ? `btn-unspotlight-${p.id}` : `btn-spotlight-${p.id}`}
                      >
                        <Star size={13} />
                        <span>{spotlightPeerId === p.id ? 'Tirar do Palco' : 'Colocar no Palco'}</span>
                      </button>
                    )}

                    {/* Botão Liberar / Bloquear Compartilhamento de Tela para não-admins */}
                    {onToggleScreenSharePermission && !p.isAdmin && !p.isSuperAdmin && (
                      <button
                        type="button"
                        className={`btn-mod-action ${p.canShareScreen ? 'btn-demote-admin' : 'btn-promote-admin'}`}
                        onClick={() => setPendingModAction({
                          kind: 'screen_share', peerId: p.id, peerName: p.name, nextValue: !p.canShareScreen,
                          title: p.canShareScreen ? 'Bloquear Compartilhamento de Tela' : 'Liberar Compartilhamento de Tela',
                          description: p.canShareScreen ? `Revogar a permissão de compartilhamento de tela de ${p.name}?` : `Permitir que ${p.name} compartilhe a tela para todos na sala?`,
                          confirmLabel: p.canShareScreen ? 'Bloquear Tela' : 'Liberar Tela',
                        })}
                        title={p.canShareScreen ? 'Revogar compartilhamento de tela' : 'Liberar compartilhamento de tela'}
                        data-testid={`btn-toggle-screenshare-${p.id}`}
                      >
                        {p.canShareScreen ? <MonitorOff size={13} /> : <Monitor size={13} />}
                        <span>{p.canShareScreen ? 'Bloquear Tela' : 'Liberar Tela'}</span>
                      </button>
                    )}

                    {/* Botão Tornar Admin / Remover Admin (Exclusivo do Superadmin) */}
                    {canManageAdmins && !p.isSuperAdmin && (
                      <>
                        <button
                          type="button"
                          className={`btn-mod-action ${p.isAdmin ? 'btn-demote-admin' : 'btn-promote-admin'}`}
                          onClick={() => setPendingModAction({
                            kind: 'admin_role', peerId: p.id, peerName: p.name, nextValue: !p.isAdmin,
                            title: p.isAdmin ? 'Remover Admin da Live' : 'Tornar Admin da Live',
                            description: p.isAdmin ? `Remover privilégios de administrador de ${p.name}?` : `Conceder permissões de administrador da live para ${p.name}?`,
                            confirmLabel: p.isAdmin ? 'Remover Admin' : 'Confirmar Admin',
                          })}
                          title={p.isAdmin ? 'Remover privilégio de admin' : 'Tornar administrador da live'}
                          data-testid={`btn-toggle-admin-${p.id}`}
                        >
                          {p.isAdmin ? <ShieldAlert size={13} /> : <Shield size={13} />}
                          <span>{p.isAdmin ? 'Remover Admin' : 'Tornar Admin'}</span>
                        </button>
                        {onTransferSuperAdmin && (
                          <button
                            type="button"
                            className="btn-mod-action btn-transfer-superadmin"
                            onClick={() => setPendingModAction({
                              kind: 'transfer_super_admin', peerId: p.id, peerName: p.name,
                              title: 'Passar Superadmin da Sala',
                              description: `Tem certeza que deseja transferir o cargo de Superadmin para ${p.name}? Você continuará na sala como Admin da Live.`,
                              confirmLabel: 'Confirmar Superadmin',
                            })}
                            title="Passar o Super Admin para este participante (você continua como Admin da Live)"
                            data-testid={`btn-transfer-superadmin-${p.id}`}
                          >
                            <Crown size={13} />
                            <span>Passar Superadmin</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Paginação sempre visível */}
        <div className="meet-participants-pagination" data-testid="participants-pagination">
          <div className="meet-pagination-controls">
            <span className="pagination-info" data-testid="participants-showing-summary">
              Mostrando {showingStart}–{showingEnd} de {filteredParticipants.length}
            </span>
            <select
              className="meet-pagination-size-select"
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              aria-label="Participantes por página"
              data-testid="select-participants-page-size"
            >
              <option value={5}>5 / pág.</option>
              <option value={10}>10 / pág.</option>
              <option value={20}>20 / pág.</option>
            </select>
          </div>
          <div className="meet-pagination-controls">
            <button
              type="button"
              className="btn-pagination"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={safePage <= 1}
              data-testid="btn-participants-prev-page"
            >
              <ChevronLeft size={14} />
              <span>Anterior</span>
            </button>
            <span className="pagination-info" data-testid="participants-page-indicator">
              Página {safePage} de {totalPages}
            </span>
            <button
              type="button"
              className="btn-pagination"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={safePage >= totalPages}
              data-testid="btn-participants-next-page"
            >
              <span>Próxima</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
      <MeetModerationConfirmModal
        pendingAction={pendingModAction}
        onCancel={() => setPendingModAction(null)}
        onConfirm={(action) => {
          if (action.kind === 'admin_role' && onPromoteAdmin) onPromoteAdmin(action.peerId, action.peerName, action.nextValue);
          else if (action.kind === 'transfer_super_admin' && onTransferSuperAdmin) onTransferSuperAdmin(action.peerId, action.peerName);
          else if (action.kind === 'screen_share' && onToggleScreenSharePermission) onToggleScreenSharePermission(action.peerId, action.peerName, action.nextValue);
          setPendingModAction(null);
        }}
      />
    </div>
  );
}
