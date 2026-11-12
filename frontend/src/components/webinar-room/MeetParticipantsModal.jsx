import React from 'react';
import { Users, X, Mic, MicOff, Shield, ShieldAlert, Hand } from 'lucide-react';

export default function MeetParticipantsModal({
  isOpen,
  onClose,
  localUser,
  remotePeers = [],
  isLocalAdmin = false,
  isSuperAdmin = false,
  onPromoteAdmin,
  onMutePeer,
  onRequestUnmutePeer,
  onLowerHand,
}) {
  if (!isOpen) return null;

  const canModerate = Boolean(isSuperAdmin || isLocalAdmin);
  const totalCount = 1 + remotePeers.length;

  const allParticipants = [
    {
      id: 'local',
      name: localUser.name,
      isLocal: true,
      isAdmin: Boolean(isSuperAdmin || isLocalAdmin),
      isSuperAdmin: Boolean(isSuperAdmin),
      micOn: localUser.micOn,
      handRaised: localUser.handRaised,
    },
    ...remotePeers.map((p) => ({
      id: p.id,
      name: p.name || 'Participante',
      isLocal: false,
      isAdmin: Boolean(p.isAdmin),
      micOn: p.micOn !== false,
      handRaised: Boolean(p.handRaised),
    })),
  ];

  const handsRaisedList = allParticipants.filter((p) => p.handRaised);

  return (
    <div className="meet-modal-backdrop" data-testid="meet-participants-modal">
      <div className="meet-modal-card">
        {/* Header com 1 único botão de fechar */}
        <div className="meet-modal-header">
          <div className="meet-modal-title-wrap">
            <Users size={18} className="meet-modal-icon" />
            <h2>Participantes ({totalCount})</h2>
          </div>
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

        {/* Lista Geral de Participantes */}
        <div className="meet-participants-list" data-testid="participants-list">
          {allParticipants.map((p) => (
            <div key={p.id} className="participant-row" data-testid={`participant-row-${p.id}`}>
              <div className="participant-info">
                <div className="participant-avatar-circle">
                  {(p.name || 'P').charAt(0).toUpperCase()}
                </div>
                <div className="participant-text">
                  <span className="participant-name">
                    {p.name} {p.isLocal ? '(Você)' : ''}
                  </span>
                  <div className="participant-tags">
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

              {/* Ações de Moderação */}
              <div className="participant-row-actions">
                {/* Status do Microfone */}
                <span className={`mic-status-pill ${p.micOn ? 'on' : 'off'}`}>
                  {p.micOn ? <Mic size={14} /> : <MicOff size={14} color="#ea4335" />}
                </span>

                {/* Moderação por Superadmin / Admin */}
                {canModerate && !p.isLocal && (
                  <div className="mod-buttons-group">
                    {/* Botão Mutar / Pedir para Ativar */}
                    {p.micOn ? (
                      <button
                        type="button"
                        className="btn-mod-action btn-mute"
                        onClick={() => onMutePeer && onMutePeer(p.id, p.name)}
                        title="Silenciar microfone"
                        data-testid={`btn-mute-${p.id}`}
                      >
                        <MicOff size={13} />
                        <span>Silenciar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-mod-action btn-unmute"
                        onClick={() => onRequestUnmutePeer && onRequestUnmutePeer(p.id, p.name)}
                        title="Pedir para ativar microfone"
                        data-testid={`btn-ask-unmute-${p.id}`}
                      >
                        <Mic size={13} />
                        <span>Pedir Áudio</span>
                      </button>
                    )}

                    {/* Botão Tornar Admin / Remover Admin */}
                    <button
                      type="button"
                      className={`btn-mod-action ${p.isAdmin ? 'btn-demote-admin' : 'btn-promote-admin'}`}
                      onClick={() => onPromoteAdmin && onPromoteAdmin(p.id, p.name, !p.isAdmin)}
                      title={p.isAdmin ? 'Remover privilégio de admin' : 'Tornar administrador da live'}
                      data-testid={`btn-toggle-admin-${p.id}`}
                    >
                      {p.isAdmin ? <ShieldAlert size={13} /> : <Shield size={13} />}
                      <span>{p.isAdmin ? 'Remover Admin' : 'Tornar Admin'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
